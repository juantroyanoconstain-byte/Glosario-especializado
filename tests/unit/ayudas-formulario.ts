/** Ayudas para las pruebas que guardan con «Añadir definición» y «Editar definición», como los guarda la pantalla. */
import type { Repositorio } from '../../src/datos/repositorio'
import type { Definicion, Id } from '../../src/dominio/tipos'
import { terminosDeDefinicion } from '../../src/ui/consultas'
import { aplicarFormulario, conLoGuardado, type EstadoFormulario } from '../../src/ui/vistas/formulario'

/** Una definición guardada y los términos en los que está, de la A a la Z. `terminoId`: el primero, que casi siempre es el único. */
export interface Guardada extends Definicion {
  terminoId: Id
  terminos: string[]
}

export function comoQuedo(repo: Repositorio, id: Id): Guardada {
  const terminos = terminosDeDefinicion(id, repo)
  return { ...repo.estado.definiciones.get(id)!, terminoId: terminos[0]!.id, terminos: terminos.map((t) => t.nombre) }
}

/** «Añadir definición» (o, con `id`, «Editar definición» sin mirar lo que haya cambiado mientras tanto). */
export async function guardarFormulario(
  repo: Repositorio,
  s: EstadoFormulario,
  id: Id | null = null,
  modo: 'documentada' | 'borrador' = 'documentada',
): Promise<Guardada> {
  const { resultado } = await repo.modificar((e) => aplicarFormulario(e, s, id, modo))
  return comoQuedo(repo, resultado)
}

/** «Editar definición»: lo escrito, junto con lo que haya guardado ahora. */
export async function guardarEditando(
  repo: Repositorio,
  id: Id,
  base: EstadoFormulario,
  s: EstadoFormulario,
  modo: 'documentada' | 'borrador' = 'documentada',
): Promise<Guardada> {
  await repo.modificar((e) => aplicarFormulario(e, conLoGuardado(e, id, base, s), id, modo))
  return comoQuedo(repo, id)
}
