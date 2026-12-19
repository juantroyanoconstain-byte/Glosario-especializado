/**
 * Copias de prueba generadas al vuelo, con datos CLARAMENTE FICTICIOS: palabras inventadas,
 * «Autor Sintético n», «Obra Sintética n», dominios .invalid. Nunca se usan como contenido real.
 */
import { FORMATO, VERSION_ESQUEMA, recuentosDe, textoCopia, type Copia } from '../../src/datos/copias'
import type { Autor, Datos, Definicion, Edicion, Obra, Termino } from '../../src/dominio/tipos'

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
