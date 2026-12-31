/**
 * Una línea del informe de una importación: qué lleva, cómo se dice y contra qué se compara. Las escriben informe-perdidas.ts e
 * informe-cambios.ts; las junta y las ordena informe.ts.
 */
import type { Id, Tabla } from '../dominio/tipos'
import type { Problema } from '../dominio/validacion'
import { nombreDe } from './nucleo/avisos'
import { crearConsultas, type Consultas } from './nucleo/consultas'
import { borradaDesde, claveDeFicha, estadoGuardado, existenciaDe, iguales, marcaDe } from './nucleo/crudo'
import { efectoDe, situacionDe, type CambioDeFicha, type Efecto, type Situacion } from './nucleo/efecto'
import type { Gesto } from './nucleo/escritura'
import type { Foto } from './nucleo/informe-union'
import type { ClaseDeAviso, ClaveDeFicha, Crudo, Registro } from './nucleo/tipos'

/** Una ficha, con lo que hace falta para enseñarla o enlazarla. */
export interface Nombrada {
  tabla: Tabla
  id: Id
  /** El que tiene o, si ya no se ve, el que tenía. */
  nombre: string
  /** Dónde está ahora: si se ve (viva o «en uso»), se puede enlazar; si está en la papelera, está allí. */
  donde: Situacion
}

/** Un dato del dueño que ahora dice otra cosa, con los dos textos enteros. Vacío: no decía o no dice nada. */
export interface TextoCambiado {
  campo: string
  /** Como se llama en su formulario. */
  etiqueta: string
  antes: string
  despues: string
}

/** En este orden salen: primero lo que se ha perdido de vista, después lo sustituido y después lo demás. */
export const CLASES_DE_LINEA = [
  /** Se veía, y ya no está en ningún sitio. */
  'no-se-ve',
  /** Se veía, y se ha ido a la papelera. */
  'papelera',
  /** Estaba documentada, y ya no. */
  'borradores',
  /** Estaba en la papelera, y ya no está en ningún sitio. */
  'vaciada',
  /** Lo que tenía escrito el dueño ha cambiado por lo que traía la copia. */
  'sustituida',
  /** Se ha unido a otro, y lo suyo se ve en el otro. */
  'unida',
  /** Estaba unido a otro, y ya no. */
  'separada',
  /** Una definición que ya no está en uno de sus términos, y sigue en otro. */
  'palabras',
  'preferida',
  /** Estaba en la papelera o no se veía, y ha vuelto. */
  'vuelve',
  /** Algo que hay que decir de lo que se ve ahora, y que antes no había que decir. */
  'aviso',
] as const
export type ClaseDeLinea = (typeof CLASES_DE_LINEA)[number]

/** De qué ficha se habla: en lo que se ha perdido, la que se fue por sí misma; lo que se fue con ella va en `con`. */
export interface Linea extends Nombrada {
  clase: ClaseDeLinea
  con: readonly Nombrada[]
  /** Entera, en español llano: con ella basta. */
  frase: string
  /** Para `repo.preparar`: la devuelve, y con ella vuelve lo de `con`. null: no hay nada que devolver, o no se puede. */
  recuperar: Gesto | null
  /** Solo en una sustituida. */
  textos: readonly TextoCambiado[]
  /** Solo en la que ha pasado a Borradores: lo que le falta. */
  faltan: readonly Problema[]
}

// ---------------------------------------------------------------------------
// Contra qué se compara
// ---------------------------------------------------------------------------

/** Cómo estaba todo antes de importar y cómo está ahora, con lo que las líneas preguntan una y otra vez. */
export interface Comparacion {
  readonly antes: Foto
  readonly ahora: Foto
  readonly deAntes: Consultas
  readonly deAhora: Consultas
  readonly efecto: Efecto
  readonly cambios: ReadonlyMap<ClaveDeFicha, CambioDeFicha>
  /** Lo que se dice hoy de algunas fichas, y explica por qué están donde están: su aviso, por ella. */
  readonly porQueEsta: ReadonlyMap<ClaveDeFicha, string>
  /** Todo lo que ha cambiado lo trajo la copia. Falso si después se ha hecho algo más: entonces no se dice quién lo hizo. */
  readonly todoDeLaCopia: boolean
  /** ¿Es la fecha de algo que ha hecho el dueño después de importar? */
  readonly esDeDespues: (fecha: number) => boolean
}

/** Se sigue viendo porque algo la usa, o se quedó en la papelera sin lo suyo, que se vació. De cada ficha hay, como mucho, uno de estos. */
const DICEN_DONDE_ESTA: ReadonlySet<ClaseDeAviso> = new Set(['por-necesidad', 'termino-vaciado', 'documento-vaciado'])

export function comparar(antes: Foto, ahora: Foto, todoDeLaCopia: boolean, esDeDespues: Comparacion['esDeDespues']): Comparacion {
  const efecto = efectoDe(antes.calculo, ahora.calculo)
  const loExplican = ahora.calculo.derivado.avisos.filter(({ clase }) => DICEN_DONDE_ESTA.has(clase))
  return {
    antes,
    ahora,
    deAntes: crearConsultas(antes.calculo),
    deAhora: crearConsultas(ahora.calculo),
    efecto,
    cambios: new Map(efecto.fichas.map((f) => [claveDeFicha(f.tabla, f.id), f])),
    porQueEsta: new Map(loExplican.map((a) => [claveDeFicha(a.tabla, a.id), a.frase])),
    todoDeLaCopia,
    esDeDespues,
  }
}

