/**
 * Inventa historias: tres o cuatro aparatos que parten de una base común, trabajan por separado y se pasan copias que llegan tarde,
 * repetidas o dañadas; unos empiezan en la versión 1 y se actualizan cuando les toca. Sale del generador con el que se midió el diseño
 * (sus perfiles, sus pesos y sus jugadas dirigidas a lo delicado) y hace además lo que él no tenía: formularios que cambian varias cosas
 * a la vez, crear varios términos de una vez, unir varios, autores u obras, y recuperar parte de lo que deja de verse al importar.
 */
import type { Ref } from '../../../../src/dominio/biblia/libros'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { TablaUnible } from '../../../../src/datos/nucleo/unir'
import { crearAzar, segunPeso, type Azar } from './azar'
import { filas } from './guardado'
import { lasQueDejanDeVerse } from './lo-que-se-recupera'
import { crearMundo, crudoDe, suceder, TODAS_LAS_TABLAS, type Aparato, type Historia, type Mundo, type Paso, type Suceso, type TablaGuardada } from './mundo'
import type { Pedido, Puestos } from './pedidos'
import { retratoDe, situacion } from './retrato'

// ---------------------------------------------------------------------------
// Los perfiles
// ---------------------------------------------------------------------------

type Pesos = Readonly<Record<string, number>>
interface Opciones {
  /** La primera semilla de su tanda larga. */
  desde: number
  pesos: 'mixtos' | 'uniones' | 'vaciados' | 'nuevos' | 'solo' | 'soloRecupera'
  /** Relojes con días de diferencia, en vez de casi iguales. */
  dias?: boolean
  /** Relojes tan atrasados que cada gesto lleva la fecha siguiente a la más alta: lo que se hace a la vez en dos aparatos, la misma. */
  parados?: boolean
  aparatos?: 1 | 4
  /** Tres veces más larga. */
  larga?: boolean
  /** Probabilidad de que la historia empiece con todos en la versión 1. */
  v1?: number
  /** Nadie se actualiza hasta el final. */
  sinActualizar?: boolean
  dano?: number
  /** En qué parte de las jugadas chocan dos aparatos. */
  chocan?: number
}

/** Los de las tandas con las que se midió el diseño, con sus mismas semillas; y tres más, para los empates y para lo que choca. */
export const PERFILES = {
  general: { desde: 1, pesos: 'mixtos' },
  dias: { desde: 11001, pesos: 'mixtos', dias: true },
  dano: { desde: 22001, pesos: 'mixtos', dano: 0.08 },
  uniones: { desde: 27001, pesos: 'uniones', v1: 0.15 },
  'uniones-dias': { desde: 30201, pesos: 'uniones', v1: 0.15, dias: true },
  '4ap': { desde: 33401, pesos: 'mixtos', aparatos: 4 },
  migracion: { desde: 1, pesos: 'mixtos', v1: 1, sinActualizar: true },
  'migracion-dias': { desde: 7001, pesos: 'mixtos', v1: 1, sinActualizar: true, dias: true },
  vaciados: { desde: 40001, pesos: 'vaciados' },
  'vaciados-dias': { desde: 60001, pesos: 'vaciados', dias: true },
  nuevo: { desde: 50001, pesos: 'nuevos' },
  'nuevo-dias': { desde: 70001, pesos: 'nuevos', dias: true },
  'solo-nuevos': { desde: 100001, pesos: 'mixtos', v1: 0 },
  'solo-nuevos-vaciados': { desde: 110001, pesos: 'vaciados', v1: 0, dias: true },
  'solo-nuevos-uniones': { desde: 120001, pesos: 'uniones', v1: 0, dias: true },
  empates: { desde: 130001, pesos: 'mixtos', v1: 0, parados: true, chocan: 0.3 },
  choques: { desde: 140001, pesos: 'mixtos', v1: 0.3, chocan: 0.35 },
  'choques-dias': { desde: 150001, pesos: 'mixtos', v1: 0.3, dias: true, chocan: 0.35 },
  // Un solo aparato, que a veces empieza en la versión 1 y se actualiza: mucha papelera, uniones y vaciados, y ninguna copia que no sea suya (P21).
  'un-aparato': { desde: 160001, pesos: 'solo', v1: 0.35, aparatos: 1, larga: true },
  // Y otro en el que además se recupera lo que se vació. La app solo lo ofrece al importar, pero las reglas de lo vaciado se cruzan más así.
  'un-aparato-recupera': { desde: 170001, pesos: 'soloRecupera', v1: 0.35, aparatos: 1, larga: true },
} as const satisfies Record<string, Opciones>
export type Perfil = keyof typeof PERFILES

const NORMALES: Pesos = {
  crearTermino: 6, corregirTermino: 5, crearDefinicion: 9, corregirCita: 4, cambiarDocumento: 3, cambiarAcepcion: 2, formulario: 3, ponerTermino: 7, quitarTermino: 6,
  cambiarTermino: 1.5, preferida: 7, mandarTermino: 6, restaurarTermino: 4, mandarDefinicion: 4, restaurarDefinicion: 4, vaciar: 2.5, unirTerminos: 3, unirDocumentos: 4,
  vaciarGlosario: 0.4, crearAutor: 2, crearObra: 3, corregirObra: 1.5, crearEdicion: 1.5, moverEdicion: 0.7, mandarDocumento: 4, restaurarDocumento: 4, versiculo: 3,
  sinVersiculo: 3, familia: 2.5, sinFamilia: 2.5, expresion: 2.5, sinExpresion: 2.5, terminarCapitulo: 1, reabrirCapitulo: 0.7, crearTerminos: 2.5,
}
const INTENSOS: Pesos = {
  ...NORMALES, crearTermino: 3, mandarTermino: 10, restaurarTermino: 6, vaciar: 6, unirTerminos: 8, unirDocumentos: 6, mandarDefinicion: 6, restaurarDefinicion: 6,
  quitarTermino: 9, ponerTermino: 9, mandarDocumento: 7, restaurarDocumento: 7, cambiarDocumento: 5, crearEdicion: 3, moverEdicion: 1.5, crearDefinicion: 7,
}
// Sin «Vaciar el glosario»: lo de después sería otra historia, que empieza con una copia.
const SOLO: Pesos = { ...INTENSOS, vaciar: 12, mandarTermino: 11, restaurarTermino: 8, mandarDefinicion: 8, restaurarDefinicion: 7, unirTerminos: 10, crearEdicion: 3, versiculo: 4, vaciarGlosario: 0 }
const PESOS: Record<Opciones['pesos'], Pesos> = {
  mixtos: NORMALES, // y los intensos, la mitad de las veces
  uniones: { ...NORMALES, unirTerminos: 30, restaurarTermino: 8, vaciar: 5, versiculo: 5, familia: 5, expresion: 4, ponerTermino: 8, quitarTermino: 6 },
  vaciados: { ...INTENSOS, vaciar: 16, mandarTermino: 11, mandarDefinicion: 8, unirTerminos: 6, vaciarGlosario: 0.5 },
  nuevos: { ...INTENSOS, unirTerminos: 12, restaurarTermino: 8, vaciar: 8, crearEdicion: 4, versiculo: 5, expresion: 3, vaciarGlosario: 0.6 },
  solo: SOLO,
  soloRecupera: { ...SOLO, recuperar: 16 },
}
const EN_V1: Pesos = {
  crearTermino: 6, corregirTermino: 4, crearDefinicion: 8, corregirCita: 2.5, cambiarTermino: 3, preferida: 3, cambiarAcepcion: 0.8, cambiarDocumento: 0.7, mandarTermino: 5,
  mandarDefinicion: 4, mandarDocumento: 2, restaurarTermino: 2, restaurarDefinicion: 2, restaurarDocumento: 2.5, vaciar: 2, unirTerminos: 2.5, unirDocumentos: 2.5, crearAutor: 1.5,
  crearObra: 2.5, crearEdicion: 1, corregirObra: 0.7,
}
const INTENSOS_EN_V1: Pesos = { ...EN_V1, crearTermino: 3, mandarTermino: 8, restaurarTermino: 3, restaurarDefinicion: 3, vaciar: 4, unirTerminos: 5, unirDocumentos: 4, mandarDocumento: 4, restaurarDocumento: 4 }

