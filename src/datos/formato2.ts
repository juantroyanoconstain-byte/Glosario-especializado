/**
 * Las copias de formato 2: lo guardado, entero y tal como está, en un archivo, y de vuelta (apartado 7 de DATOS-v2).
 *
 * - Escribir: las cinco tablas de fichas, las cinco de apuntes y las marcas; una cosa por línea, sin sangría y sin los
 *   campos vacíos. El identificador de un apunte no se escribe: sale de lo que une. Lleva la huella de sus datos.
 * - Leer: se comprueba todo lo que entra y la copia se acepta entera o se rechaza entera, con una frase para el dueño.
 *   No se arregla nada al leer (ni tildes ni espacios: eso lo hacen los formularios antes de guardar): lo que salió
 *   vuelve letra a letra, y así una copia se puede comparar con lo guardado.
 * - Una copia de formato 1 se lee con el lector de entonces (v1/lector.ts) y se convierte igual que la base (`convertirV1`).
 *
 * Los campos de cada lista están en `ESQUEMAS`, una sola vez: de ahí salen lo que se escribe y lo que se lee, y si a un
 * registro se le añade un campo y no se pone ahí, no compila.
 */
import { versiculoBienEscrito } from '../dominio/biblia/referencias'
import { limpiarFecha, validarFecha } from '../dominio/fechas'
import { urlSegura } from '../dominio/normalizar'
import { TABLAS, type ClaseAutor, type ClaseDefinicion, type EstadoVerificacion, type Fecha, type Id, type Listas, type Tabla } from '../dominio/tipos'
import { erroresAutor, erroresDefinicion, erroresEdicion, erroresObra, erroresTermino, type Problema } from '../dominio/validacion'
import { crudoVacio, fechaMasAlta, idCapitulo, idEnlace, idExpresion, idFamilia, idVersiculo, iguales, porTexto, TABLAS_DEL_CRUDO } from './nucleo/crudo'
import { esFechaInterna, idDeTerminoValido, idValido } from './nucleo/limites'
import { APUNTES, type ApuntePorTabla, type Crudo, type GuardadaPorTabla, type Marca, type TablaDeApuntes } from './nucleo/tipos'
import { convertirV1 } from './v1/convertir'
import { FORMATO, leerCopiaV1Objeto } from './v1/lector'

export { FORMATO }
export const VERSION_ESQUEMA = 2

/** Las once listas de una copia, en el orden en que se escriben. */
export type Lista = (typeof TABLAS_DEL_CRUDO)[number]

export type RecuentosCopia = Record<Lista, number>

/** Un registro tal como va en el archivo: sin sus campos vacíos. */
type Linea = Record<string, unknown>

/** Una copia lista para escribirse (`textoCopia`) o para guardarse como instantánea. */
export interface Copia {
  formato: typeof FORMATO
  schemaVersion: typeof VERSION_ESQUEMA
  exportedAt: string
  appVersion: string
  recuentos: RecuentosCopia
  /** Las listas de tipos del dueño; null si usa las de serie. */
  listas: Listas | null
  /** SHA-256 de `listas` y `datos`. Falta si este navegador no sabe calcularla. */
  huella?: string
  datos: Record<Lista, Linea[]>
}

/** Lo que se sabe de la huella de una copia leída. Solo «no-coincide» es para preguntar al dueño antes de seguir. */
export type Huella = 'coincide' | 'no-coincide' | 'sin-huella' | 'sin-comprobar'

export type Lectura =
  | {
      ok: true
      /** Lo guardado que trae la copia. */
      crudo: Crudo
      listas: Listas | null
      /** 1 si la copia era de formato 1 y se ha convertido; null si ya era del formato de hoy. */
      migradaDesde: number | null
      /** Cuándo dice la copia que se hizo, tal como lo dice, y con qué versión de la app. */
      exportedAt: string
      appVersion: string
      /** `exportedAt` en milisegundos; null si no lo dice o no es una fecha y hora que exista. */
      hechaEn: number | null
      /** La fecha interna más alta que trae: con `hechaEn`, para preguntar antes de juntar una copia «del futuro». */
      fechaMasAlta: number
      huella: Huella
    }
  | { ok: false; error: string }

// ---------------------------------------------------------------------------
// Piezas para comprobar
// ---------------------------------------------------------------------------

