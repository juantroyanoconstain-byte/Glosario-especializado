import { TABLAS, type Id, type Marca, type Registro, type Tabla } from '../dominio/tipos'
import { clonarEstado, mapa, type Estado } from './estado'
import { repararIntegridad } from './integridad'
import type { Reloj } from './reloj'

export interface InformeFusion {
  /** Registros nuevos que llegan vivos. */
  anadidos: number
  /** Registros vivos que se sustituyen por una versión más reciente. */
  actualizados: number
  /** Registros vivos que pasan a la papelera o se borran definitivamente. */
  borrados: number
  /** Registros de la papelera (o borrados definitivamente) que vuelven a estar vivos. */
  restaurados: number
  /** Otros cambios invisibles: cosas de la papelera, marcas de borrado… */
  otros: number
  /** Versiones de la copia que no se usaron porque lo de este dispositivo es igual o más reciente. */
  conservados: number
  avisos: string[]
}

type Version =
  | { tipo: 'registro'; r: Registro; borrado: boolean; t: number; local: boolean }
  | { tipo: 'marca'; m: Marca; borrado: true; t: number; local: boolean }

/** Orden entre versiones del mismo identificador: gana la más reciente; en empate, la que borra; luego, la de este dispositivo. */
function gana(a: Version, b: Version): Version {
  if (a.t !== b.t) return a.t > b.t ? a : b
  if (a.borrado !== b.borrado) return a.borrado ? a : b
  if (a.tipo !== b.tipo) return a.tipo === 'marca' ? a : b
  if (a.local !== b.local) return a.local ? a : b
  return a
}

function versiones(r: Registro | undefined, m: Marca | undefined, local: boolean): Version[] {
  const v: Version[] = []
  if (r) v.push({ tipo: 'registro', r, borrado: r.borradoEn !== null, t: r.actualizadoEn, local })
  if (m) v.push({ tipo: 'marca', m, borrado: true, t: m.actualizadoEn, local })
  return v
}

/**
 * Fusiona una copia con los datos de este dispositivo. Por cada identificador gana el cambio más reciente,
 * sea una edición o un borrado (en empate, gana el borrado). Después repara las referencias rotas.
 * No modifica `local` ni `entrante`.
 */
export function fusionar(local: Estado, entrante: Estado, reloj: Reloj): { nuevo: Estado; informe: InformeFusion } {
  const nuevo = clonarEstado(local)
  const informe: InformeFusion = { anadidos: 0, actualizados: 0, borrados: 0, restaurados: 0, otros: 0, conservados: 0, avisos: [] }

  for (const tabla of TABLAS) {
    const ids = new Set<Id>([...local[tabla].keys(), ...entrante[tabla].keys()])
    for (const m of local.marcas.values()) if (m.tabla === tabla) ids.add(m.id)
    for (const m of entrante.marcas.values()) if (m.tabla === tabla) ids.add(m.id)

    for (const id of ids) {
      const L = local[tabla].get(id)
      const LMraw = local.marcas.get(id)
      const LM = LMraw && LMraw.tabla === tabla ? LMraw : undefined
      const E = entrante[tabla].get(id)
      const EMraw = entrante.marcas.get(id)
      const EM = EMraw && EMraw.tabla === tabla ? EMraw : undefined

      const todas = [...versiones(L, LM, true), ...versiones(E, EM, false)]
      if (todas.length === 0) continue
      const ganadora = todas.reduce(gana)
      const hayEntrante = E !== undefined || EM !== undefined

      if (ganadora.local) {
        if (hayEntrante) informe.conservados++
        continue
      }

      const antes: 'vivo' | 'papelera' | 'purgado' | 'nada' = L ? (L.borradoEn === null ? 'vivo' : 'papelera') : LM ? 'purgado' : 'nada'

      if (ganadora.tipo === 'registro') {
        ;(mapa(nuevo, tabla) as Map<Id, Registro>).set(id, ganadora.r)
        nuevo.marcas.delete(id)
        const vivo = ganadora.r.borradoEn === null
        if (vivo && antes === 'nada') informe.anadidos++
        else if (vivo && antes === 'vivo') informe.actualizados++
        else if (vivo) informe.restaurados++
        else if (antes === 'vivo') informe.borrados++
        else informe.otros++
      } else {
        mapa(nuevo, tabla).delete(id)
        nuevo.marcas.set(id, ganadora.m)
        if (antes === 'vivo') informe.borrados++
        else informe.otros++
      }
    }
  }

  const candidatos = <T extends Tabla>(tabla: T, id: Id) => mapa(entrante, tabla).get(id) ?? mapa(local, tabla).get(id)
  informe.avisos = repararIntegridad(nuevo, reloj, candidatos)
  return { nuevo, informe }
}
