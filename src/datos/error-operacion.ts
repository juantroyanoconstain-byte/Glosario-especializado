/** Los errores que la app espera: los que se enseñan al dueño tal cual. Cualquier otro es un fallo del programa. */
import type { Problema } from '../dominio/validacion'

/** Errores de los campos de un formulario: se muestran junto a cada campo. */
export class ErrorValidacion extends Error {
  readonly problemas: Problema[]
  constructor(problemas: Problema[]) {
    super(problemas.map((p) => p.mensaje).join(' '))
    this.name = 'ErrorValidacion'
    this.problemas = problemas
  }
}

/** Error con un mensaje pensado para mostrarlo tal cual. */
export class ErrorOperacion extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorOperacion'
  }
}
