/**
 * El informe de una importación (apartado 6 de DATOS-v2): qué ha cambiado de lo que ve el dueño, por su nombre y con una línea por causa. Es el
 * mismo al acabar de importar, al deshacer o restaurar, y cuando se vuelve a pedir después de recargar la app.
 */
import { comparar as porNombre } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'
import { conLoQueTenian, losApuntes, losReabiertos } from './informe-apuntes'
import { lasQuePasanABorradores } from './informe-borradores'
import { fichasDe, lasUnidas, loQueVuelve, losAvisos, losSeparados } from './informe-cambios'
import { delCapitulo, deLaFicha, yaSeDijo, type LoDicho } from './informe-dicho'
import {
  CLASES_DE_LINEA,
  comparar,
  nombrar,
  seVe,
  type ClaseDeLinea,
  type Comparacion,
  type Contado,
  type Grupo,
  type Informe,
  type Linea,
} from './informe-linea'
import { lasNuevas, lasQueEstanEnOtroTermino, lasQueNoHanEntrado, lasQueTienenMasDatos } from './informe-novedades'
import { lasPreferidas, lasQueCambianDePalabra } from './informe-palabras'
import { lasPerdidas } from './informe-perdidas'
import { losTextos } from './informe-textos'
import { lasUniones } from './informe-uniones'
import type { Gano } from './nucleo/fusion'
import type { Foto } from './nucleo/informe-union'
import type { Crudo } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

export { loDicho, type LoDicho } from './informe-dicho'
export type { ClaseDeLinea, Contado, Grupo, Informe, Linea, Nombrada, QueSeCuenta, Reabiertos, TextoCambiado } from './informe-linea'

/** `alJuntar`: lo que devolvió la fusión y la copia que se juntó. Al reemplazar no se junta nada: null. */
export function informeDeImportar(antes: Foto, despues: Foto, alJuntar: { gano: Gano; copia: Crudo } | null): Informe {
  const c = comparar(antes, despues, true)
  return informe(c, { noHanEntrado: alJuntar ? lasQueNoHanEntrado(c, alJuntar) : [], comoVolver: DESHACIENDO })
}

/** Al deshacer una importación o restaurar una instantánea: lo mismo, sin hablar de ninguna copia. */
export const informeDeRestaurar = (antes: Foto, despues: Foto): Informe =>
  informe(comparar(antes, despues, false), { noHanEntrado: [], comoVolver: RESTAURANDO })

/**
 * El informe de una importación, otra vez y con lo de ahora: lo que el dueño ya ha recuperado no sale. `dicho`: lo que quedó apuntado al importar;
 * no lo hay si se importó con la versión 1. `cambiosDespues`: ha cambiado algo desde entonces.
 *
 * Mientras no cambie nada, es el mismo. Después, solo habla de aquello de lo que ya habló, y sin decir quién lo hizo: lo que se fue con la copia
 * ha podido volver, y habérselo llevado el dueño más tarde. Sin nada apuntado tampoco se sabe: lo dice todo, y no nombra la copia.
 */
export function informeDesdeLaInstantanea(antes: Foto, ahora: Foto, { dicho, cambiosDespues }: { dicho: LoDicho | undefined; cambiosDespues: boolean }): Informe {
  const c = comparar(antes, ahora, dicho !== undefined && !cambiosDespues)
  const noHanEntrado = dicho?.contado.filter((x) => x.que === 'no-han-entrado') ?? []
  return informe(c, { noHanEntrado, comoVolver: DESHACIENDO, soloDe: cambiosDespues ? dicho : undefined })
}

interface Opciones {
  noHanEntrado: readonly Contado[]
  comoVolver: string
  /** Solo de lo que ya se dijo. Si falta, de todo. */
  soloDe?: LoDicho | undefined
}