// ---------------------------------------------------------------------------
// Qué hacer con lo que se ve
// ---------------------------------------------------------------------------

interface Enlazado {
  definicion: Id
  termino: Id
  preferida: boolean
}
/** Lo que tiene a la vista quien usa un aparato, igual en las dos versiones. */
interface Mirada {
  version: 1 | 2
  /** Vivas, o «en uso». */
  aLaVista: Record<Tabla, Id[]>
  enLaPapelera: Record<Tabla, Id[]>
  enUso: { tabla: Tabla; id: Id }[]
  enlaces: Enlazado[]
  /** Los que nada a la vista usa: solo esos se pueden mandar a la papelera. */
  sinUsar(tabla: Tabla): Id[]
  /** Las ediciones a la vista de una obra, las obras de un autor, y el autor de una. */
  edicionesDe(obraId: Id | null): Id[]
  obrasDe(autorId: Id): Id[]
  autorDe(obraId: Id): Id | null
  /** Lo que se vació y sigue guardado: no se ve en ningún sitio. */
  vaciadas: { tabla: Tabla; id: Id }[]
  /** Definiciones que guardan una obra o una edición que no se ve. */
  sinReferencia: Id[]
  /** Las que se habían quedado sin ningún término y se ven en uno de los que tenían. */
  devueltas: Enlazado[]
  /** Las que se ven como preferidas donde hay otra marcada a la vez: sale el aviso de que hay dos. */
  conOtraMarcada: Enlazado[]
  acepcionDe(definicionId: Id): string
  /** «termino~resto» de los versículos, y las dos puntas de las expresiones. */
  versiculos: [Id, string][]
  expresiones: [Id, Id][]
  conFamilia: Id[]
}

function mirar(a: Aparato): Mirada {
  const r = retratoDe(a)
  const tablas = a.version === 1 ? a.datos : a.calculo.visto
  const porTabla = (cuales: readonly string[]) =>
    Object.fromEntries(TABLAS.map((tabla) => [tabla, [...tablas[tabla].keys()].filter((id) => cuales.includes(situacion(r, `${tabla}:${id}`)))])) as Record<Tabla, Id[]>
  const aLaVista = porTabla(['viva', 'en uso'])
  const usadas = porTabla(['en uso'])
  const suyos = (prefijo: string) => [...r].filter(([k]) => k.startsWith(prefijo)).map(([k, como]) => [k.slice(prefijo.length), como] as const)
  const punta = (k: string): [string, string] => [k.slice(0, k.lastIndexOf('~')), k.slice(k.lastIndexOf('~') + 1)]
  const usados = new Set<Id | null>([
    ...aLaVista.definiciones.flatMap((id) => [tablas.definiciones.get(id)!.obraId, tablas.definiciones.get(id)!.edicionId]),
    ...aLaVista.obras.flatMap((id) => [tablas.obras.get(id)!.autorId, tablas.obras.get(id)!.promulgadoPorId]),
  ])
  const enlaces = suyos('en:').map(([k, como]) => ({ definicion: punta(k)[0], termino: punta(k)[1], preferida: como === 'preferida' }))
  return {
    version: a.version,
    aLaVista,
    sinUsar: (tabla) => aLaVista[tabla].filter((id) => !usados.has(id)),
    enLaPapelera: porTabla(['papelera']),
    enUso: TABLAS.flatMap((tabla) => usadas[tabla].map((id) => ({ tabla, id }))),
    vaciadas: a.version === 1 ? [] : TABLAS.flatMap((tabla) => [...a.crudo[tabla].keys()].filter((id) => !a.calculo.visto[tabla].has(id)).map((id) => ({ tabla, id }))),
    enlaces,
    edicionesDe: (obraId) => aLaVista.ediciones.filter((id) => tablas.ediciones.get(id)?.obraId === obraId),
    obrasDe: (autorId) => aLaVista.obras.filter((id) => tablas.obras.get(id)!.autorId === autorId || tablas.obras.get(id)!.promulgadoPorId === autorId),
    autorDe: (obraId) => tablas.obras.get(obraId)?.autorId ?? null,
    sinReferencia: a.version === 1 ? [] : aLaVista.definiciones.filter((id) => a.calculo.derivado.referenciasVacias.has(`definiciones:${id}`)),
    devueltas: a.version === 1 ? [] : enlaces.filter((l) => a.calculo.derivado.devueltos.has(`${l.definicion}~${l.termino}`)),
    conOtraMarcada: a.version === 1 ? [] : enlaces.filter((l) => [...a.calculo.derivado.apagadas.values()].includes(`${l.definicion}~${l.termino}`)),
    acepcionDe: (id) => tablas.definiciones.get(id)?.acepcion ?? '',
    versiculos: suyos('versiculo:').map(([k]) => punta(k)),
    expresiones: suyos('expresion:').map(([k]) => punta(k)),
    conFamilia: suyos('familia:').map(([k]) => k),
  }
}

const REFS: readonly Ref[] = [
  { libro: 'lucas', capitulo: 1, versiculo: '1' },
  { libro: 'lucas', capitulo: 1, versiculo: '2' },
  { libro: 'lucas', capitulo: 2, versiculo: '1' },
]

/** Lo que recuerda quien inventa la historia, para volver sobre ello. */
interface Memoria {
  uniones: { queda: Id; otro: Id }[]
  /** Lo que algún aparato mandó a la papelera, vació o unió. */
  idos: Map<string, { tabla: Tabla; id: Id; aparato: number }>
  /** Los formularios nuevos que se guardaron: el borrador de alguno puede seguir abierto en otra pestaña, y guardarse otra vez más tarde. */
  guardados: { aparato: number; pedido: Extract<Pedido, { op: 'crear' | 'corregir' }> }[]
}
interface Mesa {
  az: Azar
  m: Mirada
  /** Un identificador sin usar. */
  nuevo(letra: string): Id
  nombre(): string
  memoria: Memoria
  aparato: number
}
type Jugada = (mesa: Mesa) => Pedido | null