class ErrorCopia extends Error {}

function rechazar(frase: string): never {
  throw new ErrorCopia(frase)
}

type Obj = Record<string, unknown>

function esObjeto(x: unknown): x is Obj {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function objeto(x: unknown, donde: string): Obj {
  return esObjeto(x) ? x : rechazar(`${donde}: no tiene el formato esperado.`)
}

const noEsValido = (donde: string, campo: string): never => rechazar(`${donde}: el campo «${campo}» no es válido.`)

/** Cómo se comprueba un campo cuando viene. */
interface Clase<V> {
  leer: (v: unknown, donde: string, campo: string) => V
  /** Si no se escribe tal cual. */
  escribir?(v: V): unknown
}

/**
 * Un campo que todos los registros llevan. Si no viene:
 * - «obligatorio»: la copia se rechaza;
 * - con `vacio`: vale eso, que es justo lo que no se escribe.
 */
interface Fijo<V> extends Clase<V> {
  falta: 'obligatorio' | { vacio: () => V }
}

/** Un campo que un registro puede no llevar: si no viene, se queda sin él, y solo se escribe si lo lleva. */
interface Opcional<V> extends Clase<V> {
  falta: 'opcional'
}

const opcional = <V>({ leer, escribir }: Clase<V>): Opcional<V> => ({ leer, ...(escribir && { escribir }), falta: 'opcional' })

const identificador = (vale: (x: unknown) => x is Id): Fijo<Id> => ({
  leer: (v, donde, campo) => (vale(v) ? v : rechazar(`${donde}: el identificador «${campo}» no es válido.`)),
  falta: 'obligatorio',
})
const IDENTIFICADOR = identificador(idValido)
const DE_TERMINO = identificador(idDeTerminoValido)

/** Vacío es que no lo tiene, como en el formato 1. */
const IDENTIFICADOR_O_NADA: Fijo<Id | null> = {
  leer: (v, donde, campo) => (v === '' ? null : IDENTIFICADOR.leer(v, donde, campo)),
  falta: { vacio: () => null },
}

const TEXTO: Fijo<string> = {
  leer: (v, donde, campo) => (typeof v === 'string' ? v : rechazar(`${donde}: el campo «${campo}» debería ser texto.`)),
  falta: { vacio: () => '' },
}

const TEXTOS: Fijo<string[]> = {
  leer: (v, donde, campo) =>
    Array.isArray(v) && v.every((x) => typeof x === 'string') ? [...(v as string[])] : rechazar(`${donde}: el campo «${campo}» debería ser una lista de textos.`),
  falta: { vacio: () => [] },
}

const DIRECCION: Fijo<string> = {
  leer: (v, donde, campo) => {
    const url = TEXTO.leer(v, donde, campo)
    return urlSegura(url) ? url : rechazar(`${donde}: tiene un enlace no permitido (solo se aceptan enlaces http:// o https://).`)
  },
  falta: TEXTO.falta,
}

const FECHA_INTERNA: Fijo<number> = {
  leer: (v, donde, campo) => (esFechaInterna(v) ? v : noEsValido(donde, campo)),
  falta: 'obligatorio',
}

const FECHA_DE_BORRADO: Fijo<number | null> = {
  leer: (v, donde) => (esFechaInterna(v) ? v : rechazar(`${donde}: la fecha de borrado no es válida.`)),
  falta: { vacio: () => null },
}

/** La fecha de un texto, con su precisión. Se queda solo con los datos de esa precisión, como la deja el formulario. */
const FECHA: Fijo<Fecha | null> = {
  leer: (v, donde, campo) => {
    const f = objeto(v, `${donde} (${campo})`) as unknown as Fecha
    const error = validarFecha(f)
    return error ? rechazar(`${donde}: la fecha no es válida (${error})`) : limpiarFecha(f)
  },
  falta: { vacio: () => null },
}

function unoDe<V extends string>(valores: readonly V[], frase: string, falta: Fijo<V>['falta']): Fijo<V> {
  return { leer: (v, donde) => (valores.includes(v as V) ? (v as V) : rechazar(`${donde}: ${frase}`)), falta }
}

const CLASE_DE_AUTOR = unoDe<ClaseAutor>(['persona', 'organizacion'], 'debe ser persona u organización.', 'obligatorio')
const CLASE = unoDe<ClaseDefinicion>(['formal', 'ensenanza', 'sin'], 'la clase no es válida.', { vacio: () => 'sin' })
const ESTADO = unoDe<EstadoVerificacion>(['verificada', 'por-cotejar', 'sin-verificar'], 'el estado no es válido.', { vacio: () => 'sin-verificar' })
const TABLA = unoDe<Tabla>(TABLAS, 'la tabla no es válida.', 'obligatorio')

const SI_O_NO: Fijo<boolean> = {
  leer: (v, donde, campo) => (typeof v === 'boolean' ? v : rechazar(`${donde}: «${campo}» no es válido.`)),
  falta: { vacio: () => false },
}

/** Un libro bien escrito vale aunque la app no lo conozca: puede venir de una versión con más libros. */
const LIBRO: Fijo<string> = { leer: (v, donde, campo) => (idValido(v) ? v : noEsValido(donde, campo)), falta: 'obligatorio' }

const CAPITULO: Fijo<number> = {
  leer: (v, donde, campo) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 ? v : noEsValido(donde, campo)),
  falta: 'obligatorio',
}

