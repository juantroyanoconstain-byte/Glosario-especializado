/** Sacar algo de la papelera: desde ella o con el «Deshacer» del mensaje que sale al mandarlo. */
import type { Id, Tabla } from '../dominio/tipos'
import type { Repositorio } from '../datos/repositorio'
import { avisar, type AccionAviso } from './avisos'
import { alQuitar } from './foco'
import { mensajeDe } from './texto'

/** Lo devuelve a los datos con lo que se fue con él (las definiciones de su término…) y lo dice. */
export async function restaurar(repo: Repositorio, tabla: Tabla, id: Id): Promise<void> {
  try {
    const { avisos } = await alQuitar(id, () => repo.restaurar(tabla, id))
    avisar(['Restaurado.', ...avisos].join(' '), 'exito')
  } catch (err) {
    avisar(mensajeDe(err), 'error')
  }
}

/** El botón del mensaje «Ya está en la papelera.». */
export const deshacerBorrado = (repo: Repositorio, tabla: Tabla, id: Id): AccionAviso => ({
  texto: 'Deshacer',
  alPulsar: () => void restaurar(repo, tabla, id),
})