const cita = (az: Azar): string => `Cita ficticia ${az.entero(6)}.`
const titulo = (az: Azar): string => `Obra Ficticia ${az.entero(4)}`
/** Con y sin mayúscula son la misma acepción. */
const acepcion = (az: Azar): string => (az.prob(0.7) ? '' : az.elige(['una', 'una', 'Una']))
const algo = <T>(az: Azar, xs: readonly T[], hacer: (x: T) => Pedido | null): Pedido | null => (xs.length > 0 ? hacer(az.elige(xs)) : null)
const varios = <T>(az: Azar, xs: readonly T[], cuantos: number): T[] => {
  const elegidos = new Set<T>()
  while (elegidos.size < Math.min(cuantos, xs.length)) elegidos.add(az.elige(xs))
  return [...elegidos]
}
const terminosDe = ({ enlaces }: Mirada, definicion: Id): Record<Id, boolean> =>
  Object.fromEntries(enlaces.filter((l) => l.definicion === definicion).map((l) => [l.termino, l.preferida]))

/** Una obra, quizá con una de sus ediciones; o ninguna. */
const documento = (az: Azar, m: Mirada, p: number): { obraId: Id | null; edicionId: Id | null } => {
  const obraId = m.aLaVista.obras.length > 0 && az.prob(p) ? az.elige(m.aLaVista.obras) : null
  const suyas = m.edicionesDe(obraId)
  return { obraId, edicionId: suyas.length > 0 && az.prob(0.5) ? az.elige(suyas) : null }
}
const cambiarElTermino = (m: Mirada, id: Id, poner: Id, quitar: Id): Pedido =>
  m.version === 1 ? { op: 'corregir', tabla: 'definiciones', id, campos: {}, en: { [poner]: terminosDe(m, id)[quitar] ?? false } } : { op: 'terminos', id, poner: [poner], quitar: [quitar] }
const mandar = (tabla: Tabla): Jugada => ({ az, m }) => algo(az, m.aLaVista[tabla], (id) => ({ op: 'mandar', tabla, id }))
const restaurar = (tabla: Tabla): Jugada => ({ az, m }) =>
  algo(az, [...m.enLaPapelera[tabla], ...m.enUso.filter((x) => x.tabla === tabla).map((x) => x.id)], (id) => ({ op: 'restaurar', tabla, id }))
const DOCUMENTOS = ['autores', 'obras', 'ediciones'] as const

