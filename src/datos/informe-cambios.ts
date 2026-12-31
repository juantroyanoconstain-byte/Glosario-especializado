/** Lo demás que ha cambiado al importar, sin perderse de vista: lo que se ha unido o separado, lo que ha vuelto… */
import { enumerar } from '../dominio/enumerar'
import { TABLAS, type Tabla } from '../dominio/tipos'
import { fraseDeLaUnion } from './informe-frases'
import {
  conMayuscula,
  cual,
  cuantasSuyas,
  esFemenina,
  linea,
  loQueSeMueve,
  nombrar,
  segun,
  seVe,
  type Comparacion,
  type Linea,
  type Nombrada,
} from './informe-linea'
import { devolver, sePuedeDevolver } from './informe-recuperar'
import { losQueCambianDeDestino, seVeEn, type Uniones } from './informe-uniones'
import { claveDeAviso } from './nucleo/avisos'
import { borradaDesde, claveDeFicha, estadoGuardado, partirClave } from './nucleo/crudo'
import type { Aviso, ClaveDeFicha } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

type Dichas = ReadonlySet<ClaveDeFicha>

const nombrarClave = (c: Comparacion, clave: ClaveDeFicha): Nombrada => {
  const { tabla, id } = partirClave(clave)
  return nombrar(c, tabla, id)
}

/** Lo que se ha unido a otro. `dichas`: de las que ya habla la línea de lo que se ha ido con ellas. */
export function lasUnidas(c: Comparacion, uniones: Uniones, dichas: Dichas): Linea[] {
  return [...uniones].flatMap(([clave, union]) => {
    if (dichas.has(clave)) return []
    const causa = nombrarClave(c, clave)
    // De un documento o de un autor, lo suyo es ahora del otro: devolverlo no lo trae de vuelta.
    const con = causa.tabla === 'terminos' ? union.pasan.map((f) => nombrarClave(c, f)) : []
    const recuperar = sePuedeDevolver(c.ahora, causa.tabla, causa.id) ? devolver(causa.tabla, causa.id) : null
    return [linea({ ...causa, clase: 'unida', con, frase: fraseDeLaUnion(c, causa, union), recuperar })]
  })
}

/** Los términos que estaban unidos a otro y ya no. */
export function losSeparados(c: Comparacion, dichas: Dichas): Linea[] {
  const { destino: antes } = c.antes.calculo.derivado
  const { destino: ahora } = c.ahora.calculo.derivado
  return losQueCambianDeDestino(c).flatMap((id) => {
    const otro = antes.get(id)
    // Si es el otro el que ahora está unido a él, lo dice la línea del otro.
    if (otro === undefined || ahora.has(id) || ahora.get(otro) === id || dichas.has(claveDeFicha('terminos', id))) return []
    const suyo = nombrar(c, 'terminos', id)
    const con = c.deAhora.enlacesDeTermino(id).filter((l) => seVeEn(c.antes, l.definicionId, otro)).map((l) => nombrar(c, 'definiciones', l.definicionId))
    const despues = (c.ahora.crudo.terminos.get(id)?.existeEn ?? 0) > borradaDesde(c.antes.crudo, 'terminos', id)
    const porque = segun(c, despues ? ': en la copia se había cambiado o restaurado después de unirlos' : ': en la copia no lo estaba')
    const donde = seVe(suyo.donde) ? porque : `, y ${suyo.donde === 'papelera' ? 'está en la papelera' : 'se vació de la papelera'}`
    const seVen = con.length > 0 ? ` ${conMayuscula(cuantasSuyas(con.length, 'definiciones'))} se ${con.length === 1 ? 've' : 'ven'} otra vez en «${suyo.nombre}».` : ''
    return [linea({ ...suyo, clase: 'separada', con, frase: `${conMayuscula(cual(suyo))} ya no está unido a «${nombrar(c, 'terminos', otro).nombre}»${donde}.${seVen}` })]
  })
}

