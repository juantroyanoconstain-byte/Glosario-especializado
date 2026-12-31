/**
 * Las copias de formato 1 (las de la 1.0.0) siguen entrando: las lee el lector de entonces y las convierte `desdeV1`.
 * Se compara con el lector que publicó la 1.0.0 (tests/datos/v1/codigo, que no se puede cambiar), con las dos copias
 * congeladas y con miles de copias estropeadas a propósito. Y lo que entra así tiene que poder salir en una copia de hoy y
 * volver igual: nunca se guarda nada que no se pueda exportar y volver a leer. Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { crearCopia, leerCopia, leerCopiaObjeto, textoCopia, type Lectura } from '../../src/datos/formato2'
import { fechaMasAlta, mismoCrudo } from '../../src/datos/nucleo/crudo'
import { desdeV1 } from '../../src/datos/nucleo/desde-v1'
import { esFechaInterna, FECHA_INTERNA_MAXIMA } from '../../src/datos/nucleo/limites'
import { APUNTES, type Crudo } from '../../src/datos/nucleo/tipos'
import { TABLAS } from '../../src/dominio/tipos'
import { FOTOS_V1, textoCopiaV1 } from '../datos/v1/cargar'
import { leerCopia as leerCopia100, leerCopiaObjeto as leerCopiaObjeto100, type Copia as Copia100 } from '../datos/v1/codigo/datos/copias'
import { estadoDesdeDatos as estadoDesdeDatos100 } from '../datos/v1/codigo/datos/estado'
import { BASURA, CAMPOS, copias, LISTAS, poner, type Obj } from './ayudas-v1'
import { crearAzar } from './nucleo/banco/azar'

const CUANDO = new Date('2026-12-30T12:00:00.000Z')
const SIN_VERSION = 'La copia no indica una versión de formato válida.'

type Buena = Extract<Lectura, { ok: true }>

/** Lo que tiene que salir de una copia que la 1.0.0 daba por buena: sus datos, convertidos. */
const convertida = (copia: Copia100): Crudo => desdeV1(estadoDesdeDatos100(copia.datos))

/** Lo leído sale en una copia de hoy y vuelve idéntico. */
async function saleYVuelve(leida: Buena): Promise<void> {
  const otraVez = await leerCopia(textoCopia(await crearCopia(leida.crudo, leida.listas, CUANDO, 'pruebas')))
  if (!otraVez.ok) throw new Error(`Lo que entró por el formato 1 no se puede volver a leer: ${otraVez.error}`)
  expect(otraVez.huella).toBe('coincide')
  if (!mismoCrudo(otraVez.crudo, leida.crudo)) expect(otraVez.crudo).toEqual(leida.crudo)
  expect(otraVez.listas).toEqual(leida.listas)
}

/** ¿Lleva la copia alguna fecha interna que hoy no se admite (con decimales o más allá del 31-12-9999)? */
function tieneFechasQueNoCaben({ datos }: Copia100): boolean {
  const fichas = TABLAS.flatMap((tabla) => datos[tabla].flatMap((f) => [f.creadoEn, f.actualizadoEn, ...(f.borradoEn === null ? [] : [f.borradoEn])]))
  return [...fichas, ...datos.marcas.flatMap((m) => [m.borradoEn, m.actualizadoEn])].some((fecha) => !esFechaInterna(fecha))
}

interface Cuenta {
  buenas: number
  rechazadasComoEntonces: number
  rechazadasPorLaFecha: number
}

/** La misma copia, con el lector de la 1.0.0 y con el de hoy. */
async function comparar(doc: unknown, cuenta: Cuenta): Promise<void> {
  const entonces = leerCopiaObjeto100(doc)
  const hoy = await leerCopiaObjeto(doc)
  if (!entonces.ok) {
    expect(hoy).toEqual(entonces)
    cuenta.rechazadasComoEntonces++
  } else if (tieneFechasQueNoCaben(entonces.copia)) {
    if (hoy.ok) throw new Error('Se leyó una copia con fechas internas que no caben')
    expect(hoy.error).toMatch(/^(Término|Autor|Obra|Edición|Definición|Marca de borrado) n\.º \d+: (el campo «(creadoEn|actualizadoEn|borradoEn)» no es válido|la fecha de borrado no es válida)\.$/)
    cuenta.rechazadasPorLaFecha++
  } else {
    if (!hoy.ok) throw new Error(`La 1.0.0 la leía y hoy no: ${hoy.error}`)
    const esperado = convertida(entonces.copia)
    if (!mismoCrudo(hoy.crudo, esperado)) expect(hoy.crudo).toEqual(esperado)
    expect(hoy.listas).toEqual(entonces.copia.listas)
    await saleYVuelve(hoy)
    cuenta.buenas++
  }
}

const cuentaNueva = (): Cuenta => ({ buenas: 0, rechazadasComoEntonces: 0, rechazadasPorLaFecha: 0 })

