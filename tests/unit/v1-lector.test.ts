/**
 * El lector congelado de las copias de formato 1 (src/datos/v1/lector.ts) hace lo mismo que el que publicó la 1.0.0
 * (tests/datos/v1/codigo, que no se puede cambiar: v1-congelado.test.ts): da por buenas las mismas copias, las deja
 * igual de arregladas y rechaza las demás con la misma frase. Se compara con las dos copias congeladas y con miles de
 * copias estropeadas a propósito, campo a campo y al azar. Todos los datos son ficticios.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'
import { leerCopiaV1, leerCopiaV1Objeto } from '../../src/datos/v1/lector'
import { estadoV1DesdeDatos } from '../../src/datos/v1/tipos'
import { FOTOS_V1, textoCopiaV1 } from '../datos/v1/cargar'
import { leerCopia as leerCopia100, leerCopiaObjeto as leerCopiaObjeto100 } from '../datos/v1/codigo/datos/copias'
import { estadoDesdeDatos as estadoDesdeDatos100 } from '../datos/v1/codigo/datos/estado'
import { crearAzar } from './nucleo/banco/azar'

type Obj = Record<string, unknown>

const LISTAS = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones', 'marcas'] as const

/** Con qué se estropea un campo: `QUITAR` lo borra. Hay de todo lo que un archivo tocado a mano puede traer. */
const QUITAR = Symbol('quitar')
const BASURA: unknown[] = [
  QUITAR,
  null,
  '',
  '   ',
  ' con espacios ',
  'no vale!',
  'vale-como-id_1',
  0,
  -1,
  1.5,
  7,
  1e300,
  true,
  false,
  [],
  ['uno', 2],
  ['Uno', ' uno ', 'UNO', 'dos', ''],
  {},
  { precision: 'anio', anio: 1999, mes: 3, aprox: 'sí' },
  { precision: 'intervalo', anio: 1300, anioFin: 1200 },
  { precision: 'rara' },
  { precision: 'siglo', siglo: 6, anio: 550 },
  'javascript:alert(1)',
  'https://fuentes.invalid/de-prueba',
  ' HTTP://fuentes.invalid ',
  'a'.repeat(100),
  'a'.repeat(101),
  // Tilde suelta, espacio de anchura cero, salto de línea de Windows, espacio duro y separador de línea.
  ' cafe\u0301\u200b uno\r\ndos\u00a0\u2028 ',
  '2026-02-30',
  '2026-02-03',
  'verificada',
  'por-cotejar',
  'ensenanza',
  'organizacion',
  'terminos',
  'marcas',
]

/** Campos que se estropean en cada registro: los suyos y alguno que no le toca. */
const CAMPOS = ['id', 'creadoEn', 'actualizadoEn', 'borradoEn', 'tabla', 'clase', 'estado', 'preferida', 'fecha', 'url', 'terminoId', 'obraId', 'variantes', 'tipos', 'de-otra-version']

const copias = (): Obj[] => FOTOS_V1.map((foto) => JSON.parse(textoCopiaV1(foto)) as Obj)

function poner(o: Obj, campo: string, valor: unknown): () => void {
  const estaba = Object.prototype.hasOwnProperty.call(o, campo)
  const antes = o[campo]
  if (valor === QUITAR) delete o[campo]
  else o[campo] = valor
  return () => {
    if (estaba) o[campo] = antes
    else delete o[campo]
  }
}

interface Cuenta {
  buenas: number
  malas: number
  frases: Set<string>
}

/** Los dos lectores, con la misma copia: tienen que decir lo mismo. */
function comparar(doc: unknown, cuenta: Cuenta): void {
  const congelado = leerCopiaV1Objeto(doc)
  const publicado = leerCopiaObjeto100(doc)
  // Comparar así es diez veces más rápido; `expect` solo hace falta para enseñar la diferencia.
  if (!isDeepStrictEqual(congelado, publicado)) expect(congelado).toEqual(publicado)
  if (congelado.ok) cuenta.buenas++
  else {
    cuenta.malas++
    // Sin los números, para contar frases distintas y no registros distintos.
    cuenta.frases.add(congelado.error.replace(/\d+/g, 'N'))
  }
}

