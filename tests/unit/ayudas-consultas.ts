/** Datos escritos a mano para probar las consultas y la búsqueda. Todo es inventado, y cada término se llama como su identificador. */
import type { Crudo } from '../../src/datos/nucleo/tipos'
import type { Definicion, Id, Termino } from '../../src/dominio/tipos'
import type { ConFoto } from '../../src/ui/consultas'
import { autor, crudoCon, definicion, obra, termino } from './nucleo/ayudas'
import { ver } from './nucleo/ayudas-vista'

export type Cosas = Parameters<typeof crudoCon>[0]

/** Como los da el repositorio. */
export const conCrudo = (crudo: Crudo): ConFoto => ({ foto: { crudo, calculo: ver(crudo) } })

/** El documento del que salen las citas: con él, la localización y la fecha de consulta, una definición está documentada. */
export const DOCUMENTO: Cosas = {
  autores: [autor('a')],
  obras: [obra('o', { autorId: 'a', tipoDocumento: 'Tratado', fecha: { precision: 'anio', anio: 1900 }, url: 'https://ejemplo.invalid/o' })],
}

/** Esos datos y el documento. */
export const con = (cosas: Cosas): ConFoto => conCrudo(crudoCon({ ...DOCUMENTO, ...cosas }))

export const documentada = (id: Id, cambios: Partial<Definicion> = {}) =>
  definicion(id, { obraId: 'o', localizacion: 'cap. 1', fechaConsulta: '2026-01-01', ...cambios })

export const palabras = (...nombres: string[]): Termino[] => nombres.map((nombre) => termino(nombre, { nombre }))

export const nombres = (ts: readonly Termino[] | undefined) => (ts ?? []).map((t) => t.nombre)
export const ids = (ds: readonly { id: Id }[] | undefined) => (ds ?? []).map((d) => d.id)
