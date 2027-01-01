/**
 * Para estropear copias de formato 1 a propósito: con qué, en qué campos y cómo se deshace. Parte de las dos copias
 * congeladas de la 1.0.0 (tests/datos/v1), que son ficticias.
 */
import { FOTOS_V1, textoCopiaV1 } from '../datos/v1/cargar'

export type Obj = Record<string, unknown>

export const LISTAS = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones', 'marcas'] as const

/** Con qué se estropea un campo: `QUITAR` lo borra. Hay de todo lo que un archivo tocado a mano puede traer. */
export const QUITAR = Symbol('quitar')
export const BASURA: unknown[] = [
  QUITAR,
  null,
  '',
  '   ',
  ' con espacios ',
  'no vale!',
  'vale-como-id_1',
  0,
  -1,
  1.5,
  7,
  1e300,
  true,
  false,
  [],
  ['uno', 2],
  ['Uno', ' uno ', 'UNO', 'dos', ''],
  {},
  { precision: 'anio', anio: 1999, mes: 3, aprox: 'sí' },
  { precision: 'intervalo', anio: 1300, anioFin: 1200 },
  { precision: 'rara' },
  { precision: 'siglo', siglo: 6, anio: 550 },
  'javascript:alert(1)',
  'https://fuentes.invalid/de-prueba',
  ' HTTP://fuentes.invalid ',
  'a'.repeat(100),
  'a'.repeat(101),
  // Tilde suelta, espacio de anchura cero, salto de línea de Windows, espacio duro y separador de línea.
  ' cafe\u0301\u200b uno\r\ndos\u00a0\u2028 ',
  '2026-02-30',
  '2026-02-03',
  'verificada',
  'por-cotejar',
  'ensenanza',
  'organizacion',
  'terminos',
  'marcas',
]

/** Campos que se estropean en cada registro: los suyos y alguno que no le toca. */
export const CAMPOS = ['id', 'creadoEn', 'actualizadoEn', 'borradoEn', 'tabla', 'clase', 'estado', 'preferida', 'fecha', 'url', 'terminoId', 'obraId', 'variantes', 'tipos', 'de-otra-version']

export const copias = (): Obj[] => FOTOS_V1.map((foto) => JSON.parse(textoCopiaV1(foto)) as Obj)

export function poner(o: Obj, campo: string, valor: unknown): () => void {
  const estaba = Object.prototype.hasOwnProperty.call(o, campo)
  const antes = o[campo]
  if (valor === QUITAR) delete o[campo]
  else o[campo] = valor
  return () => {
    if (estaba) o[campo] = antes
    else delete o[campo]
  }
}
