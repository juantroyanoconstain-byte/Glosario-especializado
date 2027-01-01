/**
 * Para probar las copias de formato 2: lo guardado al azar, con todo lo que se puede guardar y los textos más raros que
 * se pueden escribir. No son datos a los que se llegue con los gestos de la app (para eso está el generador de historias
 * de nucleo/banco), sino todo lo que el lector da por bueno. Todo es inventado.
 */
import { FECHA_INTERNA_MAXIMA } from '../../src/datos/nucleo/limites'
import { crudoVacio, idCapitulo, idEnlace, idExpresion, idFamilia, idVersiculo } from '../../src/datos/nucleo/crudo'
import type { Crudo, Marca, Modificable } from '../../src/datos/nucleo/tipos'
import { limpiarFecha } from '../../src/dominio/fechas'
import { TABLAS, type Fecha, type Id, type Listas, type Tabla } from '../../src/dominio/tipos'
import type { Azar } from './nucleo/banco/azar'

/** Comillas, barras, saltos de línea de todas clases, separadores raros, invisibles, tildes de las dos maneras, emojis… */
export const TROZOS: readonly string[] = [
  '"',
  "'",
  '\\',
  '\\n',
  '\n',
  '\r\n',
  '\r',
  '\t',
  '\u2028',
  '\u2029',
  '\u0085',
  '\u00a0',
  '\u200b',
  '\ufeff',
  '\u0000',
  '\u001f',
  '\u007f',
  'á',
  'a\u0301',
  'ñ',
  'n\u0303',
  'ü',
  'ﬁ',
  'Å',
  'A\u030a',
  '😀',
  '👨‍👩‍👧',
  '🇨🇴',
  // Mitades sueltas de un par sustituto: un texto cortado por la mitad de un emoji.
  '\ud83d',
  '\ude00',
  '\udfff',
  '\ud800',
  ' ',
  '  ',
  '{',
  '}',
  '[',
  ']',
  ',',
  ':',
  '],\n"marcas":[',
  '{"id":"x"}',
  '</script>',
  '&amp;',
  '%00',
  '\\u0041',
  '\\ud83d',
  'palabra inventada',
  'Texto de prueba',
  '0',
  '-1',
  'null',
  'true',
  'undefined',
  '__proto__',
  'constructor',
]

/** Un texto de hasta seis trozos; a veces, vacío. Con `algo`, nunca queda en blanco (un nombre, un título). */
export function textoRaro(az: Azar, algo = false): string {
  const texto = Array.from({ length: az.entero(7) }, () => az.elige(TROZOS)).join('')
  return algo && texto.trim() === '' ? `x${texto}` : texto
}

const textosRaros = (az: Azar): string[] => Array.from({ length: az.entero(4) }, () => textoRaro(az))

/** Las fechas de un texto, de todas las precisiones, tal como las deja el formulario. */
const FECHAS: readonly (Fecha | null)[] = (
  [
    { precision: 'dia', anio: 2024, mes: 2, dia: 29 },
    { precision: 'mes', anio: -400, mes: 12 },
    { precision: 'anio', anio: 1992 },
    { precision: 'anio', anio: 1271, aprox: true },
    { precision: 'intervalo', anio: 1271, anioFin: 1272, aprox: true },
    { precision: 'intervalo', anio: -10, anioFin: 5 },
    { precision: 'antes', anio: 600 },
    { precision: 'despues', anio: 1 },
    { precision: 'siglo', siglo: 6 },
    { precision: 'siglo', siglo: -3 },
    { precision: 'desconocida' },
  ] satisfies Fecha[]
).map(limpiarFecha)

const DIRECCIONES = ['', 'https://fuentes.invalid/de-prueba', 'http://fuentes.invalid/a b?c=d&e=%20#f', ' https://fuentes.invalid/con-espacios ', 'HTTPS://FUENTES.INVALID/ñ/😀']
const DIAS = ['', '2026-12-30', '2024-02-29', '0001-01-01']

/** Identificadores de todas las formas que valen: cortos, solo cifras, con nombres que ya significan algo en JavaScript, de 100 letras… */
const IDS_RAROS = ['constructor', 'toString', 'hasOwnProperty', 'valueOf', '0', '00', '123', '1e3', 'A', 'a-b_c', 'p-', 'p-x', 'Z'.repeat(100), 'x'.repeat(99)]
/** El de un término puede ser el del recuperado de una definición: «p-» y el de ella. */
const IDS_RAROS_DE_TERMINO = [...IDS_RAROS, `p-${'Z'.repeat(100)}`, `p-${'d'.repeat(100)}`]

