/**
 * El apartado c) de la vista (vista.ts): dónde se ve cada definición y qué términos hacen falta para enseñarla.
 *
 * Mandar un término a la papelera no escribe nada en sus definiciones: que se van con él se calcula aquí. Y si alguien
 * siguió trabajando con una de ellas después de borrarlo («hay prueba»), es el término el que se sigue viendo.
 */
import type { Id } from '../../dominio/tipos'
import { borradaDesde, claveDeApunte, idEnlace, idProvisional, marcaDe, porTexto } from './crudo'
import type { Apunte, ClaveDeApunte, Definicion, Enlace, TablaDeApuntes, Termino } from './tipos'
import { agrupar, elMayor, ensenarPorNecesidad, seVacioCon, seVe, sinBorrar, type EnCurso, type Peticiones, type TablaVista } from './vista-comun'

export const NOMBRE_RECUPERADO = 'Término sin nombre (recuperado)'

/** Por qué hay que enseñar un término que no está vivo en lo guardado. */
interface Pedido {
  enlaces: Enlace[]
  apuntes: ClaveDeApunte[]
}
type Pedidos = Map<Id, Pedido>

export function verTerminos(v: EnCurso): void {
  const pedidos: Pedidos = new Map()
  const sinEnlaces = verDefiniciones(v, pedidos)
  mirarApuntes(v, pedidos)
  for (const [id, { enlaces, apuntes }] of pedidos) {
    // El nombre que recuerda el enlace más reciente, por si no hay ficha.
    const ultimo = elMayor(enlaces, (l, m) => l.actualizadoEn - m.actualizadoEn || porTexto(l.definicionId, m.definicionId))
    ensenarTermino(v, id, ultimo?.nombre, { definiciones: enlaces.map((l) => l.definicionId), apuntes }, true)
  }
  for (const [id, circulo] of v.circulos) ensenarTermino(v, id, '', { circulo: [...circulo] }, false)
  ocultarLoDemas(v, pedidos)
  for (const d of sinEnlaces) ponerProvisional(v, d)
}

const pedir = (pedidos: Pedidos, termino: Id): Pedido => {
  const pedido = pedidos.get(termino) ?? { enlaces: [], apuntes: [] }
  pedidos.set(termino, pedido)
  return pedido
}

// ---------------------------------------------------------------------------
// Las definiciones
// ---------------------------------------------------------------------------

/** Decide dónde se ve cada definición viva en lo guardado. Devuelve las que no tienen ningún enlace, ni quitado. */
function verDefiniciones(v: EnCurso, pedidos: Pedidos): Definicion[] {
  const sinEnlaces: Definicion[] = []
  for (const d of v.definiciones.filas.values()) {
    if (d.borradoEn !== null) continue // la mandó el dueño a la papelera, y ahí se ve
    const puestos = enlacesPuestos(v, d)
    if (puestos.length === 0) {
      sinEnlaces.push(d)
      continue
    }
    // 1. Con algún término vivo, se ve en él y no saca a ningún otro de la papelera.
    if (puestos.some((l) => v.vivos.has(l.terminoId))) continue

    // 2. Con prueba, se ve viva y trae consigo a esos términos.
    const conPrueba = enlacesConPrueba(v, d, puestos)
    for (const l of conPrueba) pedir(pedidos, l.terminoId).enlaces.push(l)
    if (conPrueba.length > 0) continue

    // 3. Si no, se fue con su término (con todos los que estén en la papelera).
    const enPapelera = puestos.filter((l) => v.terminos.filas.has(l.terminoId))
    if (enPapelera.length > 0) {
      v.derivado.conSuTermino.set(d.id, terminosDe(enPapelera))
      v.definiciones.poner({ ...d, borradoEn: ultimoBorrado(v, enPapelera) })
    } else if (puestos.some((l) => seVacioCon(v, 'terminos', l.terminoId, d))) {
      // 4. Todos sus términos están vaciados, y el dueño la vio en la papelera con uno de ellos: la vació a sabiendas.
      v.derivado.vaciadasConSuTermino.set(d.id, terminosDe(puestos))
      v.definiciones.quitar(d.id)
    } else {
      // Nadie la ha vaciado: a la papelera, con su letrero, para que el dueño la vea antes de perderla.
      v.derivado.conTerminoVaciado.set(d.id, terminosDe(puestos))
      v.definiciones.poner({ ...d, borradoEn: ultimoBorrado(v, puestos) })
    }
  }
  return sinEnlaces
}

