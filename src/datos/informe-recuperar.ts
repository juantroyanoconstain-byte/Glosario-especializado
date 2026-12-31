/** «Recuperar» desde una línea del informe: devolver lo que se fue, esté donde esté ahora, y decir antes qué va a pasar. */
import type { Id, Tabla } from '../dominio/tipos'
import { situacionDe } from './nucleo/efecto'
import type { Gesto } from './nucleo/escritura'
import { recuperar, restaurar } from './nucleo/gestos'
import type { Foto } from './nucleo/informe-union'

/**
 * El gesto de esa línea. Los del núcleo son dos, y cada uno se niega a hacer lo del otro: «Recuperar», para lo que no se ve en ningún sitio, y
 * «Restaurar», para lo que está en la papelera o se ve solo porque algo lo usa. Desde que se escribió la línea ha podido pasar de lo uno a lo
 * otro (el dueño vacía la papelera): por eso se mira al hacerlo. Si ya está viva, el núcleo lo dice.
 */
export const devolver = (tabla: Tabla, id: Id): Gesto => (crudo, c, nuevoId) => {
  const gesto = ['papelera', 'en uso'].includes(situacionDe(c, tabla, id)) ? restaurar : recuperar
  return gesto(tabla, id)(crudo, c, nuevoId)
}

/** ¿Queda algo que devolver? De lo que no trae una copia que lo reemplaza todo, no; y una edición no se ve sin su documento. */
export function sePuedeDevolver({ crudo, calculo }: Foto, tabla: Tabla, id: Id): boolean {
  if (situacionDe(calculo, tabla, id) === 'viva') return false
  if (tabla === 'ediciones') return crudo.obras.has(crudo.ediciones.get(id)?.obraId ?? '')
  return crudo[tabla].has(id) || calculo.visto[tabla].has(id)
}
