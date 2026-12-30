/**
 * Qué cambia entre dos vistas, dicho como lo vería el dueño. De aquí sale lo que anuncia una pregunta antes de hacer algo
 * (comparando lo que se ve con lo que se vería) y lo que cuenta el informe de una importación.
 *
 * Solo está lo que cambia, y en un orden que no depende del de los datos.
 */
import type { Ref } from '../../dominio/biblia/libros'
import { clave } from '../../dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../dominio/tipos'
import { nombreDe } from './avisos'
import { crearConsultas } from './consultas'
import { claveDeFicha, idVersiculo, iguales, partirClave, porTexto } from './crudo'
import type { Apunte, Calculo, Enlace, Registro, VersiculoDeTermino } from './tipos'

/**
 * Dónde está una ficha para el dueño: viva; «en uso», que está en la papelera o vaciada pero se sigue viendo porque otra
 * cosa la necesita; en la papelera, sola o con lo suyo; o en ningún sitio.
 */
export type Situacion = 'viva' | 'en uso' | 'papelera' | 'no se ve'

export interface CambioDeFicha {
  tabla: Tabla
  id: Id
  /** Para nombrarla: el nombre, el título o el principio de la cita. Si ya no se ve, el que tenía. */
  nombre: string
  antes: Situacion
  despues: Situacion
  /** Este aparato no sabía nada de ella. */
  nueva: boolean
  /** Los campos que se ven distintos. */
  campos: readonly string[]
}

export interface Efecto {
  fichas: readonly CambioDeFicha[]
  /** Definiciones que empiezan a verse en un término, o que dejan de verse en él. */
  enlaces: readonly { definicionId: Id; terminoId: Id; aparece: boolean }[]
  /** Términos y acepciones en los que se ve otra preferida; null, ninguna. */
  preferidas: readonly { terminoId: Id; acepcion: string; antes: Id | null; despues: Id | null }[]
  /** Versículos en los que se ve un término con otra forma que antes; null, que no está. */
  versiculos: readonly (Ref & { terminoId: Id; antes: Forma | null; despues: Forma | null })[]
  /** Términos que se ven en otra familia: los demás de la suya, antes y después. */
  familias: readonly { terminoId: Id; antes: readonly Id[]; despues: readonly Id[] }[]
  expresiones: readonly { expresionId: Id; palabraId: Id; aparece: boolean }[]
  capitulos: readonly { libro: string; capitulo: number; terminado: boolean }[]
}
export type Forma = 'misma' | 'otra'

export function situacionDe({ visto, derivado }: Calculo, tabla: Tabla, id: Id): Situacion {
  const ficha: Registro | undefined = visto[tabla].get(id)
  if (!ficha) return 'no se ve'
  if (ficha.borradoEn !== null) return 'papelera'
  return derivado.porNecesidad.has(claveDeFicha(tabla, id)) ? 'en uso' : 'viva'
}

/** ¿Se ve viva, por lo que sea? */
export const estaALaVista = ({ visto }: Calculo, tabla: Tabla, id: Id): boolean => visto[tabla].get(id)?.borradoEn === null

/** ¿Se ve esa definición en ese término? */
export const enlaceALaVista = (c: Calculo, l: Enlace): boolean =>
  l.borradoEn === null && estaALaVista(c, 'terminos', l.terminoId) && estaALaVista(c, 'definiciones', l.definicionId)

/** Donde solo puede haber una preferida: un término y una acepción. */
export const grupoDe = (terminoId: Id, acepcion: string): string => `${terminoId} ${clave(acepcion)}`

export const acepcionDe = ({ visto }: Calculo, l: Enlace): string => visto.definiciones.get(l.definicionId)?.acepcion ?? ''

/** En qué grupo se ve ese enlace como el preferido. En ninguno, null. */
export function grupoDePreferida(c: Calculo, idDeEnlace: string): string | null {
  const l = c.visto.enlaces.get(idDeEnlace)
  return l?.preferida && enlaceALaVista(c, l) ? grupoDe(l.terminoId, acepcionDe(c, l)) : null
}

/** Las preferidas que se ven, por su grupo. */
export function preferidasDe(c: Calculo): Map<string, Enlace> {
  const preferidas = new Map<string, Enlace>()
  for (const l of c.visto.enlaces.values()) {
    const grupo = grupoDePreferida(c, l.id)
    if (grupo !== null) preferidas.set(grupo, l)
  }
  return preferidas
}