const JUGADAS: Record<string, Jugada> = {
  crearTermino: ({ az, nuevo, nombre }) => ({ op: 'crear', tabla: 'terminos', id: nuevo('t'), campos: { nombre: nombre(), variantes: az.prob(0.2) ? [`variante ${az.entero(3)}`] : [] } }),
  corregirTermino: ({ az, m, nombre }) => algo(az, m.aLaVista.terminos, (id) => ({ op: 'corregir', tabla: 'terminos', id, campos: az.prob(0.8) ? { nombre: nombre() } : { variantes: [`variante ${az.entero(3)}`] } })),
  crearDefinicion: ({ az, m, nuevo }) => {
    if (m.aLaVista.terminos.length === 0) return null
    const en: Puestos = Object.fromEntries(varios(az, m.aLaVista.terminos, m.version === 1 ? 1 : az.elige([1, 1, 1, 2, 2, 3])).map((t) => [t, az.prob(0.3)]))
    return { op: 'crear', tabla: 'definiciones', id: nuevo('d'), campos: { cita: cita(az), acepcion: acepcion(az), ...documento(az, m, 0.4) }, en }
  },
  corregirCita: ({ az, m }) => algo(az, m.aLaVista.definiciones, (id) => ({ op: 'corregir', tabla: 'definiciones', id, campos: { cita: cita(az) } })),
  cambiarDocumento: ({ az, m }) => algo(az, m.aLaVista.definiciones, (id) => ({ op: 'corregir', tabla: 'definiciones', id, campos: documento(az, m, 0.75) })),
  cambiarAcepcion: ({ az, m }) => algo(az, m.aLaVista.definiciones, (id) => ({ op: 'corregir', tabla: 'definiciones', id, campos: { acepcion: m.acepcionDe(id) === '' ? 'una' : '' } })),
  /** Varias cosas en el mismo formulario: la cita, la acepción, los términos y cuál es la preferida. */
  formulario: ({ az, m }) =>
    algo(az, m.aLaVista.definiciones, (id) => {
      const en: Record<Id, boolean> = Object.fromEntries(Object.entries(terminosDe(m, id)).filter(() => az.prob(0.8)))
      for (const t of varios(az, m.aLaVista.terminos, az.entero(2))) en[t] ??= false
      for (const t of Object.keys(en)) if (az.prob(0.3)) en[t] = !en[t]
      return { op: 'corregir', tabla: 'definiciones', id, campos: { ...(az.prob(0.5) && { cita: cita(az) }), ...(az.prob(0.3) && { acepcion: acepcion(az) }) }, en }
    }),
  ponerTermino: ({ az, m }) => algo(az, m.aLaVista.definiciones, (id) => algo(az, m.aLaVista.terminos, (t) => ({ op: 'terminos', id, poner: [t], quitar: [] }))),
  quitarTermino: ({ az, m }) => {
    const conOtro = m.enlaces.filter((l) => m.enlaces.some((x) => x.definicion === l.definicion && x.termino !== l.termino))
    return algo(az, conOtro.length > 0 && az.prob(0.85) ? conOtro : m.enlaces, (l) => ({ op: 'terminos', id: l.definicion, poner: [], quitar: [l.termino] }))
  },
  cambiarTermino: ({ az, m }) => algo(az, m.enlaces, (l) => algo(az, m.aLaVista.terminos, (t) => (t === l.termino ? null : cambiarElTermino(m, l.definicion, t, l.termino)))),
  preferida: ({ az, m }) =>
    algo(az, m.enlaces, ({ definicion, termino, preferida }) => {
      const si = az.prob(0.9) ? !preferida : preferida
      if (m.version === 2 && az.prob(0.7)) return { op: 'preferida', id: definicion, termino, si }
      return { op: 'corregir', tabla: 'definiciones', id: definicion, campos: {}, en: { ...terminosDe(m, definicion), [termino]: si } }
    }),
  mandarTermino: mandar('terminos'),
  mandarDefinicion: mandar('definiciones'),
  mandarDocumento: (mesa) => {
    const { az, m } = mesa
    const tabla = az.elige(DOCUMENTOS)
    return m.sinUsar(tabla).length > 0 && az.prob(0.9) ? { op: 'mandar', tabla, id: az.elige(m.sinUsar(tabla)) } : az.prob(0.3) ? mandar(tabla)(mesa) : null
  },
  restaurarTermino: restaurar('terminos'),
  restaurarDefinicion: restaurar('definiciones'),
  restaurarDocumento: (mesa) => restaurar(mesa.az.elige(DOCUMENTOS))(mesa),
  vaciar: () => ({ op: 'vaciar' }),
  recuperar: ({ az, m }) => algo(az, m.vaciadas, ({ tabla, id }) => ({ op: 'recuperar', tabla, id })),
  unirTerminos: ({ az, m, memoria }) => {
    const suyos = m.aLaVista.terminos
    if (suyos.length < 2) return null
    let [queda, ...otros] = varios(az, suyos, az.prob(0.2) ? 3 : 2) as [Id, ...Id[]]
    if (memoria.uniones.length > 0 && az.prob(0.5)) {
      // La contraria a una que ya hizo alguien (un círculo), o una que la continúa (una cadena).
      const u = az.elige(memoria.uniones)
      if (suyos.includes(u.queda) && suyos.includes(u.otro)) [queda, otros] = [u.otro, [u.queda]]
      else if (suyos.includes(u.queda) && queda !== u.queda) otros = [u.queda]
    }
    return { op: 'unir', tabla: 'terminos', queda, otros }
  },
  unirDocumentos: ({ az, m }) => {
    const tabla: TablaUnible = az.prob(0.65) ? 'obras' : 'autores'
    if (m.aLaVista[tabla].length < 2) return null
    const [queda, ...otros] = varios(az, m.aLaVista[tabla], az.prob(0.2) ? 3 : 2) as [Id, ...Id[]]
    return { op: 'unir', tabla, queda, otros }
  },
  vaciarGlosario: () => ({ op: 'vaciarGlosario' }),
  crearAutor: ({ az, nuevo }) => ({ op: 'crear', tabla: 'autores', id: nuevo('a'), campos: { nombre: `Autor Ficticio ${az.entero(4)}`, tipos: az.prob(0.3) ? [`Tipo ${az.entero(3)}`] : [] } }),
  crearObra: ({ az, m, nuevo }) => ({
    op: 'crear',
    tabla: 'obras',
    id: nuevo('o'),
    campos: {
      titulo: titulo(az),
      autorId: autor(az, m, 0.6),
      promulgadoPorId: autor(az, m, 0.2),
      url: az.prob(0.6) ? `https://fuentes.invalid/${az.entero(3)}` : '',
      ...(az.prob(0.4) && { fecha: { precision: 'anio', anio: 1901 + az.entero(3) } }),
    },
  }),
  corregirObra: ({ az, m }) => algo(az, m.aLaVista.obras, (id) => ({ op: 'corregir', tabla: 'obras', id, campos: az.elige([{ titulo: titulo(az) }, { autorId: autor(az, m, 0.8) }, { promulgadoPorId: autor(az, m, 0.7) }]) })),
  crearEdicion: ({ az, m, nuevo }) => algo(az, m.aLaVista.obras, (obraId) => crearEdicion(nuevo('e'), obraId, `Edición Ficticia ${az.entero(4)}`)),
  moverEdicion: ({ az, m }) => algo(az, m.aLaVista.ediciones, (id) => algo(az, m.aLaVista.obras, (obraId) => ({ op: 'corregir', tabla: 'ediciones', id, campos: { obraId } }))),
  versiculo: ({ az, m }) => algo(az, m.aLaVista.terminos, (termino) => ({ op: 'versiculo', termino, ref: az.elige(REFS), otraForma: az.prob(0.2) })),
  sinVersiculo: ({ az, m }) =>
    algo(az, m.versiculos, ([termino, donde]) => ({ op: 'sinVersiculo', termino, ref: REFS.find((r) => `${r.libro}.${r.capitulo}.${r.versiculo}` === donde)! })),
  familia: ({ az, m }) => dos(az, m.aLaVista.terminos, (uno, otro) => ({ op: 'familia', uno, otro })),
  sinFamilia: ({ az, m }) => algo(az, m.conFamilia, (termino) => ({ op: 'sinFamilia', termino })),
  expresion: ({ az, m }) => dos(az, m.aLaVista.terminos, (expresion, palabra) => ({ op: 'expresion', expresion, palabra })),
  sinExpresion: ({ az, m }) => algo(az, m.expresiones, ([expresion, palabra]) => ({ op: 'sinExpresion', expresion, palabra })),
  terminarCapitulo: ({ az }) => ({ op: 'capitulo', capitulo: 1 + az.entero(2), terminado: true }),
  reabrirCapitulo: ({ az }) => ({ op: 'capitulo', capitulo: 1 + az.entero(2), terminado: false }),
  crearTerminos: ({ az, m, nuevo, nombre }) => {
    const existente = m.aLaVista.terminos.length > 0 && az.prob(0.4) ? az.elige(m.aLaVista.terminos) : null
    const terminos = [
      { nombre: nombre(), existente: null, otraForma: az.prob(0.2) },
      ...(az.prob(0.6) ? [{ nombre: `palabra ficticia ${az.entero(9)}`, existente, otraForma: false }] : []),
    ]
    const juntos = terminos.length === 2
    const plan = { ref: az.prob(0.8) ? az.elige(REFS) : null, terminos, familias: juntos && az.prob(0.4) ? [[0, 1] as const] : [], expresiones: juntos && az.prob(0.3) ? [{ expresion: 0, palabra: 1 }] : [] }
    return { op: 'crearTerminos', plan, ids: terminos.map(() => nuevo('t')) }
  },
}
/** La mitad de las ediciones tienen dirección. Cuáles, lo dice su identificador y no el azar: así las historias siguen siendo las que eran. */
const crearEdicion = (id: Id, obraId: Id, titulo: string): Pedido => ({
  op: 'crear', tabla: 'ediciones', id, campos: { obraId, titulo, url: Number(id.slice(1)) % 2 === 1 ? `https://fuentes.invalid/${id}` : '' },
})
const autor = (az: Azar, m: Mirada, p: number): Id | null => (m.aLaVista.autores.length > 0 && az.prob(p) ? az.elige(m.aLaVista.autores) : null)
const dos = (az: Azar, xs: readonly Id[], hacer: (x: Id, y: Id) => Pedido): Pedido | null => {
  const [x, y] = varios(az, xs, 2)
  return x !== undefined && y !== undefined ? hacer(x, y) : null
}

