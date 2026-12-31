/**
 * La prueba reina de las copias de formato 2 (apartado 7 de DATOS-v2): todo lo que la app puede tener guardado sale a
 * un archivo y vuelve IDÉNTICO; y un archivo estropeado (cortado, con una letra cambiada, con una línea repetida) no
 * entra nunca como si nada. Todos los datos son inventados.
 */
import { describe, expect, it } from 'vitest'
import { crearCopia, leerCopia, leerCopiaObjeto, textoCopia, vuelveIgual, type Lectura, type Lista } from '../../src/datos/formato2'
import { crudoVacio, mismoCrudo, TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import type { Crudo, Modificable } from '../../src/datos/nucleo/tipos'
import type { Listas } from '../../src/dominio/tipos'
import { crudoAlAzar, listasAlAzar } from './ayudas-formato2'
import { autor, familia, termino, versiculo } from './nucleo/ayudas'
import { crearAzar } from './nucleo/banco/azar'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { crudoDe } from './nucleo/banco/mundo'

const CUANDO = new Date('2026-12-30T12:00:00.000Z')

type Buena = Extract<Lectura, { ok: true }>

function buena(leida: Lectura): Buena {
  if (!leida.ok) throw new Error(`La copia no se pudo leer: ${leida.error}`)
  return leida
}

/** ¿Trae exactamente eso? Con la igualdad del núcleo (la que usa al juntar) y con la de las pruebas, que es otra. */
function esperarLoMismo(leida: Buena, crudo: Crudo, listas: Listas | null): void {
  if (!mismoCrudo(leida.crudo, crudo)) expect(leida.crudo).toEqual(crudo)
  expect(mismoCrudo(leida.crudo, crudo)).toBe(true)
  expect(leida.crudo).toEqual(crudo)
  expect(leida.listas).toEqual(listas)
}

/** Sale y vuelve: por el archivo, y como objeto (así se guarda una instantánea). Devuelve el archivo. */
async function idaYVuelta(crudo: Crudo, listas: Listas | null = null): Promise<string> {
  const copia = await crearCopia(crudo, listas, CUANDO, 'pruebas')
  const texto = textoCopia(copia)
  const leida = buena(await leerCopia(texto))
  expect(leida.huella).toBe('coincide')
  esperarLoMismo(leida, crudo, listas)
  // El navegador guarda las instantáneas clonándolas.
  const comoInstantanea = buena(await leerCopiaObjeto(structuredClone(copia)))
  expect(comoInstantanea.huella).toBe('coincide')
  esperarLoMismo(comoInstantanea, crudo, listas)
  // Y lo leído, escrito otra vez, da el mismo archivo: no hay nada que se vaya gastando de copia en copia.
  expect(textoCopia(await crearCopia(leida.crudo, leida.listas, CUANDO, 'pruebas'))).toBe(texto)
  return texto
}

describe('todo lo que la app puede guardar sale y vuelve idéntico', () => {
  // Doce historias de cada clase del banco (aparatos de la versión 1 y de la 2 que se pasan copias, unen, vacían la
  // papelera, restauran…), mirando lo guardado de cada aparato cada pocos pasos y al final.
  it.each(Object.keys(PERFILES) as Perfil[])('con lo que dejan los gestos y las copias: historias del banco «%s»', async (perfil) => {
    let crudos = 0
    for (let n = 0; n < 12; n++) {
      const guardados: Crudo[] = []
      let pasos = 0
      const { mundo } = inventar(perfil, PERFILES[perfil].desde + n, (_paso, m) => {
        if (++pasos % 5 === 0) guardados.push(...m.aparatos.map(crudoDe))
      })
      guardados.push(...mundo.aparatos.map(crudoDe))
      for (const crudo of guardados) await idaYVuelta(crudo)
      crudos += guardados.length
    }
    expect(crudos).toBeGreaterThan(36)
  })

  it('con todo lo que se puede guardar, al azar, y los textos más raros que se pueden escribir', async () => {
    const vistos = new Set<string>()
    let letras = 0
    for (let semilla = 1; semilla <= 600; semilla++) {
      const az = crearAzar(semilla)
      const crudo = crudoAlAzar(az, 1 + (semilla % 7))
      const texto = await idaYVuelta(crudo, listasAlAzar(az))
      letras += texto.length
      // Lo que tiene que haber pasado por aquí, para que la prueba diga algo.
      for (const [que, esta] of Object.entries({
        'mitad suelta de un par': /\\ud[89ab][0-9a-f]{2}(?!\\ud[c-f])/i.test(texto) || /(?<!\\ud[89ab][0-9a-f]{2})\\ud[c-f][0-9a-f]{2}/i.test(texto),
        'separador de línea': texto.includes('\u2028') || texto.includes('\\u2028'),
        'tilde suelta': texto.includes('a\u0301'),
        emoji: texto.includes('😀'),
        comillas: texto.includes('\\"'),
        'salto de línea': texto.includes('\\r\\n'),
        'término unido': texto.includes('"unidoA"'),
        'marca con lista': texto.includes('"con":{'),
        'identificador p-': texto.includes('"p-'),
        'identificador constructor': texto.includes('"id":"constructor"'),
        'versículo con otra forma': texto.includes('"otraForma":true'),
        'fecha con precisión': texto.includes('"precision":"intervalo"'),
      })) {
        if (esta) vistos.add(que)
      }
    }
    expect([...vistos].sort()).toEqual(
      ['comillas', 'emoji', 'fecha con precisión', 'identificador constructor', 'identificador p-', 'marca con lista', 'mitad suelta de un par', 'salto de línea', 'separador de línea', 'término unido', 'tilde suelta', 'versículo con otra forma'].sort(),
    )
    expect(letras).toBeGreaterThan(1_000_000)
  })

  it('el glosario vacío también', async () => {
    const texto = await idaYVuelta(crudoAlAzar(crearAzar(1), 0))
    expect(texto.split('\n').filter((linea) => linea.startsWith('{"id"'))).toEqual([])
  })
})

/** Una copia pequeña con de todo: se estropea de todas las maneras, sitio a sitio. */
async function copiaDeMuestra(): Promise<{ texto: string; crudo: Crudo; listas: Listas | null }> {
  const az = crearAzar(7)
  const crudo = crudoAlAzar(az, 2)
  const listas: Listas = { tiposAutor: ['Tipo de prueba'], tiposDocumento: [] }
  return { texto: textoCopia(await crearCopia(crudo, listas, CUANDO, 'pruebas')), crudo, listas }
}

describe('un archivo estropeado no entra como si nada', () => {
  it('cortado por cualquier sitio, se rechaza', async () => {
    const { texto, crudo, listas } = await copiaDeMuestra()
    expect(texto.length).toBeGreaterThan(1500)
    expect(texto.endsWith('}}\n')).toBe(true)
    for (let hasta = 0; hasta < texto.length - 1; hasta++) {
      const leida = await leerCopia(texto.slice(0, hasta))
      if (leida.ok) throw new Error(`Cortado en la letra ${hasta} de ${texto.length}, se leyó`)
      expect(leida.error).toBe('El archivo no se puede leer como copia del glosario: no es un JSON válido o está incompleto.')
    }
    // Sin el salto de línea del final no le falta nada.
    esperarLoMismo(buena(await leerCopia(texto.slice(0, -1))), crudo, listas)
  })

  it('con una letra cambiada en cualquier sitio: se rechaza, se avisa de que la huella no coincide o no ha cambiado nada', async () => {
    const { texto, crudo, listas } = await copiaDeMuestra()
    const cuenta = { rechazadas: 0, avisadas: 0, iguales: 0 }
    const lineasIguales = new Set<string>()
    for (let i = 0; i < texto.length; i++) {
      const letra = texto[i]!
      // Otra cifra si era una cifra (una fecha, un recuento); si no, otra letra y un signo que rompe.
      const otras = /\d/.test(letra) ? [String((Number(letra) + 1) % 10), 'x'] : [letra === 'a' ? 'b' : 'a', letra === '"' ? "'" : '"']
      for (const otra of otras) {
        const leida = await leerCopia(texto.slice(0, i) + otra + texto.slice(i + 1))
        if (!leida.ok) cuenta.rechazadas++
        else if (leida.huella === 'no-coincide') cuenta.avisadas++
        else {
          // Si entra sin aviso, es que trae exactamente lo mismo.
          esperarLoMismo(leida, crudo, listas)
          cuenta.iguales++
          // En qué línea de la cabecera estaba la letra: «"exportedAt":"2026…» → exportedAt.
          const linea = texto.slice(texto.lastIndexOf('\n', i - 1) + 1, texto.indexOf('\n', i))
          lineasIguales.add(/^\{?"(\w+)"/.exec(linea)?.[1] ?? linea)
        }
      }
    }
    expect(cuenta.rechazadas).toBeGreaterThan(texto.length)
    expect(cuenta.avisadas).toBeGreaterThan(100)
    // Lo único que se puede cambiar sin que se note: cuándo y con qué versión dice la copia que se hizo, y el nombre del
    // campo «huella» (sin él, la copia es como las que no la llevan). Los datos y las listas, nunca.
    expect([...lineasIguales].sort()).toEqual(['appVersion', 'exportedAt', 'huella'])
  })

  it('con una línea repetida, la que sea: se rechaza o no ha cambiado nada', async () => {
    const { texto, crudo, listas } = await copiaDeMuestra()
    const lineas = texto.split('\n')
    const cuenta = { rechazadas: 0, iguales: 0 }
    for (let i = 0; i < lineas.length - 1; i++) {
      const leida = await leerCopia([...lineas.slice(0, i + 1), ...lineas.slice(i)].join('\n'))
      if (!leida.ok) {
        cuenta.rechazadas++
        continue
      }
      // Solo pasa con las líneas de la cabecera: el mismo dato dicho dos veces.
      expect(leida.huella).toBe('coincide')
      esperarLoMismo(leida, crudo, listas)
      expect(lineas[i]).toMatch(/^\{?"(formato|schemaVersion|exportedAt|appVersion|recuentos|listas|huella|[a-z]+":\[\])/)
      cuenta.iguales++
    }
    expect(cuenta.rechazadas).toBeGreaterThan(20)
    expect(cuenta.iguales).toBeGreaterThanOrEqual(7)
  })
})

describe('de uno en uno, antes de guardarlos', () => {
  const vuelven = (crudo: Crudo): boolean[] => TABLAS_DEL_CRUDO.flatMap((lista) => [...crudo[lista].keys()].map((id) => vuelveIgual(crudo, lista, id)))

  it('todo lo que la app puede guardar vuelve igual', () => {
    for (let semilla = 1; semilla <= 60; semilla++) {
      const crudo = crudoAlAzar(crearAzar(semilla))
      expect(vuelven(crudo).every(Boolean), `semilla ${semilla}`).toBe(true)
    }
  })

  /** Todo lo que hace que la copia no se pueda leer, o que vuelva distinto, se nota mirando solo ese registro. */
  it.each<[string, Lista, string, (crudo: Modificable<Crudo>) => void]>([
    ['un versículo mal escrito', 'versiculos', 't1~lucas.1.dos', (c) => c.versiculos.set('t1~lucas.1.dos', { ...versiculo('t1', 'dos') })],
    ['un apunte cuyo identificador no es el suyo', 'familias', 'otro', (c) => c.familias.set('otro', { ...familia('t1', 't2'), id: 'otro' })],
    ['un identificador que ya es de otra tabla', 'autores', 't1', (c) => c.autores.set('t1', autor('t1'))],
    ['un término sin nombre', 'terminos', 't9', (c) => c.terminos.set('t9', termino('t9', { nombre: ' ' }))],
    ['una fecha interna que no es un momento', 'terminos', 't9', (c) => c.terminos.set('t9', termino('t9', { existeEn: Number.NaN }))],
    ['un campo que la copia no lleva', 'terminos', 't9', (c) => c.terminos.set('t9', Object.assign(termino('t9'), { deMas: 1 }))],
  ])('no vuelve igual %s', async (_, lista, id, estropear) => {
    const crudo = Object.assign(crudoVacio(), { terminos: new Map([['t1', termino('t1')], ['t2', termino('t2')]]) })
    estropear(crudo)
    expect(vuelveIgual(crudo, lista, id)).toBe(false)
    expect(vuelveIgual(crudo, 'terminos', 't2')).toBe(true)
    // Y es verdad: la copia entera no se puede leer, o vuelve sin decir lo mismo.
    const leida = await leerCopia(textoCopia(await crearCopia(crudo, null, CUANDO, 'pruebas')))
    expect(leida.ok && mismoCrudo(leida.crudo, crudo)).toBe(false)
  })
})
