/** El informe de una importación (apartado 6 de DATOS-v2): qué ha cambiado de lo que ve el dueño, por su nombre y con una línea por causa. */
import { comparar as porNombre } from '../dominio/normalizar'
import { losApuntes } from './informe-apuntes'
import { lasQuePasanABorradores } from './informe-borradores'
import { fichasDe, lasUnidas, loQueVuelve, losAvisos, losSeparados } from './informe-cambios'
import { comparar, CLASES_DE_LINEA, seVe, type ClaseDeLinea, type Comparacion, type Contado, type Linea } from './informe-linea'
import { lasNuevas, lasQueEstanEnOtroTermino, lasQueNoHanEntrado, lasQueTienenMasDatos } from './informe-novedades'
import { lasPreferidas, lasQueCambianDePalabra } from './informe-palabras'
import { lasPerdidas } from './informe-perdidas'
import { losTextos } from './informe-textos'
import { lasUniones } from './informe-uniones'
import type { Gano } from './nucleo/fusion'
import type { Foto } from './nucleo/informe-union'
import type { Crudo } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

export type { ClaseDeLinea, Contado, Linea, Nombrada, QueSeCuenta, TextoCambiado } from './informe-linea'

export interface Informe {
  /** Todas: primero lo que se ha perdido de vista, después lo que se ha sustituido y después lo demás. */
  readonly lineas: readonly Linea[]
  /** Si son muchas, por clases y solo las primeras de cada una: la lista entera va aparte. null: son pocas, y se enseñan todas. */
  readonly grupos: readonly Grupo[] | null
  /** Lo que no quita nada de lo que había: lo nuevo, contado, y lo de la copia que no ha entrado. */
  readonly contado: readonly Contado[]
  /** Lo que se ve sigue igual: si ha cambiado algo, es de la papelera o de las listas de tipos. */
  readonly seVeIgual: boolean
}

export interface Grupo {
  clase: ClaseDeLinea
  titulo: string
  cuantas: number
  primeras: readonly Linea[]
}

/** `alJuntar`: lo que devolvió la fusión y la copia que se juntó. Al reemplazar no se junta nada: null. */
export function informeDeImportar(antes: Foto, despues: Foto, alJuntar: { gano: Gano; copia: Crudo } | null): Informe {
  const c = comparar(antes, despues, true)
  return informe(c, alJuntar ? lasQueNoHanEntrado(c, alJuntar) : [])
}

function informe(c: Comparacion, noHanEntrado: readonly Contado[]): Informe {
  const uniones = lasUniones(c)
  const perdidas = lasPerdidas(c, uniones)
  const unidas = lasUnidas(c, uniones, fichasDe(perdidas))
  const separados = losSeparados(c, fichasDe(perdidas))
  const textos = losTextos(c, uniones)
  const apuntes = losApuntes(c)
  const lineas = [
    ...perdidas,
    ...lasQuePasanABorradores(c),
    ...textos.sustituidas,
    ...unidas,
    ...separados,
    ...lasQueCambianDePalabra(c, fichasDe(separados)),
    ...apuntes.quitados,
    ...lasPreferidas(c),
    ...loQueVuelve(c, fichasDe([...unidas, ...separados])),
  ]
  lineas.push(...losAvisos(c, lineas))
  const puesto = (l: Linea) => CLASES_DE_LINEA.indexOf(l.clase)
  lineas.sort((a, b) => puesto(a) - puesto(b) || porNombre(a.nombre, b.nombre))
  return {
    lineas,
    grupos: lineas.length < MUCHAS ? null : enGrupos(lineas),
    contado: [...lasNuevas(c), ...lasQueTienenMasDatos(textos.conMasDatos), ...lasQueEstanEnOtroTermino(c, lineas), ...apuntes.puestos, ...noHanEntrado],
    seVeIgual: nadaDeLoQueSeVeHaCambiado(c) && !lineas.some((l) => seVe(l.donde)),
  }
}

function nadaDeLoQueSeVeHaCambiado({ efecto: { fichas, ...apuntes } }: Comparacion): boolean {
  return !fichas.some((f) => seVe(f.antes) || seVe(f.despues)) && Object.values(apuntes).every((cambios) => cambios.length === 0)
}

// ---------------------------------------------------------------------------
// Si son muchas
// ---------------------------------------------------------------------------

const MUCHAS = 20
const PRIMERAS = 3

const TITULOS: Record<ClaseDeLinea, string> = {
  'no-se-ve': 'Ya no se ve',
  papelera: 'Está en la papelera',
  borradores: 'Ha pasado a Borradores',
  vaciada: 'Estaba en la papelera y ya no se ve',
  sustituida: 'Ya no dice lo mismo',
  unida: 'Se ha unido a otro',
  separada: 'Ya no está unido a otro',
  palabras: 'Definiciones que ya no están en un término',
  apuntes: 'Versículos, familias y expresiones que ya no están igual',
  preferida: 'Ha cambiado la preferida',
  vuelve: 'Ha vuelto',
  aviso: 'Para que lo revises',
}

/** `lineas`, ya en su orden. */
const enGrupos = (lineas: readonly Linea[]): Grupo[] =>
  [...agrupar(lineas, (l) => l.clase)].map(([clase, suyas]) => ({ clase, titulo: TITULOS[clase], cuantas: suyas.length, primeras: suyas.slice(0, PRIMERAS) }))
