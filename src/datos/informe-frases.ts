/** Cómo se dice, en español llano, qué ha pasado con algo que se ha perdido de vista y con lo que se ha ido con ello. */
import { enumerar } from '../dominio/enumerar'
import type { Id, Tabla } from '../dominio/tipos'
import {
  conMayuscula,
  cual,
  cuantas,
  cuantasSuyas,
  elLa,
  esFemenina,
  lista,
  nombrar,
  segun,
  seBorroSola,
  seVe,
  type ClaseDeLinea,
  type Comparacion,
  type Nombrada,
} from './informe-linea'
import { deCualesEra, type Union, type Uniones } from './informe-uniones'
import { claveDeFicha, partirClave, porTexto } from './nucleo/crudo'
import { estaALaVista } from './nucleo/efecto'

/** Lo que un término o un documento lleva consigo. */
export const LO_SUYO: Partial<Record<Tabla, Tabla>> = { terminos: 'definiciones', obras: 'ediciones' }

export function fraseDeLaPerdida(c: Comparacion, uniones: Uniones, clase: ClaseDeLinea, causa: Nombrada, con: readonly Nombrada[]): string {
  const union = uniones.get(claveDeFicha(causa.tabla, causa.id))
  const suyas = con.filter((f) => f.tabla === LO_SUYO[causa.tabla])
  const demas = con.filter((f) => f.tabla !== LO_SUYO[causa.tabla])
  const quePaso = union ? fraseDeLaUnion(c, causa, union, suyas) : causa.donde === 'no se ve' ? yaNoSeVe(c, clase, causa, suyas) : enLaPapelera(c, causa, suyas)
  // Un documento que se unió a otro y aquí se sigue usando: también, por qué se sigue viendo.
  const porQue = union && causa.donde === 'en uso' ? [c.porQueEsta.get(claveDeFicha(causa.tabla, causa.id))] : []
  return [quePaso, ...porQue, ...(causa.tabla === 'terminos' ? deDondeVenian(c, uniones, causa, suyas) : []), ...loQueSoloSeVeiaPorEso(demas)].join(' ')
}

/** «El término «gracia» ya no se ve», o «El término «gracia» y 3 definiciones suyas ya no se ven». */
function decir(causa: Nombrada, suyas: readonly Nombrada[], uno: string, varios: string): string {
  const [suya] = suyas
  return suya ? `${conMayuscula(cual(causa))} y ${cuantasSuyas(suyas.length, suya.tabla)} ${varios}` : `${conMayuscula(cual(causa))} ${uno}`
}

function yaNoSeVe(c: Comparacion, clase: ClaseDeLinea, causa: Nombrada, suyas: readonly Nombrada[]): string {
  const { tabla, id } = causa
  const conElla = suyas.filter((f) => f.donde === 'no se ve')
  if (!c.ahora.crudo[tabla].has(id)) {
    if (!c.antes.crudo[tabla].has(id)) return decir(causa, [], 'ya no se ve: de él solo quedaba el nombre, y ya no lo usa nada.', '')
    return decir(causa, conElla, segun(c, 'no está en la copia.', 'ya no está entre tus datos.'), segun(c, 'no están en la copia.', 'ya no están entre tus datos.'))
  }
  const eraDeLaPapelera = clase === 'vaciada'
  if (seBorroSola(c, tabla, id)) {
    // Lo que la papelera de allí no enseñaba con ella no se vació: aquí está en la papelera.
    const sueltas = suyas.filter((f) => f.donde !== 'no se ve')
    const [suelta] = sueltas
    const una = sueltas.length === 1
    const seQuedan = suelta ? ` ${conMayuscula(cuantasSuyas(sueltas.length, suelta.tabla))} ${una ? 'se ha quedado sin él y está' : 'se han quedado sin él y están'} en la papelera.` : ''
    const deDonde = eraDeLaPapelera ? '' : ' de la papelera'
    const uno = `${eraDeLaPapelera ? 'ya no está en la papelera' : 'ya no se ve'}: ${segun(c, 'en la copia se había vaciado', 'se vació')}${deDonde}.`
    const varios = `${eraDeLaPapelera ? 'ya no están en la papelera' : 'ya no se ven'}: ${segun(c, 'en la copia se habían vaciado', 'se vaciaron')}${deDonde}.`
    return decir(causa, conElla, uno, varios) + seQuedan
  }
  const con = conQuien(c, tabla, id)
  if (!con) return decir(causa, [], `ya no se ve: se había vaciado de la papelera, y solo se seguía viendo porque algo ${esFemenina(tabla) ? 'la' : 'lo'} usaba.`, '')
  return decir(causa, [], eraDeLaPapelera ? `ya no está en la papelera: se vació con ${con}.` : `ya no se ve: se vació de la papelera con ${con}${porQueSoloLeQueda(c, id)}.`, '')
}