const VERSICULO: Fijo<string> = {
  leer: (v, donde, campo) => (typeof v === 'string' && versiculoBienEscrito(v) ? v : noEsValido(donde, campo)),
  falta: 'obligatorio',
}

/** La lista de una marca: lo que la papelera enseñaba con ese término o documento → su fecha de existencia. */
const CON: Clase<Readonly<Record<Id, number>>> = {
  leer: (v, donde, campo) => {
    const con: Record<Id, number> = {}
    for (const [id, existeEn] of Object.entries(esObjeto(v) ? v : noEsValido(donde, campo))) con[id] = idValido(id) && esFechaInterna(existeEn) ? existeEn : noEsValido(donde, campo)
    return con
  },
  // En orden: lo mismo guardado da siempre el mismo archivo.
  escribir: (con) => Object.fromEntries(Object.entries(con).sort(([a], [b]) => porTexto(a, b))),
}

// ---------------------------------------------------------------------------
// Los campos de cada lista, en el orden en que se escriben
// ---------------------------------------------------------------------------

/** Lo que hay en cada lista, tal como está guardado. */
interface Guardado extends GuardadaPorTabla, ApuntePorTabla {
  marcas: Marca
}

/** Lo que se escribe de un apunte: todo menos su identificador. */
type SinId<T extends TablaDeApuntes> = Omit<ApuntePorTabla[T], 'id'>

type Escrito = { [L in Lista]: L extends TablaDeApuntes ? SinId<L> : Guardado[L] }

/** Un campo de cada clase por cada campo del registro: ni uno más ni uno menos, y opcional solo el que lo es. */
type Esquema<R> = { readonly [K in keyof R]-?: undefined extends R[K] ? Opcional<Exclude<R[K], undefined>> : Fijo<R[K]> }

const FICHA = { id: IDENTIFICADOR, creadoEn: FECHA_INTERNA, actualizadoEn: FECHA_INTERNA, existeEn: FECHA_INTERNA, borradoEn: FECHA_DE_BORRADO }
const APUNTE = { actualizadoEn: FECHA_INTERNA, borradoEn: FECHA_DE_BORRADO }

