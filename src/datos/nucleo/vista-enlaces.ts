/** Los apartados a), e) y g) de la vista (vista.ts): qué enlaces cuentan, una sola preferida y cuáles no se entregan. */
import { clave } from '../../dominio/normalizar'
import { idEnlace, idProvisional, porTexto, segunV1, yaNoValeLaV1 } from './crudo'
import type { Enlace } from './tipos'
import { agrupar, elMayor, NOMBRE_RECUPERADO, seVe, type EnCurso } from './vista-comun'

/**
 * a) En la versión 1 una definición tenía un solo término. Si al juntar copias de esa versión tiene enlaces a dos, es que
 * allí se cambió de término: vale el último que dijo la versión 1, y los demás se ven quitados. Solo se toca un enlace
 * «intacto», que nadie ha vuelto a escribir desde la conversión (su fecha sigue siendo la de creación de la definición).
 *
 * Con la marca de preferida que venía de ella pasa lo mismo: donde la definición dejó de estar ya no es la preferida. Se ve sin marca
 * también si después se ha vuelto a poner allí: una copia antigua no trae una marca que en la versión 2 no ha puesto nadie.
 *
 * Devuelve los que se ven quitados por esto, como se verían si siguieran puestos.
 */
export function quitarLosDeAntes(v: EnCurso): Map<string, Enlace> {
  const quitados = new Map<string, Enlace>()
  const yaNoVale = yaNoValeLaV1(v.crudo.enlaces.values())
  for (const l of v.crudo.enlaces.values()) {
    const d = v.definiciones.filas.get(l.definicionId)
    if (!d || !yaNoVale(l)) continue
    const suyo = l.preferida && l.preferidaEn === 0 ? { ...l, preferida: false } : l
    const intacto = l.actualizadoEn === d.creadoEn
    if (intacto && l.borradoEn === null) {
      quitados.set(l.id, suyo)
      v.enlaces.poner({ ...suyo, borradoEn: l.actualizadoEn })
    } else if (suyo !== l) v.enlaces.poner(suyo)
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

/**
 * g) Los enlaces de una definición que no se ve (vaciada, sola o con su término, o que no consta) no se entregan: nadie los
 * enseña, y así quien los lee no tiene que mirar si su definición está. Se quitan al final: hasta aquí pasan de un término
 * unido al otro como los demás. Siguen guardados y, si ella vuelve a verse, vuelven con ella.
 */
export function quitarLosDeLasQueNoSeVen(v: EnCurso): void {
  const sobran: string[] = []
  for (const l of v.enlaces.filas.values()) if (!v.definiciones.filas.has(l.definicionId)) sobran.push(l.id)
  for (const id of sobran) v.enlaces.quitar(id)
}
