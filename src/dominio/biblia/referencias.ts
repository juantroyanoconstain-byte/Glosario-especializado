/**
 * Referencias: escribirlas, leerlas, ordenarlas y avisar de las que no existen.
 *
 * Se escriben siempre igual: «Lucas 1,2». Al leer se admite además «lucas 1, 2», «Lucas 1:2» y, dentro de un libro,
 * «1,2». Ni abreviaturas (habría que comprobarlas en esa edición de la Biblia) ni intervalos: se apunta un versículo
 * cada vez.
 */
import { claveSinTildes, limpiarTermino } from './claves'
import { buscarLibro, LIBROS, versiculosDe, type IdLibro, type Libro, type Ref } from './libros'

const EJEMPLO = 'por ejemplo, «Lucas 1,2».'

/** «Lucas 1,2». Si el libro no está en la tabla (una copia de otra versión), se enseña su identificador: no se esconde. */
export function escribirRef(ref: Ref, libros: readonly Libro[] = LIBROS): string {
  return `${buscarLibro(ref.libro, libros)?.nombre ?? ref.libro} ${ref.capitulo},${ref.versiculo}`
}

export function mismaRef(a: Ref, b: Ref): boolean {
  return a.libro === b.libro && a.capitulo === b.capitulo && a.versiculo === b.versiculo
}

// ---------------------------------------------------------------------------
// Leer
// ---------------------------------------------------------------------------

/** Una referencia que existe o, si no, la frase que explica por qué no vale. */
export type Lectura = { ref: Ref; aviso: null } | { ref: null; aviso: string }

/** El nombre del libro (puede faltar, o llevar una cifra delante), el capítulo y el versículo, con letra o sin ella. */
const FORMA = /^((?:\d\s*)?\p{L}(?:[^\d,:]*[\p{L}.])?)?\s*(\d{1,6})\s*[,:]\s*(\d{1,6})([a-z]?)$/iu

/** Ninguna referencia es tan larga: un texto mayor (pegado por error, p. ej.) no se mira. */
const LARGO_MAXIMO = 80

/** Lo que se enseña, como mucho, de lo que no se entiende. */
const LARGO_EN_EL_AVISO = 40

/** Lee lo que escribe el dueño. `libroActual`: el libro que está abierto, si lo hay; entonces basta con «1,2». */
export function leerRef(texto: string, libroActual: IdLibro | null = null, libros: readonly Libro[] = LIBROS): Lectura {
  const escrito = limpiarTermino(texto)
  const no = (aviso: string): Lectura => ({ ref: null, aviso })
  if (escrito === '') return no(`Escribe el libro, el capítulo y el versículo: ${EJEMPLO}`)
  const m = escrito.length <= LARGO_MAXIMO ? FORMA.exec(escrito) : null
  if (!m) return no(`No se entiende «${recortar(escrito)}». Escribe el libro, el capítulo y un solo versículo: ${EJEMPLO}`)
  const [, nombre, capitulo, numero, letra = ''] = m
  const libro = nombre === undefined ? libroActual : idDeNombre(nombre, libros)
  if (libro === null) return no(nombre === undefined ? `Falta el libro delante de «${escrito}»: ${EJEMPLO}` : avisoDeLibro(nombre))
  const ref: Ref = { libro, capitulo: Number(capitulo), versiculo: Number(numero) + letra.toLowerCase() }
  const aviso = avisoDeRef(ref, libros)
  return aviso === null ? { ref, aviso } : no(aviso)
}

/** El libro que se llama así, sin contar mayúsculas ni tildes; null si no está en la tabla. */
function idDeNombre(nombre: string, libros: readonly Libro[]): IdLibro | null {
  const clave = claveSinTildes(nombre)
  return libros.find((l) => claveSinTildes(l.nombre) === clave)?.id ?? null
}

function recortar(texto: string): string {
  const letras = [...texto]
  return letras.length <= LARGO_EN_EL_AVISO ? texto : `${letras.slice(0, LARGO_EN_EL_AVISO).join('')}…`
}

// ---------------------------------------------------------------------------
// Avisar de lo que no existe
// ---------------------------------------------------------------------------

/** No dice que el libro no exista: puede ser de la Biblia y no estar todavía en la app. */
function avisoDeLibro(nombre: string): string {
  return `La app no tiene ningún libro llamado «${nombre}». Escribe el nombre completo, sin abreviaturas: ${EJEMPLO}`
}

