/**
 * «Copiar o compartir»: la cita en formato breve o completo. «Mi nota» NUNCA se incluye.
 */
import { citaBreve, citaCompleta } from '../../dominio/cita'
import type { Definicion } from '../../dominio/tipos'
import type { Repositorio } from '../../datos/repositorio'
import { abrirPorElPrincipio, avisar, zonaAvisosDialogo } from '../avisos'
import { sitioDelFoco, volverAlFoco } from '../foco'
import { h, idUnico } from '../h'
import { grupoRadios } from './campos'

type Formato = 'breve' | 'completa'

/** Copia un texto al portapapeles. Si el navegador no lo permite, prueba el método antiguo. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(texto)
      return true
    }
  } catch {
    // Sigue con el método antiguo.
  }
  try {
    const area = h('textarea', { class: 'visualmente-oculto', readonly: true, 'aria-hidden': 'true', tabindex: '-1' })
    area.value = texto
    ;(document.querySelector('dialog[open]') ?? document.body).appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

function seleccionar(el: HTMLElement): void {
  const sel = window.getSelection()
  if (!sel) return
  const rango = document.createRange()
  rango.selectNodeContents(el)
  sel.removeAllRanges()
  sel.addRange(rango)
}

/**
 * `accion`: lo que se pidió en la tarjeta. Es el botón que va primero, y con el que basta pulsar «Intro». `boton`: el de la
 * tarjeta, al que vuelve el foco al cerrar (ver abrirMenu).
 */
export function abrirCompartir(d: Definicion, repo: Repositorio, accion: 'copiar' | 'compartir', boton: HTMLElement): void {
  const f = repo.fuentes
  const textos: Record<Formato, string> = { breve: citaBreve(d, f), completa: citaCompleta(d, f) }
  let formato: Formato = 'breve'

  const dialogo = document.createElement('dialog')
  if (typeof dialogo.showModal !== 'function') {
    // Navegadores muy antiguos: al menos se puede copiar a mano.
    window.prompt('Copia la cita:', textos.breve)
    return
  }
  const idTitulo = idUnico('compartir')
  const suSitio = sitioDelFoco(boton)
  dialogo.className = 'dialogo dialogo-compartir'
  dialogo.setAttribute('aria-labelledby', idTitulo)

  const titulo = h('h2', { id: idTitulo }, 'Copiar o compartir la cita')
  // Sin un papel (role), un lector de pantalla puede callarse la etiqueta.
  const vistaPrevia = h('pre', { class: 'vista-previa', tabindex: '0', role: 'group', 'aria-label': 'Texto que se copiará' }, textos.breve)
  const mensaje = h('p', { class: 'mensaje-compartir', role: 'status' })
  const elegirFormato = grupoRadios<Formato>({
    leyenda: 'Formato',
    opciones: [
      { valor: 'breve', etiqueta: 'Breve', ayuda: '«cita» — Autor, Documento, localización (fecha).' },
      { valor: 'completa', etiqueta: 'Completa', ayuda: 'Con edición, página, enlace y fecha de consulta.' },
    ],
    valor: formato,
    alCambiar: (v) => {
      formato = v
      vistaPrevia.textContent = textos[v]
      mensaje.textContent = ''
    },
  })

  const cerrar = () => {
    dialogo.close()
    dialogo.remove()
    volverAlFoco(suSitio)
  }

  const botonCopiar = h(
    'button',
    {
      type: 'button',
      class: accion === 'copiar' ? 'boton primario' : 'boton',
      onclick: async () => {
        const ok = await copiarTexto(textos[formato])
        if (ok) {
          cerrar()
          avisar(formato === 'breve' ? 'Cita copiada (formato breve).' : 'Cita copiada (formato completo).', 'exito')
        } else {
          mensaje.textContent = 'No se pudo copiar automáticamente. El texto ya está seleccionado: cópialo con el menú o el teclado.'
          seleccionar(vistaPrevia)
        }
      },
    },
    'Copiar',
  )

  const puedeCompartir = typeof navigator.share === 'function'
  const botonCompartir = puedeCompartir
    ? h(
        'button',
        {
          type: 'button',
          class: accion === 'compartir' ? 'boton primario' : 'boton',
          onclick: async () => {
            try {
              await navigator.share({ text: textos[formato] })
              cerrar()
            } catch (err) {
              // Cancelar el menú de compartir no es un error.
              if (err instanceof DOMException && err.name === 'AbortError') return
              mensaje.textContent = 'No se pudo compartir. Prueba con «Copiar».'
            }
          },
        },
        'Compartir',
      )
    : null
  const principal = accion === 'compartir' && botonCompartir ? botonCompartir : botonCopiar

  dialogo.append(
    titulo,
    elegirFormato.envoltorio,
    vistaPrevia,
    h('p', { class: 'ayuda' }, '«Mi nota» nunca se copia con la cita.'),
    // Abajo y siempre a la vista, también lo que se avise: en un teléfono bajo, lo que se desplaza es lo de encima.
    h(
      'div',
      { class: 'acciones pie-dialogo' },
      zonaAvisosDialogo(),
      mensaje,
      principal,
      principal === botonCopiar ? botonCompartir : botonCopiar,
      h('button', { type: 'button', class: 'boton', onclick: cerrar }, 'Cerrar'),
    ),
  )
  dialogo.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    cerrar()
  })
  abrirPorElPrincipio(dialogo, titulo, principal)
}
