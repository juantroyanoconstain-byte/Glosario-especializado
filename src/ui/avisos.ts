import { h, type Hijo } from './h'

let region: HTMLElement | null = null

/** Zona de mensajes breves («Definición guardada»…), anunciada a los lectores de pantalla. */
export function montarAvisos(contenedor: HTMLElement): void {
  region = h('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' })
  contenedor.appendChild(region)
}

export type TipoAviso = 'info' | 'exito' | 'error'

export function avisar(texto: string, tipo: TipoAviso = 'info', duracion = tipo === 'error' ? 12000 : 6000): void {
  if (!region) {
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
  region.appendChild(aviso)
  // Como máximo dos avisos a la vista: el más antiguo se va.
  while (region.children.length > 2) region.firstElementChild?.remove()
  window.setTimeout(cerrar, duracion)
  // Si arriba hay un aviso de que no se puede guardar (hay que recargar), el error viene casi seguro de ahí: se
  // lleva allí el foco, y con él la pantalla, porque ese aviso dice qué hacer y tiene sus botones. Los errores
  // solo salen tras algo que hace la persona, así que el foco no salta mientras escribe.
  if (tipo === 'error') document.querySelector<HTMLElement>('.aviso-incidencia')?.focus()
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
    dialogo.append(
      h('h2', { id: idTitulo }, op.titulo),
      op.texto ? h('div', { class: 'dialogo-texto' }, op.texto) : '',
      h(
        'div',
        { class: 'acciones' },
        h('button', { type: 'button', class: op.peligro ? 'boton peligro' : 'boton primario', onclick: () => terminar(true) }, op.aceptar),
        h('button', { type: 'button', class: 'boton', onclick: () => terminar(false) }, op.cancelar ?? 'Cancelar'),
      ),
    )
    dialogo.addEventListener('cancel', (ev) => {
      ev.preventDefault()
      terminar(false)
    })
    document.body.appendChild(dialogo)
    dialogo.showModal()
    // El foco empieza en «Cancelar» cuando la acción es peligrosa.
    const botones = dialogo.querySelectorAll('button')
    const foco = op.peligro ? botones[1] : botones[0]
    foco?.focus()
  })
}
