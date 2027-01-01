/**
 * Lo que se mira al importar una copia o volver a una instantánea: si su hora es de fiar, qué listas de tipos quedan, y cuántas
 * cosas cambian. Los recuentos salen de comparar lo que se ve antes y después, no de lo que se escribe: son lo que nota el dueño.
 * El informe que las dice por su nombre es otra cosa (informe.ts).
 */
import { clave } from '../dominio/normalizar'
import { TABLAS, type Id, type Listas, type Tabla } from '../dominio/tipos'
import { diferencias, type TablaGuardada } from './cambios'
import type { Lectura } from './formato2'
import { claveDeAviso } from './nucleo/avisos'
import { claveDeFicha } from './nucleo/crudo'
import { efectoDe, type Situacion } from './nucleo/efecto'
import { MARGEN_DEL_RELOJ } from './nucleo/escritura'
import type { Foto } from './nucleo/informe-union'
import type { Calculo, ClaveDeFicha, Crudo } from './nucleo/tipos'

/** Una copia que se ha podido leer. */
export type CopiaLeida = Extract<Lectura, { ok: true }>

/**
 * ¿Dice la copia que se hizo, o trae cambios, bastante después de la hora que es aquí? Entonces uno de los aparatos tiene mal la
 * hora, y al juntarlos podría quedar algo que no es lo último que hizo el dueño: antes de fusionar se le pregunta (apartado 6 de
 * DATOS-v2). Devuelve de qué momento se habla, para decírselo; null si no hay nada que preguntar.
 */
export function copiaDelFuturo(copia: Pick<CopiaLeida, 'hechaEn' | 'fechaMasAlta'>, hora: number): { que: 'hecha' | 'cambios'; cuando: number } | null {
  const tope = hora + MARGEN_DEL_RELOJ
  if (copia.hechaEn !== null && copia.hechaEn > tope) return { que: 'hecha', cuando: copia.hechaEn }
  return copia.fechaMasAlta > tope ? { que: 'cambios', cuando: copia.fechaMasAlta } : null
}

/** Los tipos de las dos, sin repetir (sin mirar mayúsculas ni tildes). Si la copia no añade ninguno, las mismas de aquí. */
export function fusionarListas(aqui: Listas | null, llega: Listas | null): Listas | null {
  if (!aqui || !llega) return aqui ?? llega
  const juntar = (a: string[], b: string[]): string[] => {
    const estan = new Set(a.map(clave))
    const faltan = b.filter((x) => !estan.has(clave(x)) && estan.add(clave(x)))
    return faltan.length > 0 ? [...a, ...faltan] : a
  }
  const tiposAutor = juntar(aqui.tiposAutor, llega.tiposAutor)
  const tiposDocumento = juntar(aqui.tiposDocumento, llega.tiposDocumento)
  return tiposAutor === aqui.tiposAutor && tiposDocumento === aqui.tiposDocumento ? aqui : { tiposAutor, tiposDocumento }
}

// ---------------------------------------------------------------------------
// Cuánto cambia
// ---------------------------------------------------------------------------

interface Cuenta {
  /** Se ven, y este aparato no sabía nada de ellas. */
  anadidos: number
  /** Vuelven a verse: estaban en la papelera o vaciadas. */
  restaurados: number
  /** Se veían y ya no: están en la papelera o vaciadas, o no están. */
  borrados: number
  /** Se siguen viendo, pero distintas. */
  actualizados: number
}

export interface Balance extends Cuenta {
  /** Cambia algo suyo que no se nota: cosas de la papelera, una versión más reciente que dice lo mismo… */
  otros: number
  /** Las de la copia que no cambian nada: lo de aquí es igual o más reciente. */
  conservados: number
}

const seVe = (s: Situacion): boolean => s === 'viva' || s === 'en uso'

/**
 * Las fichas que se ven distintas, y cómo. Cada una cuenta una vez, le cambien las cosas que le cambien. También es verse distinta
 * tener otros términos, otra familia u otros versículos, o ser la preferida; pero si es porque la otra ficha aparece o se va, no:
 * eso ya se cuenta en ella.
 */
