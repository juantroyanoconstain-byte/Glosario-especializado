/**
 * Lo que tiene que cumplir SIEMPRE el informe de una importación, mirado desde fuera: se compara con el retrato de lo que se veía antes y de lo
 * que se ve después (nucleo/banco/retrato.ts) y con lo guardado, sin usar nada de lo que usa el informe. Devuelve lo que no se cumple.
 */
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import type { ClaseDeLinea, Informe, Linea } from '../../src/datos/informe'
import { fechaMasAlta } from '../../src/datos/nucleo/crudo'
import { ensayar } from '../../src/datos/nucleo/escritura'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import { retrato, situacion, type Retrato } from './nucleo/banco/retrato'
import { dondeAcaba } from './nucleo/banco/uniones-segun-las-reglas'

/** Las líneas de lo que se ha perdido de vista, y las que devuelven algo. */
const DE_LO_PERDIDO: ReadonlySet<ClaseDeLinea> = new Set(['no-se-ve', 'papelera', 'vaciada'])
const PUESTO: Record<string, number> = { viva: 3, 'en uso': 2, papelera: 1, 'no se ve': 0 }

interface Momentos {
  antes: Foto
  ahora: Foto
  a: Retrato
  d: Retrato
}

const claveDe = ({ tabla, id }: { tabla: Tabla; id: Id }): string => `${tabla}:${id}`
const nombradasEn = (l: Linea): string[] => [claveDe(l), ...l.con.map(claveDe)]
const puesto = (r: Retrato, clave: string): number => PUESTO[situacion(r, clave)] ?? 0

export function loQueElInformeDiceMal(informe: Informe, antes: Foto, ahora: Foto): string[] {
  const m: Momentos = { antes, ahora, a: retrato(antes.calculo), d: retrato(ahora.calculo) }
  return [
    ...loQueSeRepite(informe),
    ...loPerdidoQueCalla(informe, m),
    ...loVueltoQueCalla(informe, m),
    ...informe.lineas.flatMap((l) => [...loQueNoEsVerdad(l, m), ...loQueNoVuelve(l, m)].map((mal) => `${l.clase} «${l.frase}»: ${mal}`)),
  ]
}

/** Dos fichas se pueden llamar igual, y entonces dos líneas dicen lo mismo: lo que no puede haber es dos de la misma. */
function loQueSeRepite({ lineas }: Informe): string[] {
  const dichas = lineas.map((l) => `${claveDe(l)}: ${l.frase}`)
  return dichas.filter((x, i) => dichas.indexOf(x) !== i).map((x) => `se dice dos veces: ${x}`)
}

const fichasDe = (r: Retrato): string[] => [...r.keys()].filter((k) => TABLAS.some((t) => k.startsWith(`${t}:`)))

/** Todo lo que se veía vivo y ya no se ve, y lo que estaba en la papelera y ya no está ni en ella, sale en una línea; y en una sola. */
function loPerdidoQueCalla({ lineas }: Informe, { a, d }: Momentos): string[] {
  const nombradas = lineas.flatMap((l) => (l.clase === 'unida' ? [claveDe(l)] : DE_LO_PERDIDO.has(l.clase) ? nombradasEn(l) : []))
  return fichasDe(a).flatMap((k) => {
    const seHaIdo = puesto(a, k) >= 2 ? puesto(d, k) < 2 : puesto(d, k) < puesto(a, k)
    const veces = nombradas.filter((x) => x === k).length
    if (seHaIdo && veces === 0) return [`${k} (${situacion(a, k)} → ${situacion(d, k)}) no sale en ninguna línea`]
    return veces > 1 ? [`${k} sale en ${veces} líneas de lo perdido`] : []
  })
}

/** Todo lo que vuelve a verse, y no es nuevo, también. */
function loVueltoQueCalla({ lineas }: Informe, { a, d, antes }: Momentos): string[] {
  const nombradas = new Set(lineas.flatMap(nombradasEn))
  const seConocia = (k: string): boolean => {
    const [tabla, id] = [k.slice(0, k.indexOf(':')) as Tabla, k.slice(k.indexOf(':') + 1)]
    return antes.crudo[tabla].has(id) || antes.crudo.marcas.get(id)?.tabla === tabla
  }
  return fichasDe(d)
    .filter((k) => puesto(d, k) >= 2 && puesto(a, k) < 2 && seConocia(k) && !nombradas.has(k))
    .map((k) => `${k} ha vuelto (${situacion(a, k)} → ${situacion(d, k)}), y no se dice`)
}

