/**
 * El lector de copias de formato 2 comprueba todo lo que entra y acepta la copia entera o la rechaza entera, con la
 * frase de siempre (apartado 7 de DATOS-v2). Aquí, caso a caso: qué rechaza, con qué palabras, y qué no rechaza.
 * Todos los datos son inventados.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  choqueDeTablas,
  crearCopia,
  leerCopia,
  leerCopiaObjeto,
  momentoDeCopia,
  textoCopia,
  VERSION_ESQUEMA,
  type Copia,
  type Lectura,
  type Lista,
} from '../../src/datos/formato2'
import { fechaMasAlta, TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import { FECHA_INTERNA_MAXIMA, idDeTerminoValido, idValido } from '../../src/datos/nucleo/limites'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { vista } from '../../src/datos/nucleo/vista'
import { autor, borrada, capitulo, crudoCon, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './nucleo/ayudas'

const CUANDO = new Date('2026-12-30T12:00:00.000Z')
const REPETIDOS = 'El archivo tiene identificadores repetidos: parece dañado.'
const RECUENTOS = 'Los recuentos del archivo no coinciden con su contenido: puede estar incompleto o dañado.'
const SIN_VERSION = 'La copia no indica una versión de formato válida.'

/** Cómo se dice cada lista cuando falta. */
const SE_LLAMA: Record<Lista, string> = {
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

/** Un glosario pequeño con una cosa de cada clase. En cada lista del archivo van por orden: t1, t2, t3; las marcas, t9, o9, a9. */
const MUESTRA: Crudo = crudoCon({
  terminos: [termino('t1'), borrada(termino('t2'), 20, 't1'), termino('t3')],
  autores: [autor('a1')],
  obras: [obra('o1', { autorId: 'a1', url: 'https://fuentes.invalid/obra-de-prueba', fecha: { precision: 'anio', anio: 1999 } })],
  ediciones: [edicion('e1', 'o1')],
  definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1', contenidoEn: 5 }), definicion('d2', { terminoId: 't1', preferida: true })],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't1', { segunV1: 10 })],
  versiculos: [versiculo('t1', '1'), versiculo('t1', '2b', { otraForma: true })],
  familias: [familia('t1', 't3')],
  expresiones: [expresion('t3', 't1')],
  capitulos: [capitulo(1)],
  marcas: [marca('terminos', 't9', 30, { unidoA: 't1', con: { d1: 10 } }), marca('obras', 'o9', 31, { con: { e1: 10 } }), marca('autores', 'a9', 32)],
})

type Registro = Record<string, unknown>
type Buena = Extract<Lectura, { ok: true }>

const copiaDeMuestra = async (): Promise<Copia> => structuredClone(await crearCopia(MUESTRA, null, CUANDO, 'pruebas'))

/** El registro n.º `n` (el primero es el 1) de una lista de la copia. */
const reg = (c: Copia, lista: Lista, n = 1): Registro => c.datos[lista][n - 1]!

function anadir(c: Copia, lista: Lista, registro: Registro): void {
  c.datos[lista].push(registro)
  c.recuentos[lista]++
}

/** Lee la copia de muestra después de tocarla. */
async function leerTocada(tocar: (c: Copia) => void): Promise<Lectura> {
  const c = await copiaDeMuestra()
  tocar(c)
  return leerCopiaObjeto(c)
}

async function buenaTocada(tocar: (c: Copia) => void): Promise<Buena> {
  const leida = await leerTocada(tocar)
  if (!leida.ok) throw new Error(`No se leyó: ${leida.error}`)
  return leida
}

/** Cada caso: qué se le hace a la copia y con qué frase, exacta, se rechaza. */
type Caso = [nombre: string, tocar: (c: Copia) => void, frase: string]

function rechaza(casos: Caso[]): void {
  it.each(casos)('%s', async (_nombre, tocar, frase) => {
    // Rechazada entera: no se devuelve nada de lo que traía.
    expect(await leerTocada(tocar)).toEqual({ ok: false, error: frase })
  })
}

it('la copia de muestra, sin tocar, se lee entera', async () => {
  const leida = await buenaTocada(() => {})
  expect(leida.crudo).toEqual(MUESTRA)
  expect(leida).toMatchObject({ listas: null, migradaDesde: null, exportedAt: '2026-12-30T12:00:00.000Z', appVersion: 'pruebas', hechaEn: CUANDO.getTime(), fechaMasAlta: 32, huella: 'coincide' })
})

describe('así es el archivo', () => {
  it('una cosa por línea, sin sangría y sin los campos vacíos; los apuntes, sin su identificador', async () => {
    const crudo = crudoCon({
      terminos: [termino('t1', { variantes: ['otra forma'] }), borrada(termino('t2'), 20, 't1')],
      definiciones: [definicion('d1', { terminoId: 't1', preferida: false, fecha: { precision: 'siglo', siglo: 6 } })],
      enlaces: [enlace('d1', 't1', { segunV1: 10 })],
      versiculos: [versiculo('t1', '3a', { borradoEn: 12, actualizadoEn: 12 })],
      marcas: [marca('obras', 'o9', 31, { con: { e2: 7, e1: 10, '5': 3 } })],
    })
    const copia = await crearCopia(crudo, { tiposAutor: ['Tipo de prueba'], tiposDocumento: [] }, CUANDO, '2.0.0-de-prueba')
    expect(textoCopia(copia)).toBe(
      [
        '{"formato":"glosario-espiritual",',
        '"schemaVersion":2,',
        '"exportedAt":"2026-12-30T12:00:00.000Z",',
        '"appVersion":"2.0.0-de-prueba",',
        '"recuentos":{"terminos":2,"autores":0,"obras":0,"ediciones":0,"definiciones":1,"enlaces":1,"versiculos":1,"familias":0,"expresiones":0,"capitulos":0,"marcas":1},',
        '"listas":{"tiposAutor":["Tipo de prueba"],"tiposDocumento":[]},',
        `"huella":"${copia.huella}",`,
        '"datos":{',
        '"terminos":[',
        '{"id":"t1","creadoEn":10,"actualizadoEn":10,"existeEn":10,"nombre":"palabra ficticia t1","variantes":["otra forma"]},',
        '{"id":"t2","creadoEn":10,"actualizadoEn":10,"existeEn":20,"borradoEn":20,"unidoA":"t1","nombre":"palabra ficticia t2"}',
        '],',
        '"autores":[],',
        '"obras":[],',
        '"ediciones":[],',
        '"definiciones":[',
        '{"id":"d1","creadoEn":10,"actualizadoEn":10,"existeEn":10,"terminoId":"t1","preferida":false,"cita":"Cita ficticia d1.","fecha":{"precision":"siglo","siglo":6}}',
        '],',
        '"enlaces":[',
        '{"definicionId":"d1","terminoId":"t1","nombre":"palabra ficticia t1","preferidaEn":0,"segunV1":10,"actualizadoEn":10}',
        '],',
        '"versiculos":[',
        '{"terminoId":"t1","libro":"lucas","capitulo":1,"versiculo":"3a","actualizadoEn":12,"borradoEn":12}',
        '],',
        '"familias":[],',
        '"expresiones":[],',
        '"capitulos":[],',
        '"marcas":[',
        '{"id":"o9","tabla":"obras","borradoEn":31,"actualizadoEn":31,"con":{"5":3,"e1":10,"e2":7}}',
        ']',
        '}}',
        '',
      ].join('\n'),
    )
    expect(copia.huella).toMatch(/^[0-9a-f]{64}$/)
  })

  it('lo mismo guardado da el mismo archivo, se guardara en el orden que se guardara', async () => {
    const alReves = crudoCon({})
    for (const lista of TABLAS_DEL_CRUDO) {
      const destino = alReves[lista] as Map<string, unknown>
      for (const [id, registro] of [...(MUESTRA[lista] as ReadonlyMap<string, unknown>)].reverse()) destino.set(id, registro)
    }
    expect([...alReves.terminos.keys()]).toEqual(['t3', 't2', 't1'])
    expect(textoCopia(await crearCopia(alReves, null, CUANDO, 'pruebas'))).toBe(textoCopia(await crearCopia(MUESTRA, null, CUANDO, 'pruebas')))
  })

  it('solo se exporta lo guardado: lo que se ve tiene las mismas tablas, y no sale', async () => {
    const { visto } = vista(MUESTRA)
    expect(visto.terminos.size).toBeGreaterThan(0)
    await expect(crearCopia(visto as unknown as Crudo, null, CUANDO, 'pruebas')).rejects.toThrow('solo se exporta lo guardado')
    await expect(crearCopia({ ...MUESTRA, clase: undefined } as unknown as Crudo, null, CUANDO, 'pruebas')).rejects.toThrow('solo se exporta lo guardado')
  })
})

describe('lo que no es una copia de hoy', () => {
  it.each([
    ['', 'El archivo no se puede leer: no es una copia del glosario o está incompleto.'],
    ['{"formato":"glosario-espiritual","schemaVersion":2', 'El archivo no se puede leer: no es una copia del glosario o está incompleto.'],
    ['null', 'El archivo: no tiene el formato esperado.'],
    ['[]', 'El archivo: no tiene el formato esperado.'],
    ['7', 'El archivo: no tiene el formato esperado.'],
    ['"hola"', 'El archivo: no tiene el formato esperado.'],
    ['{}', 'Este archivo no es una copia del glosario.'],
    ['{"formato":"otra-cosa","schemaVersion":2}', 'Este archivo no es una copia del glosario.'],
    ['{"formato":"glosario-espiritual"}', SIN_VERSION],
    ['{"formato":"glosario-espiritual","schemaVersion":0}', SIN_VERSION],
    ['{"formato":"glosario-espiritual","schemaVersion":-2}', SIN_VERSION],
    ['{"formato":"glosario-espiritual","schemaVersion":1.5}', SIN_VERSION],
    ['{"formato":"glosario-espiritual","schemaVersion":"2"}', SIN_VERSION],
    ['{"formato":"glosario-espiritual","schemaVersion":2}', 'Los datos: no tiene el formato esperado.'],
    ['{"formato":"glosario-espiritual","schemaVersion":2,"datos":[]}', 'Los datos: no tiene el formato esperado.'],
    ['{"formato":"glosario-espiritual","schemaVersion":2,"datos":{}}', 'Falta la lista de términos: el archivo parece incompleto o dañado.'],
  ])('%s', async (texto, frase) => {
    expect(await leerCopia(texto)).toEqual({ ok: false, error: frase })
  })

  it('una copia de un formato más nuevo: el texto de siempre, con el número de hoy', async () => {
    expect(VERSION_ESQUEMA).toBe(2)
    for (const version of [3, 4, 99]) {
      expect(await leerTocada((c) => void ((c as { schemaVersion: number }).schemaVersion = version))).toEqual({
        ok: false,
        error: `Esta copia se hizo con una versión más nueva de la app (formato ${version}; esta app lee hasta el 2). Actualiza la app y vuelve a importarla.`,
      })
    }
  })

  it('si algo falla por dentro, la copia se rechaza con una frase: leer nunca rompe la pantalla', async () => {
    const queFalla = new Proxy({}, { get: () => { throw new Error('fallo de prueba') } })
    expect(await leerTocada((c) => void ((c as { datos: unknown }).datos = queFalla))).toEqual({ ok: false, error: 'El archivo no se puede leer como copia del glosario.' })
  })

  it('con la marca de orden de bytes de algunos editores delante, se lee', async () => {
    const texto = textoCopia(await crearCopia(MUESTRA, null, CUANDO, 'pruebas'))
    const leida = await leerCopia(`\uFEFF${texto}`)
    expect(leida.ok && leida.huella).toBe('coincide')
  })

  it('con finales de línea de Windows, se lee y la huella coincide', async () => {
    const texto = textoCopia(await crearCopia(MUESTRA, null, CUANDO, 'pruebas'))
    const leida = await leerCopia(texto.replaceAll('\n', '\r\n'))
    expect(leida.ok && leida.huella).toBe('coincide')
    expect(leida.ok && leida.crudo).toEqual(MUESTRA)
  })
})

describe('listas y recuentos', () => {
  rechaza([
    ...TABLAS_DEL_CRUDO.map((lista): Caso => [`sin la lista «${lista}»`, (c) => void delete (c.datos as Partial<Copia['datos']>)[lista], `Falta la lista de ${SE_LLAMA[lista]}: el archivo parece incompleto o dañado.`]),
    ...TABLAS_DEL_CRUDO.map((lista): Caso => [`con un «${lista}» de más en los recuentos`, (c) => void c.recuentos[lista]++, RECUENTOS]),
    ...TABLAS_DEL_CRUDO.map((lista): Caso => [`sin el último registro de «${lista}»`, (c) => void c.datos[lista].pop(), RECUENTOS]),
    ['una lista que no es una lista', (c) => void ((c.datos as Record<string, unknown>)['familias'] = {}), 'Falta la lista de familias: el archivo parece incompleto o dañado.'],
    ['sin recuentos', (c) => void delete (c as Partial<Copia>).recuentos, 'Los recuentos: no tiene el formato esperado.'],
    ['un recuento escrito como texto', (c) => void ((c.recuentos as Record<string, unknown>)['marcas'] = '3'), RECUENTOS],
    ['sin el recuento de una lista de apuntes', (c) => void delete (c.recuentos as Partial<Copia['recuentos']>).capitulos, RECUENTOS],
    ['las listas de tipos no son un objeto', (c) => void ((c as { listas: unknown }).listas = 'x'), 'Listas de tipos: no tiene el formato esperado.'],
    ['una lista de tipos no es una lista de textos', (c) => void ((c as { listas: unknown }).listas = { tiposAutor: ['a', 1] }), 'Listas de tipos: el campo «tiposAutor» debería ser una lista de textos.'],
  ])

  it('las listas de tipos vuelven tal cual; si falta una de las dos, vacía', async () => {
    const listas = { tiposAutor: [' con espacios ', 'repetido', 'repetido', ''], tiposDocumento: ['Tipo de prueba'] }
    expect((await buenaTocada((c) => void (c.listas = listas))).listas).toEqual(listas)
    expect((await buenaTocada((c) => void ((c as { listas: unknown }).listas = { tiposDocumento: ['x'] }))).listas).toEqual({ tiposAutor: [], tiposDocumento: ['x'] })
    expect((await buenaTocada((c) => void delete (c as Partial<Copia>).listas)).listas).toBeNull()
  })
})

describe('fichas', () => {
  const FICHAS = [
    ['terminos', 'Término'],
    ['autores', 'Autor'],
    ['obras', 'Documento'],
    ['ediciones', 'Edición'],
    ['definiciones', 'Definición'],
  ] as const

  rechaza([
    ...FICHAS.map(([lista, nombre]): Caso => [`${nombre} sin «existeEn»`, (c) => void delete reg(c, lista).existeEn, `${nombre} n.º 1: el campo «existeEn» no es válido.`]),
    ...FICHAS.map(([lista, nombre]): Caso => [`${nombre} sin identificador`, (c) => void delete reg(c, lista).id, `${nombre} n.º 1: el identificador «id» no es válido.`]),
    ...FICHAS.map(([lista, nombre]): Caso => [`${nombre} que no es un objeto`, (c) => void (c.datos[lista][0] = [] as unknown as Registro), `${nombre} n.º 1: no tiene el formato esperado.`]),
    ...FICHAS.map(([lista, nombre]): Caso => [`${nombre} con «con», que es de las marcas`, (c) => void (reg(c, lista).con = {}), `${nombre} n.º 1: el campo «con» no es válido.`]),
    ...FICHAS.filter(([lista]) => lista !== 'terminos').map(([lista, nombre]): Caso => [`${nombre} con «unidoA», que es de los términos`, (c) => void (reg(c, lista).unidoA = 't1'), `${nombre} n.º 1: el campo «unidoA» no es válido.`]),
    ...FICHAS.filter(([lista]) => lista !== 'definiciones').map(([lista, nombre]): Caso => [`${nombre} con «contenidoEn», que es de las definiciones`, (c) => void (reg(c, lista).contenidoEn = 5), `${nombre} n.º 1: el campo «contenidoEn» no es válido.`]),

    // Fechas internas: enteros entre 0 y el último momento del 31-12-9999.
    ...([1.5, -1, '10', true, FECHA_INTERNA_MAXIMA + 1, 1e300, Number.NaN, Number.POSITIVE_INFINITY, [10], {}] as unknown[]).flatMap((valor): Caso[] =>
      (['creadoEn', 'actualizadoEn', 'existeEn'] as const).map((campo): Caso => [`«${campo}»: ${String(JSON.stringify(valor))} (${typeof valor})`, (c) => void (reg(c, 'terminos', 3)[campo] = valor), `Término n.º 3: el campo «${campo}» no es válido.`]),
    ),
    ['«creadoEn» nulo', (c) => void (reg(c, 'autores').creadoEn = null), 'Autor n.º 1: el campo «creadoEn» no es válido.'],
    ...([1.5, -1, 'ayer', true, FECHA_INTERNA_MAXIMA + 1, {}] as unknown[]).map((valor): Caso => [`«borradoEn»: ${String(JSON.stringify(valor))}`, (c) => void (reg(c, 'obras').borradoEn = valor), 'Documento n.º 1: la fecha de borrado no es válida.']),
    ['«contenidoEn» con decimales', (c) => void (reg(c, 'definiciones').contenidoEn = 1.5), 'Definición n.º 1: el campo «contenidoEn» no es válido.'],

    // Identificadores.
    ...(['', ' ', 'con espacio', '-empieza-mal', '_x', 'ñandú', 'a.b', 'a~b', 'a'.repeat(101), `p-${'a'.repeat(101)}`, `q-${'a'.repeat(99)}`, `P-${'a'.repeat(99)}`, 7, true, ['t1']] as unknown[]).map(
      (valor): Caso => [`identificador ${String(JSON.stringify(valor)).slice(0, 24)}`, (c) => void (reg(c, 'terminos', 3).id = valor), 'Término n.º 3: el identificador «id» no es válido.'],
    ),
    ['edición sin obra', (c) => void delete reg(c, 'ediciones').obraId, 'Edición n.º 1: el identificador «obraId» no es válido.'],
    ['edición con una obra mal escrita', (c) => void (reg(c, 'ediciones').obraId = 'no vale!'), 'Edición n.º 1: el identificador «obraId» no es válido.'],
    ['obra con un autor mal escrito', (c) => void (reg(c, 'obras').autorId = 'no vale!'), 'Documento n.º 1: el identificador «autorId» no es válido.'],
    ['obra con un «promulgado por» que no es texto', (c) => void (reg(c, 'obras').promulgadoPorId = 7), 'Documento n.º 1: el identificador «promulgadoPorId» no es válido.'],
    ['definición con una edición mal escrita', (c) => void (reg(c, 'definiciones').edicionId = 'e 1'), 'Definición n.º 1: el identificador «edicionId» no es válido.'],
    ['definición con el término de la versión 1 mal escrito', (c) => void (reg(c, 'definiciones', 2).terminoId = ''), 'Definición n.º 2: el identificador «terminoId» no es válido.'],

    // Textos y listas de textos.
    ['un texto que es un número', (c) => void (reg(c, 'definiciones').cita = 7), 'Definición n.º 1: el campo «cita» debería ser texto.'],
    ['un texto que es una lista', (c) => void (reg(c, 'autores').notaFechas = ['x']), 'Autor n.º 1: el campo «notaFechas» debería ser texto.'],
    ['variantes que no son una lista', (c) => void (reg(c, 'terminos').variantes = 'una'), 'Término n.º 1: el campo «variantes» debería ser una lista de textos.'],
    ['variantes con algo que no es texto', (c) => void (reg(c, 'terminos').variantes = ['una', 2]), 'Término n.º 1: el campo «variantes» debería ser una lista de textos.'],
    ['tipos que no son una lista', (c) => void (reg(c, 'autores').tipos = {}), 'Autor n.º 1: el campo «tipos» debería ser una lista de textos.'],

    // Lo que tampoco dejan guardar los formularios, con sus mismas frases.
    ['término sin nombre', (c) => void delete reg(c, 'terminos').nombre, 'Término n.º 1: Escribe el término.'],
    ['término con el nombre en blanco', (c) => void (reg(c, 'terminos', 2).nombre = ' \n'), 'Término n.º 2: Escribe el término.'],
    ['autor sin nombre', (c) => void (reg(c, 'autores').nombre = ''), 'Autor n.º 1: Escribe el nombre del autor u organización.'],
    ['autor sin clase', (c) => void delete reg(c, 'autores').clase, 'Autor n.º 1: debe ser persona u organización.'],
    ['autor de una clase que no existe', (c) => void (reg(c, 'autores').clase = 'robot'), 'Autor n.º 1: debe ser persona u organización.'],
    ['obra sin título', (c) => void delete reg(c, 'obras').titulo, 'Documento n.º 1: Escribe el título del documento.'],
    ['edición sin título, traductor ni editorial', (c) => void delete reg(c, 'ediciones').titulo, 'Edición n.º 1: Indica al menos el título, el traductor o la editorial de la edición.'],
    ['definición de una clase que no existe', (c) => void (reg(c, 'definiciones').clase = 'rara'), 'Definición n.º 1: la clase no es válida.'],
    ['definición en un estado que no existe', (c) => void (reg(c, 'definiciones').estado = 'casi'), 'Definición n.º 1: el estado no es válido.'],
    ['definición con «preferida» que no es sí o no', (c) => void (reg(c, 'definiciones', 2).preferida = 'sí'), 'Definición n.º 2: «preferida» no es válido.'],
    [
      'definición verificada sin fecha ni con qué se cotejó',
      (c) => void (reg(c, 'definiciones').estado = 'verificada'),
      'Definición n.º 1: Para marcarla como verificada, indica la fecha del cotejo. Para marcarla como verificada, indica con qué la cotejaste.',
    ],
    [
      'definición verificada y tomada de segunda mano',
      (c) => void Object.assign(reg(c, 'definiciones'), { estado: 'verificada', fechaVerificacion: '2026-12-30', cotejadaCon: 'Edición Ficticia', tomadaDe: 'Libro Ficticio, p. 3' }),
      'Definición n.º 1: Una cita tomada de segunda mano no puede marcarse como verificada hasta cotejarla en el original.',
    ],
    ['definición con una fecha de consulta que no existe', (c) => void (reg(c, 'definiciones').fechaConsulta = '2026-02-30'), 'Definición n.º 1: La fecha de consulta no es válida.'],
    ['definición con una fecha de verificación que no es una fecha', (c) => void (reg(c, 'definiciones').fechaVerificacion = 'ayer'), 'Definición n.º 1: La fecha de verificación no es válida.'],

    // Direcciones: solo http y https.
    ...(['obras', 'ediciones', 'definiciones'] as const).flatMap((lista, i): Caso[] =>
      ['javascript:alert(1)', 'data:text/html,hola', 'ftp://fuentes.invalid/x', 'fuentes.invalid/sin-protocolo'].map(
        (url): Caso => [`dirección ${url} en ${lista}`, (c) => void (reg(c, lista).url = url), `${['Documento', 'Edición', 'Definición'][i]} n.º 1: tiene un enlace no permitido (solo se aceptan enlaces http:// o https://).`],
      ),
    ),
    ['dirección que no es texto', (c) => void (reg(c, 'obras').url = 7), 'Documento n.º 1: el campo «url» debería ser texto.'],

    // La fecha de un texto.
    ['fecha que no es un objeto', (c) => void (reg(c, 'obras').fecha = '1999'), 'Documento n.º 1 (fecha): no tiene el formato esperado.'],
    ['fecha de una precisión que no existe', (c) => void (reg(c, 'obras').fecha = { precision: 'rara' }), 'Documento n.º 1: la fecha no es válida (Precisión de fecha desconocida.)'],
    ['fecha sin año', (c) => void (reg(c, 'definiciones').fecha = { precision: 'anio' }), 'Definición n.º 1: la fecha no es válida (Falta el año.)'],
    ['fecha con un día que no existe', (c) => void (reg(c, 'definiciones').fecha = { precision: 'dia', anio: 2026, mes: 2, dia: 30 }), 'Definición n.º 1: la fecha no es válida (Revisa el día: no existe en ese mes.)'],
    ['intervalo al revés', (c) => void (reg(c, 'obras').fecha = { precision: 'intervalo', anio: 1300, anioFin: 1200 }), 'Documento n.º 1: la fecha no es válida (El año final debe ser posterior al inicial.)'],

    // Unir manda el término a la papelera: una ficha viva no puede decir que está unida.
    ['término VIVO con «unidoA»', (c) => void (reg(c, 'terminos', 3).unidoA = 't1'), 'Término n.º 3: el campo «unidoA» no es válido.'],
    ['término de la papelera, restaurado a mano en el archivo, con su «unidoA»', (c) => void delete reg(c, 'terminos', 2).borradoEn, 'Término n.º 2: el campo «unidoA» no es válido.'],
    ['término unido a algo mal escrito', (c) => void (reg(c, 'terminos', 2).unidoA = 'no vale!'), 'Término n.º 2: el identificador «unidoA» no es válido.'],

    // Identificadores repetidos.
    ['dos fichas de la misma lista con el mismo identificador', (c) => void (reg(c, 'terminos', 3).id = 't1'), REPETIDOS],
    ['dos fichas de listas distintas con el mismo identificador', (c) => void (reg(c, 'autores').id = 'o1'), REPETIDOS],
    ['una definición con el identificador de un término', (c) => void (reg(c, 'definiciones', 2).id = 't2'), REPETIDOS],
  ])

  it('rechaza entera: el fallo puede estar en el último registro de la última lista', async () => {
    const leida = await leerTocada((c) => void (reg(c, 'marcas', 3).actualizadoEn = 1.5))
    expect(leida).toEqual({ ok: false, error: 'Marca de borrado n.º 3: el campo «actualizadoEn» no es válido.' })
    expect(Object.keys(leida)).toEqual(['ok', 'error'])
  })

  it('los límites de una fecha interna: de 0 al último milisegundo del 31-12-9999', async () => {
    expect(new Date(FECHA_INTERNA_MAXIMA).toISOString()).toBe('9999-12-31T23:59:59.999Z')
    const leida = await buenaTocada((c) => {
      Object.assign(reg(c, 'terminos', 3), { creadoEn: 0, actualizadoEn: FECHA_INTERNA_MAXIMA, existeEn: FECHA_INTERNA_MAXIMA, borradoEn: 0 })
    })
    expect(leida.crudo.terminos.get('t3')).toMatchObject({ creadoEn: 0, actualizadoEn: FECHA_INTERNA_MAXIMA, existeEn: FECHA_INTERNA_MAXIMA, borradoEn: 0 })
    expect(leida.fechaMasAlta).toBe(FECHA_INTERNA_MAXIMA)
  })

  describe('un identificador: hasta 100 caracteres; el de un término, también «p-» y el de una definición', () => {
    const [cien, cientoDos] = ['d'.repeat(100), `p-${'d'.repeat(100)}`]

    it('cuáles valen', () => {
      const deTodos = [cien, '0', 'A', 'a-b_c', 'p-', 'p--', '9z']
      const deNinguno = [`${cien}d`, `${cientoDos}d`, `q-${cien}`, `pp-${'d'.repeat(99)}`, `p--${'d'.repeat(99)}`, '', '-a', '_a', 'a b', 'á', 'a\n', 7, null, undefined]
      expect(deTodos.filter((id) => !idValido(id) || !idDeTerminoValido(id))).toEqual([])
      expect(deNinguno.filter((id) => idValido(id) || idDeTerminoValido(id))).toEqual([])
      expect([idValido(cientoDos), idDeTerminoValido(cientoDos)]).toEqual([false, true])
    })

    it('el de un término recuperado entra en todos los sitios en los que se nombra un término', async () => {
      const leida = await buenaTocada((c) => {
        reg(c, 'terminos', 3).id = cientoDos
        reg(c, 'terminos', 2).unidoA = cientoDos
        reg(c, 'autores').id = cien
        reg(c, 'definiciones', 2).terminoId = cientoDos
        reg(c, 'enlaces').terminoId = cientoDos
        reg(c, 'versiculos').terminoId = cientoDos
        Object.assign(reg(c, 'familias'), { a: `p-a${'d'.repeat(99)}`, b: cientoDos })
        Object.assign(reg(c, 'expresiones'), { expresionId: cientoDos, palabraId: `p-a${'d'.repeat(99)}` })
        Object.assign(reg(c, 'marcas'), { id: `p-b${'d'.repeat(99)}`, unidoA: cientoDos })
      })
      expect(leida.crudo.terminos.has(cientoDos) && leida.crudo.autores.has(cien)).toBe(true)
      expect(leida.crudo.enlaces.has(`d1~${cientoDos}`)).toBe(true)
      expect(leida.crudo.versiculos.get(`${cientoDos}~lucas.1.1`)?.terminoId).toBe(cientoDos)
    })

    // Si una definición se pudiera llamar así, el de su término recuperado tendría 104 y ya no se podría volver a leer.
    rechaza([
      ['en un autor, no', (c) => void (reg(c, 'autores').id = cientoDos), 'Autor n.º 1: el identificador «id» no es válido.'],
      ['en una obra, no', (c) => void (reg(c, 'obras').id = cientoDos), 'Documento n.º 1: el identificador «id» no es válido.'],
      ['en una edición, no', (c) => void (reg(c, 'ediciones').id = cientoDos), 'Edición n.º 1: el identificador «id» no es válido.'],
      ['en una definición, no', (c) => void (reg(c, 'definiciones').id = cientoDos), 'Definición n.º 1: el identificador «id» no es válido.'],
      ['en la definición de un enlace, no', (c) => void (reg(c, 'enlaces').definicionId = cientoDos), 'Relación «definición y término» n.º 1: el identificador «definicionId» no es válido.'],
      ['en la marca de algo que no es un término, no', (c) => void (reg(c, 'marcas', 3).id = cientoDos), 'Marca de borrado n.º 3: el identificador «id» no es válido.'],
      ['en la lista de una marca, no', (c) => void (reg(c, 'marcas').con = { [cientoDos]: 10 }), 'Marca de borrado n.º 1: el campo «con» no es válido.'],
      ['en el autor de una obra, no', (c) => void (reg(c, 'obras').autorId = cientoDos), 'Documento n.º 1: el identificador «autorId» no es válido.'],
    ])
  })

  it('lo que falta en una línea es lo vacío; un campo a null o un identificador vacío, también', async () => {
    const leida = await buenaTocada((c) => {
      c.datos.terminos[2] = { id: 't3', creadoEn: 1, actualizadoEn: 2, existeEn: 3, nombre: 'palabra ficticia' }
      c.datos.definiciones[0] = { id: 'd1', creadoEn: 1, actualizadoEn: 2, existeEn: 3 }
      Object.assign(reg(c, 'obras'), { autorId: '', promulgadoPorId: null, fecha: null, url: null, notaFecha: null })
      Object.assign(reg(c, 'terminos', 2), { variantes: null })
    })
    expect(leida.crudo.terminos.get('t3')).toEqual({ id: 't3', creadoEn: 1, actualizadoEn: 2, existeEn: 3, borradoEn: null, nombre: 'palabra ficticia', variantes: [] })
    expect(leida.crudo.definiciones.get('d1')).toEqual({ ...definicion('d1', { cita: '' }), creadoEn: 1, actualizadoEn: 2, existeEn: 3 })
    expect(leida.crudo.obras.get('o1')).toEqual(obra('o1'))
    expect(leida.crudo.terminos.get('t2')?.variantes).toEqual([])
    // Los que un registro puede no llevar no se inventan.
    expect(Object.keys(leida.crudo.definiciones.get('d1')!)).not.toContain('contenidoEn')
    expect(Object.keys(leida.crudo.definiciones.get('d1')!)).not.toContain('terminoId')
    expect(Object.keys(leida.crudo.terminos.get('t3')!)).not.toContain('unidoA')
  })

  it('no arregla nada al leer: los textos vuelven letra a letra', async () => {
    const raro = '  Cafe\u0301 \r\n con\u00a0espacios  '
    const leida = await buenaTocada((c) => {
      Object.assign(reg(c, 'terminos'), { nombre: raro, variantes: [raro, raro, ''] })
      Object.assign(reg(c, 'obras'), { url: ' HTTPS://fuentes.invalid/De Prueba ' })
    })
    expect(leida.crudo.terminos.get('t1')).toMatchObject({ nombre: raro, variantes: [raro, raro, ''] })
    expect(leida.crudo.obras.get('o1')?.url).toBe(' HTTPS://fuentes.invalid/De Prueba ')
  })

  it('de la fecha de un texto se queda con los datos de su precisión, como los formularios', async () => {
    const leida = await buenaTocada((c) => void (reg(c, 'obras').fecha = { precision: 'anio', anio: 1999, mes: 3, dia: 4, aprox: true, sobra: 'x' }))
    expect(leida.crudo.obras.get('o1')?.fecha).toEqual({ precision: 'anio', anio: 1999, aprox: true })
  })

  it('no se lleva los campos que no conoce', async () => {
    const leida = await buenaTocada((c) => void Object.assign(reg(c, 'terminos'), { deOtraVersion: { a: 1 }, __proto__: null, constructor: 7 }))
    expect(leida.crudo.terminos.get('t1')).toEqual(termino('t1'))
    expect(leida.huella).toBe('no-coincide')
  })

  it('no rechaza lo que el diseño no manda rechazar: fechas en cualquier orden, un término unido a sí mismo o en corro', async () => {
    const leida = await buenaTocada((c) => {
      Object.assign(reg(c, 'terminos'), { creadoEn: 500, actualizadoEn: 3, existeEn: 2, borradoEn: 400, unidoA: 't1' })
      Object.assign(reg(c, 'terminos', 2), { unidoA: 't3' })
      Object.assign(reg(c, 'terminos', 3), { borradoEn: 7, unidoA: 't2' })
      Object.assign(reg(c, 'definiciones'), { contenidoEn: 900 })
      Object.assign(reg(c, 'enlaces'), { borradoEn: 800, actualizadoEn: 1 })
      Object.assign(reg(c, 'marcas'), { borradoEn: 700, actualizadoEn: 1, unidoA: 't9' })
    })
    expect(leida.crudo.terminos.get('t1')).toMatchObject({ creadoEn: 500, actualizadoEn: 3, existeEn: 2, borradoEn: 400, unidoA: 't1' })
    expect(leida.fechaMasAlta).toBe(900)
    // Y lo que se ve de eso se calcula sin quedarse dando vueltas.
    expect(vista(leida.crudo).visto.clase).toBe('visto')
  })
})

describe('apuntes', () => {
  rechaza([
    ...(['enlaces', 'versiculos', 'familias', 'expresiones', 'capitulos'] as const).flatMap((lista, i): Caso[] => {
      const nombre = ['Relación «definición y término»', 'Versículo', 'Familia', 'Expresión', 'Capítulo'][i]!
      return [
        [`${nombre} repetido`, (c) => anadir(c, lista, { ...reg(c, lista) }), REPETIDOS],
        [`${nombre} repetido, uno quitado y otro no`, (c) => anadir(c, lista, { ...reg(c, lista), borradoEn: 50, actualizadoEn: 50 }), REPETIDOS],
        [`${nombre} que no es un objeto`, (c) => void (c.datos[lista][0] = 'x' as unknown as Registro), `${nombre} n.º 1: no tiene el formato esperado.`],
        [`${nombre} sin «actualizadoEn»`, (c) => void delete reg(c, lista).actualizadoEn, `${nombre} n.º 1: el campo «actualizadoEn» no es válido.`],
        [`${nombre} con «actualizadoEn» con decimales`, (c) => void (reg(c, lista).actualizadoEn = 10.5), `${nombre} n.º 1: el campo «actualizadoEn» no es válido.`],
        [`${nombre} con una fecha de borrado que no es una fecha`, (c) => void (reg(c, lista).borradoEn = 'x'), `${nombre} n.º 1: la fecha de borrado no es válida.`],
        [`${nombre} con «con», que es de las marcas`, (c) => void (reg(c, lista).con = { d1: 1 }), `${nombre} n.º 1: el campo «con» no es válido.`],
        [`${nombre} con «unidoA», que es de los términos`, (c) => void (reg(c, lista).unidoA = 't1'), `${nombre} n.º 1: el campo «unidoA» no es válido.`],
        [`${nombre} con «contenidoEn», que es de las definiciones`, (c) => void (reg(c, lista).contenidoEn = 1), `${nombre} n.º 1: el campo «contenidoEn» no es válido.`],
      ]
    }),

    ['enlace sin definición', (c) => void delete reg(c, 'enlaces').definicionId, 'Relación «definición y término» n.º 1: el identificador «definicionId» no es válido.'],
    ['enlace sin término', (c) => void delete reg(c, 'enlaces').terminoId, 'Relación «definición y término» n.º 1: el identificador «terminoId» no es válido.'],
    ['enlace con un término mal escrito', (c) => void (reg(c, 'enlaces', 2).terminoId = 't 1'), 'Relación «definición y término» n.º 2: el identificador «terminoId» no es válido.'],
    ['enlace con un nombre que no es texto', (c) => void (reg(c, 'enlaces').nombre = 3), 'Relación «definición y término» n.º 1: el campo «nombre» debería ser texto.'],
    ['enlace con «preferida» que no es sí o no', (c) => void (reg(c, 'enlaces').preferida = 1), 'Relación «definición y término» n.º 1: «preferida» no es válido.'],
    ['enlace sin «preferidaEn»', (c) => void delete reg(c, 'enlaces').preferidaEn, 'Relación «definición y término» n.º 1: el campo «preferidaEn» no es válido.'],
    ['enlace con «preferidaEn» negativa', (c) => void (reg(c, 'enlaces').preferidaEn = -1), 'Relación «definición y término» n.º 1: el campo «preferidaEn» no es válido.'],
    ['enlace con «segunV1» con decimales', (c) => void (reg(c, 'enlaces', 2).segunV1 = 0.5), 'Relación «definición y término» n.º 2: el campo «segunV1» no es válido.'],

    ['versículo sin término', (c) => void delete reg(c, 'versiculos').terminoId, 'Versículo n.º 1: el identificador «terminoId» no es válido.'],
    ...([0, -1, 1.5, '1', null, Number.MAX_SAFE_INTEGER + 1] as unknown[]).map((valor): Caso => [`versículo del capítulo ${String(JSON.stringify(valor))}`, (c) => void (reg(c, 'versiculos').capitulo = valor), 'Versículo n.º 1: el campo «capitulo» no es válido.']),
    ...(['', '01', 'a', '1A', '1ab', '1 ', '-1', '1.5', 'uno', 1, null] as unknown[]).map((valor): Caso => [`versículo ${String(JSON.stringify(valor))}`, (c) => void (reg(c, 'versiculos').versiculo = valor), 'Versículo n.º 1: el campo «versiculo» no es válido.']),
    ...(['', 'Lucas!', 'san lucas', '1.lucas', 7, null] as unknown[]).map((valor): Caso => [`versículo del libro ${String(JSON.stringify(valor))}`, (c) => void (reg(c, 'versiculos').libro = valor), 'Versículo n.º 1: el campo «libro» no es válido.']),
    ['versículo con «otraForma» que no es sí o no', (c) => void (reg(c, 'versiculos').otraForma = 'no'), 'Versículo n.º 1: «otraForma» no es válido.'],

    ['familia con las puntas al revés', (c) => void Object.assign(reg(c, 'familias'), { a: 't3', b: 't1' }), 'Familia n.º 1: no tiene el formato esperado.'],
    ['familia de un término consigo mismo', (c) => void Object.assign(reg(c, 'familias'), { a: 't1', b: 't1' }), 'Familia n.º 1: no tiene el formato esperado.'],
    ['familia sin una punta', (c) => void delete reg(c, 'familias').b, 'Familia n.º 1: el identificador «b» no es válido.'],
    ['expresión sin su palabra', (c) => void delete reg(c, 'expresiones').palabraId, 'Expresión n.º 1: el identificador «palabraId» no es válido.'],
    ['expresión sin la expresión', (c) => void (reg(c, 'expresiones').expresionId = 7), 'Expresión n.º 1: el identificador «expresionId» no es válido.'],
    ['capítulo sin libro', (c) => void delete reg(c, 'capitulos').libro, 'Capítulo n.º 1: el campo «libro» no es válido.'],
    ['capítulo negativo', (c) => void (reg(c, 'capitulos').capitulo = -3), 'Capítulo n.º 1: el campo «capitulo» no es válido.'],
  ])

  it('el identificador de un apunte sale de lo que une: el que traiga el archivo no cuenta', async () => {
    const leida = await buenaTocada((c) => {
      reg(c, 'enlaces').id = 'lo-que-sea'
      reg(c, 'versiculos').id = 7
      reg(c, 'capitulos').id = 'lucas.99'
    })
    expect(leida.crudo).toEqual(MUESTRA)
  })

  it('un libro bien escrito que la app no conoce se acepta, con el capítulo y el versículo que diga', async () => {
    const leida = await buenaTocada((c) => {
      anadir(c, 'versiculos', { terminoId: 't1', libro: 'libro-inventado', capitulo: 200, versiculo: '0', actualizadoEn: 10 })
      anadir(c, 'versiculos', { terminoId: 't1', libro: 'lucas', capitulo: 99, versiculo: '999z', otraForma: true, actualizadoEn: 10 })
      anadir(c, 'capitulos', { libro: '2-inventado', capitulo: 7, actualizadoEn: 10 })
    })
    expect(leida.crudo.versiculos.get('t1~libro-inventado.200.0')).toEqual({ id: 't1~libro-inventado.200.0', terminoId: 't1', libro: 'libro-inventado', capitulo: 200, versiculo: '0', otraForma: false, actualizadoEn: 10, borradoEn: null })
    expect(leida.crudo.versiculos.has('t1~lucas.99.999z~otra')).toBe(true)
    expect(leida.crudo.capitulos.get('2-inventado.7')).toMatchObject({ libro: '2-inventado', capitulo: 7 })
  })

  it('el mismo versículo con otra forma de la palabra es otro apunte, no uno repetido', async () => {
    const leida = await buenaTocada((c) => anadir(c, 'versiculos', { ...reg(c, 'versiculos'), otraForma: true }))
    expect([...leida.crudo.versiculos.keys()].sort()).toEqual(['t1~lucas.1.1', 't1~lucas.1.1~otra', 't1~lucas.1.2b~otra'])
  })

  it('un apunte puede nombrar fichas que la copia no trae', async () => {
    const leida = await buenaTocada((c) => anadir(c, 'enlaces', { definicionId: 'no-esta', terminoId: 'tampoco', preferidaEn: 0, actualizadoEn: 10 }))
    expect(leida.crudo.enlaces.get('no-esta~tampoco')).toEqual({ id: 'no-esta~tampoco', definicionId: 'no-esta', terminoId: 'tampoco', nombre: '', preferida: false, preferidaEn: 0, actualizadoEn: 10, borradoEn: null })
  })
})

describe('marcas', () => {
  rechaza([
    ['marca sin tabla', (c) => void delete reg(c, 'marcas').tabla, 'Marca de borrado n.º 1: la tabla no es válida.'],
    ...(['apuntes', 'enlaces', 'marcas', 'Terminos', 7] as unknown[]).map((tabla): Caso => [`marca de la tabla ${String(JSON.stringify(tabla))}`, (c) => void (reg(c, 'marcas').tabla = tabla), 'Marca de borrado n.º 1: la tabla no es válida.']),
    ['marca sin identificador', (c) => void delete reg(c, 'marcas', 2).id, 'Marca de borrado n.º 2: el identificador «id» no es válido.'],
    ['marca sin «borradoEn»', (c) => void delete reg(c, 'marcas').borradoEn, 'Marca de borrado n.º 1: el campo «borradoEn» no es válido.'],
    ['marca con «borradoEn» nulo', (c) => void (reg(c, 'marcas').borradoEn = null), 'Marca de borrado n.º 1: el campo «borradoEn» no es válido.'],
    ['marca con «actualizadoEn» con decimales', (c) => void (reg(c, 'marcas').actualizadoEn = 1.5), 'Marca de borrado n.º 1: el campo «actualizadoEn» no es válido.'],
    ['marca que no es un objeto', (c) => void (c.datos.marcas[1] = null as unknown as Registro), 'Marca de borrado n.º 2: no tiene el formato esperado.'],

    // «con»: solo en las marcas de un término o de un documento, y bien formada.
    ...([[], ['d1'], 'd1', 7, true] as unknown[]).map((con): Caso => [`«con»: ${String(JSON.stringify(con))}`, (c) => void (reg(c, 'marcas').con = con), 'Marca de borrado n.º 1: el campo «con» no es válido.']),
    ['«con» con un identificador mal escrito', (c) => void (reg(c, 'marcas').con = { d1: 10, 'no vale!': 10 }), 'Marca de borrado n.º 1: el campo «con» no es válido.'],
    ['«con» con una fecha con decimales', (c) => void (reg(c, 'marcas', 2).con = { e1: 1.5 }), 'Marca de borrado n.º 2: el campo «con» no es válido.'],
    ['«con» con una fecha nula', (c) => void (reg(c, 'marcas', 2).con = { e1: null }), 'Marca de borrado n.º 2: el campo «con» no es válido.'],
    ['«con» con una fecha que es texto', (c) => void (reg(c, 'marcas').con = { d1: '10' }), 'Marca de borrado n.º 1: el campo «con» no es válido.'],
    ['«con» con una fecha más allá del 31-12-9999', (c) => void (reg(c, 'marcas').con = { d1: FECHA_INTERNA_MAXIMA + 1 }), 'Marca de borrado n.º 1: el campo «con» no es válido.'],
    ['«con» en la marca de un autor', (c) => void (reg(c, 'marcas', 3).con = { d1: 10 }), 'Marca de borrado n.º 3: el campo «con» no es válido.'],
    ['«con» vacía en la marca de un autor', (c) => void (reg(c, 'marcas', 3).con = {}), 'Marca de borrado n.º 3: el campo «con» no es válido.'],
    ['«con» en la marca de una edición', (c) => void Object.assign(reg(c, 'marcas', 2), { tabla: 'ediciones' }), 'Marca de borrado n.º 2: el campo «con» no es válido.'],
    ['«con» en la marca de una definición', (c) => void Object.assign(reg(c, 'marcas', 2), { tabla: 'definiciones' }), 'Marca de borrado n.º 2: el campo «con» no es válido.'],
    ['«unidoA» en la marca de una obra', (c) => void (reg(c, 'marcas', 2).unidoA = 'o1'), 'Marca de borrado n.º 2: el campo «unidoA» no es válido.'],
    ['«unidoA» en la marca de un autor', (c) => void (reg(c, 'marcas', 3).unidoA = 'a1'), 'Marca de borrado n.º 3: el campo «unidoA» no es válido.'],
    ['«unidoA» mal escrito', (c) => void (reg(c, 'marcas').unidoA = ''), 'Marca de borrado n.º 1: el identificador «unidoA» no es válido.'],
    ['«contenidoEn» en una marca', (c) => void (reg(c, 'marcas').contenidoEn = 1), 'Marca de borrado n.º 1: el campo «contenidoEn» no es válido.'],

    ['dos marcas con el mismo identificador', (c) => void (reg(c, 'marcas', 3).id = 't9'), REPETIDOS],
    ['una marca con el identificador de una ficha de otra tabla', (c) => void (reg(c, 'marcas', 3).id = 't1'), REPETIDOS],
    ['una marca de obra con el identificador de una edición', (c) => void (reg(c, 'marcas', 2).id = 'e1'), REPETIDOS],
  ])

  it('una ficha y la marca de esa ficha pueden venir juntas: vaciar la papelera tapa la ficha, no la borra', async () => {
    const leida = await buenaTocada((c) => {
      reg(c, 'marcas').id = 't2'
      reg(c, 'marcas', 2).id = 'o1'
      reg(c, 'marcas', 3).id = 'a1'
    })
    expect([...leida.crudo.marcas.keys()].sort()).toEqual(['a1', 'o1', 't2'])
    expect(leida.crudo.terminos.has('t2') && leida.crudo.obras.has('o1') && leida.crudo.autores.has('a1')).toBe(true)
  })

  it('la lista «con» vuelve entera, también vacía y con identificadores que son números', async () => {
    const con = { '10': 3, '9': 4, constructor: 5, toString: 6, d1: 7 }
    const leida = await buenaTocada((c) => {
      reg(c, 'marcas').con = con
      reg(c, 'marcas', 2).con = {}
    })
    expect(leida.crudo.marcas.get('t9')?.con).toEqual(con)
    expect(Object.keys(leida.crudo.marcas.get('t9')!.con!).sort()).toEqual(['10', '9', 'constructor', 'd1', 'toString'])
    expect(leida.crudo.marcas.get('o9')?.con).toEqual({})
    expect(Object.keys(leida.crudo.marcas.get('a9')!)).not.toContain('con')
  })
})

describe('la huella', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('si lo que trae no es lo que se exportó, la copia se lee y se dice: la pantalla pregunta', async () => {
    const leida = await buenaTocada((c) => void (reg(c, 'terminos').nombre = 'palabra cambiada a mano'))
    expect(leida.huella).toBe('no-coincide')
    expect(leida.crudo.terminos.get('t1')?.nombre).toBe('palabra cambiada a mano')
    // También si lo tocado son las listas de tipos, o si la huella escrita no es una huella.
    expect((await buenaTocada((c) => void (c.listas = { tiposAutor: ['Tipo de prueba'], tiposDocumento: [] }))).huella).toBe('no-coincide')
    expect((await buenaTocada((c) => void (c.huella = c.huella!.toUpperCase()))).huella).toBe('no-coincide')
    expect((await buenaTocada((c) => void ((c as { huella: unknown }).huella = 7))).huella).toBe('no-coincide')
    expect((await buenaTocada((c) => void (c.huella = ''))).huella).toBe('no-coincide')
  })

  it('lo que no son datos no la cambia: la fecha de la copia, la versión y los recuentos', async () => {
    const leida = await buenaTocada((c) => Object.assign(c, { exportedAt: '2020-01-01T00:00:00.000Z', appVersion: 'otra' }))
    expect(leida.huella).toBe('coincide')
  })

  it('una copia sin huella se lee sin aviso', async () => {
    const leida = await buenaTocada((c) => void delete c.huella)
    expect(leida.huella).toBe('sin-huella')
    expect(leida.crudo).toEqual(MUESTRA)
  })

  it('en un navegador que no sabe calcularla, la copia sale sin huella y el lector no avisa', async () => {
    const conHuella = await copiaDeMuestra()
    vi.stubGlobal('crypto', {})
    const copia = await crearCopia(MUESTRA, null, CUANDO, 'pruebas')
    expect(Object.keys(copia)).toEqual(['formato', 'schemaVersion', 'exportedAt', 'appVersion', 'recuentos', 'listas', 'datos'])
    const texto = textoCopia(copia)
    expect(texto).not.toContain('huella')
    expect(texto).not.toContain('undefined')
    const leida = await leerCopia(texto)
    expect(leida.ok && leida.huella).toBe('sin-huella')
    expect(leida.ok && leida.crudo).toEqual(MUESTRA)
    // Y una copia que sí la trae, hecha en otro aparato, se lee igual: no se puede comprobar, y no se avisa.
    const deOtro = await leerCopiaObjeto(conHuella)
    expect(deOtro.ok && deOtro.huella).toBe('sin-comprobar')
    expect(deOtro.ok && deOtro.crudo).toEqual(MUESTRA)
    vi.stubGlobal('crypto', undefined)
    expect(textoCopia(await crearCopia(MUESTRA, null, CUANDO, 'pruebas'))).toBe(texto)
  })

  it('si el cálculo falla al leer, la copia se lee igual', async () => {
    const conHuella = await copiaDeMuestra()
    vi.stubGlobal('crypto', { subtle: { digest: () => Promise.reject(new Error('fallo de prueba')) } })
    const leida = await leerCopiaObjeto(conHuella)
    expect(leida.ok && leida.huella).toBe('sin-comprobar')
    expect(leida.ok && leida.crudo).toEqual(MUESTRA)
  })
})