export function efectoDe(antes: Calculo, despues: Calculo): Efecto {
  const cambian = fichas(antes, despues)
  const seVe = (s: Situacion) => s === 'viva' || s === 'en uso'
  const mudadas = new Set(cambian.filter((f) => seVe(f.antes) !== seVe(f.despues)).map((f) => f.id))

  const apuntes = <A extends Apunte>(tablaDe: (c: Calculo) => ReadonlyMap<string, A>, une: (a: A) => readonly [Tabla, Id][]) =>
    losQueCambian(antes, despues, mudadas, tablaDe, une)
  const enlaces = apuntes(({ visto }) => visto.enlaces, (l) => [['terminos', l.terminoId], ['definiciones', l.definicionId]])
  const susVersiculos = apuntes(({ visto }) => visto.versiculos, (a) => [['terminos', a.terminoId]])
  const expresiones = apuntes(({ visto }) => visto.expresiones, (x) => [['terminos', x.expresionId], ['terminos', x.palabraId]])
  const capitulos = apuntes(({ visto }) => visto.capitulos, () => [])
  return {
    fichas: cambian,
    enlaces: enlaces.map(({ apunte: { definicionId, terminoId }, aparece }) => ({ definicionId, terminoId, aparece })),
    preferidas: preferidas(antes, despues),
    versiculos: versiculos(antes, despues, susVersiculos.map(({ apunte }) => apunte)),
    familias: familias(antes, despues),
    expresiones: expresiones.map(({ apunte: { expresionId, palabraId }, aparece }) => ({ expresionId, palabraId, aparece })),
    capitulos: capitulos.map(({ apunte: { libro, capitulo }, aparece }) => ({ libro, capitulo, terminado: aparece })),
  }
}

/**
 * Los apuntes que se ven en una de las dos vistas y no en la otra. `une` dice qué fichas une: tienen que verse todas. `mudadas`: las
 * que empiezan o dejan de verse. Casi todos los apuntes son el mismo en las dos vistas y unen lo de siempre: esos no se miran más.
 */
function losQueCambian<A extends Apunte>(
  antes: Calculo,
  despues: Calculo,
  mudadas: ReadonlySet<Id>,
  tablaDe: (c: Calculo) => ReadonlyMap<string, A>,
  une: (a: A) => readonly [Tabla, Id][],
): { apunte: A; aparece: boolean }[] {
  const seVe = (c: Calculo, a: A | undefined): boolean => a?.borradoEn === null && une(a).every(([tabla, id]) => estaALaVista(c, tabla, id))
  const losQueSoloSeVenEn = (esta: Calculo, otra: Calculo): A[] => {
    const deLaOtra = tablaDe(otra)
    return [...tablaDe(esta).values()].filter((a) => {
      const b = deLaOtra.get(a.id)
      if (a === b && !(mudadas.size > 0 && une(a).some(([, id]) => mudadas.has(id)))) return false
      return seVe(esta, a) && !seVe(otra, b)
    })
  }
  const seVan = losQueSoloSeVenEn(antes, despues).map((apunte) => ({ apunte, aparece: false }))
  const aparecen = losQueSoloSeVenEn(despues, antes).map((apunte) => ({ apunte, aparece: true }))
  return [...seVan, ...aparecen].sort((x, y) => porTexto(x.apunte.id, y.apunte.id))
}

/** Lo que no es contenido que se vea: las fechas internas, la existencia y los dos campos que quedan de la versión 1. */
const NO_SE_VEN = new Set(['id', 'creadoEn', 'actualizadoEn', 'existeEn', 'borradoEn', 'unidoA', 'contenidoEn', 'terminoId', 'preferida'])

/** Los campos de contenido en los que se distinguen dos fichas. */
export function camposDistintos(a: Registro, b: Registro): string[] {
  const deA = a as unknown as Record<string, unknown> // un registro es también un objeto cualquiera: aquí se miran todos sus campos
  const deB = b as unknown as Record<string, unknown>
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !NO_SE_VEN.has(k) && !iguales(deA[k], deB[k]))
}