/** Una jugada a propósito sobre lo delicado: lo que otro aparato mandó, vació o unió, lo que se ve «en uso», las uniones de antes. */
function dirigida(mesa: Mesa): Pedido | null {
  const { az, m, memoria, aparato, nuevo, nombre } = mesa
  const seVe = (tabla: Tabla, id: Id): boolean => m.aLaVista[tabla].includes(id)
  const estaEnLaPapelera = (tabla: Tabla, id: Id): boolean => m.enLaPapelera[tabla].includes(id)
  const usar = (tabla: Tabla, id: Id): (Pedido | null)[] => {
    if (estaEnLaPapelera(tabla, id)) return [{ op: 'restaurar', tabla, id }]
    if (!seVe(tabla, id)) return []
    const enUnaDefinicion = (campos: (d: Id) => Pedido): Pedido | null => algo(az, m.aLaVista.definiciones, campos)
    if (tabla === 'terminos') {
      return [
        { op: 'versiculo', termino: id, ref: az.elige(REFS), otraForma: false },
        { op: 'corregir', tabla, id, campos: { nombre: nombre() } },
        enUnaDefinicion((d) => ({ op: 'terminos', id: d, poner: [id], quitar: [] })),
      ]
    }
    if (tabla === 'definiciones') {
      return [
        { op: 'corregir', tabla, id, campos: { cita: cita(az) } },
        algo(az, m.aLaVista.terminos, (t) => ({ op: 'terminos', id, poner: [t], quitar: [] })),
        algo(az, m.enlaces.filter((l) => l.definicion === id), (l) => ({ op: 'preferida', id, termino: l.termino, si: !l.preferida })),
      ]
    }
    if (tabla === 'autores') return [algo(az, m.aLaVista.obras, (o) => ({ op: 'corregir', tabla: 'obras', id: o, campos: { autorId: id } }))]
    if (tabla !== 'obras') return []
    return [
      { op: 'corregir', tabla, id, campos: { titulo: titulo(az) } },
      crearEdicion(nuevo('e'), id, `Edición Ficticia ${az.entero(4)}`),
      enUnaDefinicion((d) => ({ op: 'corregir', tabla: 'definiciones', id: d, campos: { obraId: id, edicionId: null } })),
    ]
  }
  /** Unirlo a otro que se vea: si está «en uso», no se deja, y el error dice qué hacer. */
  const unirA = (tabla: Tabla, id: Id): Pedido | null =>
    tabla === 'ediciones' || tabla === 'definiciones' ? null : algo(az, m.aLaVista[tabla].filter((x) => x !== id), (otro) => ({ op: 'unir', tabla, queda: otro, otros: [id] }))
  const conEdiciones = m.sinUsar('obras').filter((o) => m.edicionesDe(o).length > 0)
  const grupos: [(Pedido | null)[], number][] = [
    [[...memoria.idos.values()].filter((x) => x.aparato !== aparato).flatMap((x) => usar(x.tabla, x.id)), 6],
    [m.enLaPapelera.definiciones.map((id) => ({ op: 'restaurar', tabla: 'definiciones', id })), 2],
    [m.enUso.flatMap(({ tabla, id }): (Pedido | null)[] => [...usar(tabla, id), { op: 'restaurar', tabla, id }, { op: 'mandar', tabla, id }, unirA(tabla, id)]), 2],
    [
      m.sinReferencia.flatMap((id): (Pedido | null)[] => [
        { op: 'corregir', tabla: 'definiciones', id, campos: { cita: cita(az) } },
        algo(az, m.aLaVista.obras, (obraId) => ({ op: 'corregir', tabla: 'definiciones', id, campos: { obraId } })),
      ]),
      2,
    ],
    [
      m.devueltas.flatMap(({ definicion: id, termino, preferida }): (Pedido | null)[] => [
        algo(az, m.aLaVista.terminos.filter((t) => t !== termino), (t) => ({ op: 'terminos', id, poner: [t], quitar: [] })),
        { op: 'preferida', id, termino, si: !preferida },
        { op: 'mandar', tabla: 'terminos', id: termino },
      ]),
      2,
    ],
    // Marcar la que ya se ve como preferida quita el aviso de que hay dos.
    [m.conOtraMarcada.map(({ definicion: id, termino }): Pedido => ({ op: 'preferida', id, termino, si: true })), 3],
    // Marcar otra en un término «en uso»: las que siguen con él, marcadas y sin verse, no pueden salir a la vez al restaurarlo.
    [m.enlaces.filter((l) => !l.preferida && m.enUso.some((x) => x.tabla === 'terminos' && x.id === l.termino)).map((l): Pedido => ({ op: 'preferida', id: l.definicion, termino: l.termino, si: true })), 2],
    // El mismo formulario nuevo, guardado otra vez más tarde: lo que creó puede estar ya en la papelera con lo suyo, o vaciado.
    [memoria.guardados.filter((x) => x.aparato === aparato).slice(-6).map(({ pedido }): Pedido => (az.prob(0.6) ? pedido : { ...pedido, campos: { ...pedido.campos, ...OTRA_COSA[pedido.tabla](az) } })), 2.5],
    [[...conEdiciones.map((id): Pedido => ({ op: 'mandar', tabla: 'obras', id })), ...DOCUMENTOS.flatMap((tabla) => m.enLaPapelera[tabla].map((id): Pedido => ({ op: 'restaurar', tabla, id })))], 1.5],
    [
      memoria.uniones.flatMap(({ queda, otro }): (Pedido | null)[] => {
        if (estaEnLaPapelera('terminos', otro)) return [{ op: 'restaurar', tabla: 'terminos', id: otro }]
        if (seVe('terminos', queda) && seVe('terminos', otro)) return [{ op: 'unir', tabla: 'terminos', queda: otro, otros: [queda] }]
        return seVe('terminos', queda) ? [algo(az, m.aLaVista.terminos.filter((t) => t !== queda), (t) => ({ op: 'unir', tabla: 'terminos', queda: t, otros: [queda] }))] : []
      }),
      2,
    ],
  ]
  const posibles = grupos.map(([pedidos, peso]) => [pedidos.filter((p) => p !== null), peso] as const).filter(([pedidos]) => pedidos.length > 0)
  return posibles.length > 0 ? az.elige(segunPeso(az, posibles)) : null
}

/**
 * Lo que hacen dos aparatos a la vez sobre lo mismo, sin saber el uno del otro, y que choca; y, quizá, lo que hace después con ello quien
 * recibe la copia. Jugando cada uno por su lado casi nunca coinciden.
 */