describe('cuándo dice la copia que se hizo, y su fecha más alta: para preguntar antes de juntar', () => {
  it('una copia hecha por un aparato con la hora adelantada trae los dos datos', async () => {
    const dentroDeUnAno = CUANDO.getTime() + 365 * 86_400_000
    const crudo = crudoCon({ terminos: [termino('t1', { actualizadoEn: dentroDeUnAno + 5 })] })
    const leida = await leerCopia(textoCopia(await crearCopia(crudo, null, new Date(dentroDeUnAno), 'pruebas')))
    expect(leida).toMatchObject({ ok: true, exportedAt: '2027-12-30T12:00:00.000Z', hechaEn: dentroDeUnAno, fechaMasAlta: dentroDeUnAno + 5 })
  })

  it('la fecha más alta es la del núcleo, mire donde mire', async () => {
    const leida = await buenaTocada((c) => void (reg(c, 'marcas', 2).con = { e1: 77_777 }))
    expect(leida.fechaMasAlta).toBe(77_777)
    expect(leida.fechaMasAlta).toBe(fechaMasAlta(leida.crudo))
  })

  it('si la copia no dice cuándo se hizo, o lo que dice no es un momento que exista, no hay dato', async () => {
    expect(await buenaTocada((c) => void delete (c as Partial<Copia>).exportedAt)).toMatchObject({ exportedAt: '', hechaEn: null })
    expect(await buenaTocada((c) => void ((c as { exportedAt: unknown }).exportedAt = 1_800_000_000_000))).toMatchObject({ exportedAt: '', hechaEn: null })
    expect(await buenaTocada((c) => void (c.exportedAt = 'ayer por la tarde'))).toMatchObject({ exportedAt: 'ayer por la tarde', hechaEn: null })
    // El 30 de febrero no existe: no se da por bueno el 2 de marzo.
    expect(await buenaTocada((c) => void (c.exportedAt = '2026-02-30T12:00:00.000Z'))).toMatchObject({ exportedAt: '2026-02-30T12:00:00.000Z', hechaEn: null })
    expect(await buenaTocada((c) => void delete (c as Partial<Copia>).appVersion)).toMatchObject({ appVersion: '' })
  })

  it.each([
    ['2026-12-30T12:00:00.000Z', Date.UTC(2026, 11, 30, 12)],
    ['2026-12-30T12:00:00Z', Date.UTC(2026, 11, 30, 12)],
    ['2026-12-30T12:00Z', Date.UTC(2026, 11, 30, 12)],
    ['2026-12-30T07:00:00-05:00', Date.UTC(2026, 11, 30, 12)],
    ['2024-02-29T23:59:59.999Z', Date.UTC(2024, 1, 29, 23, 59, 59, 999)],
    ['0001-01-01T00:00:00.000Z', -62_135_596_800_000],
    ['', null],
    ['1', null],
    ['2026', null],
    ['2026-12-30', null],
    ['2026-02-30T12:00:00.000Z', null],
    ['2026-13-01T12:00:00.000Z', null],
    ['2026-12-30T25:00:00.000Z', null],
    ['2026-12-30 12:00:00', null],
    ['30/12/2026 12:00', null],
    [' 2026-12-30T12:00:00.000Z', null],
    ['2026-12-30T12:00:00.000Z y algo más', null],
  ])('«%s» → %s', (texto, momento) => {
    expect(momentoDeCopia(texto)).toBe(momento)
  })
})

