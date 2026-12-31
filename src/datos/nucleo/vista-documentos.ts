/**
 * El apartado d) de la vista (vista.ts): documentos, ediciones y autores.
 *
 * Lo que necesita una definición que se ve, una edición que se ve o un documento que se ve, se ve también, esté en la
 * papelera o vaciado. Aquí no se pide prueba, como en los términos: una definición no se puede enseñar sin su documento.
 * Si no hay de dónde sacarlo, la referencia se ve vacía y lo guardado no se toca.
 */
import type { Id, Tabla } from '../../dominio/tipos'
import { borradaDesde, claveDeFicha, estadoGuardado } from './crudo'
import type { Edicion, ReferenciasGuardadas, Registro } from './tipos'
import { ensenarPorNecesidad, seVacioCon, sinBorrar, type EnCurso } from './vista-comun'

/** El orden importa: lo que decide cada paso depende de los documentos que ya se ven por los de antes. */
export function verDocumentos(v: EnCurso): void {
  const usadas = verLoQuePidenLasDefiniciones(v)
  verLoQuePidenLasEdiciones(v)
  guardarLasEdicionesConSuDocumento(v, usadas)
  verLosAutores(v)
}

const estaViva = (v: EnCurso, tabla: Tabla, id: Id): boolean => estadoGuardado(v.crudo, tabla, id) === 'viva'

/** Hace que se vea una ficha que necesita otra (`quien`, de la tabla `clase`). Falso si no hay ninguna que enseñar. */
function seEnsena(v: EnCurso, nombre: 'obras' | 'ediciones' | 'autores', id: Id, clase: 'definiciones' | 'ediciones' | 'obras', quien: Id): boolean {
  if (estaViva(v, nombre, id)) return true // como casi siempre
  const guardada: Registro | undefined = v.crudo[nombre].get(id)
  if (!guardada) return false
  const yaSeVe = v.porNecesidad.get(claveDeFicha(nombre, id))
  if (!yaSeVe) ensenarPorNecesidad(v, nombre, sinBorrar(guardada), { [clase]: [quien] })
  else if (yaSeVe.por[clase].at(-1) !== quien) yaSeVe.por[clase].push(quien) // un autor puede ser también quien promulgó
  return true
}

/** La referencia, como se ve: vacía si no hay qué enseñar. */
const salvo = (vacia: Id | undefined, referencia: Id | null): Id | null => (vacia === undefined ? referencia : null)

/** Devuelve las ediciones que se ven con una definición: son las únicas que su documento, si no está vivo, trae consigo. */
function verLoQuePidenLasDefiniciones(v: EnCurso): Set<Id> {
  const usadas = new Set<Id>()
  for (const d of v.definiciones.filas.values()) {
    if (d.borradoEn !== null) continue
    const vacias: ReferenciasGuardadas = {}
    if (d.obraId !== null && !seEnsena(v, 'obras', d.obraId, 'definiciones', d.id)) {
      vacias.obraId = d.obraId
      if (d.edicionId !== null) vacias.edicionId = d.edicionId
    } else if (d.edicionId !== null) {
      const esDeSuDocumento = v.crudo.ediciones.get(d.edicionId)?.obraId === d.obraId
      if (esDeSuDocumento && seEnsena(v, 'ediciones', d.edicionId, 'definiciones', d.id)) usadas.add(d.edicionId)
      else vacias.edicionId = d.edicionId
    }
    if (vacias.obraId === undefined && vacias.edicionId === undefined) continue
    v.derivado.referenciasVacias.set(claveDeFicha('definiciones', d.id), vacias)
    v.definiciones.poner({ ...d, obraId: salvo(vacias.obraId, d.obraId), edicionId: salvo(vacias.edicionId, d.edicionId) })
  }
  return usadas
}

/** La prueba de una edición: se creó o se restauró después de borrar su documento, del que queda la ficha. */
const tienePrueba = (v: EnCurso, e: Edicion): boolean => v.crudo.obras.has(e.obraId) && e.existeEn > borradaDesde(v.crudo, 'obras', e.obraId)

/** Una edición con prueba también hace necesario a su documento. */
function verLoQuePidenLasEdiciones(v: EnCurso): void {
  for (const e of edicionesVivas(v)) if (!estaViva(v, 'obras', e.obraId) && tienePrueba(v, e)) seEnsena(v, 'obras', e.obraId, 'ediciones', e.id)
}

/**
 * Las demás ediciones de un documento que no está vivo siguen donde él, igual que una definición con su término, y vuelven al
 * restaurarlo. También si él se ve «en uso»: si no, una edición vaciada volvería en cuanto otra cosa usara su documento.
 */
function guardarLasEdicionesConSuDocumento(v: EnCurso, usadas: ReadonlySet<Id>): void {
  for (const e of edicionesVivas(v)) {
    if (estaViva(v, 'obras', e.obraId) || usadas.has(e.id) || tienePrueba(v, e)) continue
    const documento = estadoGuardado(v.crudo, 'obras', e.obraId) === 'papelera' ? v.crudo.obras.get(e.obraId) : undefined
    if (documento) {
      v.derivado.conSuDocumento.set(e.id, e.obraId)
      v.ediciones.poner({ ...e, borradoEn: documento.existeEn })
    } else if (seVacioCon(v, 'obras', e.obraId, e)) {
      v.derivado.vaciadasConSuDocumento.set(e.id, e.obraId)
      v.ediciones.quitar(e.id)
    } else {
      // Se vació en otro aparato, o no existe (una copia dañada).
      const desde = borradaDesde(v.crudo, 'obras', e.obraId)
      v.derivado.conDocumentoVaciado.set(e.id, e.obraId)
      v.ediciones.poner({ ...e, borradoEn: desde === -Infinity ? e.actualizadoEn : desde })
    }
  }
}

/** En lo guardado: una de la papelera que se ve por necesidad ya trae su documento. */
const edicionesVivas = (v: EnCurso): Edicion[] => [...v.crudo.ediciones.values()].filter((e) => estaViva(v, 'ediciones', e.id))

function verLosAutores(v: EnCurso): void {
  for (const o of v.obras.filas.values()) {
    if (o.borradoEn !== null) continue
    const vacias: ReferenciasGuardadas = {}
    for (const campo of ['autorId', 'promulgadoPorId'] as const) {
      const id = o[campo]
      if (id !== null && !seEnsena(v, 'autores', id, 'obras', o.id)) vacias[campo] = id
    }
    if (vacias.autorId === undefined && vacias.promulgadoPorId === undefined) continue
    v.derivado.referenciasVacias.set(claveDeFicha('obras', o.id), vacias)
    v.obras.poner({ ...o, autorId: salvo(vacias.autorId, o.autorId), promulgadoPorId: salvo(vacias.promulgadoPorId, o.promulgadoPorId) })
  }
}
