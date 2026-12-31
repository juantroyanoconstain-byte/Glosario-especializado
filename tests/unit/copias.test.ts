/** Una copia de los datos del dueño, de ida y vuelta. (El lector, caso a caso, en formato2-lector.test.ts.) */
import { describe, expect, it } from 'vitest'
import { nombreArchivo } from '../../src/datos/copias'
import { crearCopia, leerCopia, textoCopia, VERSION_ESQUEMA } from '../../src/datos/formato2'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { conBasicos } from './ayudas'

async function copiaDePrueba() {
  const { a, b } = conBasicos()
  // Con papelera y marcas de lo vaciado incluidas.
  a.hacer(mandarAPapelera('ediciones', b.edicion.id))
  a.hacer(vaciarPapelera())
  a.hacer(mandarAPapelera('definiciones', b.definicion.id))
  const copia = await crearCopia(a.crudo, null, new Date('2026-12-17T10:00:00Z'), '9.9.9')
  return { a, copia, texto: textoCopia(copia), b }
}

function modificar(texto: string, fn: (doc: Record<string, any>) => void): string {
  const doc = JSON.parse(texto)
  fn(doc)
  return JSON.stringify(doc)
}

describe('copias', () => {
  it('llevan formato, versión, fecha, versión de la app y recuentos', async () => {
    const { copia } = await copiaDePrueba()
    expect(copia).toMatchObject({
      formato: 'glosario-espiritual',
      schemaVersion: VERSION_ESQUEMA,
      exportedAt: '2026-12-17T10:00:00.000Z',
      appVersion: '9.9.9',
      // Lo vaciado también va: su ficha, y la marca que la tapa.
      recuentos: { terminos: 1, autores: 1, obras: 1, ediciones: 1, definiciones: 1, enlaces: 1, versiculos: 0, familias: 0, expresiones: 0, capitulos: 0, marcas: 1 },
    })
  })

  it('se nombran glosario-AAAA-MM-DD.json', () => {
    expect(nombreArchivo(new Date(2026, 11, 17, 23, 59))).toBe('glosario-2026-12-17.json')
    expect(nombreArchivo(new Date(2026, 0, 5), 'txt')).toBe('glosario-2026-01-05.txt')
  })

  it('exportar y volver a leer reproduce exactamente los datos', async () => {
    const { a, copia, texto } = await copiaDePrueba()
    const r = await leerCopia(texto)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.crudo).toEqual(a.crudo)
    expect(textoCopia(await crearCopia(r.crudo, r.listas, new Date(copia.exportedAt), copia.appVersion))).toBe(texto)
  })

  it('acepta el archivo aunque lleve BOM (por ejemplo, guardado como .txt)', async () => {
    const { texto } = await copiaDePrueba()
    expect((await leerCopia(`\uFEFF${texto}`)).ok).toBe(true)
  })

  it('rechaza archivos dañados o ajenos sin tocar nada', async () => {
    const { texto } = await copiaDePrueba()
    const casos: [string, RegExp][] = [
      [texto.slice(0, texto.length / 2), /no es una copia del glosario o está incompleto/],
      ['{"hola": 1}', /no es una copia del glosario/],
      [modificar(texto, (d) => (d['schemaVersion'] = VERSION_ESQUEMA + 1)), /versión más nueva/],
      [modificar(texto, (d) => (d['schemaVersion'] = 'uno')), /versión de formato/],
      [modificar(texto, (d) => d['datos']['definiciones'].pop()), /recuentos/],
      [modificar(texto, (d) => (d['datos']['obras'][0]['url'] = 'javascript:alert(1)')), /enlace no permitido/],
      [modificar(texto, (d) => (d['datos']['definiciones'][0]['url'] = ' javascript:alert(1)')), /enlace no permitido/],
      [modificar(texto, (d) => (d['datos']['terminos'][0]['nombre'] = '')), /Término n\.º 1/],
      [modificar(texto, (d) => (d['datos']['terminos'][0]['id'] = '<script>')), /identificador/],
      [modificar(texto, (d) => (d['datos']['autores'][0]['id'] = d['datos']['terminos'][0]['id'])), /repetidos/],
      [modificar(texto, (d) => (d['datos']['obras'][0]['fecha'] = { precision: 'anio', anio: 0 })), /fecha/],
      [modificar(texto, (d) => delete d['datos']['marcas']), /incompleto o dañado/],
      [
        modificar(texto, (d) => {
          const def = d['datos']['definiciones'][0]
          def['estado'] = 'verificada'
          def['fechaVerificacion'] = ''
          def['cotejadaCon'] = ''
        }),
        /verificada/,
      ],
    ]
    for (const [contenido, error] of casos) {
      const r = await leerCopia(contenido)
      expect(r.ok, String(error)).toBe(false)
      if (!r.ok) expect(r.error).toMatch(error)
    }
  })

  it('un texto con marcas HTML se conserva tal cual (es texto, no código)', async () => {
    const { texto, b } = await copiaDePrueba()
    const r = await leerCopia(modificar(texto, (d) => (d['datos']['definiciones'][0]['cita'] = '<b>&</b>')))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.crudo.definiciones.get(b.definicion.id)?.cita).toBe('<b>&</b>')
  })
})