/**
 * Los enlaces puestos de una definición. Si se le quitaron todos (cada aparato, uno distinto), se le devuelve uno: mejor el
 * de un término vivo; si no, el que se quitó más tarde.
 */
function enlacesPuestos(v: EnCurso, d: Definicion): readonly Enlace[] {
  const puestos = v.enlaces.puestosDe(d.id)
  if (puestos.length > 0) return puestos
  const vivo = (l: Enlace) => Number(v.vivos.has(l.terminoId))
  const quitado = (l: Enlace) => l.borradoEn ?? 0
  const ultimo = elMayor(v.enlaces.de(d.id), (l, m) => vivo(l) - vivo(m) || quitado(l) - quitado(m) || porTexto(l.terminoId, m.terminoId))
  if (!ultimo) return []
  const devuelto: Enlace = { ...ultimo, borradoEn: null }
  v.enlaces.poner(devuelto)
  v.derivado.devueltos.add(devuelto.id)
  return [devuelto]
}

/**
 * Hay prueba de que el dueño quería seguir viendo la definición si la restauró, o le puso ese término, después de borrar
 * el ÚLTIMO de sus términos que no están vivos. Compararla con cada uno por separado sacaría de la papelera un término
 * por algo que se hizo antes de borrar otro.
 */
function enlacesConPrueba(v: EnCurso, d: Definicion, puestos: readonly Enlace[]): Enlace[] {
  const noVivos = puestos.filter((l) => !v.vivos.has(l.terminoId))
  const ultimo = ultimoBorrado(v, noVivos)
  return noVivos.filter((l) => Math.max(l.actualizadoEn, d.existeEn) > ultimo)
}

const ultimoBorrado = (v: EnCurso, enlaces: readonly Enlace[]): number =>
  enlaces.reduce((ultimo, l) => Math.max(ultimo, borradaDesde(v.crudo, 'terminos', l.terminoId)), -Infinity)

const terminosDe = (enlaces: readonly Enlace[]): Id[] => enlaces.map((l) => l.terminoId).sort()

// ---------------------------------------------------------------------------
// Los términos
// ---------------------------------------------------------------------------

/**
 * Un versículo puesto en un término después de borrarlo también lo hace necesario. Una expresión, solo si la otra palabra
 * está viva o le pasa lo mismo: si no, tampoco se vería. Los lazos de familia no cuentan.
 */
function mirarApuntes(v: EnCurso, pedidos: Pedidos): void {
  const cuenta = (a: Apunte, termino: Id) => v.vivos.has(termino) || esPosterior(v, a, termino)
  for (const a of v.versiculos.filas.values()) {
    if (a.borradoEn !== null || v.vivos.has(a.terminoId) || !esPosterior(v, a, a.terminoId)) continue
    pedir(pedidos, a.terminoId).apuntes.push(claveDeApunte('versiculos', a.id))
  }
  for (const a of v.expresiones.filas.values()) {
    if (a.borradoEn !== null || !cuenta(a, a.expresionId) || !cuenta(a, a.palabraId)) continue
    for (const t of [a.expresionId, a.palabraId]) if (!v.vivos.has(t)) pedir(pedidos, t).apuntes.push(claveDeApunte('expresiones', a.id))
  }
}

/** ¿Se puso después de borrar el término? */
const esPosterior = (v: EnCurso, a: Apunte, termino: Id): boolean => a.actualizadoEn > borradaDesde(v.crudo, 'terminos', termino)