interface Choque {
  uno: Pedido[]
  otro: Pedido[]
  luego?: (m: Mirada) => Pedido | null
}
function choque(az: Azar, uno: Mirada, otro: Mirada, nuevo: (letra: string) => Id): Choque | null {
  const comunes = (tabla: Tabla): Id[] => uno.aLaVista[tabla].filter((id) => otro.aLaVista[tabla].includes(id))
  const enlaces = uno.enlaces.filter((l) => otro.enlaces.some((x) => x.definicion === l.definicion && x.termino === l.termino))
  const [x, y, z] = varios(az, comunes('terminos'), 3)
  /** Dos enlaces distintos que se parecen en algo: uno para cada aparato. */
  const dosDe = (vale: (a: Enlazado, b: Enlazado) => boolean): readonly [Enlazado, Enlazado] | undefined =>
    algoDe(az, enlaces.flatMap((a) => enlaces.filter((b) => a !== b && vale(a, b)).map((b) => [a, b] as const)))
  const unir = (queda: Id, otra: Id): Pedido => ({ op: 'unir', tabla: 'terminos', queda, otros: [otra] })
  const quitar = (l: Enlazado): Pedido => ({ op: 'terminos', id: l.definicion, poner: [], quitar: [l.termino] })
  const marcar = (l: Enlazado, si = true): Pedido => ({ op: 'preferida', id: l.definicion, termino: l.termino, si })
  const corregir = (id: Id): Pedido => ({ op: 'corregir', tabla: 'definiciones', id, campos: { cita: cita(az) } })
  const crearDefinicion = (t: Id, campos: object = {}): Pedido => ({ op: 'crear', tabla: 'definiciones', id: nuevo('d'), campos: { cita: cita(az), ...campos }, en: { [t]: az.prob(0.3) } })
  const enlaceDe = (m: Mirada, vale: (l: Enlazado) => boolean): Enlazado | undefined => algoDe(az, m.enlaces.filter(vale))
  const ref = az.elige(REFS)

  /** Seguir trabajando con un término que el otro borra. */
  const seguirCon = (t: Id): Pedido => {
    const suya = enlaceDe(otro, (l) => l.termino === t)
    const cosas: Pedido[] = [crearDefinicion(t), ...(suya ? [corregir(suya.definicion)] : [])]
    if (otro.version === 1) return az.elige(cosas)
    const palabra = y ?? z
    return az.elige<Pedido>([...cosas, { op: 'versiculo', termino: t, ref, otraForma: az.prob(0.3) }, ...(palabra ? [{ op: 'expresion', expresion: t, palabra } as const] : [])])
  }
  const enCualquiera: (() => Choque | null)[] = [
    // Uno lo manda a la papelera y el otro sigue con ello. Y con lo que queda «en uso» se vuelve a trabajar.
    () =>
      x
        ? {
            uno: [{ op: 'mandar', tabla: 'terminos', id: x }],
            otro: [seguirCon(x)],
            luego: () => az.elige<Pedido>([
              { op: 'restaurar', tabla: 'terminos', id: x },
              { op: 'crearTerminos', plan: { ref, terminos: [{ nombre: '', existente: x, otraForma: false }], familias: [], expresiones: [] }, ids: [nuevo('t')] },
              crearDefinicion(x),
            ]),
          }
        : null,
    () => {
      const l = algoDe(az, enlaces)
      if (!l) return null
      return { uno: [{ op: 'mandar', tabla: 'definiciones', id: l.definicion }], otro: [otro.version === 2 ? az.elige([corregir(l.definicion), marcar(l, !l.preferida), ...(y && y !== l.termino ? [{ op: 'terminos', id: l.definicion, poner: [y], quitar: [] } as const] : [])]) : corregir(l.definicion)] }
    },
    // Borra un documento y su autor, y el otro lo usa.
    () => {
      const obra = algoDe(az, comunes('obras').filter((id) => uno.sinUsar('obras').includes(id)))
      if (!obra || !x) return null
      const autorId = uno.autorDe(obra)
      const solo = autorId !== null && uno.aLaVista.autores.includes(autorId) && uno.obrasDe(autorId).length === 1
      return {
        uno: [{ op: 'mandar', tabla: 'obras', id: obra }, ...(solo ? [{ op: 'mandar', tabla: 'autores', id: autorId } as const] : [])],
        otro: [az.prob(0.5) ? crearDefinicion(x, { obraId: obra }) : crearEdicion(nuevo('e'), obra, 'Edición Ficticia 5')],
      }
    },
    // Los dos dicen de qué término es una definición, y no dicen lo mismo; o uno se la quita a uno que el otro une a otro.
    () => {
      const l = algoDe(az, enlaces.filter((e) => e.termino !== x && e.termino !== y))
      if (!l || !x || !y) return null
      const deLa2 = otro.version === 2 ? [marcar(l, !l.preferida), unir(y, l.termino)] : []
      return { uno: [cambiarElTermino(uno, l.definicion, x, l.termino)], otro: [az.elige([cambiarElTermino(otro, l.definicion, y, l.termino), ...deLa2])] }
    },
  ]
  const conLas2: (() => Choque | null)[] = [
    // Le quitan a la misma definición dos términos distintos: se queda sin ninguno, y se le devuelve uno.
    () => {
      const dos = dosDe((a, b) => a.definicion === b.definicion)
      if (!dos) return null
      const luego = (m: Mirada): Pedido | null => {
        const l = enlaceDe(m, (e) => e.definicion === dos[0].definicion)
        return l ? az.elige([marcar(l, !l.preferida), quitar(l), ...(z ? [{ op: 'terminos', id: l.definicion, poner: [z], quitar: [] } as const] : [])]) : null
      }
      return { uno: [quitar(dos[0])], otro: [quitar(dos[1])], luego }
    },
    // Marcan dos preferidas del mismo término; y después la que gana se marca otra vez, pierde la marca, deja de estar ahí o cambia de acepción.
    () => {
      const dos = dosDe((a, b) => a.termino === b.termino && uno.acepcionDe(a.definicion) === uno.acepcionDe(b.definicion))
      if (!dos) return null
      const luego = (m: Mirada): Pedido | null => {
        const l = enlaceDe(m, (e) => e.termino === dos[0].termino && e.preferida)
        if (!l) return null
        return az.elige<Pedido>([marcar(l), marcar(l, false), quitar(l), { op: 'mandar', tabla: 'definiciones', id: l.definicion }, { op: 'corregir', tabla: 'definiciones', id: l.definicion, campos: { acepcion: 'otra' } }])
      }
      return { uno: [marcar(dos[0])], otro: [marcar(dos[1])], luego }
    },
    // Unen los mismos dos al revés, o el mismo a dos distintos.
    () => (x && y ? { uno: [unir(x, y)], otro: [unir(y, x)], luego: () => ({ op: 'restaurar', tabla: 'terminos', id: az.elige([x, y]) }) } : null),
    () => (x && y && z ? { uno: [unir(y, x)], otro: [unir(z, x)], luego: () => az.elige<Pedido>([{ op: 'restaurar', tabla: 'terminos', id: x }, unir(z, y)]) } : null),
    // Una definición está en los dos que uno une, y el otro la quita del que queda; o la quita quien une otro a ese, y le llega por un tercero.
    () => {
      const dos = dosDe((a, b) => a.definicion === b.definicion)
      const medio = dos && comunes('terminos').find((t) => t !== dos[0].termino && t !== dos[1].termino)
      if (!dos) return null
      const [llega, queda] = [dos[0].termino, dos[1].termino]
      if (!medio || az.prob(0.5)) return { uno: [quitar(dos[1])], otro: [unir(queda, llega)] }
      return { uno: [unir(queda, medio), quitar(dos[1])], otro: [unir(medio, llega)] }
    },
    // Lo ponen y lo quitan, o lo ponen de las dos formas.
    () => {
      if (!x) return null
      const otraCosa: Pedido = az.prob(0.5) ? { op: 'versiculo', termino: x, ref, otraForma: true } : { op: 'sinVersiculo', termino: x, ref }
      return { uno: [{ op: 'versiculo', termino: x, ref, otraForma: false }], otro: [otraCosa], luego: () => ({ op: 'sinVersiculo', termino: x, ref }) }
    },
  ]
  const clases = uno.version === 2 && otro.version === 2 ? [...enCualquiera, ...conLas2] : enCualquiera
  for (let intento = 0; intento < 3; intento++) {
    const c = az.elige(clases)()
    if (c) return c
  }
  return null
}
const algoDe = <T>(az: Azar, xs: readonly T[]): T | undefined => (xs.length > 0 ? az.elige(xs) : undefined)

// ---------------------------------------------------------------------------
// La historia
// ---------------------------------------------------------------------------

const DIA = 86_400_000
const RELOJES = { casiIguales: [0, 0, 0, 2, -3, 7, -11], conDias: [0, DIA, -DIA, 3 * DIA + 17, -5 * DIA - 3, 2 * DIA, -2 * DIA], parados: [-DIA] }
const RATOS = { casiIguales: [0, 0, 0, 1, 1, 2, 5, 20], conDias: [0, 0, 1, 1000, 60_000, 3_600_000], parados: [1] }
const P_ACTUALIZAR = 0.07
const P_COPIAR = 0.12
const P_IMPORTAR = 0.2
const P_CHOCAR = 0.08
const P_REPETIR = 0.05
const P_DOS_VECES = 0.06
/** En qué parte de las importaciones en las que algo deja de verse se recupera alguna de esas cosas. */
const P_RECUPERAR = 0.4
/** Lo que cambia en un formulario entre guardarlo una vez y otra. */
const OTRA_COSA: Record<Tabla, (az: Azar) => object> = {
  terminos: (az) => ({ variantes: [`variante ${az.entero(3)}`] }),
  autores: (az) => ({ nombre: `Autor Ficticio ${az.entero(4)}` }),
  obras: (az) => ({ titulo: titulo(az) }),
  ediciones: (az) => ({ titulo: `Edición Ficticia ${az.entero(4)}` }),
  definiciones: (az) => ({ cita: cita(az) }),
}

