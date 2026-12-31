/**
 * De un formulario a lo guardado.
 *
 * Un formulario trabaja sobre un clon de lo que se ve, y lo cambia como si fuera lo guardado. Aquí se compara el clon con lo
 * que se veía, y de ahí sale la escritura: los campos que el dueño ha cambiado, las fichas nuevas y los términos que ha
 * puesto, quitado o marcado. Lo demás no se toca, y en particular lo que la vista enseña arreglado: una referencia que se
 * veía vacía porque su ficha no está se queda guardada como estaba, por si esa ficha llega algún día.
 *
 * Por este camino no se borra ni se restaura nada: eso son gestos (gestos.ts). Si aparece en el clon, es un fallo del programa.
 * Y al marcar una preferida, a la que lo era no hay que quitarle la marca en el clon: lo hace `ensayar`, sin tocar nada más de ella.
 */
import { TABLAS, type Id, type Tabla } from '../../dominio/tipos'
import { ErrorOperacion } from '../error-operacion'
import { claveDeFicha, estadoGuardado, existenciaDe, idEnlace, iguales, partirEnlace, vaciadaConOtra } from './crudo'
import { camposDistintos, estaALaVista } from './efecto'
import { escrituraVacia, type Contenido, type Escritura } from './escritura'
import { dejarViva, exigirElegido, exigirSuya, SIN_TERMINO } from './gestos'
import type { Calculo, Crudo, Definicion, Estado, Modificable, Registro } from './tipos'

/** Lo que se ve, con sus propias tablas: para que lo cambie un formulario. */
export function clonarVisto(visto: Estado): Modificable<Estado> {
  return {
    ...visto,
    terminos: new Map(visto.terminos),
    autores: new Map(visto.autores),
    obras: new Map(visto.obras),
    ediciones: new Map(visto.ediciones),
    definiciones: new Map(visto.definiciones),
    enlaces: new Map(visto.enlaces),
    versiculos: new Map(visto.versiculos),
    familias: new Map(visto.familias),
    expresiones: new Map(visto.expresiones),
    capitulos: new Map(visto.capitulos),
    marcas: new Map(visto.marcas),
  }
}

/**
 * El identificador de una ficha nueva, mirando lo guardado. Vale el propuesto (el del borrador de un formulario) si no lo ha usado
 * nadie. Y también si ya hay una ficha viva con él: son al azar, así que es ese mismo formulario, que ya se guardó sin enterarse
 * (o se ha pulsado «Guardar» otra vez), y se guarda sobre ella en vez de crear otra igual. Si está en la papelera, tapada o
 * vaciada, quien escribe quizá no la ve, y desde un formulario no se resucita: se crea con uno nuevo.
 */
export function idParaCrear(crudo: Crudo, propuesto: Id | null, nuevoId: () => Id): Id {
  if (propuesto === null) return nuevoId()
  return !estaUsado(crudo, propuesto) || hayUnaViva(crudo, propuesto) ? propuesto : nuevoId()
}
const estaUsado = (crudo: Crudo, id: Id): boolean => crudo.marcas.has(id) || TABLAS.some((t) => crudo[t].has(id))

/** La que se vació con su término o su documento tampoco está viva, aunque la marca no sea suya: no se ve, como las tapadas. */
const hayUnaViva = (crudo: Crudo, id: Id): boolean => TABLAS.some((t) => estadoGuardado(crudo, t, id) === 'viva') && !vaciadaConOtra(crudo, id)

export function escrituraDeFormulario(crudo: Crudo, c: Calculo, clon: Estado): Escritura {
  const e = escrituraVacia()
  for (const t of ['versiculos', 'familias', 'expresiones', 'capitulos', 'marcas'] as const) {
    if (!mismasFilas(c.visto[t], clon[t])) noEsDeUnFormulario(`cambia ${t}`)
  }
  for (const tabla of TABLAS) verFichas(e, crudo, c, clon, tabla)
  verEnlaces(e, crudo, c, clon)
  return e
}

function noEsDeUnFormulario(que: string): never {
  throw new Error(`Esto no lo hace un formulario: ${que}.`)
}

const mismasFilas = (a: ReadonlyMap<string, unknown>, b: ReadonlyMap<string, unknown>): boolean =>
  a.size === b.size && [...a].every(([id, fila]) => b.get(id) === fila)