const ESQUEMAS: { readonly [L in Lista]: Esquema<Escrito[L]> } = {
  terminos: { ...FICHA, id: DE_TERMINO, unidoA: opcional(DE_TERMINO), nombre: TEXTO, variantes: TEXTOS },
  autores: { ...FICHA, nombre: TEXTO, clase: CLASE_DE_AUTOR, tipos: TEXTOS, notaFechas: TEXTO },
  obras: {
    ...FICHA,
    titulo: TEXTO,
    autorId: IDENTIFICADOR_O_NADA,
    promulgadoPorId: IDENTIFICADOR_O_NADA,
    tipoDocumento: TEXTO,
    fecha: FECHA,
    notaFecha: TEXTO,
    idiomaOriginal: TEXTO,
    url: DIRECCION,
  },
  ediciones: { ...FICHA, obraId: IDENTIFICADOR, titulo: TEXTO, traductor: TEXTO, editorial: TEXTO, lugar: TEXTO, anio: TEXTO, detalles: TEXTO, url: DIRECCION },
  definiciones: {
    ...FICHA,
    contenidoEn: opcional(FECHA_INTERNA),
    // Los dos de la versión 1, que se conservan sin usarlos.
    terminoId: opcional(DE_TERMINO),
    preferida: opcional(SI_O_NO),
    acepcion: TEXTO,
    obraId: IDENTIFICADOR_O_NADA,
    edicionId: IDENTIFICADOR_O_NADA,
    cita: TEXTO,
    textoOriginal: TEXTO,
    localizacion: TEXTO,
    pagina: TEXTO,
    fecha: FECHA,
    clase: CLASE,
    url: DIRECCION,
    fechaConsulta: TEXTO,
    tomadaDe: TEXTO,
    estado: ESTADO,
    fechaVerificacion: TEXTO,
    cotejadaCon: TEXTO,
    notaVerificacion: TEXTO,
    miNota: TEXTO,
  },
  enlaces: { definicionId: IDENTIFICADOR, terminoId: DE_TERMINO, nombre: TEXTO, preferida: SI_O_NO, preferidaEn: FECHA_INTERNA, segunV1: opcional(FECHA_INTERNA), ...APUNTE },
  versiculos: { terminoId: DE_TERMINO, libro: LIBRO, capitulo: CAPITULO, versiculo: VERSICULO, otraForma: SI_O_NO, ...APUNTE },
  familias: { a: DE_TERMINO, b: DE_TERMINO, ...APUNTE },
  expresiones: { expresionId: DE_TERMINO, palabraId: DE_TERMINO, ...APUNTE },
  capitulos: { libro: LIBRO, capitulo: CAPITULO, ...APUNTE },
  marcas: { id: DE_TERMINO, tabla: TABLA, borradoEn: FECHA_INTERNA, actualizadoEn: FECHA_INTERNA, unidoA: opcional(DE_TERMINO), con: opcional(CON) },
}

/** Campos que cambian lo que se ve. En un registro al que no le tocan, la copia está estropeada: no se adivina qué quiso decir. */
const SOLO_EN_SU_SITIO = ['unidoA', 'con', 'contenidoEn']

/** Como se nombra cada registro al dueño: «Término n.º 3». */
const NOMBRES: Record<Lista, string> = {
  terminos: 'Término',
  autores: 'Autor',
  obras: 'Documento',
  ediciones: 'Edición',
  definiciones: 'Definición',
  enlaces: 'Relación «definición y término»',
  versiculos: 'Versículo',
  familias: 'Familia',
  expresiones: 'Expresión',
  capitulos: 'Capítulo',
  marcas: 'Marca de borrado',
}

/** Y cada lista, si falta en el archivo: «la lista de documentos». */
const LISTAS: Record<Lista, string> = {
  terminos: 'términos',
  autores: 'autores',
  obras: 'documentos',
  ediciones: 'ediciones',
  definiciones: 'definiciones',
  enlaces: 'relaciones entre definiciones y términos',
  versiculos: 'versículos',
  familias: 'familias',
  expresiones: 'expresiones',
  capitulos: 'capítulos',
  marcas: 'marcas de borrado',
}

function sinErrores(problemas: readonly Problema[], donde: string): void {
  if (problemas.length > 0) rechazar(`${donde}: ${problemas.map((p) => p.mensaje).join(' ')}`)
}

/** Lo que no se ve campo a campo. Las fichas pasan por las mismas reglas que los formularios, con sus mismas frases. */
const COMPROBAR: { readonly [L in Lista]?: (registro: Escrito[L], donde: string) => void } = {
  terminos: (t, donde) => {
    sinErrores(erroresTermino(t), donde)
    // Unir manda el término a la papelera: una ficha viva que dice estar unida no la escribe ningún gesto.
    if (t.unidoA !== undefined && t.borradoEn === null) noEsValido(donde, 'unidoA')
  },
  autores: (a, donde) => sinErrores(erroresAutor(a), donde),
  obras: (o, donde) => sinErrores(erroresObra(o), donde),
  ediciones: (e, donde) => sinErrores(erroresEdicion(e), donde),
  definiciones: (d, donde) => sinErrores(erroresDefinicion(d), donde),
  // El mismo lazo no puede venir escrito de dos maneras: sus puntas van en orden.
  familias: (f, donde) => void (f.a < f.b || rechazar(`${donde}: no tiene el formato esperado.`)),
  marcas: (m, donde) => {
    if (m.tabla !== 'terminos') IDENTIFICADOR.leer(m.id, donde, 'id')
    if (m.unidoA !== undefined && m.tabla !== 'terminos') noEsValido(donde, 'unidoA')
    if (m.con !== undefined && m.tabla !== 'terminos' && m.tabla !== 'obras') noEsValido(donde, 'con')
  },
}

