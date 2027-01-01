/**
 * Lo que no quita nada de lo que había: lo nuevo, contado; y lo de la copia que no ha entrado. Lo que no es de ninguna ficha (versículos,
 * familias, capítulos…) lo cuenta informe-apuntes.ts.
 */
import { comparar as porNombre } from '../dominio/normalizar'
import { TABLAS, type Tabla } from '../dominio/tipos'
import {
  conMayuscula,
  cuantas,
  esFemenina,
  HASTA,
  lista,
  nombrar,
  nombres,
  seVe,
  seVeSinHaberVuelto,
  type Comparacion,
  type Contado,
  type Linea,
  type Nombrada,
} from './informe-linea'
import { partirClave } from './nucleo/crudo'
import { camposDistintos, estaALaVista } from './nucleo/efecto'
import type { Gano } from './nucleo/fusion'
import type { Crudo, Registro } from './nucleo/tipos'

export const lasNuevas = (c: Comparacion): Contado[] =>
  (['terminos', 'definiciones', 'obras', 'ediciones', 'autores'] as const).flatMap((tabla) => {
    const suyas = c.efecto.fichas.filter((f) => f.tabla === tabla && f.nueva && seVe(f.despues))
    const n = suyas.length
    if (n === 0) return []
    const terminos = tabla === 'terminos' ? suyas.map((f) => nombrar(c, tabla, f.id)).sort((a, b) => porNombre(a.nombre, b.nombre)) : []
    const cuales = terminos.length > 0 ? `: ${nombres(terminos)}` : ''
    const frase = `${conMayuscula(cuantas(n, tabla))} ${esFemenina(tabla) ? 'nueva' : 'nuevo'}${n === 1 ? '' : 's'}${cuales}.`
    return [{ que: tabla, cuantas: n, frase, terminos: terminos.slice(0, HASTA), lista: terminos.length > HASTA ? terminos.map((t) => t.nombre) : [] }]
  })

/** A las que solo se les ha rellenado algo que no tenían (informe-textos.ts). */
export const lasQueTienenMasDatos = (fichas: readonly Nombrada[]): Contado[] =>
  contarPorTablas('mas-datos', fichas, (cuales) => `${cuales} con algún dato que no ${fichas.length === 1 ? 'tenía' : 'tenían'}.`)

/** Las definiciones que ya se veían y ahora se ven también en otro término. `lineas`: de la que ha cambiado de término ya hablan ellas. */
export function lasQueEstanEnOtroTermino(c: Comparacion, lineas: readonly Linea[]): Contado[] {
  const hablaDeEso = ({ clase, tabla }: Linea): boolean =>
    clase === 'unida' || clase === 'separada' || clase === 'palabras' || (clase === 'aviso' && tabla === 'definiciones')
  const dichas = new Set(lineas.filter(hablaDeEso).flatMap((l) => [l, ...l.con]).map((f) => f.id))
  const suyas = c.efecto.enlaces.filter(
    ({ definicionId, terminoId, aparece }) =>
      aparece && !dichas.has(definicionId) && estaALaVista(c.antes.calculo, 'definiciones', definicionId) && seVeSinHaberVuelto(c, 'terminos', terminoId),
  )
  const n = new Set(suyas.map((l) => l.definicionId)).size
  const frase = `${conMayuscula(cuantas(n, 'definiciones'))} que ya tenías ${n === 1 ? 'se ha puesto' : 'se han puesto'} también en otro término.`
  return n > 0 ? [{ que: 'en-otro-termino', cuantas: n, frase, terminos: [], lista: [] }] : []
}

/** Las que decían otra cosa en la copia, pero lo de aquí era más reciente. Que solo cambie la fecha no es decir otra cosa. */
export function lasQueNoHanEntrado({ ahora }: Comparacion, { gano, copia }: { gano: Gano; copia: Crudo }): Contado[] {
  const suyas = [...gano.contenido].flatMap(([clave, lado]) => {
    const { tabla, id } = partirClave(clave)
    const [deAqui, deLaCopia]: (Registro | undefined)[] = [ahora.crudo[tabla].get(id), copia[tabla].get(id)]
    if (lado !== 'aqui' || !deAqui || !deLaCopia || !ahora.calculo.visto[tabla].has(id)) return []
    return camposDistintos(deAqui, deLaCopia).length > 0 ? [{ tabla }] : []
  })
  const decian = suyas.length === 1 ? 'decía' : 'decían'
  return contarPorTablas('no-han-entrado', suyas, (cuales) => `${cuales} ${decian} otra cosa en la copia: se ha quedado lo de aquí, que era más reciente.`)
}

/** «Una definición y 2 documentos …» */
function contarPorTablas(que: Contado['que'], fichas: readonly { tabla: Tabla }[], frase: (cuales: string) => string): Contado[] {
  const partes = TABLAS.flatMap((tabla) => {
    const n = fichas.filter((f) => f.tabla === tabla).length
    return n > 0 ? [cuantas(n, tabla)] : []
  })
  return fichas.length > 0 ? [{ que, cuantas: fichas.length, frase: conMayuscula(frase(lista(partes))), terminos: [], lista: [] }] : []
}