/** Lo que dice esa línea y no ha pasado. */
function loQueNoEsVerdad(l: Linea, m: Momentos): string[] {
  const { a, d } = m
  const malos = [l, ...l.con].filter((f) => f.donde !== situacion(d, claveDe(f))).map((f) => `dice que ${claveDe(f)} está «${f.donde}», y está «${situacion(d, claveDe(f))}»`)
  if (!l.frase.includes(l.nombre)) malos.push(`no la nombra: «${l.nombre}»`)
  if (/undefined|null|NaN|«»|\s\s/.test(l.frase)) malos.push('la frase está a medias')
  return [...malos, ...loSuyo(l, m, a, d)]
}

function loSuyo(l: Linea, { antes, ahora }: Momentos, a: Retrato, d: Retrato): string[] {
  const malos: string[] = []
  switch (l.clase) {
    case 'no-se-ve':
    case 'papelera':
    case 'vaciada': {
      for (const k of nombradasEn(l)) {
        // La causa se puede seguir viendo, porque algo la usa, y también puede ser una que ya no estaba: lo que se ha ido es lo suyo.
        if (k === claveDe(l) && l.con.length > 0) continue
        if (puesto(d, k) >= puesto(a, k)) malos.push(`${k} no se ha perdido: ${situacion(a, k)} → ${situacion(d, k)}`)
      }
      const seVeian = nombradasEn(l).some((k) => puesto(a, k) >= 2)
      if (seVeian === (l.clase === 'vaciada')) malos.push('no es de esa clase')
      break
    }
    case 'unida':
      for (const f of l.con) if (!d.has(claveDe(f)) || puesto(d, claveDe(f)) < 2) malos.push(`${claveDe(f)} no se ve en el otro`)
      if (l.tabla === 'terminos' && dondeAcaba(ahora.crudo, l.id) === l.id) malos.push('no está unido a ninguno')
      if (l.tabla === 'terminos' && dondeAcaba(ahora.crudo, l.id) === dondeAcaba(antes.crudo, l.id)) malos.push('ya estaba unido a ese')
      if (l.tabla === 'terminos' ? d.get(claveDe(l))?.startsWith('papelera') === false : situacion(d, claveDe(l)) === 'viva') malos.push('se sigue viendo aparte')
      break
    case 'separada': {
      const otro = dondeAcaba(antes.crudo, l.id)
      if (otro === l.id || dondeAcaba(ahora.crudo, l.id) !== l.id) malos.push('no estaba unido, o lo sigue estando')
      for (const f of l.con) if (!a.has(`en:${f.id}~${otro}`) || !d.has(`en:${f.id}~${l.id}`)) malos.push(`${claveDe(f)} no se veía en el otro, o no se ve en él`)
      break
    }
    case 'vuelve':
      for (const k of nombradasEn(l)) if (puesto(d, k) <= puesto(a, k)) malos.push(`${k} no ha vuelto: ${situacion(a, k)} → ${situacion(d, k)}`)
      break
    case 'aviso':
      if (!ahora.calculo.derivado.avisos.some((x) => x.frase === l.frase)) malos.push('no es un aviso de los de ahora')
      if (antes.calculo.derivado.avisos.some((x) => x.frase === l.frase)) malos.push('ya se decía antes')
      break
  }
  return malos
}

/** «Recuperar» en una línea de lo perdido devuelve la causa y todo lo que se fue con ella. Si no se ofrece, es que no queda nada guardado. */
function loQueNoVuelve(l: Linea, { ahora }: Momentos): string[] {
  const seOfrece = DE_LO_PERDIDO.has(l.clase) || l.clase === 'unida' || (l.clase === 'aviso' && l.donde === 'en uso' && /Restáural[oa] si quieres/.test(l.frase))
  if (!l.recuperar) return seOfrece && ahora.crudo[l.tabla].has(l.id) && l.tabla !== 'ediciones' ? ['queda guardada, y no se ofrece devolverla'] : []
  try {
    const { calculo } = ensayar(ahora.crudo, ahora.calculo, l.recuperar, fechaMasAlta(ahora.crudo) + 1, () => {
      throw new Error('Recuperar no crea nada.')
    })
    const r = retrato(calculo)
    const debenVolver = DE_LO_PERDIDO.has(l.clase) ? nombradasEn(l) : [claveDe(l)]
    return debenVolver.filter((k) => puesto(r, k) < 2).map((k) => `al recuperar, ${k} se queda «${situacion(r, k)}»`)
  } catch (error) {
    return [`al recuperar, ${String(error)}`]
  }
}
