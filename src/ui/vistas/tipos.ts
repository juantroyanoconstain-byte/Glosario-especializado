import type { Repositorio } from '../../datos/repositorio'
import type { Id } from '../../dominio/tipos'
import type { Ruta } from '../rutas'

/** Lo que devuelve cada pantalla. */
export interface Vista {
  /** Título de la pestaña y de la pantalla. */
  titulo: string
  el: HTMLElement
  /** Un formulario no se vuelve a pintar solo cuando cambian los datos (para no perder lo escrito). */
  esFormulario?: boolean
  /**
   * True si hay algo escrito sin guardar. Mientras tanto la app no se recarga para actualizarse, y la pantalla no se
   * vuelve a pintar aunque cambien los datos (si un formulario no lo indica, se supone que sí lo hay).
   */
  tieneCambios?: () => boolean
  /** Si existe, se llama cuando cambian los datos en vez de volver a pintar la pantalla. */
  alCambiarDatos?: () => void
  /**
   * Cómo está la pantalla (lo que se busca en ella, sus filtros…), para pintarla igual al volver o cuando cambian los
   * datos: quien la crea otra vez lo recibe en `Contexto.guardado`. Se llama a menudo: que sea rápido. Lo que vaya con un
   * número, de 0 en adelante, se conserva además al recargar: cuántos hay pintados de una lista larga (`pintados`), por
   * dónde va… Lo demás, no: en el historial no se guarda nada del glosario. La altura de la página, el foco y lo
   * desplegado (<details>) no hace falta darlos: los guarda la navegación (ver navegacion.ts).
   */
  estado?: () => unknown
  /**
   * Al volver a ella, la navegación pone la página a la altura a la que estaba. Si con lo que ha cambiado entretanto esa
   * altura ya no dice nada (en el Glosario, la lista iba en su columna, y ahora va con la página), la pone la pantalla y
   * devuelve true. Puede llamarse varias veces, mientras la página termina de crecer.
   */
  colocar?: () => boolean
  /**
   * La dirección cambia estando esta pantalla abierta. Si puede enseñar lo nuevo sin rehacerse (p. ej., con la lista a un
   * lado y la ficha al otro), lo hace y devuelve true: entonces, la altura de la página y el foco son cosa suya (para
   * empezar como cualquier otra pantalla, `alPrincipio`, de navegacion.ts), salvo al volver (con `guardado`, lo que dio
   * `estado` allí), que los pone la navegación. Con false, se crea la pantalla que toque.
   *
   * `soloFiltro`: se ha elegido una etiqueta (`data-filtra`) y solo cambia cómo se ve lo que ya está. Ni la página ni el
   * foco se mueven.
   */
  cambiarRuta?: (ruta: Ruta, guardado?: unknown, soloFiltro?: boolean) => boolean
  /**
   * Lo que la dirección pide ver dentro de la pantalla (una definición de la ficha): se empieza por ahí, con el foco, y no
   * por el título. Null, si no pide nada en concreto. Tiene que poder recibir el foco (tabindex="-1").
   */
  llegada?: () => HTMLElement | null
  /**
   * Se acaba de guardar algo que sale en esta pantalla (una definición): lo señala, aunque para que se vea tenga que quitar
   * un filtro, y lo devuelve. Como en `llegada`, tiene que poder recibir el foco.
   */
  ensenar?: (id: Id) => HTMLElement | null
  destruir?: () => void
}

export interface Contexto {
  repo: Repositorio
  /**
   * Si se vuelve a una pantalla, lo que dio su `estado()` al salir; tras recargar, de eso, solo los números. Cada pantalla
   * comprueba lo que recibe.
   */
  guardado?: unknown
}
