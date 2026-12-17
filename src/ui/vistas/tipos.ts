import type { Repositorio } from '../../datos/repositorio'

/** Lo que devuelve cada pantalla. */
export interface Vista {
  /** Título de la pestaña y de la pantalla. */
  titulo: string
  el: HTMLElement
  /** Un formulario no se vuelve a pintar solo cuando cambian los datos (para no perder lo escrito). */
  esFormulario?: boolean
  /**
   * Solo en formularios: true si hay cambios sin guardar. Mientras tanto la app no se recarga
   * para actualizarse (si un formulario no lo indica, se supone que sí los hay).
   */
  tieneCambios?: () => boolean
  /** Si existe, se llama cuando cambian los datos en vez de volver a pintar la pantalla. */
  alCambiarDatos?: () => void
  destruir?: () => void
}

export interface Contexto {
  repo: Repositorio
}
