/**
 * Lo que una pantalla hace con los datos sin pasar por un formulario (papelera, restaurar, unir, vaciar…): se anuncia, se pregunta y se hace.
 *
 * Mientras el dueño lee la pregunta, otra pestaña puede guardar algo. Entonces `repo.hacer(plan)` no guarda nada, pero tampoco lanza un
 * error: devuelve el plan de ahora. Una pantalla que no lo mirara diría «hecho» sin haberlo hecho. Por eso ninguna llama a `hacer(plan)` por
 * su cuenta: usan esta función. Si no hay nada que preguntar nunca, basta con `repo.hacer(gesto)`.
 */
import type { Gesto } from '../datos/nucleo/escritura'
import type { Hecho, Plan, Repositorio } from '../datos/repositorio'

/** Para la segunda pregunta: por qué se pregunta otra vez. */
export const HA_CAMBIADO = 'Mientras leías esto, algo cambió en tus datos y no se ha hecho nada. Así quedaría ahora:'

/**
 * `preguntar`: enseña lo que haría ese plan (sale siempre de él, nunca de una cuenta aparte) y dice si se hace; true sin más, si con ese plan
 * no hay nada que preguntar. `haCambiado`: los datos no son los de la pregunta anterior; se dice con `HA_CAMBIADO`.
 *
 * Devuelve lo que se ha hecho, o null si el dueño dice que no. Si no se puede hacer, también si ha dejado de poderse mientras leía, lanza el
 * error que hay que enseñar.
 */
export async function anunciarYHacer(
  repo: Pick<Repositorio, 'preparar' | 'hacer'>,
  gesto: Gesto,
  preguntar: (plan: Plan, haCambiado: boolean) => boolean | Promise<boolean>,
): Promise<Hecho | null> {
  let plan = repo.preparar(gesto)
  let haCambiado = false
  while (await preguntar(plan, haCambiado)) {
    const r = await repo.hacer(plan)
    if (r.hecho) return r
    plan = r.plan
    haCambiado = true
  }
  return null
}