function enLaPapelera(c: Comparacion, causa: Nombrada, suyas: readonly Nombrada[]): string {
  const { tabla, id, donde } = causa
  const eraDe = tabla === 'terminos' ? c.antes.calculo.derivado.destino.get(id) : undefined
  const [suya] = suyas
  const cuantasVan = suya ? cuantasSuyas(suyas.length, suya.tabla) : ''
  const una = suyas.length === 1
  const borrado = `estaba borrad${esFemenina(tabla) ? 'a' : 'o'}`
  const otro = eraDe === undefined ? '' : nombrar(c, 'terminos', eraDe).nombre
  if (suya && donde === 'en uso') {
    const separado = eraDe === undefined ? [] : [decir(causa, [], `ya no está unido a «${otro}».`, '')]
    return [...separado, c.porQueEsta.get(claveDeFicha(tabla, id)), ...lasSuyasYaNoSeVen(suyas)].join(' ')
  }
  if (suya && eraDe !== undefined) return decir(causa, [], `ya no está unido a «${otro}», y está en la papelera con ${cuantasVan} que se ${una ? 'veía' : 'veían'} en «${otro}».`, '')
  if (seBorroSola(c, tabla, id)) {
    const [uno, varios] = [`: en la copia ${borrado}`, `: en la copia, ${elLa(tabla)} ${borrado}`]
    return decir(causa, suyas, `está en la papelera${segun(c, uno)}.`, `están en la papelera${segun(c, varios)}.`)
  }
  const letrero = c.porQueEsta.get(claveDeFicha(tabla, id))
  if (letrero) return letrero
  const con = conQuien(c, tabla, id)
  if (con) return decir(causa, [], `está en la papelera con ${con}${porQueSoloLeQueda(c, id)}.`, '')
  return decir(causa, [], `está en la papelera: ya lo estaba, y solo se seguía viendo porque algo ${esFemenina(tabla) ? 'la' : 'lo'} usaba.`, '')
}

/** El término o el documento se sigue viendo porque algo lo usa, y lo suyo no: está en la papelera, o se vació con él. */
function lasSuyasYaNoSeVen(suyas: readonly Nombrada[]): string[] {
  const decir = (fichas: readonly Nombrada[], uno: string, varios: string): string[] =>
    fichas[0] ? [`${conMayuscula(cuantasSuyas(fichas.length, fichas[0].tabla))} ${fichas.length === 1 ? `ya no se ve: ${uno}` : `ya no se ven: ${varios}`}.`] : []
  return [
    ...decir(suyas.filter((f) => f.donde === 'papelera'), 'está en la papelera', 'están en la papelera'),
    ...decir(suyas.filter((f) => f.donde === 'no se ve'), 'se vació con él', 'se vaciaron con él'),
  ]
}

/** Lo que solo se veía por lo que se ha ido: ya estaba borrado. */
function loQueSoloSeVeiaPorEso(demas: readonly Nombrada[]): string[] {
  if (demas.length === 0) return []
  const una = demas.length === 1
  return [`También se ${una ? 'ha ido' : 'han ido'} ${cualesOCuantas(demas)}, que solo se ${una ? 'seguía' : 'seguían'} viendo por eso.`]
}

/** Hasta cuántas se dicen por su nombre dentro de una frase que habla de otra cosa: una lista larga no se lee. */
const DE_PASO = 3

/** Hasta tres, por su nombre; si son más, cuántas de cada. */
export function cualesOCuantas(fichas: readonly Nombrada[]): string {
  if (fichas.length <= DE_PASO) return lista(fichas.map(cual))
  return lista([...new Set(fichas.map((f) => f.tabla))].map((t) => cuantas(fichas.filter((f) => f.tabla === t).length, t)))
}

// ---------------------------------------------------------------------------
// Lo que se unió
// ---------------------------------------------------------------------------

