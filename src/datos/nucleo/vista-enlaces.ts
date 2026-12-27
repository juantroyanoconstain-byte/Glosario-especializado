/** Los apartados a) y e) de la vista (vista.ts): qué enlaces cuentan y una sola preferida. */
import { clave } from '../../dominio/normalizar'
import { idEnlace, idProvisional, porTexto } from './crudo'
import type { Enlace } from './tipos'
import { agrupar, elMayor, NOMBRE_RECUPERADO, seVe, type EnCurso } from './vista-comun'

/** Los que no vienen de la versión 1, por debajo de todos los que sí. */
const segunV1 = (l: Enlace): number => l.segunV1 ?? -1

/**
 * a) En la versión 1 una definición tenía un solo término. Si al juntar copias de esa versión tiene enlaces a dos, es que
 * allí se cambió de término: vale el último que dijo la versión 1, y los demás se ven quitados. Solo se toca un enlace
 * «intacto», que nadie ha vuelto a escribir desde la conversión (su fecha sigue siendo la de creación de la definición).
 *
 * Devuelve los que se ven quitados por esto.
 */
export function quitarLosDeAntes(v: EnCurso): Set<string> {
  const quitados = new Set<string>()
  for (const d of v.definiciones.filas.values()) {
    const suyos = v.enlaces.de(d.id)
    if (suyos.length < 2) continue
    const ultimo = elMayor(suyos, (l, m) => segunV1(l) - segunV1(m) || porTexto(l.terminoId, m.terminoId))
    for (const l of suyos) {
      const intacto = l.segunV1 !== undefined && l.actualizadoEn === d.creadoEn
      if (!intacto || l === ultimo || l.borradoEn !== null) continue
      v.enlaces.poner({ ...l, borradoEn: l.actualizadoEn })
      quitados.add(l.id)
    }
  }
  return quitados
}

/**
 * Una definición sin ningún enlace guardado, ni quitado (una copia dañada), no se puede quedar sin sitio: se le supone uno a
 * un término solo para ella. Se supone antes de mirar nada más, y así ese término es como cualquiera: el dueño puede
 * restaurarlo, mandarlo a la papelera o unirlo a otro, y pasa lo de siempre.
 */
export function suponerLosQueFaltan(v: EnCurso): void {
  for (const { id: definicionId } of v.definiciones.filas.values()) {
    if (v.enlaces.de(definicionId).length > 0) continue
    const terminoId = idProvisional(definicionId)
    v.enlaces.poner({
      id: idEnlace(definicionId, terminoId),
      definicionId,
      terminoId,
      nombre: NOMBRE_RECUPERADO,
      actualizadoEn: 0,
      borradoEn: null,
      preferida: false,
      preferidaEn: 0,
    })
  }
}

/**
 * e) Como mucho una preferida por término y acepción, entre las que se ven: la que se marcó más tarde. Pasa cuando cada
 * aparato marcó una. Las demás se ven sin marca, y siguen guardadas como estaban.
 */
export function dejarUnaPreferida(v: EnCurso): void {
  const preferidas: Enlace[] = []
  for (const l of v.enlaces.filas.values()) {
    if (l.preferida && l.borradoEn === null && seVe(v.definiciones, l.definicionId) && seVe(v.terminos, l.terminoId)) preferidas.push(l)
  }
  for (const delTermino of agrupar(preferidas, (l) => l.terminoId).values()) {
    // Casi siempre hay una sola: así no se pliegan miles de acepciones para nada.
    if (delTermino.length < 2) continue
    for (const grupo of agrupar(delTermino, (l) => clave(v.definiciones.filas.get(l.definicionId)?.acepcion ?? '')).values()) {
      const queda = elMayor(grupo, (l, m) => l.preferidaEn - m.preferidaEn || segunV1(l) - segunV1(m) || porTexto(l.definicionId, m.definicionId))
      for (const l of grupo) {
        if (queda === undefined || l === queda) continue
        v.enlaces.poner({ ...l, preferida: false })
        v.derivado.apagadas.set(l.id, queda.id)
      }
    }
  }
}
