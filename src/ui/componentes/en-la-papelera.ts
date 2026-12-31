/**
 * Lo que dicen las pantallas de lo que está en la papelera, cada vez con «Restaurar»:
 * - En una ficha, que se sigue viendo porque otra cosa lo usa, y por qué.
 * - En un formulario, que lo que se quiere guardar está allí. Casi nunca lo mandó nadie: se fue con su término o con su documento, que se
 *   borró en otra pestaña mientras se escribía aquí. Se dice con qué se fue.
 */
import type { Id, Tabla } from '../../dominio/tipos'
import { ErrorOperacion } from '../../datos/error-operacion'
import { ErrorCambioAjeno } from '../../datos/errores'
import { nombreDe } from '../../datos/nucleo/avisos'
import { claveDeFicha } from '../../datos/nucleo/crudo'
import { situacionDe } from '../../datos/nucleo/efecto'
import { EN_LA_PAPELERA } from '../../datos/nucleo/gestos'
import type { Calculo, ClaveDeFicha } from '../../datos/nucleo/tipos'
import type { Repositorio } from '../../datos/repositorio'
import { avisar, enfocarAviso } from '../avisos'
import { h, vaciarYPoner } from '../h'
import { restaurar } from '../restaurar'
import { icono } from '../svg'
import { conQueSeFue, enUso, letrerosDe } from '../textos-papelera'

/** Cuándo se dice: al guardar, si lo escrito ya estaba guardado o si no se ha podido; o ya al abrir el formulario, si se recuperó. */
export type Momento = 'ya guardada' | 'sin guardar' | 'al abrir'

export const ESTA: Record<Tabla, { esta: string; guardada: string; verla: string; restaurala: string }> = {
  terminos: { esta: 'Este término', guardada: 'guardado', verla: 'verlo', restaurala: 'Restáuralo' },
  autores: { esta: 'Este autor', guardada: 'guardado', verla: 'verlo', restaurala: 'Restáuralo' },
  obras: { esta: 'Este documento', guardada: 'guardado', verla: 'verlo', restaurala: 'Restáuralo' },
  ediciones: { esta: 'Esta edición', guardada: 'guardada', verla: 'verla', restaurala: 'Restáurala' },
  definiciones: { esta: 'Esta definición', guardada: 'guardada', verla: 'verla', restaurala: 'Restáurala' },
}

const porques = new WeakMap<Calculo, ReadonlyMap<ClaveDeFicha, string[]>>()

/** Por qué se sigue viendo lo que está en la papelera, o se vació de ella, pero en uso; nada, si no es de eso. */
export function porQueSeVe(calculo: Calculo, tabla: Tabla, id: Id): string {
  // Se pregunta en cada tarjeta, varias veces.
  let deCadaUno = porques.get(calculo)
  if (!deCadaUno) porques.set(calculo, (deCadaUno = new Map(enUso(calculo).map((x) => [claveDeFicha(x.tabla, x.id), x.porque]))))
  const porque = deCadaUno.get(claveDeFicha(tabla, id)) ?? []
  // Solo son varias en un término del que no queda ni el nombre: una por cada definición que se enseña en él.
  if (porque.length < 2) return porque[0] ?? ''
  return `${porque.length} definiciones se han quedado sin su palabra: se enseñan en «${nombreDe(calculo.visto, tabla, id)}». Ponles la que les corresponda.`
}

const botonRestaurar = (repo: Repositorio, tabla: Tabla, id: Id, texto = 'Restaurar', clase = 'boton') =>
  h('button', { type: 'button', class: clase, 'aria-label': `Restaurar «${nombreDe(repo.estado, tabla, id)}»`, onclick: () => void restaurar(repo, tabla, id) }, texto)

/** En la pantalla de algo que está en la papelera, pero en uso: por qué se ve, y «Restaurar». Nada, si no es de eso. */
export function letreroEnUso(repo: Repositorio, tabla: Tabla, id: Id, ...otrosBotones: HTMLElement[]): HTMLElement | null {
  const porque = porQueSeVe(repo.foto.calculo, tabla, id)
  if (!porque) return null
  return h('div', { class: 'recado en-uso' }, icono('papelera'), h('p', null, porque), h('div', { class: 'fila-botones' }, botonRestaurar(repo, tabla, id), otrosBotones))
}

/** Lo mismo, en corto: debajo de un dato (el documento de una definición…). */
export function lineaEnUso(repo: Repositorio, tabla: Tabla, id: Id | null | undefined): HTMLElement | null {
  const porque = id ? porQueSeVe(repo.foto.calculo, tabla, id) : ''
  if (!id || !porque) return null
  return h('span', { class: 'nota-linea en-uso' }, icono('papelera', true), h('span', null, porque, ' ', botonRestaurar(repo, tabla, id, 'Restaurar', 'boton-enlace')))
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
  // Se sigue viendo, porque algo lo usa: que está en la papelera no se nota, y por qué se ve lo dice su aviso.
  const porque = porQueSeVe(calculo, tabla, id)
  if (porque) return `No se ha guardado. ${porque} Lo que has escrito sigue aquí: después, vuelve a guardar.`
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

/** El recado con sus botones. `alVolver`: ya se puede cambiar (el recado sobra). */
function recadoEnLaPapelera(repo: Repositorio, tabla: Tabla, id: Id, momento: Momento, alVolver: () => void): HTMLElement {
  const { calculo } = repo.foto
  const traer = async (que: { tabla: Tabla; id: Id }) => {
    await restaurar(repo, que.tabla, que.id)
    if (situacionDe(repo.foto.calculo, tabla, id) === 'viva') alVolver()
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

/** El sitio de un formulario en el que se dice. */
export interface ZonaPapelera {
  el: HTMLElement
  decir: (id: Id, momento: Momento) => void
  quitar: () => void
}

/** `alVolver`: lo que se quería guardar ya no está en la papelera. */
export function zonaPapelera(repo: Repositorio, tabla: Tabla, alVolver: () => void): ZonaPapelera {
  const el = h('div', null)
  const quitar = () => vaciarYPoner(el)
  return {
    el,
    quitar,
    decir: (id, momento) => {
      // Si mientras se guardaba se fue a otra pantalla, ahí solo se ven los mensajes.
      if (momento !== 'al abrir' && !el.isConnected) {
        avisar(queHaPasado(repo.foto.calculo, tabla, id, momento), 'error')
        return
      }
      const recado = recadoEnLaPapelera(repo, tabla, id, momento, () => {
        quitar()
        alVolver()
      })
      vaciarYPoner(el, recado)
      if (momento !== 'al abrir') enfocarAviso(recado)
    },
  }
}

/** ¿No se ha guardado porque está en la papelera? Se fue mientras se escribía, o justo al guardar: el error solo no lo explica. */
export function seFueALaPapelera(err: unknown, { calculo }: Repositorio['foto'], tabla: Tabla, id: Id): boolean {
  if (!(err instanceof ErrorCambioAjeno) && !(err instanceof ErrorOperacion && err.message === EN_LA_PAPELERA)) return false
  const situacion = situacionDe(calculo, tabla, id)
  return situacion === 'papelera' || situacion === 'en uso'
}
