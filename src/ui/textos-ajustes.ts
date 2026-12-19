/**
 * Textos de Ajustes (por ahora, los de «Unir» posibles duplicados), sin nada de pantalla: así se pueden probar
 * sin navegador.
 */
import type { InformeUnion, TablaUnible } from '../datos/unir'
import { plural } from './texto'

/** «a», «a y b», «a, b y c». */
export function enumerar(partes: string[]): string {
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/** «recibe las definiciones del otro; el otro va a la papelera». */
export function textoRecibe(tabla: TablaUnible, nombre: string, otros: number): string {
  const uno = otros === 1
  if (tabla === 'obras')
    return `«${nombre}» recibe las definiciones y las ediciones ${uno ? 'de la otra; la otra va' : 'de las otras; las otras van'} a la papelera.`
  const que = tabla === 'terminos' ? 'las definiciones y las variantes' : 'las obras'
  return `«${nombre}» recibe ${que} ${uno ? 'del otro; el otro va' : 'de los otros; los otros van'} a la papelera.`
}

export type Tiempo = 'recibe' | 'recibió'

/** «También recibe los datos que le faltan: fecha y URL.» (vacío si no recibe ninguno). */
export function textoCompletados(completados: string[], tiempo: Tiempo): string {
  if (!completados.length) return ''
  return tiempo === 'recibe'
    ? `También recibe los datos que le faltan: ${enumerar(completados)}.`
    : `También recibió los datos que le faltaban: ${enumerar(completados)}.`
}

/** «También recibe los tipos: Papa y Santo/a.» (al unir autores; vacío si no recibe ninguno). */
export function textoTipos(tipos: string[], tiempo: Tiempo): string {
  if (!tipos.length) return ''
  return `También ${tiempo} ${tipos.length === 1 ? 'el tipo' : 'los tipos'}: ${enumerar(tipos)}.`
}

/** Aviso (no debería hacer falta nunca) si alguna definición documentada dejara de estarlo al unir. */
export function textoDesdocumentadas(n: number): string {
  if (!n) return ''
  return `Ojo: ${plural(n, 'definición documentada pasa', 'definiciones documentadas pasan')} a «Borradores» (dejarían de salir en la ficha).`
}

/** Lo que se dice al terminar de unir. */
export function textoUnion(tabla: TablaUnible, nombre: string, inf: InformeUnion): string {
  let texto: string
  switch (tabla) {
    case 'terminos':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.definiciones, 'definición', 'definiciones')}; ${plural(inf.aPapelera, 'término fue', 'términos fueron')} a la papelera.`
      break
    case 'autores':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.obras, 'obra', 'obras')}; ${plural(inf.aPapelera, 'autor fue', 'autores fueron')} a la papelera.`
      break
    case 'obras':
      texto = `Unidas: «${nombre}» recibió ${plural(inf.definiciones, 'definición', 'definiciones')} y ${plural(inf.ediciones, 'edición', 'ediciones')}; ${plural(inf.aPapelera, 'obra fue', 'obras fueron')} a la papelera.`
      break
  }
  return [
    texto,
    textoCompletados(inf.completados, 'recibió'),
    textoTipos(inf.tipos, 'recibió'),
    ...inf.avisos,
    textoDesdocumentadas(inf.desdocumentadas),
  ]
    .filter(Boolean)
    .join(' ')
}