function informe(c: Comparacion, { noHanEntrado, comoVolver, soloDe }: Opciones): Informe {
  const dicho = new Set(soloDe?.deQue)
  const seDijo = (que: string): boolean => soloDe === undefined || dicho.has(que)

  const uniones = lasUniones(c)
  const perdidas = lasPerdidas(c, uniones)
  const unidas = lasUnidas(c, uniones, fichasDe(perdidas))
  const separados = losSeparados(c, fichasDe(perdidas))
  const textos = losTextos(c, uniones)
  const apuntes = losApuntes(c)
  const todas = [
    ...conLoQueTenian([...perdidas, ...unidas], apuntes),
    ...lasQuePasanABorradores(c, (id: Id) => seDijo(deLaFicha('borradores', { tabla: 'definiciones', id }))),
    ...textos.sustituidas,
    ...separados,
    ...lasQueCambianDePalabra(c, fichasDe(separados)),
    ...apuntes.quitados,
    ...lasPreferidas(c),
    ...loQueVuelve(c, fichasDe([...unidas, ...separados])),
  ]
  todas.push(...losAvisos(c, todas))

  const puesto = (l: Linea) => CLASES_DE_LINEA.indexOf(l.clase)
  const lineas = (soloDe ? todas.filter(yaSeDijo(soloDe, c.ahora.crudo)) : todas).sort((a, b) => puesto(a) - puesto(b) || porNombre(a.nombre, b.nombre))
  const reabiertos = losReabiertos(c, (x) => seDijo(delCapitulo(x)))
  return {
    lineas,
    grupos: lineas.length < MUCHAS ? null : enGrupos(lineas),
    reabiertos,
    contado: soloDe
      ? soloDe.contado.map((x) => ({ ...x, terminos: x.terminos.map((t) => nombrar(c, t.tabla, t.id)) }))
      : [...lasNuevas(c), ...lasQueTienenMasDatos(textos.conMasDatos), ...lasQueEstanEnOtroTermino(c, todas), ...apuntes.puestos, ...noHanEntrado],
    comoVolver: reabiertos || lineas.some((l) => SE_HA_IDO.has(l.clase) && !l.recuperar) ? comoVolver : null,
    seVeIgual: soloDe ? soloDe.seVeIgual : nadaDeLoQueSeVeHaCambiado(c) && !lineas.some((l) => seVe(l.donde)),
  }
}

function nadaDeLoQueSeVeHaCambiado({ efecto: { fichas, ...apuntes } }: Comparacion): boolean {
  return !fichas.some((f) => seVe(f.antes) || seVe(f.despues)) && Object.values(apuntes).every((cambios) => cambios.length === 0)
}

// ---------------------------------------------------------------------------
// Cómo se vuelve
// ---------------------------------------------------------------------------

const SE_HA_IDO: ReadonlySet<ClaseDeLinea> = new Set(['no-se-ve', 'papelera', 'vaciada', 'palabras', 'versiculos', 'familias', 'expresiones'])
const PONLO_OTRA_VEZ = 'Para volver a tener lo que no lleva «Recuperar», ponlo otra vez a mano o, si prefieres dejarlo todo como estaba'
const DESHACIENDO = `${PONLO_OTRA_VEZ} antes de importar, usa «Deshacer la última importación».`
const RESTAURANDO = `${PONLO_OTRA_VEZ} justo antes, restaura la instantánea más reciente.`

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
  versiculos: 'Versículos que ya no están',
  familias: 'Familias que ya no están igual',
  expresiones: 'Expresiones que ya no están igual',
  preferida: 'Ha cambiado la preferida',
  vuelve: 'Ha vuelto',
  aviso: 'Para que lo revises',
}

/** `lineas`, ya en su orden. */
const enGrupos = (lineas: readonly Linea[]): Grupo[] =>
  [...agrupar(lineas, (l) => l.clase)].map(([clase, suyas]) => ({ clase, titulo: TITULOS[clase], cuantas: suyas.length, primeras: suyas.slice(0, PRIMERAS) }))