const ID_DE_APUNTE: { readonly [T in TablaDeApuntes]: (apunte: SinId<T>) => string } = {
  enlaces: (l) => idEnlace(l.definicionId, l.terminoId),
  versiculos: (v) => idVersiculo(v.terminoId, v, v.otraForma),
  familias: (f) => idFamilia(f.a, f.b),
  expresiones: (e) => idExpresion(e.expresionId, e.palabraId),
  capitulos: (c) => idCapitulo(c.libro, c.capitulo),
}

/** Los campos de cada lista, para recorrerlos sin saber de cuál es. */
type Campo = Fijo<unknown> | Opcional<unknown>
const CAMPOS = Object.fromEntries(TABLAS_DEL_CRUDO.map((lista) => [lista, Object.entries<Campo>(ESQUEMAS[lista])])) as Record<Lista, [string, Campo][]>

// ---------------------------------------------------------------------------
// Escribir
// ---------------------------------------------------------------------------

function escribirRegistro(lista: Lista, registro: object): Linea {
  const linea: Linea = {}
  for (const [campo, clase] of CAMPOS[lista]) {
    const v = (registro as Obj)[campo]
    if (v === undefined || (typeof clase.falta === 'object' && estaVacio(v, clase.falta.vacio()))) continue
    linea[campo] = clase.escribir ? clase.escribir(v) : v
  }
  return linea
}

function estaVacio(v: unknown, vacio: unknown): boolean {
  return v === vacio || (Array.isArray(v) && Array.isArray(vacio) && v.length === 0)
}

const porId = (a: { id: string }, b: { id: string }): number => porTexto(a.id, b.id)
const porCreacion = (a: { id: string; creadoEn: number }, b: { id: string; creadoEn: number }): number => a.creadoEn - b.creadoEn || porId(a, b)
const porBorrado = (a: Marca, b: Marca): number => a.borradoEn - b.borradoEn || porId(a, b)

/** Las once listas, cada una en un orden que no depende de cómo se guardó: lo mismo guardado da siempre el mismo archivo. */
function lineasDe(crudo: Crudo): Record<Lista, Linea[]> {
  const datos = {} as Record<Lista, Linea[]>
  for (const tabla of TABLAS) {
    const fichas: ReadonlyMap<Id, { id: Id; creadoEn: number }> = crudo[tabla]
    datos[tabla] = [...fichas.values()].sort(porCreacion).map((f) => escribirRegistro(tabla, f))
  }
  for (const tabla of APUNTES) {
    const apuntes: ReadonlyMap<string, { id: string }> = crudo[tabla]
    datos[tabla] = [...apuntes.values()].sort(porId).map((a) => escribirRegistro(tabla, a))
  }
  datos.marcas = [...crudo.marcas.values()].sort(porBorrado).map((m) => escribirRegistro('marcas', m))
  return datos
}

/**
 * La huella de una copia: el SHA-256 de sus listas de tipos y de sus datos, escritos seguidos y sin espacios. No
 * depende de los saltos de línea del archivo, así que vale igual para una instantánea guardada sin ellos.
 * null si este navegador no sabe calcularla (pasa fuera de https).
 */