/** Inventa la historia y la va haciendo; `mirar` ve cada paso y, al final, queda el mundo. */
export function inventar(perfil: Perfil, semilla: number, alPasar: (paso: Paso, mundo: Mundo) => void = () => {}): { historia: Historia; mundo: Mundo } {
  const o: Opciones = PERFILES[perfil]
  const az = crearAzar(semilla)
  const clase = o.dias ? 'conDias' : o.parados ? 'parados' : 'casiIguales'
  const intensa = o.pesos !== 'mixtos' || semilla % 2 === 0
  const version = az.prob(o.v1 ?? 0.5) ? 1 : 2
  const cuantos = o.aparatos ?? (semilla % 3 === 0 ? 4 : 3)
  const sucesos: Suceso[] = []
  const historia: Historia = { titulo: `Perfil «${perfil}», semilla ${semilla}`, aparatos: Array.from({ length: cuantos }, () => ({ version, desfase: az.elige(RELOJES[clase]) })), sucesos }
  const mundo = crearMundo(historia)
  const memoria: Memoria = { uniones: [], idos: new Map(), guardados: [] }

  const usados = new Set<Id>()
  const nuevo = (letra: string): Id => {
    // Al azar, para que el orden de los identificadores no sea el de creación: varios empates se deciden por él.
    for (;;) {
      const id = `${letra}${10 + az.entero(90 + usados.size * 10)}`
      if (!usados.has(id)) return usados.add(id), id
    }
  }
  const nombre = (): string => `nombre ficticio ${o.pesos === 'uniones' ? 0 : az.entero(6)}`
  let hora = o.dias ? 1_700_000_000_000 : 1000
  type SinHora<S> = S extends Suceso ? Omit<S, 'hora'> : never
  const emitir = (suceso: SinHora<Suceso>, suAzar = az): void => {
    const s = { ...suceso, hora: (hora += suAzar.elige(RATOS[clase])) } as Suceso
    const antes = mundo.aparatos[s.aparato]!
    sucesos.push(s)
    const paso = suceder(mundo, s, sucesos.length - 1)
    if (s.que === 'gesto' && paso?.que !== 'negado') recordar(memoria, s.pedido, s.aparato, antes)
    if (paso) alPasar(paso, mundo)
    if (paso?.que === 'importar') recuperar(paso)
  }
  /** Otro vació algo que aquí se veía, y el dueño recupera una de esas cosas, o dos. Con su propio azar: donde no pasa, la historia es la de siempre. */
  const azAlRecuperar = crearAzar(semilla + 1_000_000_007)
  const recuperar = ({ aparato, antes, despues }: Extract<Paso, { que: 'importar' }>): void => {
    const seVan = lasQueDejanDeVerse(antes.calculo, despues.calculo)
    if (seVan.length === 0 || !azAlRecuperar.prob(P_RECUPERAR)) return
    for (const [tabla, id] of varios(azAlRecuperar, seVan, azAlRecuperar.elige([1, 1, 2]))) emitir({ que: 'gesto', aparato, pedido: { op: 'recuperar', tabla, id } }, azAlRecuperar)
  }

  /** Lo siguiente que hace el dueño en ese aparato. */
  const pesos = o.pesos === 'mixtos' && intensa ? INTENSOS : PESOS[o.pesos]
  const pDirigida = { mixtos: o.dano ? 0.2 : 0.05, uniones: 0.05, vaciados: 0.22, nuevos: 0.3, solo: 0.3, soloRecupera: 0.3 }[o.pesos]
  const jugar = (aparato: number): void => {
    const a = mundo.aparatos[aparato]!
    const mesa: Mesa = { az, m: mirar(a), nuevo, nombre, memoria, aparato }
    const suyos = Object.entries(a.version === 2 ? pesos : intensa ? INTENSOS_EN_V1 : EN_V1).filter(([, peso]) => peso > 0)
    let pedido = a.version === 2 && az.prob(pDirigida) ? dirigida(mesa) : null
    for (let intento = 0; !pedido && intento < 6; intento++) pedido = JUGADAS[segunPeso(az, suyos)]!(mesa)
    // El borrador de un formulario que ya se guardó desde otra pestaña: propone un identificador que está usado, quizá en la papelera.
    if (a.version === 2 && pedido?.op === 'crear' && az.prob(P_REPETIR)) pedido = { ...pedido, id: algoDe(az, [...a.crudo[pedido.tabla].keys()]) ?? pedido.id }
    const hecho = pedido ?? JUGADAS.crearTermino!(mesa)!
    emitir({ que: 'gesto', aparato, pedido: hecho })
    // Guarda otra vez el mismo formulario nuevo, tal cual o con algo cambiado: se guarda sobre lo que creó, como en la versión 1.
    if (hecho.op === 'crear' && az.prob(P_DOS_VECES)) emitir({ que: 'gesto', aparato, pedido: az.prob(0.5) ? hecho : { ...hecho, campos: { ...hecho.campos, ...OTRA_COSA[hecho.tabla](az) } } })
    if (pedido?.op === 'vaciarGlosario' && mundo.copias.size > 0 && az.prob(0.75)) importar(aparato)
  }
  const importar = (aparato: number): void => emitir({ que: 'importar', aparato, copia: az.elige([...mundo.copias.keys()]) })
  /** Con un solo aparato, las copias son suyas y de la versión 2: las de la 1 traen lo que ella, al vaciar, borró de verdad (apartado 14). */
  const suyasDeLa2 = (): string[] => [...mundo.copias].filter(([, c]) => c.version === 2).map(([nombre]) => nombre)
  const copiar = (aparato: number, sin?: [TablaGuardada, string][]): void => emitir({ que: 'copiar', aparato, copia: `${mundo.copias.size + 1}`, ...(sin && { sin }) })
  /** Dos aparatos chocan y se pasan las copias: los dos, o solo uno, y a veces después de vaciar la papelera. */
  const chocar = (uno: number, otro: number): boolean => {
    const c = uno !== otro ? choque(az, mirar(mundo.aparatos[uno]!), mirar(mundo.aparatos[otro]!), nuevo) : null
    if (!c) return false
    for (const pedido of c.uno) emitir({ que: 'gesto', aparato: uno, pedido })
    if (az.prob(0.3)) emitir({ que: 'gesto', aparato: uno, pedido: { op: 'vaciar' } })
    for (const pedido of c.otro) emitir({ que: 'gesto', aparato: otro, pedido })
    for (const [de, a] of az.prob(0.5) ? [[uno, otro], [otro, uno]] as const : [[uno, otro]] as const) {
      copiar(de)
      emitir({ que: 'importar', aparato: a, copia: `${mundo.copias.size}` })
      const pedido = az.prob(0.6) ? c.luego?.(mirar(mundo.aparatos[a]!)) : null
      if (pedido) emitir({ que: 'gesto', aparato: a, pedido })
    }
    return true
  }

  /** Uno manda a la papelera un término, el otro lo recibe, y los dos la vacían: en la suya cada uno ve también lo que le había puesto él. */
  const vaciarLosDos = (uno: number, otro: number): boolean => {
    const [m, n] = [mirar(mundo.aparatos[uno]!), mirar(mundo.aparatos[otro]!)]
    const id = algoDe(az, m.aLaVista.terminos.filter((t) => n.aLaVista.terminos.includes(t)))
    if (uno === otro || !id) return false
    const suya = (): Pedido => ({ op: 'crear', tabla: 'definiciones', id: nuevo('d'), campos: { cita: cita(az) }, en: { [id]: false } })
    if (az.prob(0.5)) emitir({ que: 'gesto', aparato: uno, pedido: suya() })
    emitir({ que: 'gesto', aparato: otro, pedido: suya() })
    emitir({ que: 'gesto', aparato: uno, pedido: { op: 'mandar', tabla: 'terminos', id } })
    copiar(uno)
    emitir({ que: 'importar', aparato: otro, copia: `${mundo.copias.size}` })
    for (const aparato of [uno, otro]) emitir({ que: 'gesto', aparato, pedido: { op: 'vaciar' } })
    copiar(otro)
    emitir({ que: 'importar', aparato: uno, copia: `${mundo.copias.size}` })
    return true
  }

  base(emitir, nuevo, nombre, intensa, version)
  for (let i = (intensa ? 0 : 3) + az.entero(6); i > 0; i--) jugar(0)
  if (cuantos > 1) copiar(0)
  for (let aparato = 1; aparato < cuantos; aparato++) emitir({ que: 'importar', aparato, copia: '1' })

  for (let i = (22 + (semilla % 5) * 6) * (o.larga ? 3 : 1); i > 0; i--) {
    const aparato = az.entero(cuantos)
    const a = mundo.aparatos[aparato]!
    const x = az()
    if (a.version === 1 && !o.sinActualizar && az.prob(P_ACTUALIZAR)) emitir({ que: 'actualizar', aparato })
    else if (cuantos === 1) {
      if (a.version === 2 && x < 0.04) copiar(aparato)
      else if (a.version === 2 && x < 0.1 && suyasDeLa2().length > 0) emitir({ que: 'importar', aparato, copia: az.elige(suyasDeLa2()) })
      else jugar(aparato)
    }
    else if (o.dano && az.prob(o.dano)) {
      const otro = az.entero(cuantos)
      copiar(aparato, unasFilas(az, a, mundo.aparatos[otro]!))
      if (otro !== aparato && az.prob(0.7)) emitir({ que: 'importar', aparato: otro, copia: `${mundo.copias.size}` })
    }
    else if (x < P_COPIAR) copiar(aparato)
    else if (x < P_COPIAR + P_IMPORTAR + (o.pesos === 'uniones' ? 0.08 : 0)) importar(aparato)
    else if (!az.prob(o.chocan ?? P_CHOCAR) || !(az.prob(0.1) ? vaciarLosDos : chocar)(aparato, az.entero(cuantos))) jugar(aparato)
  }
  return { historia, mundo }
}

