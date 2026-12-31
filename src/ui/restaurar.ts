/** Sacar algo de la papelera: desde ella o con el «Deshacer» del mensaje que sale al mandarlo. */
import { avisosNuevos } from '../datos/importacion'
import { nombreDe, QUE } from '../datos/nucleo/avisos'
import { estaALaVista } from '../datos/nucleo/efecto'
import { restaurar as sacarDeLaPapelera } from '../datos/nucleo/gestos'
import type { Calculo } from '../datos/nucleo/tipos'
import type { Plan, Repositorio } from '../datos/repositorio'
import type { Id, Tabla } from '../dominio/tipos'
import { anunciarYHacer } from './anunciar'
import { avisar, confirmar, type AccionAviso } from './avisos'
import { parrafos } from './componentes/parrafos'
import { alQuitar } from './foco'
import { mensajeDe } from './texto'
import { loQueRecupera, loQueVuelve } from './textos-papelera'

/** Lo devuelve a los datos. Si con ello vuelve algo más (las definiciones de su término…), antes lo pregunta, por su nombre. */
export const restaurar = (repo: Repositorio, tabla: Tabla, id: Id): Promise<void> => devolver(repo, tabla, id, () => true)

/**
 * El botón del mensaje «Ya está en la papelera.». Deshacer no pregunta: vuelve lo que se acaba de ir, y nada más. `antes`: lo que se veía
 * al mandarlo (`hecho.antes.calculo`). Con varios aparatos, un término puede traer además definiciones que entonces no se veían, porque
 * se habían vaciado con él: eso sí se pregunta.
 */
export const deshacerBorrado = (repo: Repositorio, tabla: Tabla, id: Id, antes?: Calculo): AccionAviso => ({
  texto: 'Deshacer',
  alPulsar: () =>
    void devolver(repo, tabla, id, ({ despues, efecto }) => {
      const vuelven = efecto.fichas.filter((f) => f.id !== id && estaALaVista(despues.calculo, f.tabla, f.id))
      return antes !== undefined && vuelven.some((f) => !estaALaVista(antes, f.tabla, f.id))
    }),
})

async function devolver(repo: Repositorio, tabla: Tabla, id: Id, seDiceAntes: (plan: Plan) => boolean): Promise<void> {
  const preguntar = (plan: Plan, haCambiado: boolean): boolean | Promise<boolean> => {
    const vuelve = loQueVuelve(plan, id)
    if (vuelve.length === 0 || !seDiceAntes(plan)) return true
    return confirmar({
      titulo: `¿Restaurar ${QUE[tabla].que.toLowerCase()} «${nombreDe(plan.despues.calculo.visto, tabla, id)}»?`,
      texto: parrafos(vuelve, haCambiado),
      aceptar: 'Restaurar',
    })
  }
  try {
    const hecho = await alQuitar(id, () => anunciarYHacer(repo, sacarDeLaPapelera(tabla, id), preguntar))
    if (!hecho) return
    avisar(['Restaurado.', ...loQueRecupera(hecho, id), ...avisosNuevos(hecho.antes.calculo, hecho.despues.calculo)].join(' '), 'exito')
  } catch (err) {
    avisar(mensajeDe(err), 'error')
  }
}
