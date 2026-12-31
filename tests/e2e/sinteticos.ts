/**
 * Copias de prueba generadas al vuelo, con datos CLARAMENTE FICTICIOS: palabras inventadas,
 * «Autor Sintético n», «Obra Sintética n», dominios .invalid. Nunca se usan como contenido real.
 */
// Son copias de la versión 1, hechas con el código de la 1.0.0 tal como se publicó: la app tiene que seguir leyéndolas.
import { FORMATO, VERSION_ESQUEMA, recuentosDe, textoCopia, type Copia } from '../datos/v1/codigo/datos/copias'
import type { Autor, Datos, Definicion, Edicion, Fecha, Obra, Termino } from '../datos/v1/codigo/dominio/tipos'

const T0 = Date.UTC(2026, 0, 1)

function crearMarcaTiempo() {
  let n = 0
  return () => {
    const t = T0 + n++
    return { creadoEn: t, actualizadoEn: t, borradoEn: null }
  }
}

/** Generador pseudoaleatorio con semilla: los datos son siempre los mismos. */
function azar(semilla: number): () => number {
  let s = semilla
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SILABAS = ['ba', 'ce', 'di', 'fo', 'gu', 'la', 'me', 'ni', 'po', 'ru', 'sa', 'te', 'vi', 'zo', 'cha', 'lli']

function definicionBase(id: string, terminoId: string, obraId: string, cita: string, localizacion: string): Definicion {
  return {
    id,
    terminoId,
    acepcion: '',
    obraId,
    edicionId: null,
    cita,
    textoOriginal: '',
    localizacion,
    pagina: '',
    fecha: null,
    clase: 'sin',
    url: '',
    fechaConsulta: '2026-01-01',
    tomadaDe: '',
    estado: 'sin-verificar',
    fechaVerificacion: '',
    cotejadaCon: '',
    notaVerificacion: '',
    miNota: '',
    preferida: false,
    creadoEn: 0,
    actualizadoEn: 0,
    borradoEn: null,
  }
}

function copia(datos: Datos): string {
  const c: Copia = {
    formato: FORMATO,
    schemaVersion: VERSION_ESQUEMA,
    exportedAt: new Date(T0).toISOString(),
    appVersion: 'pruebas',
    recuentos: recuentosDe(datos),
    listas: null,
    datos,
  }
  return textoCopia(c)
}

/**
 * Una definición documentada (ficticia) por cada término indicado; aparte, definiciones en borrador
 * (sin localización) para los términos de `borradores`, y términos sin ninguna definición.
 */
export function copiaConTerminos(nombres: string[], borradores: string[] = [], sinDefiniciones: string[] = []): string {
  const tiempo = crearMarcaTiempo()
  const autor: Autor = { id: 'prueba-autor', nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '', ...tiempo() }
  const obra: Obra = {
    id: 'prueba-obra',
    titulo: 'Tratado Inventado de Pruebas',
    autorId: autor.id,
    promulgadoPorId: null,
    tipoDocumento: 'Tratado',
    fecha: { precision: 'anio', anio: 1900 },
    notaFecha: '',
    idiomaOriginal: '',
    url: 'https://ejemplo.invalid/tratado',
    ...tiempo(),
  }
  const terminos: Termino[] = []
  const definiciones: Definicion[] = []
  ;[...nombres, ...borradores].forEach((nombre, i) => {
    const t: Termino = { id: `prueba-termino-${i}`, nombre, variantes: [], ...tiempo() }
    terminos.push(t)
    const documentada = i < nombres.length
    definiciones.push({
      ...definicionBase(`prueba-definicion-${i}`, t.id, obra.id, 'Cita inventada para las pruebas.', documentada ? `cap. ${i + 1}` : ''),
      ...tiempo(),
    })
  })
  sinDefiniciones.forEach((nombre, i) => terminos.push({ id: `prueba-termino-solo-${i}`, nombre, variantes: [], ...tiempo() }))
  return copia({ terminos, autores: [autor], obras: [obra], ediciones: [], definiciones, marcas: [] })
}

/** Las definiciones de esos términos, todas en la papelera. (Los términos, no.) */
export function copiaConDefinicionesBorradas(nombres: string[]): string {
  const { datos } = JSON.parse(copiaConTerminos(nombres)) as Copia
  return copia({ ...datos, definiciones: datos.definiciones.map((d) => ({ ...d, borradoEn: T0 + 1000 })) })
}

/** El término de las cuatro fuentes ficticias y el enlace («slug») de su ficha. */
export const TERMINO_FUENTES = 'palabra ficticia'
export const SLUG_FUENTES = 'palabra-ficticia'

/** Los identificadores de las cuatro fuentes ficticias (ver copiaCuatroFuentes). */
export const ID_FUENTES = {
  termino: 'prueba-termino-palabra-ficticia',
  antiguo: 'prueba-autor-santo-antiguo',
  medieval: 'prueba-autor-medieval',
  organizacion: 'prueba-autor-organizacion',
  papa: 'prueba-autor-papa',
  regla: 'prueba-obra-regla',
  tratado: 'prueba-obra-tratado',
  catecismo: 'prueba-obra-catecismo',
  exhortacion: 'prueba-obra-exhortacion',
  edicionRegla: 'prueba-edicion-regla',
  defRegla: 'prueba-definicion-regla',
  defTratado: 'prueba-definicion-tratado',
  defCatecismo: 'prueba-definicion-catecismo',
  defExhortacion: 'prueba-definicion-exhortacion',
} as const

/**
 * Cuatro definiciones documentadas de «palabra ficticia», cada una de una fuente inventada:
 *
 * - A · Santo Ficticio Antiguo (Santo/a), «Regla Inventada» (s. VI). Sin clasificar, verificada. Citada de una
 *   edición, con su página; el enlace es el de la edición.
 * - B · Autora Ficticia Medieval (Santo/a, Doctor/a de la Iglesia), «Tratado Inventado» (c. 1301–1305). Definición
 *   formal, por cotejar. El enlace es el de la obra.
 * - C · Organización Ficticia (organización; Magisterio), «Catecismo Inventado» (1950), promulgado por el autor de D.
 *   Con acepción, definición formal, verificada. El enlace es el suyo.
 * - D · Papa Ficticio (Papa, Santo/a), «Exhortación Inventada» (14 de marzo de 1975). Enseñanza, verificada. El enlace
 *   es el suyo, aunque la obra tenga otro más general.
 *
 * Así, entre las cuatro, cada filtro da un resultado distinto (Papa, D; Santo/a, A, B y D; siglo XX, C y D; formal, B
 * y C; por cotejar, B), y cada una enlaza a un solo sitio. En las listas van por orden de identificador, como en las
 * copias de la app (catecismo, exhortación, regla, tratado), que no es el cronológico (A, B, C, D) ni el inverso; por el
 * nombre de su autor tampoco salen así (B, C, D, A), ni por el título de la obra (C, D, A, B): si se ven en orden
 * cronológico, es por sus fechas. Y el día de la de D no se puede confundir con el mes: no hay mes 14.
 *
 * La usan también las pruebas unitarias (tests/unit/cuatro-fuentes.test.ts fija sus referencias).
 */
export function copiaCuatroFuentes(): string {
  const tiempo = crearMarcaTiempo()
  const I = ID_FUENTES
  const autor = (id: string, nombre: string, clase: Autor['clase'], tipos: string[], notaFechas = ''): Autor => ({
    id,
    nombre,
    clase,
    tipos,
    notaFechas,
    ...tiempo(),
  })
  const autores = [
    autor(I.antiguo, 'Santo Ficticio Antiguo', 'persona', ['Santo/a']),
    autor(I.medieval, 'Autora Ficticia Medieval', 'persona', ['Santo/a', 'Doctor/a de la Iglesia']),
    autor(I.organizacion, 'Organización Ficticia', 'organizacion', ['Magisterio']),
    autor(I.papa, 'Papa Ficticio', 'persona', ['Papa', 'Santo/a'], 'Papa imaginario de 1970 a 1980.'),
  ]
  const obra = (id: string, titulo: string, autorId: string, tipoDocumento: string, fecha: Fecha, cambios: Partial<Obra> = {}): Obra => ({
    id,
    titulo,
    autorId,
    promulgadoPorId: null,
    tipoDocumento,
    fecha,
    notaFecha: '',
    idiomaOriginal: '',
    url: '',
    ...cambios,
    ...tiempo(),
  })
  const obras = [
    obra(I.catecismo, 'Catecismo Inventado', I.organizacion, 'Catecismo', { precision: 'anio', anio: 1950 }, { promulgadoPorId: I.papa }),
    obra(I.exhortacion, 'Exhortación Inventada', I.papa, 'Exhortación apostólica', { precision: 'dia', dia: 14, mes: 3, anio: 1975 }, {
      url: 'https://ejemplo.invalid/exhortacion-inventada',
    }),
    obra(I.regla, 'Regla Inventada', I.antiguo, 'Regla', { precision: 'siglo', siglo: 6 }),
    obra(I.tratado, 'Tratado Inventado', I.medieval, 'Tratado', { precision: 'intervalo', anio: 1301, anioFin: 1305, aprox: true }, {
      notaFecha: 'Datación inventada para las pruebas.',
      url: 'https://ejemplo.invalid/tratado-inventado',
    }),
  ]
  const edicion: Edicion = {
    id: I.edicionRegla,
    obraId: I.regla,
    titulo: '',
    traductor: 'Traductor Ficticio',
    editorial: 'Editorial Inventada',
    lugar: '',
    anio: '2008',
    detalles: '3.ª ed.',
    url: 'https://ejemplo.invalid/regla-inventada/edicion-2008',
    ...tiempo(),
  }
  const verificada = { estado: 'verificada', fechaVerificacion: '2026-01-02', notaVerificacion: 'Cotejo inventado para las pruebas.' } as const
  const definicion = (id: string, obraId: string, cita: string, localizacion: string, cambios: Partial<Definicion>): Definicion => ({
    ...definicionBase(id, I.termino, obraId, cita, localizacion),
    fechaConsulta: '2026-01-02',
    ...cambios,
    ...tiempo(),
  })
  const definiciones = [
    definicion(
      I.defCatecismo,
      I.catecismo,
      'Cita inventada del catecismo (de mentira): con ella se prueba que la app copia bien lo que se le escribe, y nada más.',
      'n. 144',
      {
        ...verificada,
        acepcion: 'sentido ficticio',
        clase: 'formal',
        url: 'https://ejemplo.invalid/catecismo-inventado/144',
        cotejadaCon: 'la página web ficticia del catecismo',
      },
    ),
    definicion(
      I.defExhortacion,
      I.exhortacion,
      'Cita inventada de la exhortación: una frase bastante más larga que las otras, para comprobar que en la ficha se ve entera, aunque ocupe varias líneas, y que se copia tal cual, sin perder ni una coma por el camino.',
      'n. 91, 2.º párrafo',
      {
        ...verificada,
        clase: 'ensenanza',
        url: 'https://ejemplo.invalid/exhortacion-inventada/91',
        cotejadaCon: 'la página web ficticia de la exhortación',
      },
    ),
    definicion(I.defRegla, I.regla, 'Cita inventada de la regla: primera frase de relleno. Segunda frase que tampoco enseña nada.', 'cap. V, vv. 1–2', {
      ...verificada,
      edicionId: I.edicionRegla,
      pagina: '53 de la edición (p. 51 del archivo)',
      cotejadaCon: 'la edición impresa ficticia de 2008',
    }),
    definicion(I.defTratado, I.tratado, 'Cita inventada del tratado: una definición de mentira, sin contenido real.', 'II-II, q. 10, a. 3, respuesta', {
      clase: 'formal',
      estado: 'por-cotejar',
      notaVerificacion: 'Traducción sin identificar (inventado para las pruebas).',
    }),
  ]
  const terminos: Termino[] = [{ id: I.termino, nombre: TERMINO_FUENTES, variantes: [], ...tiempo() }]
  return copia({ terminos, autores, obras, ediciones: [edicion], definiciones, marcas: [] })
}

/** Varias copias ficticias en una, para traerlas en una sola importación (sus identificadores no coinciden). */
export function juntarCopias(...textos: string[]): string {
  const datos = textos.map((texto) => (JSON.parse(texto) as Copia).datos)
  return copia({
    terminos: datos.flatMap((d) => d.terminos),
    autores: datos.flatMap((d) => d.autores),
    obras: datos.flatMap((d) => d.obras),
    ediciones: datos.flatMap((d) => d.ediciones),
    definiciones: datos.flatMap((d) => d.definiciones),
    marcas: datos.flatMap((d) => d.marcas),
  })
}

/** Un solo término con esas definiciones, todas de la misma obra inventada: «cap. 1», «cap. 2»…; y, aparte, esos borradores. */
export function copiaConMuchasDefiniciones(termino: string, cuantas: number, borradores = 0): string {
  const suyos = (n: number) => Array.from({ length: n }, () => termino)
  const { datos } = JSON.parse(copiaConTerminos(suyos(cuantas), suyos(borradores))) as Copia
  const terminos = datos.terminos.slice(0, 1)
  const definiciones = datos.definiciones.map((d, i) => ({ ...d, terminoId: terminos[0]!.id, cita: `Cita inventada número ${i + 1}.` }))
  return copia({ ...datos, terminos, definiciones })
}

/** Un término con una definición de cada autor: «Autor Inventado 1», «Autor Inventado 2»… Cada uno, un año después. */
export function copiaConMuchosAutores(termino: string, cuantos: number): string {
  const { datos } = JSON.parse(copiaConMuchasDefiniciones(termino, cuantos)) as Copia
  const [autor, obra] = [datos.autores[0]!, datos.obras[0]!]
  const n = Array.from({ length: cuantos }, (_, i) => i + 1)
  return copia({
    ...datos,
    autores: n.map((i) => ({ ...autor, id: `prueba-autor-${i}`, nombre: `Autor Inventado ${i}` })),
    obras: n.map((i) => ({ ...obra, id: `prueba-obra-${i}`, titulo: `Tratado Inventado ${i}`, autorId: `prueba-autor-${i}`, fecha: { precision: 'anio', anio: 1900 + i } })),
    definiciones: datos.definiciones.map((d, i) => ({ ...d, obraId: `prueba-obra-${i + 1}` })),
  })
}

/** Quien promulgó el documento de copiaConDocumentoPromulgado. */
export const ID_PROMULGADOR = 'prueba-autor-que-promulga'

/** Esos términos, cada uno con una definición del mismo documento, que promulgó otro: alguien sin ninguna suya y sin tipos. */
export function copiaConDocumentoPromulgado(nombres: string[]): string {
  const { datos } = JSON.parse(copiaConTerminos(nombres)) as Copia
  const promulgador: Autor = { ...datos.autores[0]!, id: ID_PROMULGADOR, nombre: 'Promulgador Ficticio', tipos: [] }
  return copia({ ...datos, autores: [...datos.autores, promulgador], obras: datos.obras.map((o) => ({ ...o, promulgadoPorId: promulgador.id })) })
}

/** Las cuatro fuentes ficticias, con algo cambiado en una de sus definiciones. */
export function copiaCuatroFuentesCon(definicion: string, cambios: Partial<Definicion>): string {
  const { datos } = JSON.parse(copiaCuatroFuentes()) as Copia
  return copia({ ...datos, definiciones: datos.definiciones.map((d) => (d.id === definicion ? { ...d, ...cambios } : d)) })
}

/**
 * Una definición viva cuya obra está en la papelera (como en una copia tocada a mano): al importarla, la obra sale
 * de la papelera y el informe lo avisa.
 */
export function copiaConObraEnPapelera(): string {
  const { datos } = JSON.parse(copiaConTerminos(['término con su obra en la papelera ficticio'])) as Copia
  return copia({ ...datos, obras: datos.obras.map((o) => ({ ...o, borradoEn: T0 + 1000 })) })
}

/**
 * Para las pantallas «Editar…», con identificadores fijos (se abren directamente): un término con una definición
 * documentada, dos autores con una obra cada uno y una edición de cada obra (la de la segunda, sin usar).
 */
export function copiaParaEditar(): string {
  const tiempo = crearMarcaTiempo()
  const autores: Autor[] = [1, 2].map((n) => ({
    id: `prueba-autor-${n}`,
    nombre: `Autor Ficticio ${n}`,
    clase: 'persona',
    tipos: ['Teólogo/a'],
    notaFechas: '',
    ...tiempo(),
  }))
  const obras: Obra[] = [1, 2].map((n) => ({
    id: `prueba-obra-${n}`,
    titulo: `Tratado Inventado ${n}`,
    autorId: `prueba-autor-${n}`,
    promulgadoPorId: null,
    tipoDocumento: 'Tratado',
    fecha: { precision: 'anio', anio: 1900 + n },
    notaFecha: '',
    idiomaOriginal: '',
    url: `https://ejemplo.invalid/tratado-${n}`,
    ...tiempo(),
  }))
  const ediciones: Edicion[] = [1, 2].map((n) => ({
    id: `prueba-edicion-${n}`,
    obraId: `prueba-obra-${n}`,
    titulo: '',
    traductor: n === 1 ? 'Traductor Ficticio' : '',
    editorial: n === 1 ? 'Editorial Inventada' : 'Otra Editorial Inventada',
    lugar: '',
    anio: String(1950 + n),
    detalles: '',
    url: '',
    ...tiempo(),
  }))
  const termino: Termino = { id: 'prueba-termino-editar', nombre: 'término para editar ficticio', variantes: [], ...tiempo() }
  const definicion: Definicion = {
    ...definicionBase('prueba-definicion-editar', termino.id, 'prueba-obra-1', 'Cita inventada para las pruebas.', 'cap. 1'),
    edicionId: 'prueba-edicion-1',
    ...tiempo(),
  }
  return copia({ terminos: [termino], autores, obras, ediciones, definiciones: [definicion], marcas: [] })
}

/**
 * Dos obras duplicadas (mismo título y autor): una con URL y una definición que la usa; otra sin URL, con una
 * definición citada de una edición impresa (documentada, sin URL).
 */
export function copiaConObrasDuplicadas(): string {
  const tiempo = crearMarcaTiempo()
  const autor: Autor = { id: 'prueba-autor', nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '', ...tiempo() }
  const obra = (id: string, url: string): Obra => ({
    id,
    titulo: 'Tratado Inventado de Pruebas',
    autorId: autor.id,
    promulgadoPorId: null,
    tipoDocumento: 'Tratado',
    fecha: { precision: 'anio', anio: 1900 },
    notaFecha: '',
    idiomaOriginal: '',
    url,
    ...tiempo(),
  })
  const conUrl = obra('prueba-obra-con-url', 'https://ejemplo.invalid/tratado')
  const sinUrl = obra('prueba-obra-sin-url', '')
  const impresa: Edicion = {
    id: 'prueba-edicion-impresa',
    obraId: sinUrl.id,
    titulo: '',
    traductor: '',
    editorial: 'Editorial Inventada',
    lugar: '',
    anio: '1950',
    detalles: '',
    url: '',
    ...tiempo(),
  }
  const termino: Termino = { id: 'prueba-termino-obras', nombre: 'término de obras duplicadas ficticio', variantes: [], ...tiempo() }
  const definiciones: Definicion[] = [
    { ...definicionBase('prueba-definicion-con-url', termino.id, conUrl.id, 'Cita inventada en línea.', 'cap. 1'), ...tiempo() },
    {
      ...definicionBase('prueba-definicion-impresa', termino.id, sinUrl.id, 'Cita inventada impresa.', 'cap. 2'),
      edicionId: impresa.id,
      pagina: '12',
      fechaConsulta: '',
      ...tiempo(),
    },
  ]
  return copia({ terminos: [termino], autores: [autor], obras: [conUrl, sinUrl], ediciones: [impresa], definiciones, marcas: [] })
}

/** Dos autoras duplicadas (mismo nombre) con tipos distintos, cada una con una obra distinta. */
export function copiaConAutoresDuplicados(): string {
  const tiempo = crearMarcaTiempo()
  const autores: Autor[] = [
    { id: 'prueba-autora-1', nombre: 'Autora Ficticia', clase: 'persona', tipos: ['Santo/a'], notaFechas: '', ...tiempo() },
    { id: 'prueba-autora-2', nombre: 'Autora Ficticia', clase: 'persona', tipos: ['Papa', 'santo/a'], notaFechas: '', ...tiempo() },
  ]
  const obras: Obra[] = autores.map((a, i) => ({
    id: `prueba-obra-de-autora-${i + 1}`,
    titulo: `Obra Inventada ${i + 1}`,
    autorId: a.id,
    promulgadoPorId: null,
    tipoDocumento: 'Tratado',
    fecha: { precision: 'anio', anio: 1900 + i },
    notaFecha: '',
    idiomaOriginal: '',
    url: `https://ejemplo.invalid/obra-de-autora-${i + 1}`,
    ...tiempo(),
  }))
  return copia({ terminos: [], autores, obras, ediciones: [], definiciones: [], marcas: [] })
}

/** Muchas definiciones sintéticas para medir la búsqueda (criterio 5). */
export function copiaSintetica(nDefiniciones: number): string {
  const r = azar(20261217)
  const tiempo = crearMarcaTiempo()
  const palabra = () =>
    Array.from({ length: 2 + Math.floor(r() * 3) }, () => SILABAS[Math.floor(r() * SILABAS.length)] ?? 'ba').join('')
  const nTerminos = Math.max(1, Math.ceil(nDefiniciones / 10))
  const terminos: Termino[] = []
  const usados = new Set<string>()
  while (terminos.length < nTerminos) {
    const nombre = palabra()
    if (usados.has(nombre)) continue
    usados.add(nombre)
    terminos.push({ id: `sint-t-${terminos.length}`, nombre, variantes: [], ...tiempo() })
  }
  const autores: Autor[] = Array.from({ length: 100 }, (_, i) => ({
    id: `sint-a-${i}`,
    nombre: `Autor Sintético ${i + 1}`,
    clase: 'persona',
    tipos: [i % 3 === 0 ? 'Teólogo/a' : 'Santo/a'],
    notaFechas: '',
    ...tiempo(),
  }))
  const obras: Obra[] = Array.from({ length: 300 }, (_, i) => ({
    id: `sint-o-${i}`,
    titulo: `Obra Sintética ${i + 1}`,
    autorId: autores[i % autores.length]?.id ?? null,
    promulgadoPorId: null,
    tipoDocumento: 'Tratado',
    fecha: { precision: 'anio', anio: 1000 + i },
    notaFecha: '',
    idiomaOriginal: '',
    url: `https://ejemplo.invalid/obra-${i + 1}`,
    ...tiempo(),
  }))
  const definiciones: Definicion[] = Array.from({ length: nDefiniciones }, (_, i) => {
    const cita = `Cita sintética ${i + 1}: ${Array.from({ length: 12 }, palabra).join(' ')}.`
    return {
      ...definicionBase(`sint-d-${i}`, terminos[i % nTerminos]?.id ?? '', obras[i % obras.length]?.id ?? '', cita, `cap. ${1 + (i % 40)}`),
      ...tiempo(),
    }
  })
  return copia({ terminos, autores, obras, ediciones: [], definiciones, marcas: [] })
}

/** Palabras que seguro aparecen en los datos sintéticos, para las búsquedas de la prueba de rendimiento. */
export function consultasSinteticas(texto: string, cuantas: number): string[] {
  const c = JSON.parse(texto) as Copia
  const consultas: string[] = []
  const terminos = c.datos.terminos.map((t) => t.nombre)
  for (let i = 0; consultas.length < cuantas; i++) {
    const t = terminos[(i * 37) % terminos.length] ?? 'ba'
    switch (i % 4) {
      case 0:
        consultas.push(t) // un término entero
        break
      case 1:
        consultas.push(t.slice(0, 3)) // prefijo corto: muchas coincidencias
        break
      case 2:
        consultas.push(`autor sintético ${1 + ((i * 7) % 100)}`)
        break
      default:
        consultas.push(`${t} obra`)
    }
  }
  return consultas
}