const cuentaNueva = (): Cuenta => ({ buenas: 0, malas: 0, frases: new Set() })

describe('el lector congelado del formato 1 es el de la 1.0.0', () => {
  it.each(FOTOS_V1)('la copia congelada «%s» se lee igual, del archivo y ya convertida en objeto', (foto) => {
    const texto = textoCopiaV1(foto)
    const leida = leerCopiaV1(texto)
    expect(leida).toEqual(leerCopia100(texto))
    expect(leida.ok).toBe(true)
    expect(leerCopiaV1Objeto(JSON.parse(texto))).toEqual(leida)
    // Y sus datos, puestos en memoria, son los mismos mapas.
    if (leida.ok) expect(estadoV1DesdeDatos(leida.copia.datos)).toEqual(estadoDesdeDatos100(leida.copia.datos))
  })

  it('un archivo que no es una copia: la misma frase', () => {
    const [texto] = FOTOS_V1.map((foto) => textoCopiaV1(foto))
    const textos = [
      '',
      'null',
      '[]',
      '"hola"',
      '7',
      '{}',
      '{"formato":"otro"}',
      '{"formato":"glosario-espiritual"}',
      '{"formato":"glosario-espiritual","schemaVersion":1}',
      '{"formato":"glosario-espiritual","schemaVersion":1,"datos":[]}',
      `\uFEFF${texto}`,
      `\uFEFF\uFEFF${texto}`,
      ` \n${texto}\n\n`,
      texto!.slice(0, -2),
      texto!.slice(0, texto!.length / 2),
      texto!.replace('"schemaVersion": 1', '"schemaVersion": 2'),
      texto!.replace('"schemaVersion": 1', '"schemaVersion": 0'),
      texto!.replace('"schemaVersion": 1', '"schemaVersion": 1.5'),
      texto!.replace('"schemaVersion": 1', '"schemaVersion": "1"'),
      texto!.replace('"formato": "glosario-espiritual"', '"formato": "glosario"'),
    ]
    const frases = new Set<string>()
    for (const t of textos) {
      const leida = leerCopiaV1(t)
      expect(leida, t.slice(0, 60)).toEqual(leerCopia100(t))
      if (!leida.ok) frases.add(leida.error)
    }
    expect(frases.size).toBeGreaterThanOrEqual(6)
  })

  it('la cabecera estropeada: recuentos, listas de tipos, versión, fecha de la copia', () => {
    const cuenta = cuentaNueva()
    for (const doc of copias()) {
      for (const campo of ['formato', 'schemaVersion', 'exportedAt', 'appVersion', 'recuentos', 'listas', 'datos']) {
        for (const valor of [...BASURA, 1, 2, 3, { tiposAutor: ['Uno', 'uno', ' '], tiposDocumento: 'x' }, { tiposAutor: [' Papa ', 'Papa'] }]) {
          const deshacer = poner(doc, campo, valor)
          comparar(doc, cuenta)
          deshacer()
        }
      }
      const recuentos = doc['recuentos'] as Obj
      const datos = doc['datos'] as Obj
      for (const lista of LISTAS) {
        for (const valor of [QUITAR, null, 0, -1, '1', ((recuentos[lista] as number) ?? 0) + 1]) {
          const deshacer = poner(recuentos, lista, valor)
          comparar(doc, cuenta)
          deshacer()
        }
        for (const valor of [QUITAR, null, {}, 'x', [null], [7], [[]], []]) {
          const deshacer = poner(datos, lista, valor)
          comparar(doc, cuenta)
          deshacer()
        }
      }
    }
    expect(cuenta.buenas).toBeGreaterThan(20)
    expect(cuenta.malas).toBeGreaterThan(300)
    expect(cuenta.frases.size).toBeGreaterThanOrEqual(10)
  })

  it('cada campo de cada clase de registro, estropeado de todas las maneras', () => {
    const cuenta = cuentaNueva()
    for (const doc of copias()) {
      const datos = doc['datos'] as Record<string, Obj[]>
      for (const lista of LISTAS) {
        const registros = datos[lista]!
        // El primero, el del medio y el último: en las fotos hay de todo (vivos, en la papelera, con y sin fecha…).
        const elegidos = [...new Set([registros[0], registros[registros.length >> 1], registros[registros.length - 1]])].filter((r) => r !== undefined)
        // Una copia solo con ellos: el lector no mira lo que une unos registros con otros, y así cada lectura es corta.
        const corta = {
          ...doc,
          recuentos: { ...Object.fromEntries(LISTAS.map((l) => [l, 0])), [lista]: elegidos.length },
          datos: { ...Object.fromEntries(LISTAS.map((l) => [l, []])), [lista]: elegidos },
        }
        for (const registro of elegidos) {
          for (const campo of new Set([...Object.keys(registro), ...CAMPOS])) {
            for (const valor of BASURA) {
              const deshacer = poner(registro, campo, valor)
              comparar(corta, cuenta)
              deshacer()
            }
          }
        }
      }
    }
    expect(cuenta.buenas).toBeGreaterThan(2000)
    expect(cuenta.malas).toBeGreaterThan(2000)
    expect(cuenta.frases.size).toBeGreaterThanOrEqual(25)
  })

  it('lo que arregla al leer: una variante que repite el nombre, tipos repetidos, espacios y tildes sueltas', () => {
    const cuenta = cuentaNueva()
    for (const doc of copias()) {
      const datos = doc['datos'] as Record<string, Obj[]>
      for (const termino of datos['terminos']!) {
        const nombre = String(termino['nombre'])
        const deshacer = poner(termino, 'variantes', [nombre, ` ${nombre.toUpperCase()} `, 'otra', 'Otra', 'cafe\u0301', 'café', ''])
        comparar(doc, cuenta)
        const leida = leerCopiaV1Objeto(doc)
        const suyo = leida.ok ? leida.copia.datos.terminos.find((t) => t.id === termino['id']) : undefined
        // Ni el nombre otra vez, ni la misma con otras mayúsculas, ni la misma tilde escrita de otra manera.
        expect(suyo?.variantes).toEqual(['otra', 'café'])
        deshacer()
      }
      for (const autor of datos['autores']!) {
        const deshacer = poner(autor, 'tipos', [' Papa de prueba ', 'papa de prueba', 'Santo/a de prueba', ''])
        comparar(doc, cuenta)
        const leida = leerCopiaV1Objeto(doc)
        expect(leida.ok && leida.copia.datos.autores.find((a) => a.id === autor['id'])?.tipos).toEqual(['Papa de prueba', 'Santo/a de prueba'])
        deshacer()
      }
    }
    expect(cuenta.buenas).toBeGreaterThan(30)
    expect(cuenta.malas).toBe(0)
  })

  it('identificadores repetidos, dentro de una lista y entre dos', () => {
    const cuenta = cuentaNueva()
    for (const doc of copias()) {
      const datos = doc['datos'] as Record<string, Obj[]>
      const recuentos = doc['recuentos'] as Record<string, number>
      for (const de of LISTAS) {
        for (const a of LISTAS) {
          const origen = datos[de]![0]
          const destino = datos[a]!
          if (!origen || destino.length === 0) continue
          // Repetido de verdad: el mismo registro otra vez (con su recuento al día)…
          destino.push(de === a ? origen : { ...destino[0]!, id: origen['id'] })
          recuentos[a]!++
          comparar(doc, cuenta)
          destino.pop()
          recuentos[a]!--
        }
      }
    }
    expect(cuenta.malas).toBeGreaterThan(30)
    expect(cuenta.frases).toContain('El archivo tiene identificadores repetidos: parece dañado.')
  })

  it('tres mil copias estropeadas al azar, hasta en tres sitios a la vez', () => {
    const cuenta = cuentaNueva()
    const azar = crearAzar(20261230)
    const docs = copias()
    for (let n = 0; n < 3000; n++) {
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
      comparar(doc, cuenta)
      // Al revés de como se pusieron: dos cambios pueden caer en el mismo campo.
      for (const d of deshacer.reverse()) d()
    }
    expect(cuenta.buenas).toBeGreaterThan(300)
    expect(cuenta.malas).toBeGreaterThan(1000)
    // Y al final las copias siguen como estaban: lo que se ha comparado eran las copias que se quería.
    expect(docs).toEqual(copias())
  })
})