/** Con su ficha, de la papelera o vaciada; si no hay, con una hecha con el nombre que se recuerde. */
function ensenarTermino(v: EnCurso, id: Id, nombre: string | undefined, por: Partial<Peticiones>, parcial: boolean): void {
  const guardada = v.crudo.terminos.get(id)
  const fecha = marcaDe(v.crudo, 'terminos', id)?.actualizadoEn ?? 0
  const ficha: Termino = guardada
    ? sinBorrar(guardada)
    : { id, creadoEn: fecha, actualizadoEn: fecha, existeEn: fecha, borradoEn: null, nombre: nombre || NOMBRE_RECUPERADO, variantes: [] }
  ensenarPorNecesidad(v, 'terminos', ficha, por, parcial)
}

/**
 * En un término que se ve por necesidad se ve solo lo que lo hace necesario: las definiciones con prueba, y los versículos
 * y expresiones posteriores a su borrado. Lo demás se fue con él y sigue con él: aquí se ve quitado, y vuelve al restaurarlo.
 */
function ocultarLoDemas(v: EnCurso, pedidos: Pedidos): void {
  if (pedidos.size === 0) return
  const ocultos: { termino: Id; apunte: ClaveDeApunte }[] = []
  const ocultar = <A extends Apunte>(nombre: TablaDeApuntes, tabla: TablaVista<A>, a: A, terminos: readonly Id[]) => {
    tabla.poner({ ...a, borradoEn: a.actualizadoEn })
    for (const termino of terminos) ocultos.push({ termino, apunte: claveDeApunte(nombre, a.id) })
  }
  /** ¿Se ve ese término en parte, y el apunte es de antes de borrarlo? */
  const esDeAntes = (a: Apunte, termino: Id) => pedidos.has(termino) && !esPosterior(v, a, termino)

  // Primero se decide y después se quita: que haya prueba en un enlace depende de los demás de su definición.
  const sobran = [...v.enlaces.filas.values()].filter((l) => {
    if (l.borradoEn !== null || !pedidos.has(l.terminoId)) return false
    const d = v.definiciones.filas.get(l.definicionId)
    return d?.borradoEn === null && !enlacesConPrueba(v, d, v.enlaces.puestosDe(d.id)).includes(l)
  })
  for (const l of sobran) ocultar('enlaces', v.enlaces, l, [l.terminoId])
  for (const a of v.versiculos.filas.values()) {
    if (a.borradoEn === null && esDeAntes(a, a.terminoId)) ocultar('versiculos', v.versiculos, a, [a.terminoId])
  }
  for (const a of v.expresiones.filas.values()) {
    if (a.borradoEn !== null) continue
    const terminos = [a.expresionId, a.palabraId].filter((t) => esDeAntes(a, t))
    if (terminos.length > 0) ocultar('expresiones', v.expresiones, a, terminos)
  }
  for (const [t, suyos] of agrupar(ocultos, (o) => o.termino)) v.derivado.ocultos.set(t, suyos.map((o) => o.apunte).sort())
}

/** 5. Una definición sin ningún enlace (una copia dañada) no se pierde: se enseña en un término sin nombre, solo para ella. */
function ponerProvisional(v: EnCurso, d: Definicion): void {
  const terminoId = idProvisional(d.id)
  const enlace: Enlace = {
    id: idEnlace(d.id, terminoId),
    definicionId: d.id,
    terminoId,
    nombre: NOMBRE_RECUPERADO,
    actualizadoEn: d.creadoEn,
    borradoEn: null,
    preferida: false,
    preferidaEn: 0,
  }
  v.enlaces.poner(enlace)
  const yaSeVe = v.porNecesidad.get(`terminos:${terminoId}`)
  if (yaSeVe) yaSeVe.por.definiciones.push(d.id)
  else if (!seVe(v.terminos, terminoId)) ensenarTermino(v, terminoId, NOMBRE_RECUPERADO, { definiciones: [d.id] }, false)
}
