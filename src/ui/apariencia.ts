/**
 * Cómo se ve la app en este aparato: el tema y el tamaño de la letra. Se eligen en Ajustes.
 *
 * Aquí solo se dice lo que se ha elegido, en <html> (data-tema y data-letra); el resto es cosa de los estilos
 * (variables.css). Lo de siempre, automático y normal, no pone nada.
 *
 * Es lo primero que hace la app al arrancar (main.ts). Antes no se puede sin un programa escrito dentro de la página, que la
 * política de seguridad no deja: quien elija el tema contrario al de su aparato puede ver un instante el otro al abrirla.
 */
import { eleccion } from './en-este-aparato'

export const tema = eleccion('glosario-espiritual:tema', ['automatico', 'claro', 'oscuro'])
export const letra = eleccion('glosario-espiritual:letra', ['normal', 'grande', 'muy-grande'])

/** La barra del navegador y su color en cada tema: los trae index.html, para lo que se ve antes de que arranque la app. */
let barra: { meta: HTMLMetaElement; tema: 'claro' | 'oscuro'; color: string }[] | undefined

function poner(): void {
  const { dataset } = document.documentElement
  if (tema.valor() === 'automatico') delete dataset.tema
  else dataset.tema = tema.valor()
  if (letra.valor() === 'normal') delete dataset.letra
  else dataset.letra = letra.valor()

  barra ??= [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) => ({
    meta,
    tema: meta.media.includes('dark') ? 'oscuro' : 'claro',
    color: meta.content,
  }))
  // Hay una para cada tema del aparato: con uno elegido, las dos llevan el color de ese.
  const elegida = barra.find((b) => b.tema === tema.valor())
  for (const { meta, color } of barra) meta.content = elegida?.color ?? color
}

/** La app se ve como se eligió y, desde entonces, sigue a lo que se elija, aquí o en otra pestaña. */
export function prepararApariencia(): void {
  poner()
  tema.suscribir(poner)
  letra.suscribir(poner)
  // En papel, en claro: en oscuro, o se va la tinta en el fondo, o sin él queda letra clara sobre blanco.
  window.addEventListener('beforeprint', () => (document.documentElement.dataset.tema = 'claro'))
  window.addEventListener('afterprint', poner)
}
