/**
 * Una línea del informe de una importación: qué lleva, cómo se dice y contra qué se compara. Las escriben los demás informe-*.ts, cada uno las
 * de su clase; las junta y las ordena informe.ts.
 */
import { enumerar } from '../dominio/enumerar'
import type { Id, Tabla } from '../dominio/tipos'
import type { Problema } from '../dominio/validacion'
import { nombreDe } from './nucleo/avisos'
import { crearConsultas, type Consultas } from './nucleo/consultas'
import { borradaDesde, claveDeFicha, estadoGuardado, existenciaDe, iguales, marcaDe, yaNoValeLaV1 } from './nucleo/crudo'
import { efectoDe, estaALaVista, situacionDe, type CambioDeFicha, type Efecto, type Situacion } from './nucleo/efecto'
import type { Gesto } from './nucleo/escritura'
import type { Foto } from './nucleo/informe-union'
import type { ClaseDeAviso, ClaveDeFicha, Crudo, Enlace, Registro } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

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
  /** Un término que ya no está en alguno de sus versículos. */
  'versiculos',
  /** Términos que ya no están en la misma familia. */
  'familias',
  /** Una expresión que ya no está enlazada con alguna de sus palabras. */
  'expresiones',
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
  /** Todo lo que la frase no llega a decir, en renglones: va detrás de un botón. Vacía: con la frase y con `con` está dicho. */
  lista: readonly string[]
}

export type QueSeCuenta =
  | Tabla
  | 'mas-datos'
  | 'en-otro-termino'
  | 'versiculos'
  | 'familias'
  | 'expresiones'
  | 'capitulos'
  | 'no-han-entrado'

/** Lo que no quita nada de lo que había: lo nuevo, y lo de la copia que no ha entrado. No va por su nombre, que pueden ser miles: se cuenta. */
export interface Contado {
  que: QueSeCuenta
  cuantas: number
  /** Entera, en español llano: con ella basta. */
  frase: string
  /** Solo de los términos nuevos: los que nombra la frase, para enlazarlos. */
  terminos: readonly Nombrada[]
  /** Todo lo que la frase no llega a decir, en renglones: va detrás de un botón. Vacía: la frase lo dice todo, o no se sabe más. */
  lista: readonly string[]
}

/** Los capítulos que ya no están terminados. No son de ninguna ficha: por eso no tienen línea, aunque sean algo que se ha ido. */
export interface Reabiertos extends Pick<Contado, 'frase' | 'lista'> {
  capitulos: readonly { libro: string; capitulo: number }[]
}

export interface Informe {
  /** Todas: primero lo que se ha perdido de vista, después lo que se ha sustituido y después lo demás. */
  readonly lineas: readonly Linea[]
  /** Si son muchas, por clases y solo las primeras de cada una: la lista entera va aparte. null: son pocas, y se enseñan todas. */
  readonly grupos: readonly Grupo[] | null
  /** null: ninguno. */
  readonly reabiertos: Reabiertos | null
  /** Lo que no quita nada de lo que había: lo nuevo, contado, y lo de la copia que no ha entrado. */
  readonly contado: readonly Contado[]
  /** Cómo se vuelve a tener lo que se ha ido y no lleva «Recuperar», entero, para el final. null: no hace falta decirlo. */
  readonly comoVolver: string | null
  /** Lo que se ve sigue igual: si ha cambiado algo, es de la papelera o de las listas de tipos. */
  readonly seVeIgual: boolean
}

export interface Grupo {
  clase: ClaseDeLinea
  titulo: string
  cuantas: number
  primeras: readonly Linea[]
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
  /** ¿Pasó después la versión 1 esa definición a otro término? Entonces en este ya no se ve, aunque lo tenga puesto. */
  readonly laPasoLaV1: (l: Enlace) => boolean
  /** Término → los que ya estaban unidos a él antes de importar. */
  readonly unidosAntes: ReadonlyMap<Id, readonly Id[]>
  /** De un término sin ficha, el nombre que recuerda el enlace más reciente. */
  readonly nombreEnUnEnlace: (termino: Id) => string | undefined
}

/** Se sigue viendo porque algo la usa, o se quedó en la papelera sin lo suyo, que se vació. De cada ficha hay, como mucho, uno de estos. */
const DICEN_DONDE_ESTA: ReadonlySet<ClaseDeAviso> = new Set(['por-necesidad', 'termino-vaciado', 'documento-vaciado'])