/** Lo que estaba en la papelera, o no se veía, y ha vuelto, con lo que ha vuelto con ello. */
export function loQueVuelve(c: Comparacion, dichas: Dichas): Linea[] {
  const haVuelto = (ficha: ClaveDeFicha): boolean => {
    const f = c.cambios.get(ficha)
    return f !== undefined && !f.nueva && loQueSeMueve(f) > 0
  }
  /** Con quién estaba antes en la papelera, o con quién se había vaciado, si también ha vuelto. */
  const conQuien = (ficha: ClaveDeFicha): ClaveDeFicha => {
    const { tabla, id } = partirClave(ficha)
    const { conSuTermino, conTerminoVaciado, vaciadasConSuTermino, conSuDocumento, conDocumentoVaciado, vaciadasConSuDocumento } = c.antes.calculo.derivado
    const terminos = tabla === 'definiciones' ? (conSuTermino.get(id) ?? conTerminoVaciado.get(id) ?? vaciadasConSuTermino.get(id) ?? []) : []
    const documento = tabla === 'ediciones' ? (conSuDocumento.get(id) ?? conDocumentoVaciado.get(id) ?? vaciadasConSuDocumento.get(id)) : undefined
    const suyos = [...terminos.map((t) => claveDeFicha('terminos', t)), ...(documento === undefined ? [] : [claveDeFicha('obras', documento)])]
    return suyos.find(haVuelto) ?? ficha
  }
  const vuelven = [...c.cambios.keys()].filter((f) => haVuelto(f) && !dichas.has(f))
  return [...agrupar(vuelven, conQuien)].flatMap(([clave, fichas]) => {
    const suya = nombrarClave(c, clave)
    const con = fichas.filter((f) => f !== clave).map((f) => nombrarClave(c, f))
    // De lo que se ve solo porque algo lo usa ya habla su aviso.
    if (suya.donde === 'en uso' && con.length === 0) return []
    return [linea({ ...suya, clase: 'vuelve', con, frase: `${fraseDeLaQueVuelve(c, suya, con)}.` })]
  })
}

function fraseDeLaQueVuelve(c: Comparacion, suya: Nombrada, con: readonly Nombrada[]): string {
  const { tabla, id, donde } = suya
  const [otra] = con
  const [s, n] = otra ? ['s', 'n'] : ['', '']
  const quien = `${conMayuscula(cual(suya))}${otra ? ` y ${cuantasSuyas(con.length, otra.tabla)}` : ''}`
  if (!seVe(donde)) return `${quien} está${n} otra vez en la papelera`
  const ha = c.cambios.get(claveDeFicha(tabla, id))?.antes === 'en uso' ? `ya no está${n} en la papelera` : `ha${n} vuelto a verse`
  const estabaBorrada = estadoGuardado(c.antes.crudo, tabla, id) !== 'viva'
  if (estabaBorrada) return `${quien} ${ha}${segun(c, `: en la copia no estaba${n} borrad${!otra && esFemenina(tabla) ? 'a' : 'o'}${s}`)}`
  // Una definición que solo se había ido con su término: ahora está también en otro.
  const terminos = tabla === 'definiciones' ? c.deAhora.enlacesDeDefinicion(id).map((l) => nombrar(c, 'terminos', l.terminoId).nombre) : []
  return `${quien} ${ha}${terminos.length > 0 ? `, en ${enumerar(terminos)}` : ''}`
}

/**
 * Lo que hay que decir de lo que se ve ahora y antes no había que decir. `lineas`: las demás del informe. De por qué algo se sigue viendo, o
 * está en la papelera sin lo suyo, no se habla otra vez si ya lo ha dicho la línea de lo que se ha ido.
 */
export function losAvisos(c: Comparacion, lineas: readonly Linea[]): Linea[] {
  const deAntes = c.antes.calculo.derivado.avisos
  const loQueDice = (a: Aviso): string => `${a.tabla}:${a.id} ${a.frase}`
  const estaban = new Set([...deAntes.map(claveDeAviso), ...deAntes.map(loQueDice)])
  const dichas = fichasDe(lineas.filter((l) => l.clase === 'papelera' || l.clase === 'no-se-ve' || l.clase === 'vaciada'))
  const nuevos = c.ahora.calculo.derivado.avisos.filter((aviso) => {
    const suya = claveDeFicha(aviso.tabla, aviso.id)
    if (estaban.has(claveDeAviso(aviso)) || estaban.has(loQueDice(aviso))) return false
    return !(c.porQueEsta.get(suya) === aviso.frase && dichas.has(suya))
  })
  // Una definición sin su palabra se puede enseñar en dos términos que se llaman igual: los dos avisos dicen lo mismo.
  return [...agrupar(nuevos, loQueDice).values()].flatMap((iguales) => {
    const con = iguales.flatMap((a) => a.con.map(partirClave)).flatMap(({ tabla, id }) => (esDeFicha(tabla) ? [nombrar(c, tabla, id)] : []))
    return iguales.slice(0, 1).map(({ clase, tabla, id, frase }) =>
      linea({ ...nombrar(c, tabla, id), clase: 'aviso', con, frase, recuperar: clase === 'por-necesidad' ? devolver(tabla, id) : null }),
    )
  })
}

const esDeFicha = (tabla: string): tabla is Tabla => (TABLAS as readonly string[]).includes(tabla)

/** De qué fichas hablan esas líneas. */
export const fichasDe = (lineas: readonly Linea[]): Dichas => new Set(lineas.flatMap((l) => [l, ...l.con]).map((f) => claveDeFicha(f.tabla, f.id)))
