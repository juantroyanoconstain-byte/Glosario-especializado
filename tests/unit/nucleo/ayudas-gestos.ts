/** Hacer un gesto en las pruebas, comprobando siempre lo que tiene que cumplir, y ver qué ha escrito exactamente. */
import { expect } from 'vitest'
import { ErrorOperacion } from '../../../src/datos/error-operacion'
import { clonar, mismoCrudo, TABLAS_DEL_CRUDO } from '../../../src/datos/nucleo/crudo'
import { ensayar, noEscribeNada, type Ensayo, type Gesto } from '../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../src/datos/nucleo/fusion'
import type { Crudo } from '../../../src/datos/nucleo/tipos'
import { ver } from './ayudas-vista'

/** El momento en que se hace el gesto, si no se dice otra cosa. */
export const T = 100

/** «terminos:t1» → los campos que han cambiado en lo guardado, con su valor de ahora («quitado» si ya no está). Uno nuevo sale entero. */
export type Cambios = Record<string, Record<string, unknown> | 'quitado'>

export interface Hecho extends Ensayo {
  cambios: Cambios
}

/** Los identificadores nuevos se llaman «nuevo-1», «nuevo-2»… */
export function contador(): () => string {
  let n = 0
  return () => `nuevo-${++n}`
}

export function hacer(crudo: Crudo, gesto: Gesto, en = T): Hecho {
  const antes = clonar(crudo)
  const ensayo = ensayar(crudo, ver(crudo), gesto, en, contador())
  expect(mismoCrudo(crudo, antes), 'ensayar no toca lo guardado').toBe(true)
  expect(ensayo.calculo, 'lo que se anuncia es lo que se vería').toEqual(ver(ensayo.crudo))
  expect(mismoCrudo(fusionarCrudo(crudo, ensayo.crudo).crudo, ensayo.crudo), 'juntarlo con una copia de antes no lo deshace').toBe(true)
  return { ...ensayo, cambios: cambiosEntre(crudo, ensayo.crudo) }
}

export function cambiosEntre(antes: Crudo, despues: Crudo): Cambios {
  const cambios: Cambios = {}
  for (const t of TABLAS_DEL_CRUDO) {
    const deAntes = antes[t] as ReadonlyMap<string, object>
    const deDespues = despues[t] as ReadonlyMap<string, object>
    for (const id of new Set([...deAntes.keys(), ...deDespues.keys()])) {
      const a = deAntes.get(id) as Record<string, unknown> | undefined
      const b = deDespues.get(id) as Record<string, unknown> | undefined
      if (a === b) continue
      cambios[`${t}:${id}`] = b === undefined ? 'quitado' : camposQueCambian(a ?? {}, b)
    }
  }
  return cambios
}

function camposQueCambian(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const campos = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
  return Object.fromEntries(campos.map((k) => [k, b[k] === undefined ? 'quitado' : b[k]]))
}

/** El gesto no se puede hacer, y lo dice con esa frase. */
export function seNiega(crudo: Crudo, gesto: Gesto, frase: string): void {
  const hacerlo = () => ensayar(crudo, ver(crudo), gesto, T, contador())
  expect(hacerlo).toThrow(ErrorOperacion)
  expect(hacerlo).toThrow(new ErrorOperacion(frase))
}

/** Ya está como se pide: no hay nada que guardar, y se queda todo igual. */
export function noHaceNada(crudo: Crudo, gesto: Gesto): void {
  const x = hacer(crudo, gesto)
  expect(noEscribeNada(x.escritura)).toBe(true)
  expect(x.crudo).toBe(crudo)
}

/** Lo que cambia en la existencia de una ficha que queda viva. */
export const VIVA = { existeEn: T, borradoEn: null }
export const A_LA_PAPELERA = { existeEn: T, borradoEn: T }
/** Lo mismo, cuando ya estaba viva: solo cambia la fecha. */
export const SIGUE_VIVA = { existeEn: T }
export const PREFERIDA = { preferida: true, preferidaEn: T }
export const SIN_PREFERIDA = { preferida: false, preferidaEn: T }
