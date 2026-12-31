/**
 * Los ejemplos de docs/formato-exportacion.md no pueden quedar desfasados: se lee el documento, se sacan sus dos bloques marcados
 * como «json» y se comprueba que la app los acepta tal cual y que son, letra a letra, lo que se escribe al exportar sus datos: el del
 * formato 2, con la app de hoy; el del 1, con la 1.0.0 (su código congelado). Sus datos son claramente ficticios (identificadores
 * «ficticio-…», dominio .invalid, «Texto de prueba, no es una cita real.»).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { enPapelera, fuentesDe, vivos } from '../../src/datos/estado'
import { crearCopia, FORMATO, leerCopia, textoCopia, VERSION_ESQUEMA } from '../../src/datos/formato2'
import { TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import { vista } from '../../src/datos/nucleo/vista'
import { TABLAS } from '../../src/dominio/tipos'
import { estaDocumentada } from '../../src/dominio/validacion'
import { crearCopia as crearCopia100, leerCopia as leerCopia100, textoCopia as textoCopia100 } from '../datos/v1/codigo/datos/copias'
import { estadoDesdeDatos as estadoDesdeDatos100 } from '../datos/v1/codigo/datos/estado'

// Se normalizan los saltos de línea (en Windows, Git puede descargarlo con CRLF).
const documento = readFileSync(new URL('../../docs/formato-exportacion.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')

/** El contenido de los bloques de código marcados como json (```json … ```). */
const bloques = [...documento.matchAll(/^```json\n([\s\S]*?)\n```$/gm)].map((m) => m[1] ?? '')
const [ejemplo = '', ejemploDel1 = ''] = bloques

/** La copia ya leída (si la app no la acepta, la prueba falla con su motivo). */
async function copiaLeida(texto: string) {
  const lectura = await leerCopia(texto)
  if (!lectura.ok) throw new Error(`La app rechaza el ejemplo del documento: ${lectura.error}`)
  return { ...lectura, visto: vista(lectura.crudo).visto }
}

describe('los ejemplos de docs/formato-exportacion.md', () => {
  it('son los dos únicos bloques json del documento: el del formato de hoy y el de la 1.0.0', () => {
    expect(bloques, 'docs/formato-exportacion.md debe tener exactamente dos bloques ```json (los ejemplos)').toHaveLength(2)
    expect(bloques.map((b) => (JSON.parse(b) as Record<string, unknown>)['schemaVersion'])).toEqual([VERSION_ESQUEMA, 1])
  })

  it('la app acepta el suyo tal cual, sin convertirlo: es del formato que lee hoy, y su huella coincide', async () => {
    const lectura = await copiaLeida(ejemplo)
    const original = JSON.parse(ejemplo) as Record<string, unknown>
    expect(original['formato']).toBe(FORMATO)
    expect(original['schemaVersion'], 'el primer ejemplo debe ser de la versión actual del formato (VERSION_ESQUEMA)').toBe(VERSION_ESQUEMA)
    expect(lectura).toMatchObject({ migradaDesde: null, huella: 'coincide' })
  })

  it('y el de la 1.0.0, convirtiéndolo', async () => {
    expect((JSON.parse(ejemploDel1) as Record<string, unknown>)['formato']).toBe(FORMATO)
    expect((await copiaLeida(ejemploDel1)).migradaDesde).toBe(1)
  })

  it.each([
    ['el de hoy', ejemplo],
    ['el de la 1.0.0', ejemploDel1],
  ])('sus recuentos coinciden con lo que lleva cada lista: %s', async (_cual, texto) => {
    const original = JSON.parse(texto) as { recuentos: Record<string, number>; datos: Record<string, unknown[]> }
    const contados = Object.fromEntries(Object.entries(original.datos).map(([tabla, lista]) => [tabla, lista.length]))
    expect(original.recuentos).toEqual(contados)
    const { crudo } = await copiaLeida(texto)
    expect(Object.fromEntries(Object.keys(contados).map((tabla) => [tabla, crudo[tabla as (typeof TABLAS_DEL_CRUDO)[number]].size]))).toEqual(contados)
  })

  it('el de hoy es exactamente lo que la app escribe al exportar esos datos (mismos campos, en el mismo orden)', async () => {
    const { crudo, listas, exportedAt, appVersion } = await copiaLeida(ejemplo)
    const exportada = textoCopia(await crearCopia(crudo, listas, new Date(exportedAt), appVersion))
    expect(exportada, 'el ejemplo ya no es igual que una copia hecha por la app: ponlo al día').toBe(`${ejemplo}\n`)
  })

  it('el de la 1.0.0 es exactamente lo que ella escribía', () => {
    const lectura = leerCopia100(ejemploDel1)
    if (!lectura.ok) throw new Error(lectura.error)
    const { datos, listas, exportedAt, appVersion } = lectura.copia
    expect(lectura.migradaDesde).toBeNull()
    expect(textoCopia100(crearCopia100(estadoDesdeDatos100(datos), listas, new Date(exportedAt), appVersion))).toBe(`${ejemploDel1}\n`)
  })

  it.each([
    ['el de hoy', ejemplo],
    ['el de la 1.0.0', ejemploDel1],
  ])('enseña la papelera y las marcas de borrado, y su definición está documentada: %s', async (_cual, texto) => {
    const { crudo, visto } = await copiaLeida(texto)
    expect(TABLAS.some((t) => enPapelera(visto, t).length > 0)).toBe(true)
    expect(crudo.marcas.size).toBeGreaterThan(0)
    const fuentes = fuentesDe(visto)
    const vivas = vivos(visto, 'definiciones')
    expect(vivas.length).toBeGreaterThan(0)
    for (const d of vivas) expect(estaDocumentada(d, fuentes), `«${d.id}» no está documentada`).toBe(true)
  })

  it('el de hoy lleva algo de cada lista, y lo que se vació de la papelera sigue en el archivo, con su texto', async () => {
    const { crudo, visto } = await copiaLeida(ejemplo)
    for (const tabla of TABLAS_DEL_CRUDO) expect(crudo[tabla].size, tabla).toBeGreaterThan(0)
    const vaciadas = [...crudo.marcas.keys()].filter((id) => crudo.definiciones.get(id)?.cita)
    expect(vaciadas.length).toBeGreaterThan(0)
    for (const id of vaciadas) expect(visto.definiciones.has(id)).toBe(false)
  })

  it.each([
    ['el de hoy', ejemplo],
    ['el de la 1.0.0', ejemploDel1],
  ])('es claramente ficticio: ni identificadores como los de los ejemplos de la versión 1 ni enlaces que no sean de .invalid (%s)', async (_cual, texto) => {
    const { crudo } = await copiaLeida(texto)
    const ids = [...TABLAS.flatMap((t) => [...crudo[t].keys()]), ...crudo.marcas.keys()]
    for (const id of ids) {
      expect(id.startsWith('ejemplo-'), `«${id}» es como los de los ejemplos de la versión 1`).toBe(false)
      expect(id.startsWith('ficticio-'), `«${id}» debería empezar por «ficticio-»`).toBe(true)
    }
    const enlaces = [...crudo.obras.values(), ...crudo.ediciones.values(), ...crudo.definiciones.values()].map((r) => r.url).filter(Boolean)
    expect(enlaces.length).toBeGreaterThan(0)
    for (const url of enlaces) expect(new URL(url).hostname.endsWith('.invalid'), url).toBe(true)
  })
})