describe('una copia de formato 1 se lee con el lector de entonces y se convierte', () => {
  it.each(FOTOS_V1)('la copia congelada «%s»: lo mismo que leía la 1.0.0, convertido, y sale y vuelve igual', async (foto) => {
    const texto = textoCopiaV1(foto)
    const entonces = leerCopia100(texto)
    if (!entonces.ok) throw new Error(entonces.error)
    const leida = await leerCopia(texto)
    if (!leida.ok) throw new Error(leida.error)

    const esperado = convertida(entonces.copia)
    expect(leida.crudo).toEqual(esperado)
    expect(leida).toMatchObject({
      migradaDesde: 1,
      huella: 'sin-huella',
      listas: entonces.copia.listas,
      exportedAt: entonces.copia.exportedAt,
      appVersion: entonces.copia.appVersion,
      hechaEn: Date.parse(entonces.copia.exportedAt),
      fechaMasAlta: fechaMasAlta(esperado),
    })
    expect(leida.hechaEn).toBeGreaterThan(Date.UTC(2026, 0, 1))
    // No falta ninguna ficha, y cada definición llega con el enlace a su término.
    for (const tabla of TABLAS) expect([...leida.crudo[tabla].keys()].sort()).toEqual(entonces.copia.datos[tabla].map((f) => f.id).sort())
    expect(leida.crudo.enlaces.size).toBe(entonces.copia.recuentos.definiciones)
    expect(leida.crudo.enlaces.size).toBeGreaterThan(20)
    await saleYVuelve(leida)
    // Y ya convertida en objeto (una instantánea de la 1.0.0), lo mismo.
    const comoInstantanea = await leerCopiaObjeto(JSON.parse(texto))
    expect(comoInstantanea).toEqual(leida)
  })

  it('una copia de hoy no lleva ese aviso de «convertida»', async () => {
    const [texto] = FOTOS_V1.map((foto) => textoCopiaV1(foto))
    const leida = await leerCopia(texto!)
    if (!leida.ok) throw new Error(leida.error)
    const deHoy = await leerCopia(textoCopia(await crearCopia(leida.crudo, leida.listas, CUANDO, 'pruebas')))
    expect(deHoy).toMatchObject({ ok: true, migradaDesde: null, huella: 'coincide' })
  })

  it('la cabecera estropeada: se rechaza con la misma frase que entonces', async () => {
    const cuenta = cuentaNueva()
    for (const doc of copias()) {
      for (const campo of ['formato', 'exportedAt', 'appVersion', 'recuentos', 'listas', 'datos']) {
        for (const valor of [...BASURA, { tiposAutor: ['Uno', 'uno', ' '], tiposDocumento: 'x' }, { tiposAutor: [' Papa de prueba ', 'Papa de prueba'] }]) {
          const deshacer = poner(doc, campo, valor)
          await comparar(doc, cuenta)
          deshacer()
        }
      }
    }
    expect(cuenta.buenas).toBeGreaterThan(100)
    expect(cuenta.rechazadasComoEntonces).toBeGreaterThan(200)
  })

  it('cada campo de cada clase de registro, estropeado de todas las maneras: lo mismo que entonces, menos las fechas internas que no caben', async () => {
    const cuenta = cuentaNueva()
    for (const doc of copias()) {
      const datos = doc['datos'] as Record<string, Obj[]>
      for (const lista of LISTAS) {
        const registros = datos[lista]!
        const elegidos = [...new Set([registros[0], registros[registros.length >> 1], registros[registros.length - 1]])].filter((r) => r !== undefined)
        // Una copia solo con ellos: así cada lectura es corta.
        const corta = {
          ...doc,
          recuentos: { ...Object.fromEntries(LISTAS.map((l) => [l, 0])), [lista]: elegidos.length },
          datos: { ...Object.fromEntries(LISTAS.map((l) => [l, []])), [lista]: elegidos },
        }
        for (const registro of elegidos) {
          for (const campo of new Set([...Object.keys(registro), ...CAMPOS])) {
            for (const valor of BASURA) {
              const deshacer = poner(registro, campo, valor)
              await comparar(corta, cuenta)
              deshacer()
            }
          }
        }
      }
    }
    expect(cuenta.buenas).toBeGreaterThan(10_000)
    expect(cuenta.rechazadasComoEntonces).toBeGreaterThan(5_000)
    // Con decimales (1.5) o más allá del 31-12-9999 (1e300), en «creadoEn», «actualizadoEn» y «borradoEn».
    expect(cuenta.rechazadasPorLaFecha).toBeGreaterThan(100)
  })

  it('quinientas copias enteras estropeadas al azar, hasta en tres sitios a la vez', async () => {
    const cuenta = cuentaNueva()
    const azar = crearAzar(20261231)
    const docs = copias()
    for (let n = 0; n < 500; n++) {
      const doc = azar.elige(docs)
      const datos = doc['datos'] as Record<string, Obj[]>
      const deshacer: (() => void)[] = []
      for (let veces = 1 + azar.entero(3); veces > 0; veces--) {
        const registros = datos[azar.elige(LISTAS)]!
        if (registros.length === 0) continue
        const registro = azar.elige(registros)
        const campo = azar.prob(0.8) ? azar.elige(Object.keys(registro)) : azar.elige(CAMPOS)
        deshacer.push(poner(registro, campo, azar.elige(BASURA)))
      }
      await comparar(doc, cuenta)
      for (const d of deshacer.reverse()) d()
    }
    expect(cuenta.buenas).toBeGreaterThan(50)
    expect(cuenta.rechazadasComoEntonces).toBeGreaterThan(200)
    expect(docs).toEqual(copias())
  })
})

