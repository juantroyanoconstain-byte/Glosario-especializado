/**
 * Un trozo de pantalla que se puede colocar entero en cualquiera: trae su propio bloque, con su título. Al crearla, lo
 * que depende de los datos está aún sin pintar: la pantalla que la pone llama a `refrescar` nada más crearla y, después,
 * cada vez que cambian.
 */
export interface Seccion {
  el: HTMLElement
  /** Cambiaron los datos (aquí o en otra pestaña): se pone al día lo que se ve de ellos. */
  refrescar?(): void
  /** Se sale de la pantalla: ya no se pinta nada más ni se sigue escuchando. */
  destruir?(): void
}