/** Por qué no existe ese versículo, en una frase; null si existe. */
export function avisoDeRef(ref: Ref, libros: readonly Libro[] = LIBROS): string | null {
  const libro = buscarLibro(ref.libro, libros)
  if (!libro) return avisoDeLibro(ref.libro)
  const { nombre, capitulos } = libro
  if (!capitulos) {
    return `De ${nombre} la app no tiene todavía los capítulos ni los versículos: no se puede comprobar si existe ${ref.capitulo},${ref.versiculo}.`
  }
  const lista = versiculosDe(ref.libro, ref.capitulo, libros)
  if (!lista) return `${nombre} tiene ${capitulos.length === 1 ? 'un solo capítulo' : `${capitulos.length} capítulos`}: no hay capítulo ${ref.capitulo}.`
  return lista.includes(ref.versiculo) ? null : avisoDeVersiculo(`${nombre} ${ref.capitulo}`, ref.versiculo, lista)
}

/** Cómo se escribe un versículo: un número sin ceros delante y, si la lleva, una letra minúscula. */
const VERSICULO = /^(?:0|[1-9]\d*)[a-z]?$/

/** ¿Está escrito como un versículo, exista o no en ese capítulo? Lo pregunta el lector de copias. */
export const versiculoBienEscrito = (versiculo: string): boolean => VERSICULO.test(versiculo)

/** El número de un versículo, sin su letra: «17a» → 17. Si no empieza por un número (un dato estropeado), infinito. */
const numeroDe = (versiculo: string): number => Number(/^\d+/.exec(versiculo)?.[0] ?? Infinity)

/** `donde`: «Lucas 1»; `lista`: los versículos que sí tiene ese capítulo. */
function avisoDeVersiculo(donde: string, versiculo: string, lista: readonly string[]): string {
  if (!VERSICULO.test(versiculo)) return `${donde} no tiene versículo «${versiculo}».`
  const n = numeroDe(versiculo)
  const conLetra = lista.filter((v) => numeroDe(v) === n && v !== String(n))
  if (conLetra.length > 0) {
    const estan = `${conLetra.length === 1 ? 'está' : 'están'} ${enumerar(conLetra)}`
    return versiculo === String(n) ? `${donde} no tiene versículo ${versiculo} sin letra: ${estan}.` : `${donde} no tiene versículo ${versiculo}: con letra ${estan}.`
  }
  if (lista.includes(String(n))) return `${donde} no tiene versículo ${versiculo}: el ${n} va sin letra.`
  // El número no está: pasa del último, va antes del primero o cae en un salto. Si por un lado no hay ninguno,
  // Math.max() o Math.min() dan un infinito, que no está en la lista: el puesto es -1 y ahí no hay nada.
  const numeros = lista.map(numeroDe)
  const anterior = lista[numeros.lastIndexOf(Math.max(...numeros.filter((k) => k < n)))]
  const posterior = lista[numeros.indexOf(Math.min(...numeros.filter((k) => k > n)))]
  if (posterior === undefined) return `${donde} llega hasta el versículo ${anterior}: no hay ${versiculo}.`
  if (anterior === undefined) return `${donde} empieza en el versículo ${posterior}: no hay ${versiculo}.`
  return `${donde} no tiene versículo ${versiculo}: pasa del ${anterior} al ${posterior}.`
}

/** «3a, 3b y 3c». */
function enumerar(cosas: readonly string[]): string {
  return cosas.length < 2 ? cosas.join('') : `${cosas.slice(0, -1).join(', ')} y ${cosas.at(-1)}`
}

// ---------------------------------------------------------------------------
// Ordenar
// ---------------------------------------------------------------------------

/**
 * Para ordenar: por el puesto del libro, el capítulo y el puesto en la lista del capítulo (que no siempre es el del
 * número). Las que no existen (de una copia de otra versión de la app) no se pierden: van al final.
 */
export function compararRefs(a: Ref, b: Ref, libros: readonly Libro[] = LIBROS): number {
  const puestoA = puestoDe(a, libros)
  const puestoB = puestoDe(b, libros)
  return (
    Number(puestoA < 0) - Number(puestoB < 0) ||
    ordenDe(a.libro, libros) - ordenDe(b.libro, libros) ||
    comparar(a.libro, b.libro) ||
    a.capitulo - b.capitulo ||
    puestoA - puestoB ||
    numeroDe(a.versiculo) - numeroDe(b.versiculo) ||
    comparar(a.versiculo, b.versiculo)
  )
}

const puestoDe = (ref: Ref, libros: readonly Libro[]): number => versiculosDe(ref.libro, ref.capitulo, libros)?.indexOf(ref.versiculo) ?? -1

/** Un libro que no está en la tabla va detrás de todos. */
const ordenDe = (libro: IdLibro, libros: readonly Libro[]): number => buscarLibro(libro, libros)?.orden ?? Number.MAX_SAFE_INTEGER

const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