async function huellaDe(listas: unknown, datos: unknown): Promise<string | null> {
  const subtle: SubtleCrypto | undefined = globalThis.crypto?.subtle
  if (!subtle) return null
  const resumen = await subtle.digest('SHA-256', new TextEncoder().encode(`${JSON.stringify(listas)}\n${JSON.stringify(datos)}`))
  return Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** La copia de todo lo guardado: también lo que está en la papelera, lo tapado y las marcas. */
export async function crearCopia(crudo: Crudo, listas: Listas | null, ahora: Date, appVersion: string): Promise<Copia> {
  // Lo que se ve tiene las mismas tablas y no es lo guardado: exportarlo por error dejaría fuera lo tapado.
  if ((crudo as { clase?: unknown }).clase !== 'crudo') throw new Error('crearCopia: solo se exporta lo guardado')
  const datos = lineasDe(crudo)
  const huella = await huellaDe(listas, datos)
  return {
    formato: FORMATO,
    schemaVersion: VERSION_ESQUEMA,
    exportedAt: ahora.toISOString(),
    appVersion,
    recuentos: recuentosDe(datos),
    listas,
    ...(huella !== null && { huella }),
    datos,
  }
}

function recuentosDe(datos: Record<Lista, readonly unknown[]>): RecuentosCopia {
  return Object.fromEntries(TABLAS_DEL_CRUDO.map((lista) => [lista, datos[lista].length])) as RecuentosCopia
}

/** El archivo: es JSON, con cada dato de la cabecera y cada registro en su línea, para poder mirarlo y compararlo. */
export function textoCopia(c: Copia): string {
  const cabecera: [string, unknown][] = [
    ['formato', c.formato],
    ['schemaVersion', c.schemaVersion],
    ['exportedAt', c.exportedAt],
    ['appVersion', c.appVersion],
    ['recuentos', c.recuentos],
    ['listas', c.listas],
    ...(c.huella === undefined ? [] : [['huella', c.huella] as [string, unknown]]),
  ]
  const listas = TABLAS_DEL_CRUDO.map((lista) => {
    const lineas = c.datos[lista].map((registro) => JSON.stringify(registro))
    return `"${lista}":[${lineas.length > 0 ? `\n${lineas.join(',\n')}\n` : ''}]`
  })
  return `{${cabecera.map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')},\n"datos":{\n${listas.join(',\n')}\n}}\n`
}

// ---------------------------------------------------------------------------
// Leer
// ---------------------------------------------------------------------------

const REPETIDOS = 'El archivo tiene identificadores repetidos: parece dañado.'
const SIN_VERSION = 'La copia no indica una versión de formato válida.'

function leerRegistro<L extends Lista>(lista: L, x: unknown, i: number): Escrito[L] {
  const donde = `${NOMBRES[lista]} n.º ${i + 1}`
  const o = objeto(x, donde)
  const registro: Obj = {}
  for (const [campo, clase] of CAMPOS[lista]) {
    const v = o[campo]
    // Un campo a null es un campo que no viene.
    if (v !== undefined && v !== null) registro[campo] = clase.leer(v, donde, campo)
    // Al que es obligatorio se le deja decir a él qué falta, con su frase.
    else if (clase.falta === 'obligatorio') registro[campo] = clase.leer(undefined, donde, campo)
    else if (clase.falta !== 'opcional') registro[campo] = clase.falta.vacio()
  }
  for (const campo of SOLO_EN_SU_SITIO) if (!(campo in ESQUEMAS[lista]) && o[campo] !== undefined && o[campo] !== null) noEsValido(donde, campo)
  const leido = registro as Escrito[L]
  ;(COMPROBAR[lista] as ((registro: Escrito[L], donde: string) => void) | undefined)?.(leido, donde)
  return leido
}

function leerLista<L extends Lista>(datos: Obj, lista: L): Escrito[L][] {
  const v = datos[lista]
  if (!Array.isArray(v)) return rechazar(`Falta la lista de ${LISTAS[lista]}: el archivo parece incompleto o dañado.`)
  return v.map((x: unknown, i) => leerRegistro(lista, x, i))
}

function leerListas(x: unknown): Listas | null {
  if (x === undefined || x === null) return null
  const o = objeto(x, 'Listas de tipos')
  const lista = (campo: string): string[] => (o[campo] === undefined || o[campo] === null ? [] : TEXTOS.leer(o[campo], 'Listas de tipos', campo))
  return { tiposAutor: lista('tiposAutor'), tiposDocumento: lista('tiposDocumento') }
}

function leerFormato2(o: Obj): { crudo: Crudo; listas: Listas | null } {
  const datos = objeto(o['datos'], 'Los datos')
  const crudo = crudoVacio()

  // Un identificador es de una sola tabla. Una ficha y su marca sí pueden venir juntas: vaciar la papelera no borra la ficha.
  const tablaDe = new Map<Id, Tabla>()
  const fichas = <T extends Tabla>(tabla: T, destino: Map<Id, Guardado[T]>): void => {
    for (const ficha of leerLista(datos, tabla) as Guardado[T][]) {
      if (tablaDe.has(ficha.id)) rechazar(REPETIDOS)
      tablaDe.set(ficha.id, tabla)
      destino.set(ficha.id, ficha)
    }
  }
  fichas('terminos', crudo.terminos)
  fichas('autores', crudo.autores)
  fichas('obras', crudo.obras)
  fichas('ediciones', crudo.ediciones)
  fichas('definiciones', crudo.definiciones)

  const apuntes = <T extends TablaDeApuntes>(tabla: T, destino: Map<string, ApuntePorTabla[T]>): void => {
    for (const apunte of leerLista(datos, tabla) as SinId<T>[]) {
      const id = ID_DE_APUNTE[tabla](apunte)
      if (destino.has(id)) rechazar(REPETIDOS)
      destino.set(id, { id, ...apunte } as ApuntePorTabla[T])
    }
  }
  apuntes('enlaces', crudo.enlaces)
  apuntes('versiculos', crudo.versiculos)
  apuntes('familias', crudo.familias)
  apuntes('expresiones', crudo.expresiones)
  apuntes('capitulos', crudo.capitulos)

  for (const marca of leerLista(datos, 'marcas')) {
    if (crudo.marcas.has(marca.id) || (tablaDe.get(marca.id) ?? marca.tabla) !== marca.tabla) rechazar(REPETIDOS)
    crudo.marcas.set(marca.id, marca)
  }

  const declarados = objeto(o['recuentos'], 'Los recuentos')
  for (const lista of TABLAS_DEL_CRUDO) {
    if (declarados[lista] !== crudo[lista].size) rechazar('Los recuentos del archivo no coinciden con su contenido: puede estar incompleto o dañado.')
  }
  return { crudo, listas: leerListas(o['listas']) }
}

/** Lo que dice el lector de entonces, que no cambia, con las palabras de hoy. */
export function conPalabrasDeHoy(frase: string): string {
  return frase
    .replace(/^Obra n\.º/, 'Documento n.º')
    .replace(/Escribe el título de la obra\./, 'Escribe el título del documento.')
    .replace(/La URL debe empezar/, 'El enlace debe empezar')
    .replace(/^Falta la lista «(\w+)»/, (_, lista: Lista) => `Falta la lista de ${LISTAS[lista]}`)
}

/**
 * Una copia de formato 1: la lee el lector de entonces, que no cambia, y después se convierte. Lo único que se mira antes es
 * que lo sea: con cambiar un 2 por un 1 en un archivo de hoy, aquel lector lo daría por bueno y se dejaría fuera los apuntes.
 */
function leerFormato1(o: Obj): { crudo: Crudo; listas: Listas | null } {
  const datos = o['datos']
  if (o['huella'] !== undefined || (esObjeto(datos) && APUNTES.some((tabla) => datos[tabla] !== undefined))) rechazar(SIN_VERSION)
  const leida = leerCopiaV1Objeto(o)
  return leida.ok ? { crudo: convertirV1(leida.copia.datos), listas: leida.copia.listas } : rechazar(conPalabrasDeHoy(leida.error))
}

/** Si la huella escrita no es la de lo que trae, el archivo está dañado o se tocó a mano. No se rechaza: puede ser la única copia. */
async function comprobarHuella(o: Obj): Promise<Huella> {
  const escrita = o['huella']
  if (escrita === undefined || escrita === null) return 'sin-huella'
  try {
    const calculada = await huellaDe(o['listas'], o['datos'])
    if (calculada === null) return 'sin-comprobar'
    return calculada === escrita ? 'coincide' : 'no-coincide'
  } catch {
    return 'sin-comprobar'
  }
}

/**
 * El momento que dice `exportedAt`, si es una fecha y hora en ISO 8601 que existe, como la que escribe `toISOString()`;
 * si no, null. `Date.parse` sola no basta: lee «1» como el año 2001 y pasa el 30 de febrero al 2 de marzo.
 */
export function momentoDeCopia(exportedAt: string): number | null {
  const dia = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.exec(exportedAt)?.[1]
  const msDia = dia === undefined ? NaN : Date.parse(dia)
  if (Number.isNaN(msDia) || new Date(msDia).toISOString().slice(0, 10) !== dia) return null
  const ms = Date.parse(exportedAt)
  return Number.isNaN(ms) ? null : ms
}

/** Lee y comprueba el texto de una copia, del formato de hoy o del 1. Si algo no cuadra, la rechaza entera y dice por qué. */
export async function leerCopia(textoArchivo: string): Promise<Lectura> {
  let doc: unknown
  try {
    doc = JSON.parse(textoArchivo.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: 'El archivo no se puede leer: no es una copia del glosario o está incompleto.' }
  }
  return leerCopiaObjeto(doc)
}

/** Lo mismo, con la copia ya convertida en objeto (una instantánea guardada en el navegador). */
export async function leerCopiaObjeto(doc: unknown): Promise<Lectura> {
  try {
    const o = objeto(doc, 'El archivo')
    if (o['formato'] !== FORMATO) rechazar('Este archivo no es una copia del glosario.')
    const version = o['schemaVersion']
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return rechazar(SIN_VERSION)
    if (version > VERSION_ESQUEMA) {
      rechazar(
        `Esta copia se hizo con una versión más nueva de la app (formato ${version}; esta app lee hasta el ${VERSION_ESQUEMA}). Actualiza la app y vuelve a importarla.`,
      )
    }
    const { crudo, listas } = version === 1 ? leerFormato1(o) : leerFormato2(o)
    const exportedAt = typeof o['exportedAt'] === 'string' ? o['exportedAt'] : ''
    return {
      ok: true,
      crudo,
      listas,
      migradaDesde: version < VERSION_ESQUEMA ? version : null,
      exportedAt,
      appVersion: typeof o['appVersion'] === 'string' ? o['appVersion'] : '',
      hechaEn: momentoDeCopia(exportedAt),
      fechaMasAlta: fechaMasAlta(crudo),
      huella: await comprobarHuella(o),
    }
  } catch (err) {
    if (err instanceof ErrorCopia) return { ok: false, error: err.message }
    return { ok: false, error: 'El archivo no se puede leer como copia del glosario.' }
  }
}

/**
 * ¿Volvería igual de una copia ese registro, que está en lo guardado? Lo pregunta quien guarda, antes de guardar: con uno solo que el
 * lector no admitiera, rechazaría la copia entera, y el dueño lo descubriría en el otro aparato.
 */
export function vuelveIgual(crudo: Crudo, lista: Lista, id: string): boolean {
  const registro: object | undefined = crudo[lista].get(id)
  // Un identificador es de una sola tabla. Una ficha y su marca sí pueden estar juntas.
  if (!registro || (lista !== 'marcas' && TABLAS.some((tabla) => tabla !== lista && crudo[tabla].has(id)))) return false
  try {
    const leido = leerRegistro(lista, JSON.parse(JSON.stringify(escribirRegistro(lista, registro))), 0)
    const suId = (ID_DE_APUNTE as Partial<Record<Lista, (apunte: object) => string>>)[lista]
    return iguales(suId ? { ...leido, id: suId(leido) } : leido, registro)
  } catch {
    return false
  }
}

/**
 * Si un identificador de la copia es aquí de otra tabla, juntarlas mezclaría dos cosas distintas: no se puede.
 * Devuelve la frase para el dueño, o null si no chocan.
 */
export function choqueDeTablas(aqui: Crudo, llega: Crudo): string | null {
  const tablaAqui = new Map<Id, Tabla>()
  for (const tabla of TABLAS) for (const id of aqui[tabla].keys()) tablaAqui.set(id, tabla)
  for (const marca of aqui.marcas.values()) tablaAqui.set(marca.id, marca.tabla)
  const choca = (id: Id, tabla: Tabla): boolean => (tablaAqui.get(id) ?? tabla) !== tabla
  const hayChoque = TABLAS.some((tabla) => [...llega[tabla].keys()].some((id) => choca(id, tabla))) || [...llega.marcas.values()].some((m) => choca(m.id, m.tabla))
  return hayChoque ? 'La copia tiene identificadores que en este dispositivo pertenecen a otra cosa: no se puede fusionar.' : null
}
