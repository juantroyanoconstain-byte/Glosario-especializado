/**
 * Cómo se ve la app en este aparato: el tema (automático, claro u oscuro) y el tamaño de la letra. Se eligen en Ajustes.
 *
 * Aquí solo se dice qué se ha elegido, en <html> (data-tema y data-letra); el resto lo hacen los estilos (variables.css).
 * Lo de siempre, automático y normal, no deja nada: ni en <html> ni guardado.
 *
 * Es lo primero que hace la app al arrancar (main.ts). Antes no se puede sin un programa escrito dentro de la página, que la
 * política de seguridad no deja: quien elija el tema contrario al de su aparato puede ver un instante el otro al abrirla.
 */
import { guardarEleccion, leerEleccion } from './en-este-aparato'

export const CLAVE_TEMA = 'glosario-espiritual:tema'
export const CLAVE_LETRA = 'glosario-espiritual:letra'

/** Lo que se puede elegir. Lo primero de cada lista es lo de siempre. */
const TEMAS = ['automatico', 'claro', 'oscuro'] as const
const LETRAS = ['normal', 'grande', 'muy-grande'] as const
export type Tema = (typeof TEMAS)[number]
export type Letra = (typeof LETRAS)[number]

export interface Apariencia {
  tema: Tema
  letra: Letra
}

const DE_SIEMPRE: Apariencia = { tema: TEMAS[0], letra: LETRAS[0] }

/** Lo elegido en este aparato. Lo que falte, o no sea ninguna de las opciones, como siempre. */
export function leerApariencia(almacen?: Pick<Storage, 'getItem'> | null): Apariencia {
  const tema = leerEleccion(CLAVE_TEMA, almacen)
  const letra = leerEleccion(CLAVE_LETRA, almacen)
  return { tema: TEMAS.find((t) => t === tema) ?? DE_SIEMPRE.tema, letra: LETRAS.find((l) => l === letra) ?? DE_SIEMPRE.letra }
}

let ahora: Apariencia = DE_SIEMPRE
const escuchan = new Set<() => void>()

/** Cómo se ve ahora mismo. */
export const apariencia = (): Readonly<Apariencia> => ahora

/** Avisa cuando cambia, también desde otra pestaña. Devuelve cómo dejar de escuchar. */
export function suscribirApariencia(fn: () => void): () => void {
  escuchan.add(fn)
  return () => void escuchan.delete(fn)
}

/** La barra del navegador y su color en cada tema: los trae index.html, que es lo que se ve antes de que arranque la app. */
let barra: { meta: HTMLMetaElement; tema: Tema; color: string }[] | undefined

function poner(nueva: Apariencia): void {
  ahora = nueva
  const { tema, letra } = nueva
  const { dataset } = document.documentElement
  if (tema === DE_SIEMPRE.tema) delete dataset.tema
  else dataset.tema = tema
  if (letra === DE_SIEMPRE.letra) delete dataset.letra
  else dataset.letra = letra
  barra ??= [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) => ({
    meta,
    tema: meta.media.includes('dark') ? 'oscuro' : 'claro',
    color: meta.content,
  }))
  const elegida = barra.find((b) => b.tema === tema)
  for (const { meta, color } of barra) meta.content = elegida?.color ?? color
  for (const fn of escuchan) fn()
}

/** Lo primero que hace la app: se ve como se eligió y, desde entonces, sigue a lo que se elija en otra pestaña. */
export function prepararApariencia(): void {
  poner(leerApariencia())
  window.addEventListener('storage', ({ key }) => {
    // Sin clave: se ha borrado todo lo de este sitio.
    if (key === null || key === CLAVE_TEMA || key === CLAVE_LETRA) poner(leerApariencia())
  })
}

/** Cambia el tema, la letra o los dos. Devuelve false si el navegador no deja guardarlo: vale hasta que se cierre la app. */
export function elegirApariencia(cambio: Partial<Apariencia>): boolean {
  poner({ ...ahora, ...cambio })
  const { tema, letra } = ahora
  const guardado = [guardarEleccion(CLAVE_TEMA, tema === DE_SIEMPRE.tema ? null : tema), guardarEleccion(CLAVE_LETRA, letra === DE_SIEMPRE.letra ? null : letra)]
  return !guardado.includes(false)
}