function fichas(antes: Calculo, despues: Calculo): CambioDeFicha[] {
  // Casi todas son la misma en las dos vistas: solo pueden haber cambiado las que se ven por necesidad, que no lo dicen ellas.
  const enUso = new Set([antes, despues].flatMap(({ derivado }) => [...derivado.porNecesidad.keys()]).map((k) => partirClave(k).id))
  const cambios: CambioDeFicha[] = []
  for (const tabla of TABLAS) {
    const suyos: CambioDeFicha[] = []
    for (const id of new Set([...antes.visto[tabla].keys(), ...despues.visto[tabla].keys()])) {
      const a: Registro | undefined = antes.visto[tabla].get(id)
      const b: Registro | undefined = despues.visto[tabla].get(id)
      if (a === b && !enUso.has(id)) continue
      const cambio = {
        antes: situacionDe(antes, tabla, id),
        despues: situacionDe(despues, tabla, id),
        campos: a && b && a !== b ? camposDistintos(a, b) : [],
      }
      if (cambio.antes === cambio.despues && cambio.campos.length === 0) continue
      const nombre = nombreDe(b ? despues.visto : antes.visto, tabla, id)
      suyos.push({ tabla, id, nombre, nueva: !a && antes.visto.marcas.get(id)?.tabla !== tabla, ...cambio })
    }
    cambios.push(...suyos.sort((x, y) => porTexto(x.id, y.id)))
  }
  return cambios
}

function preferidas(antes: Calculo, despues: Calculo): Efecto['preferidas'] {
  const deAntes = preferidasDe(antes)
  const deDespues = preferidasDe(despues)
  return [...new Set([...deAntes.keys(), ...deDespues.keys()])].sort().flatMap((grupo) => {
    const a = deAntes.get(grupo)
    const b = deDespues.get(grupo)
    if (a?.definicionId === b?.definicionId) return []
    const { terminoId, acepcion } = b ? { ...b, acepcion: acepcionDe(despues, b) } : { terminoId: a?.terminoId ?? '', acepcion: a ? acepcionDe(antes, a) : '' }
    return [{ terminoId, acepcion, antes: a?.definicionId ?? null, despues: b?.definicionId ?? null }]
  })
}

/** Con qué forma se ve un término en cada versículo en el que empieza o deja de verse alguna de sus dos formas. */
function versiculos(antes: Calculo, despues: Calculo, cambian: readonly VersiculoDeTermino[]): Efecto['versiculos'] {
  const seVe = (c: Calculo, id: string): boolean => {
    const a = c.visto.versiculos.get(id)
    return a?.borradoEn === null && estaALaVista(c, 'terminos', a.terminoId)
  }
  /** Si está puesto con la misma forma y con otra, vale la misma (consultas.ts). */
  const forma = (c: Calculo, a: VersiculoDeTermino): Forma | null => {
    if (seVe(c, idVersiculo(a.terminoId, a, false))) return 'misma'
    return seVe(c, idVersiculo(a.terminoId, a, true)) ? 'otra' : null
  }
  const cambios = new Map<string, Efecto['versiculos'][number]>()
  for (const a of cambian) {
    const { terminoId, libro, capitulo, versiculo } = a
    const cambio = { terminoId, libro, capitulo, versiculo, antes: forma(antes, a), despues: forma(despues, a) }
    if (cambio.antes !== cambio.despues) cambios.set(idVersiculo(terminoId, a, false), cambio)
  }
  return [...cambios].sort(([x], [y]) => porTexto(x, y)).map(([, cambio]) => cambio)
}

function familias(antes: Calculo, despues: Calculo): Efecto['familias'] {
  /** Cada término que se ve en una familia → todos los que se ven en ella. */
  const deCadaUno = (c: Calculo) => {
    const { familiaDe } = crearConsultas(c)
    const suyas = new Map<Id, readonly Id[]>()
    for (const { a, b } of c.visto.familias.values()) {
      for (const t of [a, b]) {
        if (suyas.has(t)) continue
        const familia = [t, ...familiaDe(t)].sort()
        if (familia.length > 1) for (const x of familia) suyas.set(x, familia)
      }
    }
    return suyas
  }
  const deAntes = deCadaUno(antes)
  const deDespues = deCadaUno(despues)
  return [...new Set([...deAntes.keys(), ...deDespues.keys()])].sort().flatMap((terminoId) => {
    const a = deAntes.get(terminoId) ?? []
    const b = deDespues.get(terminoId) ?? []
    const sinEl = (familia: readonly Id[]) => familia.filter((x) => x !== terminoId)
    return iguales(a, b) ? [] : [{ terminoId, antes: sinEl(a), despues: sinEl(b) }]
  })
}
