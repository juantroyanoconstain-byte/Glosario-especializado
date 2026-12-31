/**
 * Guardar un formulario, o marcar una preferida, no pregunta nada antes. Si con eso ha cambiado algo que el dueño no pidió, se dice después,
 * por su nombre, detrás de «Guardado». Con un solo aparato casi nunca pasa.
 */
import { comparar } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'
import { avisosNuevos } from '../datos/importacion'
import { nombreDe, QUE } from '../datos/nucleo/avisos'
import { claveDeFicha, marcaDe } from '../datos/nucleo/crudo'
import { NOMBRE_RECUPERADO } from '../datos/nucleo/vista-comun'
import type { Hecho } from '../datos/repositorio'
import { porNombre } from './por-nombre'

/** Lo que sí se pidió de las definiciones: esa, en esos términos. (De las demás fichas no hace falta decir cuál se guardaba.) */
export interface LoPedido {
  definicionId: Id
  /** El término en el que se guarda o se marca y, si se cambió por otro, también aquel del que se quita. */
  terminos: readonly (Id | undefined)[]
}

export function loNoPedido({ antes, despues, efecto }: Pick<Hecho, 'antes' | 'despues' | 'efecto'>, pedido?: LoPedido): string[] {
  const { visto } = despues.calculo
  const frases: string[] = []

  // Lo que estaba en la papelera y se veía solo porque esto lo usaba.
  const dejanDeVerse = efecto.fichas.filter((f) => f.antes === 'en uso' && f.despues !== 'en uso' && f.despues !== 'viva')
  for (const { tabla, id, nombre, despues: es } of porNombre(dejanDeVerse)) {
    // El término sin nombre se hizo para una definición que no tenía el suyo: al ponérselo, ya no pinta nada.
    if (antes.calculo.derivado.porNecesidad.get(claveDeFicha(tabla, id))?.desde === 'recreada' && nombre === NOMBRE_RECUPERADO) continue
    const donde = es === 'papelera' ? 'está en la papelera' : marcaDe(despues.crudo, tabla, id) ? 'se vació de la papelera' : 'no consta entre tus datos'
    frases.push(`${QUE[tabla].que} «${nombre}» ya no se ve: ${donde}, y solo se veía porque hacía falta.`)
  }

  const suyos = new Set(pedido?.terminos)
  const termino = (id: Id) => nombreDe(visto, 'terminos', id)
  for (const { terminoId, antes: era, despues: es } of [...efecto.preferidas].sort((a, b) => comparar(termino(a.terminoId), termino(b.terminoId)))) {
    // En el término en el que se guarda, quitar o poner la marca de esta es lo que se ha pedido, y desmarcar a la que la tenía va con ello.
    if (suyos.has(terminoId) && (era === pedido?.definicionId || es === pedido?.definicionId)) continue
    // Un término que ya no se ve no tiene ficha en la que mirarlo.
    if (visto.terminos.get(terminoId)?.borradoEn !== null) continue
    const cual = (id: Id) => (id === pedido?.definicionId ? 'esta definición' : `la definición «${nombreDe(visto, 'definiciones', id)}»`)
    const acepcion = visto.definiciones.get(es ?? era ?? '')?.acepcion
    const donde = `En «${termino(terminoId)}»${acepcion ? ` (acepción «${acepcion}»)` : ''}`
    if (es !== null) frases.push(`${donde}, la preferida es ahora ${cual(es)}.`)
    // Si lo que ha cambiado es su acepción, sigue siéndolo: en la otra.
    else if (era !== null && !efecto.preferidas.some((p) => p.terminoId === terminoId && p.despues === era)) frases.push(`${donde} ya no es la preferida ${cual(era)}.`)
  }

  return [...frases, ...avisosNuevos(antes.calculo, despues.calculo)]
}