/** Con lo que empieza el primer aparato: dos términos o, si la historia es intensa, un poco de todo. */
function base(emitir: (s: { que: 'gesto'; aparato: number; pedido: Pedido }) => void, nuevo: (letra: string) => Id, nombre: () => string, intensa: boolean, version: 1 | 2): void {
  const crear = (tabla: Tabla, id: Id, campos: object, en?: Puestos): Id => {
    emitir({ que: 'gesto', aparato: 0, pedido: { op: 'crear', tabla, id, campos, ...(en && { en }) } })
    return id
  }
  const [t1, t2] = [crear('terminos', nuevo('t'), { nombre: nombre() }), crear('terminos', nuevo('t'), { nombre: nombre() })]
  if (!intensa) return
  const t3 = crear('terminos', nuevo('t'), { nombre: nombre(), variantes: ['variante 0'] })
  const [autorId, otroAutor] = [crear('autores', nuevo('a'), { nombre: 'Autor Ficticio 0' }), crear('autores', nuevo('a'), { nombre: 'Autor Ficticio 1' })]
  const obraId = crear('obras', nuevo('o'), { titulo: 'Obra Ficticia 0', autorId, url: 'https://fuentes.invalid/0' })
  const otraObra = crear('obras', nuevo('o'), { titulo: 'Obra Ficticia 1', autorId: otroAutor, promulgadoPorId: autorId })
  const edicionId = nuevo('e')
  emitir({ que: 'gesto', aparato: 0, pedido: crearEdicion(edicionId, obraId, 'Edición Ficticia 0') })
  crear('definiciones', nuevo('d'), { cita: 'Cita ficticia 0.', obraId, edicionId }, { [t1]: true })
  crear('definiciones', nuevo('d'), { cita: 'Cita ficticia 1.' }, version === 1 ? { [t1]: false } : { [t1]: false, [t2]: false })
  crear('definiciones', nuevo('d'), { cita: 'Cita ficticia 2.', obraId: otraObra }, { [t3]: false })
  if (version === 1) return
  for (const pedido of [{ op: 'familia', uno: t1, otro: t2 }, { op: 'familia', uno: t2, otro: t3 }, { op: 'expresion', expresion: t1, palabra: t3 }] as const) emitir({ que: 'gesto', aparato: 0, pedido })
}

/**
 * Las filas que le faltan a una copia dañada: de las que aún no tiene quien la va a recibir, que las otras no se notarían; y, si es un enlace, a
 * veces todos los de esa definición.
 */
function unasFilas(az: Azar, de: Aparato, para: Aparato): [TablaGuardada, string][] {
  const [suyo, tiene] = [crudoDe(de), crudoDe(para)]
  const enSuVersion = de.version === 1 ? ([...TABLAS, 'marcas'] as const) : TODAS_LAS_TABLAS
  const nuevas = enSuVersion.map((tabla) => [tabla, [...filas(suyo, tabla).keys()].filter((id) => !filas(tiene, tabla).has(id))] as const).filter(([, ids]) => ids.length > 0)
  if (nuevas.length === 0) return [...suyo.terminos.keys()].slice(0, 1).map((id) => ['terminos', id])
  return Array.from({ length: 1 + az.entero(3) }, () => az.elige(nuevas)).flatMap(([tabla, ids]): [TablaGuardada, string][] => {
    const id = az.elige(ids)
    const definicion = id.slice(0, id.lastIndexOf('~') + 1)
    return tabla === 'enlaces' && az.prob(0.5) ? ids.filter((x) => x.startsWith(definicion)).map((x) => [tabla, x]) : [[tabla, id]]
  })
}

function recordar({ uniones, idos, guardados }: Memoria, p: Pedido, aparato: number, antes: Aparato): void {
  const seFue = (tabla: Tabla, id: Id) => idos.set(`${tabla}:${id}`, { tabla, id, aparato })
  if (p.op === 'crear' && !guardados.some((x) => x.pedido.id === p.id)) guardados.push({ aparato, pedido: p })
  if (p.op === 'mandar') seFue(p.tabla, p.id)
  if (p.op === 'unir') for (const otro of p.otros) {
    seFue(p.tabla, otro)
    if (p.tabla === 'terminos') uniones.push({ queda: p.queda, otro })
  }
  if (p.op === 'vaciar') {
    const { enLaPapelera } = mirar(antes)
    for (const tabla of TABLAS) for (const id of enLaPapelera[tabla]) seFue(tabla, id)
  }
}
