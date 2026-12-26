/**
 * Los libros de la Biblia: su nombre, su puesto, qué versículos tiene cada capítulo y la dirección de su página en la
 * web oficial. Solo nombres y números: el texto de la Biblia no está aquí ni forma parte de la app.
 *
 * - Un libro entra en la tabla cuando el dueño confirma su nombre con el índice de su Biblia. Hoy solo está Lucas.
 * - Cada libro va en su fila, con todos sus datos. Nunca una lista seguida de nombres o de identificadores: el control
 *   de textos la tomaría, con razón, por una copia del índice de la web.
 * - Las funciones admiten otra tabla como último dato: así las pruebas usan libros inventados.
 */

/** Identificador fijo de un libro (va en las direcciones de la app y en los datos): no cambia aunque cambie su nombre. */
export type IdLibro = string

export interface Libro {
  id: IdLibro
  /** Como se escribe en las referencias: «Lucas 1,2». */
  nombre: string
  /** Puesto en el índice de la Biblia: solo sirve para ordenar. */
  orden: number
  /**
   * Los versículos de cada capítulo, un texto por capítulo: «1-80» o, con letras o saltos, «1-3,3a-3c,4-9,11-20».
   * Vale el orden en que están escritos. null: sin números todavía.
   */
  capitulos: readonly string[] | null
  /**
   * Su página en la web oficial, comprobada; null: sin comprobar, y entonces no hay botón para abrirla.
   * `ancla`: «capitulo» si se comprobó que la página tiene una marca por capítulo (#cap1, #cap2…); «pagina» si solo se
   * puede abrir la página. `aviso`: qué hay que buscar en ella, si no basta con abrirla.
   */
  web: { url: string; ancla: 'capitulo' | 'pagina'; aviso?: string } | null
}

/** Un versículo. El número va como texto porque puede llevar letra: «2», «17a». */
export interface Ref {
  libro: IdLibro
  capitulo: number
  versiculo: string
}

export const LIBROS: readonly Libro[] = [
  {
    id: 'lucas',
    nombre: 'Lucas',
    orden: 49,
    capitulos: [
      '1-80', '1-52', '1-38', '1-44', '1-39', '1-49', '1-50', '1-56', '1-62', '1-42', '1-54', '1-59',
      '1-35', '1-35', '1-32', '1-31', '1-37', '1-43', '1-48', '1-47', '1-38', '1-71', '1-56', '1-53',
    ],
    web: { url: 'https://www.conferenciaepiscopal.es/biblia/lucas/', ancla: 'capitulo' },
  },
]

export function buscarLibro(id: IdLibro, libros: readonly Libro[] = LIBROS): Libro | null {
  return libros.find((l) => l.id === id) ?? null
}

// ---------------------------------------------------------------------------
// Capítulos y versículos
// ---------------------------------------------------------------------------

/** Capítulos ya leídos, por su texto: ordenar muchas referencias pregunta miles de veces por los mismos. */
const LEIDOS = new Map<string, readonly string[]>()

/** «1-3,3a-3c,5» → 1, 2, 3, 3a, 3b, 3c, 5. Un texto mal escrito es un fallo de la tabla: no se adivina qué quería decir. */
function leerCapitulo(texto: string): readonly string[] {
  const leido = LEIDOS.get(texto)
  if (leido) return leido
  const lista = texto.split(',').flatMap(leerTramo)
  if (lista.includes('') || new Set(lista).size !== lista.length) throw new Error(`Capítulo mal escrito en la tabla de libros: «${texto}».`)
  LEIDOS.set(texto, lista)
  return lista
}

/** Un tramo: «5», «5a», «1-80» o «3a-3c» (las letras, siempre del mismo número). Mal escrito: un versículo vacío. */
function leerTramo(tramo: string): string[] {
  const m = /^([1-9]\d*)([a-z]?)(?:-([1-9]\d*)([a-z]?))?$/.exec(tramo)
  if (!m) return ['']
  const [, desde = '', letra = '', hasta, letraHasta = ''] = m
  if (hasta === undefined) return [desde + letra]
  const salida: string[] = []
  if (letra && letraHasta && desde === hasta) {
    for (let c = letra.charCodeAt(0); c <= letraHasta.charCodeAt(0); c++) salida.push(desde + String.fromCharCode(c))
  } else if (!letra && !letraHasta) {
    for (let n = Number(desde); n <= Number(hasta); n++) salida.push(String(n))
  }
  return salida.length > 0 ? salida : ['']
}

/** Los versículos de un capítulo, en su orden; null si no se conocen (libro desconocido o sin números) o no existe. */
export function versiculosDe(libro: IdLibro, capitulo: number, libros: readonly Libro[] = LIBROS): readonly string[] | null {
  const texto = buscarLibro(libro, libros)?.capitulos?.[capitulo - 1]
  return texto === undefined ? null : leerCapitulo(texto)
}

export function existeRef(ref: Ref, libros: readonly Libro[] = LIBROS): boolean {
  return versiculosDe(ref.libro, ref.capitulo, libros)?.includes(ref.versiculo) ?? false
}

/** El primer versículo de un capítulo; null si no se conoce. */
export function primeroDe(libro: IdLibro, capitulo: number, libros: readonly Libro[] = LIBROS): Ref | null {
  const versiculo = versiculosDe(libro, capitulo, libros)?.[0]
  return versiculo === undefined ? null : { libro, capitulo, versiculo }
}

/**
 * El versículo que viene detrás («Siguiente versículo»): tras el último de un capítulo, el primero del siguiente.
 * null si era el último del libro o si `ref` no existe.
 */
export function siguiente(ref: Ref, libros: readonly Libro[] = LIBROS): Ref | null {
  const { libro, capitulo } = ref
  const lista = versiculosDe(libro, capitulo, libros) ?? []
  const puesto = lista.indexOf(ref.versiculo)
  if (puesto < 0) return null
  const versiculo = lista[puesto + 1]
  return versiculo === undefined ? primeroDe(libro, capitulo + 1, libros) : { libro, capitulo, versiculo }
}

// ---------------------------------------------------------------------------
// La web oficial
// ---------------------------------------------------------------------------

/**
 * Lo que abre «Abrir en la web oficial»; null si no hay botón: la dirección no está comprobada o el capítulo no existe.
 * Sale siempre de la tabla: nunca se deduce del nombre del libro.
 */
export function urlOficial(libro: IdLibro, capitulo: number, libros: readonly Libro[] = LIBROS): { url: string; aviso?: string } | null {
  const l = buscarLibro(libro, libros)
  if (!l?.web || !Number.isInteger(capitulo) || capitulo < 1) return null
  if (l.capitulos && capitulo > l.capitulos.length) return null
  const { url, ancla, aviso } = l.web
  return { url: ancla === 'capitulo' ? `${url}#cap${capitulo}` : url, ...(aviso ? { aviso } : {}) }
}