function lasQueCambian(antes: Calculo, despues: Calculo): Map<ClaveDeFicha, keyof Cuenta> {
  const efecto = efectoDe(antes, despues)
  const cambian = new Map<ClaveDeFicha, keyof Cuenta>()
  for (const { tabla, id, nueva, campos, ...se } of efecto.fichas) {
    const ficha = claveDeFicha(tabla, id)
    if (seVe(se.antes) !== seVe(se.despues)) cambian.set(ficha, seVe(se.antes) ? 'borrados' : nueva ? 'anadidos' : 'restaurados')
    else if (seVe(se.despues) && campos.length > 0) cambian.set(ficha, 'actualizados')
  }

  const sigue = (tabla: Tabla, id: Id): boolean => (cambian.get(claveDeFicha(tabla, id)) ?? 'actualizados') === 'actualizados'
  const distinta = (tabla: Tabla, id: Id | null) => {
    if (id !== null && sigue(tabla, id)) cambian.set(claveDeFicha(tabla, id), 'actualizados')
  }
  for (const l of efecto.enlaces) if (sigue('terminos', l.terminoId)) distinta('definiciones', l.definicionId)
  for (const p of efecto.preferidas) for (const id of [p.antes, p.despues]) distinta('definiciones', id)
  for (const v of efecto.versiculos) distinta('terminos', v.terminoId)
  for (const f of efecto.familias) {
    const entranOSalen = [...f.antes, ...f.despues].filter((id) => f.antes.includes(id) !== f.despues.includes(id))
    if (entranOSalen.some((id) => sigue('terminos', id))) distinta('terminos', f.terminoId)
  }
  for (const { expresionId, palabraId } of efecto.expresiones) {
    if (!sigue('terminos', expresionId) || !sigue('terminos', palabraId)) continue
    distinta('terminos', expresionId)
    distinta('terminos', palabraId)
  }
  return cambian
}

function contar(cambian: ReadonlyMap<ClaveDeFicha, keyof Cuenta>): Cuenta {
  const cuenta: Cuenta = { anadidos: 0, restaurados: 0, borrados: 0, actualizados: 0 }
  for (const que of cambian.values()) cuenta[que]++
  return cuenta
}

/** Al reemplazarlo todo, o al volver a una instantánea: da igual si lo que aparece se conocía ya, y no se queda nada de lo de aquí. */
export function balanceDeReemplazo(antes: Calculo, despues: Calculo): Balance {
  const { anadidos, restaurados, ...cuenta } = contar(lasQueCambian(antes, despues))
  return { ...cuenta, anadidos: anadidos + restaurados, restaurados: 0, otros: 0, conservados: 0 }
}

export function balanceDeFusion(antes: Foto, despues: Foto, copia: Crudo): Balance {
  const cambian = lasQueCambian(antes.calculo, despues.calculo)
  const tocadas = new Set<ClaveDeFicha>()
  for (const { tabla, poner, quitar } of diferencias(antes.crudo, despues.crudo)) {
    for (const id of [...poner.map((r) => r.id), ...quitar]) for (const ficha of fichasDe(tabla, id, despues.crudo)) tocadas.add(ficha)
  }
  const deLaCopia = new Set([
    ...TABLAS.flatMap((tabla) => [...copia[tabla].keys()].map((id) => claveDeFicha(tabla, id))),
    ...[...copia.marcas.values()].map((m) => claveDeFicha(m.tabla, m.id)),
  ])
  return {
    ...contar(cambian),
    otros: [...tocadas].filter((ficha) => !cambian.has(ficha)).length,
    conservados: [...deLaCopia].filter((ficha) => !cambian.has(ficha) && !tocadas.has(ficha)).length,
  }
}

/** De qué fichas es cada cosa guardada: el enlace, de su definición; los demás apuntes, de sus términos. Un capítulo, de ninguna. */
function fichasDe(tabla: TablaGuardada, id: string, crudo: Crudo): ClaveDeFicha[] {
  const [uno = '', otro = ''] = id.split('~')
  switch (tabla) {
    case 'enlaces':
      return [claveDeFicha('definiciones', uno)]
    case 'versiculos':
      return [claveDeFicha('terminos', uno)]
    case 'familias':
    case 'expresiones':
      return [claveDeFicha('terminos', uno), claveDeFicha('terminos', otro)]
    case 'capitulos':
      return []
    case 'marcas': {
      // Una que se quita: su ficha también ha cambiado, y se cuenta en ella.
      const marca = crudo.marcas.get(id)
      return marca ? [claveDeFicha(marca.tabla, id)] : []
    }
    default:
      return [claveDeFicha(tabla, id)]
  }
}

/** Lo que hay que decir de lo que se ve y que antes no había que decir. */
export function avisosNuevos(antes: Calculo, despues: Calculo): string[] {
  const estaban = new Set(antes.derivado.avisos.map(claveDeAviso))
  return despues.derivado.avisos.filter((a) => !estaban.has(claveDeAviso(a))).map((a) => a.frase)
}