describe('lo que el lector de entonces no miraba', () => {
  const copia = (): Obj => copias()[0]!
  const registro = (doc: Obj, lista: (typeof LISTAS)[number], n = 1): Obj => (doc['datos'] as Record<string, Obj[]>)[lista]![n - 1]!

  it.each([
    ['«creadoEn» con decimales', 'terminos', 'creadoEn', 1_766_000_000_000.5, 'Término n.º 1: el campo «creadoEn» no es válido.'],
    ['«actualizadoEn» más allá del 31-12-9999', 'definiciones', 'actualizadoEn', FECHA_INTERNA_MAXIMA + 1, 'Definición n.º 1: el campo «actualizadoEn» no es válido.'],
    ['«actualizadoEn» descomunal', 'autores', 'actualizadoEn', 1e300, 'Autor n.º 1: el campo «actualizadoEn» no es válido.'],
    ['«borradoEn» con decimales', 'obras', 'borradoEn', 0.25, 'Obra n.º 1: la fecha de borrado no es válida.'],
    ['«borradoEn» más allá del 31-12-9999', 'ediciones', 'borradoEn', FECHA_INTERNA_MAXIMA + 1, 'Edición n.º 1: la fecha de borrado no es válida.'],
    ['una marca con «borradoEn» con decimales', 'marcas', 'borradoEn', 10.5, 'Marca de borrado n.º 1: el campo «borradoEn» no es válido.'],
    ['una marca con «actualizadoEn» más allá del 31-12-9999', 'marcas', 'actualizadoEn', FECHA_INTERNA_MAXIMA + 1, 'Marca de borrado n.º 1: el campo «actualizadoEn» no es válido.'],
  ] as const)('%s: la 1.0.0 la leía; hoy se rechaza, porque no se podría volver a exportar', async (_nombre, lista, campo, valor, frase) => {
    const doc = copia()
    registro(doc, lista)[campo] = valor
    expect(leerCopiaObjeto100(doc).ok).toBe(true)
    expect(await leerCopiaObjeto(doc)).toEqual({ ok: false, error: frase })
  })

  it('en el límite justo, se lee', async () => {
    const doc = copia()
    Object.assign(registro(doc, 'terminos'), { creadoEn: 0, actualizadoEn: FECHA_INTERNA_MAXIMA, borradoEn: FECHA_INTERNA_MAXIMA })
    const leida = await leerCopiaObjeto(doc)
    if (!leida.ok) throw new Error(leida.error)
    expect(leida.fechaMasAlta).toBe(FECHA_INTERNA_MAXIMA)
    await saleYVuelve(leida)
  })

  // Con cambiar un 2 por un 1 en un archivo de hoy, el lector de entonces lo daría por bueno sin sus apuntes.
  it('una copia de hoy a la que se le cambia el número de formato por un 1 no se lee como si fuera de entonces', async () => {
    const [texto] = FOTOS_V1.map((foto) => textoCopiaV1(foto))
    const leida = await leerCopia(texto!)
    if (!leida.ok) throw new Error(leida.error)
    const deHoy = textoCopia(await crearCopia(leida.crudo, null, CUANDO, 'pruebas'))
    expect(deHoy).toContain('"schemaVersion":2,')
    const cambiada = deHoy.replace('"schemaVersion":2,', '"schemaVersion":1,')
    // La 1.0.0 se la tragaría: trae las seis listas que ella conoce.
    expect(leerCopia100(cambiada).ok).toBe(true)
    expect(await leerCopia(cambiada)).toEqual({ ok: false, error: SIN_VERSION })
  })

  it.each([...APUNTES, 'huella'])('una copia que dice ser del formato 1 y trae «%s», que es del 2, se rechaza', async (campo) => {
    const doc = copia()
    if (campo === 'huella') doc['huella'] = 'x'
    else (doc['datos'] as Obj)[campo] = []
    expect(leerCopiaObjeto100(doc).ok).toBe(true)
    expect(await leerCopiaObjeto(doc)).toEqual({ ok: false, error: SIN_VERSION })
  })
})