/** `perdidas`: las suyas que se han ido con ella, porque el que queda tampoco se ve o porque en el otro aparato no se conocían. */
export function fraseDeLaUnion(c: Comparacion, causa: Nombrada, { queda, pasan }: Union, perdidas: readonly Nombrada[] = []): string {
  const otra = nombrar(c, causa.tabla, queda)
  const seUnio = `${conMayuscula(cual(causa))} se ha unido a «${otra.nombre}»${segun(c, ', como en la copia')}`
  const [perdida] = perdidas
  const seVan = perdida ? ` ${conMayuscula(cuantasSuyas(perdidas.length, perdida.tabla))} ${perdidas.length === 1 ? 'se ha ido' : 'se han ido'} con ${esFemenina(causa.tabla) ? 'ella' : 'él'}.` : ''
  if (!seVe(otra.donde)) return `${seUnio}. Pero «${otra.nombre}» ${otra.donde === 'papelera' ? 'está en la papelera' : 'se vació de la papelera'}.${seVan}`
  if (pasan.length === 0) return `${seUnio}.${seVan}`
  const tablas = pasan.map((f) => partirClave(f).tabla)
  const cuantasPasan = lista([...new Set(tablas)].map((t) => cuantas(tablas.filter((x) => x === t).length, t)))
  const una = pasan.length === 1
  const suyas = `${cuantasPasan} suy${tablas.every(esFemenina) ? 'a' : 'o'}${una ? '' : 's'}`
  const ahora = causa.tabla === 'terminos' ? `se ${una ? 've' : 'ven'} ahora en` : `${una ? 'es' : 'son'} ahora de`
  return `${seUnio}: ${suyas} ${ahora} «${otra.nombre}».${seVan}`
}

/** «2 de ellas venían de «gracia», que se ha unido a «favor».» Si se le han unido muchos, cuántos: cada uno tiene su línea. */
function deDondeVenian(c: Comparacion, uniones: Uniones, termino: Nombrada, suyas: readonly Nombrada[]): string[] {
  const eran = suyas.map((f) => deCualesEra(c, f.id))
  const unidos = new Set(eran.flat().filter((t) => uniones.get(claveDeFicha('terminos', t))?.queda === termino.id))
  const decir = (deAlguno: ReadonlySet<Id>, cuales: string): string => {
    const n = eran.filter((terminos) => terminos.some((t) => deAlguno.has(t))).length
    const venian = n < suyas.length ? (n === 1 ? 'Una de ellas venía' : `${n} de ellas venían`) : n === 1 ? 'Venía' : 'Venían'
    return `${venian} de ${cuales} unido a «${termino.nombre}».`
  }
  if (unidos.size > DE_PASO) return [decir(unidos, `${unidos.size} términos que se han`)]
  return [...unidos].sort(porTexto).map((t) => decir(new Set([t]), `«${nombrar(c, 'terminos', t).nombre}», que se ha`))
}

// ---------------------------------------------------------------------------
// Con quién está algo que no se borró solo
// ---------------------------------------------------------------------------

/** Los términos con los que está en la papelera una definición que no se borró sola, o con los que se vació. */
export function losQueSeLaLlevaron({ ahora }: Comparacion, definicion: Id): readonly Id[] | undefined {
  const { conSuTermino, conTerminoVaciado, vaciadasConSuTermino } = ahora.calculo.derivado
  return conSuTermino.get(definicion) ?? conTerminoVaciado.get(definicion) ?? vaciadasConSuTermino.get(definicion)
}

/** Lo mismo, el documento de una edición. */
export function elQueSeLaLlevo({ ahora }: Comparacion, edicion: Id): Id | undefined {
  const { conSuDocumento, conDocumentoVaciado, vaciadasConSuDocumento } = ahora.calculo.derivado
  return conSuDocumento.get(edicion) ?? conDocumentoVaciado.get(edicion) ?? vaciadasConSuDocumento.get(edicion)
}

/** «su término, «gracia»», «sus términos, «gracia» y «favor»» o «su documento, «Carta»». */
function conQuien(c: Comparacion, tabla: Tabla, id: Id): string | null {
  const documento = tabla === 'ediciones' ? elQueSeLaLlevo(c, id) : undefined
  if (documento !== undefined) return `su documento, «${nombrar(c, 'obras', documento).nombre}»`
  const terminos = tabla === 'definiciones' ? losQueSeLaLlevaron(c, id) : undefined
  if (!terminos) return null
  return `${terminos.length === 1 ? 'su término' : 'sus términos'}, ${enumerar(terminos.map((t) => nombrar(c, 'terminos', t).nombre))}`
}

/** Por qué ya no se ve en los demás términos en los que estaba, si ellos se siguen viendo. */
function porQueSoloLeQueda(c: Comparacion, definicion: Id): string {
  const deAntes = c.deAntes.enlacesDeDefinicion(definicion).filter((l) => estaALaVista(c.ahora.calculo, 'terminos', l.terminoId))
  if (deAntes.length === 0) return ''
  const deCuales = enumerar(deAntes.map((l) => nombrar(c, 'terminos', l.terminoId).nombre))
  return segun(c, `: en la copia se había quitado de ${deCuales}`, `, y se quitó de ${deCuales}`)
}
