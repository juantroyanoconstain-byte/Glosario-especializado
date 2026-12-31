/**
 * En un formulario, cuando lo que se quiere guardar está en la papelera. Casi nunca lo mandó nadie allí: se fue con su término o con su
 * documento, que se borró en otra pestaña mientras se escribía aquí. Se dice con qué se fue y se ofrece traerlo de vuelta.
 */
import type { Id, Tabla } from '../../dominio/tipos'
import { nombreDe } from '../../datos/nucleo/avisos'
import { situacionDe } from '../../datos/nucleo/efecto'
import type { Calculo } from '../../datos/nucleo/tipos'
import type { Repositorio } from '../../datos/repositorio'
import { h } from '../h'
import { restaurar } from '../restaurar'
import { icono } from '../svg'
import { conQueSeFue, letrerosDe } from '../textos-papelera'

/** Cuándo se dice: al guardar, si lo escrito ya estaba guardado o si no se ha podido; o ya al abrir el formulario, si se recuperó. */
export type Momento = 'ya guardada' | 'sin guardar' | 'al abrir'

const ESTA: Record<Tabla, { esta: string; guardada: string; verla: string; restaurala: string }> = {
  terminos: { esta: 'Este término', guardada: 'guardado', verla: 'verlo', restaurala: 'Restáuralo' },
  autores: { esta: 'Este autor', guardada: 'guardado', verla: 'verlo', restaurala: 'Restáuralo' },
  obras: { esta: 'Este documento', guardada: 'guardado', verla: 'verlo', restaurala: 'Restáuralo' },
  ediciones: { esta: 'Esta edición', guardada: 'guardada', verla: 'verla', restaurala: 'Restáurala' },
  definiciones: { esta: 'Esta definición', guardada: 'guardada', verla: 'verla', restaurala: 'Restáurala' },
}

/** Qué hay que restaurar para que vuelva: aquello con lo que se fue (cualquiera de ellos) o, si no se fue con nada, ello mismo. */
export function loQueLoTrae({ derivado }: Calculo, tabla: Tabla, id: Id): { tabla: Tabla; id: Id }[] {
  const terminos = tabla === 'definiciones' ? derivado.conSuTermino.get(id) : undefined
  if (terminos) return terminos.map((t) => ({ tabla: 'terminos', id: t }))
  const documento = tabla === 'ediciones' ? derivado.conSuDocumento.get(id) : undefined
  return [documento === undefined ? { tabla, id } : { tabla: 'obras', id: documento }]
}

export function queHaPasado(calculo: Calculo, tabla: Tabla, id: Id, momento: Momento): string {
  const { esta, guardada, verla, restaurala } = ESTA[tabla]
  const con = conQueSeFue(calculo, tabla, id)
  const loSuyo = con === '' ? restaurala : loQueLoTrae(calculo, tabla, id).length === 1 ? 'Restáuralo' : 'Restaura uno de ellos'
  // Si se quedó sin su palabra, que se vació, lo dice su letrero.
  const donde = letrerosDe(calculo, tabla, id).join(' ')
  const estaAlli = (quien: string) => donde || `${quien} en la papelera${con && `: se fue ${con}`}.`
  switch (momento) {
    case 'ya guardada':
      return `${esta} ya estaba ${guardada}, pero no se ve. ${estaAlli('Está')} ${loSuyo} para volver a ${verla}.`
    case 'sin guardar':
      return `No se ha guardado. ${estaAlli(`${esta} está`)} ${loSuyo} y vuelve a guardar: lo que has escrito sigue aquí.`
    case 'al abrir':
      return `${esta} ya se había guardado antes. ${estaAlli('Está')} ${loSuyo} antes de guardar lo que ves aquí.`
  }
}

/** El recado con sus botones. `alVolver`: ya no está en la papelera (el recado sobra). */
export function recadoEnLaPapelera(repo: Repositorio, tabla: Tabla, id: Id, momento: Momento, alVolver: () => void): HTMLElement {
  const { calculo } = repo.foto
  const traer = async (que: { tabla: Tabla; id: Id }) => {
    await restaurar(repo, que.tabla, que.id)
    if (situacionDe(repo.foto.calculo, tabla, id) !== 'papelera') alVolver()
  }
  return h(
    'div',
    // Al guardar sale arriba, y se está abajo: se anuncia y puede recibir el foco.
    { class: 'recado', ...(momento === 'al abrir' ? {} : { role: 'alert', tabindex: '-1' }) },
    icono('papelera'),
    h('p', null, queHaPasado(calculo, tabla, id, momento)),
    h(
      'div',
      { class: 'fila-botones' },
      loQueLoTrae(calculo, tabla, id).map((que) =>
        h(
          'button',
          { type: 'button', class: 'boton', onclick: () => void traer(que) },
          que.id === id ? 'Restaurar' : `Restaurar «${nombreDe(calculo.visto, que.tabla, que.id)}»`,
        ),
      ),
    ),
  )
}