describe('juntar: un identificador no puede ser aquí de una tabla y en la copia de otra', () => {
  const FRASE = 'La copia tiene identificadores que en este dispositivo pertenecen a otra cosa: no se puede fusionar.'

  it('si no chocan, nada', () => {
    expect(choqueDeTablas(MUESTRA, MUESTRA)).toBeNull()
    expect(choqueDeTablas(crudoCon({}), MUESTRA)).toBeNull()
    expect(choqueDeTablas(MUESTRA, crudoCon({ terminos: [termino('nuevo')], marcas: [marca('terminos', 't1', 50), marca('obras', 'o9', 60)] }))).toBeNull()
  })

  it.each([
    ['una ficha de allí es aquí una ficha de otra tabla', crudoCon({ autores: [autor('t1')] })],
    ['una ficha de allí está aquí vaciada en otra tabla', crudoCon({ terminos: [termino('o9')] })],
    ['una marca de allí es aquí una ficha de otra tabla', crudoCon({ marcas: [marca('obras', 't3', 50)] })],
    ['una marca de allí es aquí una marca de otra tabla', crudoCon({ marcas: [marca('definiciones', 'a9', 50)] })],
  ])('%s', (_nombre, llega) => {
    expect(choqueDeTablas(MUESTRA, llega)).toBe(FRASE)
    expect(choqueDeTablas(llega, MUESTRA)).toBe(FRASE)
  })
})