const FECHAS_INTERNAS = [0, 1, 2, 999, 1_700_000_000_000, 1_766_000_000_000, FECHA_INTERNA_MAXIMA - 1, FECHA_INTERNA_MAXIMA]

export function listasAlAzar(az: Azar): Listas | null {
  return az.prob(0.3) ? null : { tiposAutor: textosRaros(az), tiposDocumento: textosRaros(az) }
}

/** Lo guardado al azar. `tamano`: cuántas fichas y apuntes de cada clase, como mucho. */
export function crudoAlAzar(az: Azar, tamano = 5): Crudo {
  const crudo: Modificable<Crudo> = crudoVacio()
  const usados = new Set<Id>()
  const nuevoId = (tabla: Tabla): Id => {
    for (;;) {
      const id = az.prob(0.3) ? az.elige(tabla === 'terminos' ? IDS_RAROS_DE_TERMINO : IDS_RAROS) : `${az.elige(['t', 'd', 'x', '9', 'p-'])}${az.entero(1000)}`
      if (!usados.has(id)) return usados.add(id), id
    }
  }
  const cuando = (): number => (az.prob(0.5) ? az.elige(FECHAS_INTERNAS) : 1_700_000_000_000 + az.entero(1_000_000))
  const cuantos = (): number => az.entero(tamano + 1)
  /** A veces, uno que no está en ningún sitio: lo guardado puede nombrar cosas que este aparato no tiene. */
  const alguno = (de: ReadonlyMap<Id, unknown>): Id => (de.size > 0 && az.prob(0.8) ? az.elige([...de.keys()]) : `suelto-${az.entero(50)}`)
  const ficha = (tabla: Tabla) => ({ id: nuevoId(tabla), creadoEn: cuando(), actualizadoEn: cuando(), existeEn: cuando(), borradoEn: az.prob(0.3) ? cuando() : null })
  const apunte = () => ({ actualizadoEn: cuando(), borradoEn: az.prob(0.3) ? cuando() : null })

  for (let n = cuantos(); n > 0; n--) {
    const f = ficha('terminos')
    crudo.terminos.set(f.id, {
      ...f,
      nombre: textoRaro(az, true),
      variantes: textosRaros(az),
      // Un campo sin definir es como si no estuviera: se guarda así algunas veces.
      ...(f.borradoEn !== null && az.prob(0.5) ? { unidoA: alguno(crudo.terminos) } : az.prob(0.2) ? { unidoA: undefined } : {}),
    })
  }
  for (let n = cuantos(); n > 0; n--) {
    const f = ficha('autores')
    crudo.autores.set(f.id, { ...f, nombre: textoRaro(az, true), clase: az.elige(['persona', 'organizacion']), tipos: textosRaros(az), notaFechas: textoRaro(az) })
  }
  for (let n = cuantos(); n > 0; n--) {
    const f = ficha('obras')
    crudo.obras.set(f.id, {
      ...f,
      titulo: textoRaro(az, true),
      autorId: az.prob(0.3) ? null : alguno(crudo.autores),
      promulgadoPorId: az.prob(0.7) ? null : alguno(crudo.autores),
      tipoDocumento: textoRaro(az),
      fecha: az.elige(FECHAS),
      notaFecha: textoRaro(az),
      idiomaOriginal: textoRaro(az),
      url: az.elige(DIRECCIONES),
    })
  }
  for (let n = cuantos(); n > 0; n--) {
    const f = ficha('ediciones')
    const campos = { titulo: textoRaro(az), traductor: textoRaro(az), editorial: textoRaro(az) }
    // Una edición lleva al menos uno de los tres.
    if (!campos.titulo.trim() && !campos.traductor.trim() && !campos.editorial.trim()) campos[az.elige(['titulo', 'traductor', 'editorial'] as const)] = textoRaro(az, true)
    crudo.ediciones.set(f.id, { ...f, obraId: alguno(crudo.obras), ...campos, lugar: textoRaro(az), anio: textoRaro(az), detalles: textoRaro(az), url: az.elige(DIRECCIONES) })
  }
  for (let n = cuantos(); n > 0; n--) {
    const f = ficha('definiciones')
    const verificada = az.prob(0.3)
    crudo.definiciones.set(f.id, {
      ...f,
      ...(az.prob(0.3) && { contenidoEn: cuando() }),
      // Las que vienen de la versión 1 conservan su término y si era la preferida.
      ...(az.prob(0.5) && { terminoId: alguno(crudo.terminos), preferida: az.prob(0.5) }),
      acepcion: textoRaro(az),
      obraId: az.prob(0.3) ? null : alguno(crudo.obras),
      edicionId: az.prob(0.6) ? null : alguno(crudo.ediciones),
      cita: textoRaro(az),
      textoOriginal: textoRaro(az),
      localizacion: textoRaro(az),
      pagina: textoRaro(az),
      fecha: az.elige(FECHAS),
      clase: az.elige(['formal', 'ensenanza', 'sin']),
      url: az.elige(DIRECCIONES),
      fechaConsulta: az.elige(DIAS),
      // Verificada: con su fecha, con qué se cotejó y sin ser de segunda mano.
      tomadaDe: verificada ? az.elige(['', ' ', '\n']) : textoRaro(az),
      estado: verificada ? 'verificada' : az.elige(['por-cotejar', 'sin-verificar']),
      fechaVerificacion: verificada ? '2026-12-30' : az.elige(DIAS),
      cotejadaCon: textoRaro(az, verificada),
      notaVerificacion: textoRaro(az),
      miNota: textoRaro(az),
    })
  }

  for (let n = cuantos() * 2; n > 0; n--) {
    const [definicionId, terminoId] = [alguno(crudo.definiciones), alguno(crudo.terminos)]
    const id = idEnlace(definicionId, terminoId)
    crudo.enlaces.set(id, { id, definicionId, terminoId, nombre: textoRaro(az), preferida: az.prob(0.4), preferidaEn: cuando(), ...(az.prob(0.5) && { segunV1: cuando() }), ...apunte() })
  }
  for (let n = cuantos() * 3; n > 0; n--) {
    // Un libro que la app no conoce, bien escrito, también vale.
    const ref = { libro: az.elige(['lucas', 'lucas', 'libro-inventado', '2-de-prueba']), capitulo: 1 + az.entero(150), versiculo: `${az.entero(177)}${az.elige(['', '', 'a', 'z'])}` }
    const [terminoId, otraForma] = [alguno(crudo.terminos), az.prob(0.3)]
    const id = idVersiculo(terminoId, ref, otraForma)
    crudo.versiculos.set(id, { id, terminoId, ...ref, otraForma, ...apunte() })
  }
  for (let n = cuantos(); n > 0; n--) {
    const [x, y] = [alguno(crudo.terminos), alguno(crudo.terminos)]
    if (x === y) continue
    const [a, b] = x < y ? [x, y] : [y, x]
    crudo.familias.set(idFamilia(a, b), { id: idFamilia(a, b), a, b, ...apunte() })
  }
  for (let n = cuantos(); n > 0; n--) {
    const [expresionId, palabraId] = [alguno(crudo.terminos), alguno(crudo.terminos)]
    crudo.expresiones.set(idExpresion(expresionId, palabraId), { id: idExpresion(expresionId, palabraId), expresionId, palabraId, ...apunte() })
  }
  for (let n = cuantos(); n > 0; n--) {
    const [libro, capitulo] = [az.elige(['lucas', 'libro-inventado']), 1 + az.entero(24)]
    crudo.capitulos.set(idCapitulo(libro, capitulo), { id: idCapitulo(libro, capitulo), libro, capitulo, ...apunte() })
  }

  // Marcas: de una ficha que sigue guardada (tapada o no) o de una que ya no está. Nunca con el identificador de otra tabla.
  for (let n = cuantos(); n > 0; n--) {
    const tabla: Tabla = az.elige(TABLAS)
    const suyas: ReadonlyMap<Id, unknown> = crudo[tabla]
    const id = suyas.size > 0 && az.prob(0.5) ? az.elige([...suyas.keys()]) : nuevoId(tabla)
    const marca: Marca = { id, tabla, borradoEn: cuando(), actualizadoEn: cuando() }
    if (tabla === 'terminos' && az.prob(0.4)) marca.unidoA = alguno(crudo.terminos)
    if ((tabla === 'terminos' || tabla === 'obras') && az.prob(0.6)) {
      const suyo = tabla === 'terminos' ? crudo.definiciones : crudo.ediciones
      // También vacía, y con identificadores que JavaScript pondría los primeros por ser números.
      marca.con = Object.fromEntries(Array.from({ length: az.entero(4) }, () => [az.prob(0.5) ? alguno(suyo) : az.elige(IDS_RAROS), cuando()]))
    }
    crudo.marcas.set(id, marca)
  }
  return crudo
}