export const seVe = (s: Situacion): boolean => s === 'viva' || s === 'en uso'

const PUESTO: Record<Situacion, number> = { viva: 3, 'en uso': 2, papelera: 1, 'no se ve': 0 }
/** Negativo: está peor que antes (se veía y está en la papelera, o ya no está ni en ella). Positivo: ha vuelto. */
export const loQueSeMueve = ({ antes, despues }: Pick<CambioDeFicha, 'antes' | 'despues'>): number => PUESTO[despues] - PUESTO[antes]

/** ¿La han borrado o vaciado a ella, y no solo a lo que la usa o a lo que la lleva consigo? */
export function seBorroSola({ antes, ahora }: Pick<Comparacion, 'antes' | 'ahora'>, tabla: Tabla, id: Id): boolean {
  if (estadoGuardado(ahora.crudo, tabla, id) === 'viva') return false
  const loSuyo = ({ crudo }: Foto) => {
    const ficha: Registro | undefined = crudo[tabla].get(id)
    return [ficha && existenciaDe(ficha), marcaDe(crudo, tabla, id)?.actualizadoEn]
  }
  return !iguales(loSuyo(antes), loSuyo(ahora))
}

export const borradaDesdeAhora = ({ ahora }: Comparacion, tabla: Tabla, id: Id): number => borradaDesde(ahora.crudo, tabla, id)

export function nombrar(c: Comparacion, tabla: Tabla, id: Id): Nombrada {
  const donde = situacionDe(c.ahora.calculo, tabla, id)
  return { tabla, id, nombre: elNombre(c, tabla, id), donde }
}

/** El de ahora; si ya no se ve, el que tenía; si aquí no se vio nunca, el que esté guardado o el que recuerde un enlace. */
function elNombre({ antes, ahora }: Comparacion, tabla: Tabla, id: Id): string {
  const donde = [ahora.calculo.visto, antes.calculo.visto, ahora.crudo].find((fichas) => fichas[tabla].has(id))
  if (!donde && tabla === 'terminos') return nombreQueRecuerdaUnEnlace(ahora.crudo, id) ?? nombreDe(ahora.crudo, tabla, id)
  return nombreDe(donde ?? ahora.crudo, tabla, id)
}

function nombreQueRecuerdaUnEnlace({ enlaces }: Crudo, terminoId: Id): string | undefined {
  for (const l of enlaces.values()) if (l.terminoId === terminoId && l.nombre) return l.nombre
  return undefined
}

// ---------------------------------------------------------------------------
// Cómo se dice
// ---------------------------------------------------------------------------

/** «obras» se llama aquí «documento», como en las pantallas. */
const COMO_SE_LLAMA: Record<Tabla, { el: string; uno: string; varios: string; suya: string }> = {
  terminos: { el: 'el término', uno: 'término', varios: 'términos', suya: 'suyo' },
  autores: { el: 'el autor', uno: 'autor', varios: 'autores', suya: 'suyo' },
  obras: { el: 'el documento', uno: 'documento', varios: 'documentos', suya: 'suyo' },
  ediciones: { el: 'la edición', uno: 'edición', varios: 'ediciones', suya: 'suya' },
  definiciones: { el: 'la definición', uno: 'definición', varios: 'definiciones', suya: 'suya' },
}

export const esFemenina = (tabla: Tabla): boolean => COMO_SE_LLAMA[tabla].el.startsWith('la ')
/** «el término» */
export const elLa = (tabla: Tabla): string => COMO_SE_LLAMA[tabla].el
/** «el término «gracia»» */
export const cual = ({ tabla, nombre }: Pick<Nombrada, 'tabla' | 'nombre'>): string => `${elLa(tabla)} «${nombre}»`
/** «una definición», «3 definiciones» */
export const cuantas = (n: number, tabla: Tabla): string =>
  n === 1 ? `${esFemenina(tabla) ? 'una' : 'un'} ${COMO_SE_LLAMA[tabla].uno}` : `${n} ${COMO_SE_LLAMA[tabla].varios}`
/** «3 definiciones suyas» */
export const cuantasSuyas = (n: number, tabla: Tabla): string => `${cuantas(n, tabla)} ${COMO_SE_LLAMA[tabla].suya}${n === 1 ? '' : 's'}`
export const conMayuscula = (frase: string): string => frase.charAt(0).toUpperCase() + frase.slice(1)
/** Lo que se dice si lo trajo la copia. Si después se ha hecho algo más, no se sabe quién lo hizo: se dice sin nombrarla, o se calla. */
export const segun = ({ todoDeLaCopia }: Pick<Comparacion, 'todoDeLaCopia'>, deLaCopia: string, siNo = ''): string => (todoDeLaCopia ? deLaCopia : siNo)
/** «a», «a y b», «a, b y c». */
export const lista = (partes: readonly string[]): string => new Intl.ListFormat('es').format(partes)

/** Una línea sin lo que casi ninguna lleva. */
export const linea = (l: Pick<Linea, 'clase' | 'frase'> & Nombrada & Partial<Linea>): Linea => ({ con: [], recuperar: null, textos: [], faltan: [], ...l })
