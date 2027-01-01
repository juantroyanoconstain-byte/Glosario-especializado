/** Calcular la vista en las pruebas, comprobando siempre lo que tiene que cumplir. */
import { expect } from 'vitest'
import { TABLAS, type Id, type Tabla } from '../../../src/dominio/tipos'
import { clave } from '../../../src/dominio/normalizar'
import { clonar, estadoGuardado, iguales, mismoCrudo } from '../../../src/datos/nucleo/crudo'
import { APUNTES, type Calculo, type Crudo, type Enlace, type Registro } from '../../../src/datos/nucleo/tipos'
import { vista } from '../../../src/datos/nucleo/vista'
import { alReves } from './ayudas'

/** La vista, comprobando de paso lo que tiene que cumplir SIEMPRE, se pruebe lo que se pruebe. */
export function ver(crudo: Crudo): Calculo {
  const antes = clonar(crudo)
  const c = vista(crudo)
  expect(mismoCrudo(crudo, antes), 'no toca lo guardado').toBe(true)
  expect(comoObjeto(vista(alReves(crudo))), 'da igual el orden interno de las tablas').toEqual(comoObjeto(c))
  expect([...lasDosGarantias(crudo, c), ...loQueNoCasa(c)]).toEqual([])
  return c
}

/** Cada identificador en un solo sitio, y lo que se ve igual que está guardado, el mismo objeto. Lo que no lo cumpla. */
function lasDosGarantias(crudo: Crudo, { visto, derivado }: Calculo): string[] {
  const malos: string[] = []
  for (const t of [...TABLAS, ...APUNTES]) {
    for (const [id, r] of visto[t]) {
      const guardado: unknown = crudo[t].get(id)
      if (r.id !== id) malos.push(`${t}:${id} lleva dentro otro identificador`)
      if (guardado !== r && iguales(guardado, r)) malos.push(`${t}:${id} es igual que lo guardado, pero no es el mismo objeto`)
    }
  }

  const enTablas = (tablas: Pick<Crudo, Tabla> | Pick<Calculo['visto'], Tabla>) => TABLAS.flatMap((t) => [...tablas[t].keys()])
  for (const id of new Set([...enTablas(crudo), ...crudo.marcas.keys(), ...enTablas(visto), ...visto.marcas.keys()])) {
    const veces = TABLAS.filter((t) => visto[t].has(id)).length
    const noSeEnsena = visto.marcas.get(id)
    if (veces + (noSeEnsena ? 1 : 0) !== 1) malos.push(`${id} está en ${veces} tablas y ${noSeEnsena ? 'también' : 'no'} en las marcas`)
    if (!noSeEnsena) continue
    // Nada se queda en el limbo: si no se enseña, es que alguien lo vació.
    const vaciada = ['tapada', 'vaciada'].includes(estadoGuardado(crudo, noSeEnsena.tabla, id))
    const conLoSuyo = derivado.vaciadasConSuTermino.has(id) || derivado.vaciadasConSuDocumento.has(id)
    if (!vaciada && !conLoSuyo) malos.push(`${id} no se enseña, y nadie lo ha vaciado`)
  }
  return malos
}

const seVe = (visto: Calculo['visto'], tabla: Tabla, id: Id): boolean => visto[tabla].get(id)?.borradoEn === null

/** Lo que se ve tiene que casar entre sí: toda definición, en algún término; lo que usa algo, con ese algo a la vista… */
function loQueNoCasa({ visto }: Calculo): string[] {
  const malos: string[] = []
  const pedir = (quien: Registro, tabla: Tabla, id: Id | null) => {
    if (id !== null && !seVe(visto, tabla, id)) malos.push(`${quien.id} usa algo de ${tabla} que no se ve: ${id}`)
  }
  const seVen = <R extends Registro>(tabla: ReadonlyMap<Id, R>) => [...tabla.values()].filter((r) => r.borradoEn === null)

  for (const l of visto.enlaces.values()) if (!visto.definiciones.has(l.definicionId)) malos.push(`el enlace ${l.id} es de una definición que no se ve`)
  const enlaces = [...visto.enlaces.values()].filter(
    (l) => l.borradoEn === null && seVe(visto, 'definiciones', l.definicionId) && seVe(visto, 'terminos', l.terminoId),
  )
  const conTermino = new Set(enlaces.map((l) => l.definicionId))
  for (const d of seVen(visto.definiciones)) {
    if (!conTermino.has(d.id)) malos.push(`${d.id} se ve sin ningún término`)
    pedir(d, 'obras', d.obraId)
    pedir(d, 'ediciones', d.edicionId)
    if (d.edicionId !== null && visto.ediciones.get(d.edicionId)?.obraId !== d.obraId) malos.push(`${d.id} usa una edición de otro documento`)
  }
  for (const e of seVen(visto.ediciones)) pedir(e, 'obras', e.obraId)
  for (const o of seVen(visto.obras)) for (const autor of [o.autorId, o.promulgadoPorId]) pedir(o, 'autores', autor)

  const acepcionDe = (l: Enlace) => clave(visto.definiciones.get(l.definicionId)?.acepcion ?? '')
  const preferidas = enlaces.filter((l) => l.preferida).map((l) => `${l.terminoId} «${acepcionDe(l)}»`)
  if (new Set(preferidas).size < preferidas.length) malos.push(`hay dos preferidas en el mismo grupo: ${preferidas.join(', ')}`)
  return malos
}

/** Con las tablas como objetos con las claves en orden: al comparar dos vistas, el orden de las tablas no cuenta. */
function comoObjeto(c: Calculo): unknown {
  const plano = (x: object) =>
    Object.fromEntries(
      Object.entries(x).map(([k, v]: [string, unknown]) => {
        if (v instanceof Map) return [k, Object.fromEntries([...v].sort(([a], [b]) => (a < b ? -1 : 1)))]
        return [k, v instanceof Set ? [...v].sort() : v]
      }),
    )
  return { visto: plano(c.visto), derivado: plano(c.derivado) }
}

/** Dónde se ve una ficha: «viva», «en uso» (viva sin estarlo en lo guardado), «papelera», «no se ve» o «no existe». */
export function situacion({ visto, derivado }: Calculo, tabla: Tabla, id: Id): string {
  const ficha: Registro | undefined = visto[tabla].get(id)
  if (!ficha) return visto.marcas.get(id)?.tabla === tabla ? 'no se ve' : 'no existe'
  if (ficha.borradoEn !== null) return 'papelera'
  return derivado.porNecesidad.has(`${tabla}:${id}`) ? 'en uso' : 'viva'
}

/** En qué términos se ve una definición («t1*» si en él es la preferida). En ninguno, si está en la papelera o no se ve. */
export function seVeEn({ visto }: Calculo, definicionId: Id): string[] {
  if (!seVe(visto, 'definiciones', definicionId)) return []
  return [...visto.enlaces.values()]
    .filter((l) => l.definicionId === definicionId && l.borradoEn === null && seVe(visto, 'terminos', l.terminoId))
    .map((l) => l.terminoId + (l.preferida ? '*' : ''))
    .sort()
}
