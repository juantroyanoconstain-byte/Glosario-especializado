/**
 * «Vaciar el glosario» (apartado 10 de DATOS-v2): deja este aparato sin nada del glosario, para empezar de cero. No es un borrado: no deja
 * ninguna marca y no viaja a los demás aparatos, y la copia de antes lo devuelve todo, con «Fusionar» y con «Reemplazar».
 *
 * Solo se puede con dos cosas en la mano, y las dos las da el repositorio, que no acepta otras:
 * - lo preparado (`repo.prepararVaciado()`): la instantánea de antes, ya guardada, y la copia que el dueño tiene que guardar;
 * - la prueba (`repo.comprobarCopia(texto)`) de que el archivo que ha guardado lleva exactamente lo que hay.
 * Las dos son de un momento: si después cambia algo, aquí o en otra pestaña, ya no valen, y `repo.vaciar` lo dice en vez de vaciar.
 *
 * Se conservan los ajustes, las listas de tipos, las instantáneas y lo que esté a medias en un formulario (formularios.ts), que la pantalla
 * puede ofrecer descartar.
 */
import type { CopiaBuena } from './copia-lista'
import { ErrorOperacion } from './error-operacion'
import { resumenDe, type ResumenInstantanea } from './instantaneas'
import { crearConsultas } from './nucleo/consultas'
import type { Calculo } from './nucleo/tipos'

/** No se exporta: así, fuera del repositorio nadie puede escribir uno de estos dos objetos. */
declare const DEL_REPOSITORIO: unique symbol

export interface VaciadoPreparado {
  readonly [DEL_REPOSITORIO]: 'preparado'
  /** Vale para vaciar mientras `copia.marca` sea el `ultimoCambio` del repositorio. */
  readonly copia: CopiaBuena
  readonly quita: LoQueSeQuita
}

export interface PruebaDeCopia {
  readonly [DEL_REPOSITORIO]: 'prueba'
}

/** Cuánto se ve ahora que dejará de verse. Si todo es 0, solo queda guardado lo que ya se vació de la papelera. */
export interface LoQueSeQuita extends ResumenInstantanea {
  /** Versículos apuntados en los términos. */
  versiculos: number
  /** Familias de palabras. */
  familias: number
  /** Expresiones que tienen puesta alguna de sus palabras. */
  expresiones: number
  /** Capítulos terminados. */
  capitulos: number
}

export function loQueSeQuita(calculo: Calculo): LoQueSeQuita {
  const { visto } = calculo
  const consultas = crearConsultas(calculo)
  const cuenta = { ...resumenDe(visto), versiculos: 0, familias: 0, expresiones: 0, capitulos: 0 }
  const enUnaFamiliaContada = new Set<string>()
  for (const id of visto.terminos.keys()) {
    cuenta.versiculos += consultas.versiculosDeTermino(id).length
    if (consultas.palabrasDe(id).length > 0) cuenta.expresiones++
    if (enUnaFamiliaContada.has(id)) continue
    const familia = consultas.familiaDe(id)
    if (familia.length > 0) cuenta.familias++
    for (const otro of familia) enUnaFamiliaContada.add(otro)
  }
  for (const { borradoEn } of visto.capitulos.values()) if (borradoEn === null) cuenta.capitulos++
  return cuenta
}

export const YA_ESTA_VACIO = 'El glosario de este aparato ya está vacío: no hay nada que quitar.'
export const SIN_COPIA_BUENA = 'No se puede vaciar el glosario sin una copia buena.'
export const SIN_LO_NECESARIO = 'Para vaciar el glosario hay que guardar antes una copia y comprobarla. No se ha vaciado nada.'

/** Algo cambió desde que se preparó, o desde que se comprobó la copia: la pantalla lo dice y vuelve al primer paso. */
export class ErrorVaciadoCaducado extends ErrorOperacion {
  constructor() {
    super('Mientras tanto cambió algo en tus datos (quizá en otra pestaña o ventana), y tu copia no lo lleva: no se ha vaciado nada. Empieza de nuevo.')
    this.name = 'ErrorVaciadoCaducado'
  }
}