function verFichas(e: Escritura, crudo: Crudo, c: Calculo, clon: Estado, tabla: Tabla): void {
  const deAntes: ReadonlyMap<Id, Registro> = c.visto[tabla]
  const deAhora: ReadonlyMap<Id, Registro> = clon[tabla]
  for (const id of deAntes.keys()) if (!deAhora.has(id)) noEsDeUnFormulario(`borra ${tabla}:${id}`)
  for (const [id, ficha] of deAhora) {
    const antes = deAntes.get(id)
    if (ficha === antes) continue
    const clave = claveDeFicha(tabla, id)
    if (!antes) {
      if (ficha.id !== id || ficha.borradoEn !== null || estaUsado(crudo, id)) noEsDeUnFormulario(`crea ${clave}`)
      e.contenido.set(clave, contenidoNuevo(ficha))
      e.existencia.set(clave, { borrada: false })
      continue
    }
    if (!iguales(existenciaDe(antes), existenciaDe(ficha))) noEsDeUnFormulario(`borra o restaura ${clave}`)
    const cambian = camposDistintos(antes, ficha)
    if (cambian.length === 0) continue
    exigirSuya(c, tabla, id)
    // Si cambia el documento, la edición se guarda como quedó, aunque se viera vacía: la de antes era del otro documento.
    if (tabla === 'definiciones' && cambian.includes('obraId') && !cambian.includes('edicionId')) cambian.push('edicionId')
    e.contenido.set(clave, soloCampos(ficha, cambian))
    dejarViva(e, crudo, c, tabla, id)
  }
}

/** Sin lo que pone `aplicar`: el identificador, las fechas y la existencia. */
const contenidoNuevo = (ficha: Registro): Contenido => {
  const { id: _, creadoEn: _c, actualizadoEn: _a, existeEn: _e, borradoEn: _b, ...campos } = ficha
  return campos
}

const soloCampos = (ficha: Registro, campos: readonly string[]): Contenido =>
  Object.fromEntries(Object.entries(ficha).filter(([k]) => campos.includes(k)))

function verEnlaces(e: Escritura, crudo: Crudo, c: Calculo, clon: Estado): void {
  const tocadas = new Set<Id>()
  for (const id of new Set([...c.visto.enlaces.keys(), ...clon.enlaces.keys()])) {
    const antes = c.visto.enlaces.get(id)
    const ahora = clon.enlaces.get(id)
    if (ahora === antes) continue
    const { definicionId, terminoId } = partirEnlace(id)
    const estaba = antes?.borradoEn === null
    const esta = ahora?.borradoEn === null
    // Uno puesto en un término que no se ve no sale en el formulario: si falta en el clon, el dueño no lo ha quitado.
    if (estaba && !esta && estaALaVista(c, 'terminos', terminoId)) e.enlaces.set(id, { existe: { borrado: true, nombre: antes.nombre } })
    else if (ahora && esta && !estaba) {
      if (id !== idEnlace(ahora.definicionId, ahora.terminoId)) noEsDeUnFormulario(`crea un enlace que no es el que dice: ${id}`)
      const existe = { borrado: false, nombre: exigirElegido(clon.terminos.get(terminoId)).nombre }
      e.enlaces.set(id, ahora.preferida ? { existe, preferida: true } : { existe })
    } else if (ahora && antes && esta && estaba && ahora.preferida !== antes.preferida) {
      // La marca se escribe con el enlace puesto. En un término que ya no se ve, porque se vació, sería ponerlo otra vez en él, y volvería a verse.
      if (!clon.terminos.has(terminoId)) exigirElegido(undefined)
      e.enlaces.set(id, { existe: { borrado: false, nombre: antes.nombre }, preferida: ahora.preferida })
    } else continue
    tocadas.add(definicionId)
  }
  for (const [id, d] of clon.definiciones) {
    if (!tocadas.has(id) && c.visto.definiciones.has(id)) continue
    if (c.visto.definiciones.has(id)) exigirSuya(c, 'definiciones', id)
    if (!tieneTermino(clon, d)) throw new ErrorOperacion(SIN_TERMINO)
    dejarViva(e, crudo, c, 'definiciones', id)
  }
}

const tieneTermino = (clon: Estado, d: Definicion): boolean =>
  [...clon.enlaces.values()].some((l) => l.definicionId === d.id && l.borradoEn === null && clon.terminos.get(l.terminoId)?.borradoEn === null)
