/**
 * El ejemplo de docs/formato-exportacion.md no puede quedar desfasado: se lee el documento, se saca su único bloque
 * marcado como «json» y se comprueba que la app lo acepta tal cual. Sus datos son claramente ficticios
 * (identificadores «ficticio-…», dominio .invalid, «Texto de prueba, no es una cita real.»).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { crearCopia, FORMATO, leerCopia, textoCopia, VERSION_ESQUEMA } from '../../src/datos/copias'
import { ID_EJEMPLOS } from '../../src/datos/ejemplos'
import { estadoDesdeDatos, fuentesDe } from '../../src/datos/estado'
import { TABLAS } from '../../src/dominio/tipos'
import { estaDocumentada } from '../../src/dominio/validacion'

// Se normalizan los saltos de línea (en Windows, Git puede descargarlo con CRLF).
const documento = readFileSync(new URL('../../docs/formato-exportacion.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')

/** El contenido de los bloques de código marcados como json (```json … ```). */
const bloques = [...documento.matchAll(/^```json\n([\s\S]*?)\n```$/gm)].map((m) => m[1] ?? '')
const ejemplo = bloques[0] ?? ''
const lectura = leerCopia(ejemplo)

/** La copia ya leída (si la app no la acepta, la prueba falla con su motivo). */
function copiaLeida() {
  if (!lectura.ok) throw new Error(`La app rechaza el ejemplo del documento: ${lectura.error}`)
  return lectura.copia
}

describe('el ejemplo de docs/formato-exportacion.md', () => {
  it('es el único bloque json del documento', () => {
    expect(bloques, 'docs/formato-exportacion.md debe tener exactamente un bloque ```json (el ejemplo)').toHaveLength(1)
  })

  it('la app lo acepta tal cual, sin convertirlo: es del formato que lee hoy', () => {
    expect(lectura.ok ? null : lectura.error).toBeNull()
    const original = JSON.parse(ejemplo) as Record<string, unknown>
    expect(original['formato']).toBe(FORMATO)
    expect(original['schemaVersion'], 'el ejemplo debe ser de la versión actual del formato (VERSION_ESQUEMA)').toBe(VERSION_ESQUEMA)
    expect(lectura.ok && lectura.migradaDesde).toBeNull()
  })

  it('sus recuentos coinciden con lo que lleva cada lista', () => {
    const original = JSON.parse(ejemplo) as { recuentos: Record<string, number>; datos: Record<string, unknown[]> }
    const contados = Object.fromEntries(Object.entries(original.datos).map(([tabla, lista]) => [tabla, lista.length]))
    expect(original.recuentos).toEqual(contados)
    expect(copiaLeida().recuentos).toEqual(original.recuentos)
  })

  it('es exactamente lo que la app escribe al exportar esos datos (mismos campos, en el mismo orden)', () => {
    const copia = copiaLeida()
    expect(textoCopia(copia), 'el ejemplo ya no es igual que una copia hecha por la app: ponlo al día').toBe(`${ejemplo}\n`)
    // Rehecha como al exportar (crearCopia ordena cada lista): así cuenta también el orden de los registros.
    const exportada = crearCopia(estadoDesdeDatos(copia.datos), copia.listas, new Date(copia.exportedAt), copia.appVersion)
    expect(textoCopia(exportada), 'las listas del ejemplo no van en el orden en que las escribe la app: ponlo al día').toBe(`${ejemplo}\n`)
  })

  it('enseña la papelera y las marcas de borrado, y su definición está documentada', () => {
    const { datos } = copiaLeida()
    expect(TABLAS.some((t) => datos[t].some((r) => r.borradoEn !== null))).toBe(true)
    expect(datos.marcas.length).toBeGreaterThan(0)
    const fuentes = fuentesDe(estadoDesdeDatos(datos))
    const vivas = datos.definiciones.filter((d) => d.borradoEn === null)
    expect(vivas.length).toBeGreaterThan(0)
    for (const d of vivas) expect(estaDocumentada(d, fuentes), `«${d.id}» no está documentada`).toBe(true)
  })

  it('es claramente ficticio: no usa los identificadores de los ejemplos reales y sus enlaces son de .invalid', () => {
    const { datos } = copiaLeida()
    const reales = new Set<string>(Object.values(ID_EJEMPLOS))
    const ids = [...TABLAS.flatMap((t) => datos[t].map((r) => r.id)), ...datos.marcas.map((m) => m.id)]
    for (const id of ids) {
      expect(reales.has(id), `«${id}» es de los ejemplos reales`).toBe(false)
      expect(id.startsWith('ficticio-'), `«${id}» debería empezar por «ficticio-»`).toBe(true)
    }
    const enlaces = [...datos.obras, ...datos.ediciones, ...datos.definiciones].map((r) => r.url).filter(Boolean)
    expect(enlaces.length).toBeGreaterThan(0)
    for (const url of enlaces) expect(new URL(url).hostname.endsWith('.invalid'), url).toBe(true)
  })
})