export function comparar(antes: Foto, ahora: Foto, todoDeLaCopia: boolean, efecto: Efecto = efectoDe(antes.calculo, ahora.calculo)): Comparacion {
  const loExplican = ahora.calculo.derivado.avisos.filter(({ clase }) => DICEN_DONDE_ESTA.has(clase))
  const yaNoVale = yaNoValeLaV1(ahora.crudo.enlaces.values())
  const { destino } = antes.calculo.derivado
  let enlaces: ReadonlyMap<Id, Enlace> | undefined
  return {
    antes,
    ahora,
    deAntes: crearConsultas(antes.calculo),
    deAhora: crearConsultas(ahora.calculo),
    efecto,
    cambios: new Map(efecto.fichas.map((f) => [claveDeFicha(f.tabla, f.id), f])),
    porQueEsta: new Map(loExplican.map((a) => [claveDeFicha(a.tabla, a.id), a.frase])),
    todoDeLaCopia,
    laPasoLaV1: (l) => yaNoVale(l) && l.actualizadoEn === ahora.crudo.definiciones.get(l.definicionId)?.creadoEn,
    unidosAntes: agrupar([...destino.keys()], (unido) => destino.get(unido) ?? unido),
    nombreEnUnEnlace: (termino) => (enlaces ??= losMasRecientesConNombre(ahora.crudo)).get(termino)?.nombre,
  }
}

export const seVe = (s: Situacion): boolean => s === 'viva' || s === 'en uso'

const PUESTO: Record<Situacion, number> = { viva: 3, 'en uso': 2, papelera: 1, 'no se ve': 0 }
/** Negativo: está peor que antes (se veía y está en la papelera, o ya no está ni en ella). Positivo: ha vuelto. */
export const loQueSeMueve = ({ antes, despues }: Pick<CambioDeFicha, 'antes' | 'despues'>): number => PUESTO[despues] - PUESTO[antes]

/** ¿Se ve ahora, y no porque haya vuelto? Lo que ha vuelto trae otra vez lo suyo: eso no es nuevo. */
export const seVeSinHaberVuelto = (c: Comparacion, tabla: Tabla, id: Id): boolean =>
  estaALaVista(c.ahora.calculo, tabla, id) && (estaALaVista(c.antes.calculo, tabla, id) || c.cambios.get(claveDeFicha(tabla, id))?.nueva === true)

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
function elNombre({ antes, ahora, nombreEnUnEnlace }: Comparacion, tabla: Tabla, id: Id): string {
  const donde = [ahora.calculo.visto, antes.calculo.visto, ahora.crudo].find((fichas) => fichas[tabla].has(id))
  if (!donde && tabla === 'terminos') return nombreEnUnEnlace(id) ?? nombreDe(ahora.crudo, tabla, id)
  return nombreDe(donde ?? ahora.crudo, tabla, id)
}

/** Término → su enlace más reciente de los que recuerdan un nombre. */
function losMasRecientesConNombre({ enlaces }: Crudo): ReadonlyMap<Id, Enlace> {
  const ultimos = new Map<Id, Enlace>()
  for (const l of enlaces.values()) if (l.nombre && l.actualizadoEn > (ultimos.get(l.terminoId)?.actualizadoEn ?? -1)) ultimos.set(l.terminoId, l)
  return ultimos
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
const LISTA = new Intl.ListFormat('es')
/** «a», «a y b», «a, b y c». */
export const lista = (partes: readonly string[]): string => LISTA.format(partes)

/** Hasta cuántos se nombran en una frase. */
export const HASTA = 10
/** Todos o, si son muchos, los primeros: «a, b, c… y 302 más». */
export const losPrimeros = (partes: readonly string[]): string =>
  partes.length > HASTA ? `${partes.slice(0, HASTA).join(', ')} y ${partes.length - HASTA} más` : lista(partes)
/** «lago», «lagos» e «isla» */
export const todosPorSuNombre = (fichas: readonly Pick<Nombrada, 'nombre'>[]): string => enumerar(fichas.map((f) => f.nombre))
/** Lo mismo o, si son muchos, los primeros. */
export const nombres = (fichas: readonly Pick<Nombrada, 'nombre'>[]): string =>
  fichas.length > HASTA ? losPrimeros(fichas.map((f) => `«${f.nombre}»`)) : todosPorSuNombre(fichas)

/** Una línea sin lo que casi ninguna lleva. */
export const linea = (l: Pick<Linea, 'clase' | 'frase'> & Nombrada & Partial<Linea>): Linea => ({ con: [], recuperar: null, textos: [], faltan: [], lista: [], ...l })
