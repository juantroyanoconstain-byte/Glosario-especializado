import { h, type Hijo } from './h'

let region: HTMLElement | null = null

/** Zona de mensajes breves («Definición guardada»…), anunciada a los lectores de pantalla. */
export function montarAvisos(contenedor: HTMLElement): void {
  region = h('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' })
  contenedor.appendChild(region)
}

/**
 * Zona de mensajes breves de un diálogo. Mientras hay un diálogo abierto, lo que queda fuera no responde, apenas
 * se ve y no se lee: los mensajes van dentro de él. Se pone (vacía) al abrirlo, para que se anuncie lo que llegue.
 */
export function zonaAvisosDialogo(): HTMLElement {
  return h('div', { class: 'avisos-dialogo', role: 'status', 'aria-live': 'polite' })
}

/** Dónde va un mensaje: dentro del diálogo abierto (el de encima), si lo hay; si no, en la zona de la página. */
function zonaDeAvisos(): HTMLElement | null {
  if (typeof document === 'undefined') return region
  const abiertos = document.querySelectorAll<HTMLDialogElement>('dialog[open]')
  const dialogo = abiertos[abiertos.length - 1]
  if (!dialogo) return region
  let zona = dialogo.querySelector<HTMLElement>('.avisos-dialogo')
  if (!zona) {
    zona = zonaAvisosDialogo()
    dialogo.appendChild(zona)
  }
  return zona
}

export type TipoAviso = 'info' | 'exito' | 'error'

export function avisar(texto: string, tipo: TipoAviso = 'info', duracion = tipo === 'error' ? 12000 : 6000): void {
  const zona = zonaDeAvisos()
  if (!zona) {
    console.log(texto)
    return
  }
  const cerrar = () => aviso.remove()
  const aviso = h(
    'div',
    { class: `aviso aviso-${tipo}` },
    h('p', null, texto),
    h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Cerrar aviso', onclick: cerrar }, '×'),
  )
  zona.appendChild(aviso)
  // Como máximo dos avisos a la vista: el más antiguo se va.
  while (zona.children.length > 2) zona.firstElementChild?.remove()
  window.setTimeout(cerrar, duracion)
  // Si arriba hay un aviso de que no se puede guardar (hay que recargar), el error viene casi seguro de ahí: se
  // lleva allí el foco, y con él la pantalla, porque ese aviso dice qué hacer y tiene sus botones. Los errores
  // solo salen tras algo que hace la persona, así que el foco no salta mientras escribe. (Con un diálogo abierto,
  // el foco se queda en él.)
  if (tipo === 'error' && zona === region) document.querySelector<HTMLElement>('.aviso-incidencia')?.focus()
}

/** Cierra los avisos que haya a la vista (al abrir un formulario, para que no tapen sus botones). */
export function cerrarAvisos(): void {
  region?.replaceChildren()
}

export interface OpcionesConfirmar {
  titulo: string
  texto?: Hijo
  aceptar: string
  cancelar?: string
  peligro?: boolean
}

/** Pide confirmación con un cuadro de diálogo accesible. */
export function confirmar(op: OpcionesConfirmar): Promise<boolean> {
  return new Promise((resolver) => {
    const dialogo = document.createElement('dialog')
    if (typeof dialogo.showModal !== 'function') {
      resolver(window.confirm(`${op.titulo}\n\n${typeof op.texto === 'string' ? op.texto : ''}`))
      return
    }
    const idTitulo = `dlg-${Date.now()}`
    dialogo.className = 'dialogo'
    dialogo.setAttribute('aria-labelledby', idTitulo)
    const terminar = (valor: boolean) => {
      dialogo.close()
      dialogo.remove()
      resolver(valor)
    }
    const aceptar = h('button', { type: 'button', class: op.peligro ? 'boton peligro' : 'boton primario', onclick: () => terminar(true) }, op.aceptar)
    const cancelar = h('button', { type: 'button', class: 'boton', onclick: () => terminar(false) }, op.cancelar ?? 'Cancelar')
    dialogo.append(
      h('h2', { id: idTitulo }, op.titulo),
      op.texto ? h('div', { class: 'dialogo-texto' }, op.texto) : '',
      zonaAvisosDialogo(),
      h('div', { class: 'acciones' }, aceptar, cancelar),
    )
    dialogo.addEventListener('cancel', (ev) => {
      ev.preventDefault()
      terminar(false)
    })
    document.body.appendChild(dialogo)
    dialogo.showModal()
    // El foco empieza en «Cancelar» cuando la acción es peligrosa (aunque el texto lleve otros botones, como los de
    // hacer una copia).
    ;(op.peligro ? cancelar : aceptar).focus()
  })
}
