/**
 * Lo que la 1.0.0 dejó a medias en sus formularios (tests/datos/v1; ver su LEEME.md), leído como lo necesitan los de ahora y sin pasar por
 * ninguna pantalla: ni un carácter de menos. Y una definición a medias que va en varios términos. Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { definicionAMedias, type TerminoEscrito } from '../../src/datos/definicion-a-medias'
import { formularios } from '../../src/datos/formularios'
import { crearConsultas } from '../../src/datos/nucleo/consultas'
import { recuperarEdicion, type Valores } from '../../src/ui/componentes/borrador-local'
import { basesV1, formulariosBV1, formulariosV1, sembrarBases } from '../datos/v1/cargar'
import { abrir, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

const PREFIJO = 'glosario-espiritual:formulario:'

let almacen: Map<string, string>
beforeEach(() => {
  almacen = new Map()
  vi.stubGlobal('localStorage', {
    get length() {
      return almacen.size
    },
    key: (i: number) => [...almacen.keys()][i] ?? null,
    getItem: (k: string) => almacen.get(k) ?? null,
    setItem: (k: string, v: string) => void almacen.set(k, v),
    removeItem: (k: string) => void almacen.delete(k),
  })
})
let nombre: string
beforeEach(() => {
  nombre = nombreNuevo('a-medias')
})
afterEach(async () => {
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
  await Dexie.delete(nombre)
})

/** La app de ahora, abierta en el navegador de esa foto, con lo que se dejó a medias en él. */
async function abrirFoto(foto: 'a' | 'b') {
  const congelado = foto === 'a' ? formulariosV1() : formulariosBV1()
  for (const [k, v] of Object.entries(congelado.localStorage)) almacen.set(k, v)
  await sembrarBases(basesV1(foto).map((b) => ({ ...b, nombre: b.nombre.replace('glosario-espiritual', nombre) })))
  const repo = await abrir(nombre)
  const consultas = crearConsultas(repo.foto.calculo)
  const suyos = (definicion: string) => consultas.enlacesDeDefinicion(definicion).map((l) => repo.estado.terminos.get(l.terminoId)!)
  return { congelado, suyos }
}
const leido = (clave: string): unknown => JSON.parse(formularios.leer(clave.slice(PREFIJO.length))!)
/** Lo leído, sin los términos en lista: lo que había. */
const sinLista = (x: ReturnType<typeof definicionAMedias>) => {
  const { terminos: _t, base, ...resto } = x!
  if (!base) return resto
  const { terminos: _tb, ...suBase } = base
  return { ...resto, base: suBase }
}
const uno = (id: string | null, nombreEscrito: string, preferida: boolean): TerminoEscrito[] => [{ id, nombre: nombreEscrito, preferida }]

describe('las definiciones que la 1.0.0 dejó a medias', () => {
  // (En la foto «b» se escribió con la tilde suelta, detrás de su letra, y con espacios de más: así se queda.)
  it.each([
    ['a', 'término escrito a medias ficticio', false],
    ['b', '  te\u0301rmino 1  a medias ', true],
  ] as const)('la foto «%s», una nueva: todo como se dejó, y su término, por el nombre', async (foto, escrito, preferida) => {
    const { congelado } = await abrirFoto(foto)
    const { clave } = congelado.casos.definicionNueva
    const d = definicionAMedias(leido(clave))
    expect(sinLista(d)).toEqual(JSON.parse(congelado.localStorage[clave]!))
    expect(d?.terminos).toEqual(uno(null, escrito, preferida))
  })

  it('la foto «a», una que se corregía sin tocar su término: es el que tenía, no el que se llame igual', async () => {
    const { congelado, suyos } = await abrirFoto('a')
    const { clave, definicion } = congelado.casos.edicionDeDefinicion
    const [suyo] = suyos(definicion)
    const d = definicionAMedias(leido(clave), suyos(definicion))
    expect(sinLista(d)).toEqual(JSON.parse(congelado.localStorage[clave]!))
    expect(suyo).toMatchObject({ nombre: 'palabra ficticia' })
    expect(d?.terminos).toEqual(uno(suyo!.id, 'palabra ficticia', false))
    expect(d?.base?.terminos).toEqual(uno(suyo!.id, 'palabra ficticia', false))
  })

  it('la foto «b», una que se corregía cambiándole el término: el nuevo, con cada espacio, y el que tenía', async () => {
    const { congelado, suyos } = await abrirFoto('b')
    const { clave, definicion } = congelado.casos.edicionDeDefinicion
    const [suyo] = suyos(definicion)
    const d = definicionAMedias(leido(clave), suyos(definicion))
    expect(sinLista(d)).toEqual(JSON.parse(congelado.localStorage[clave]!))
    expect(d?.terminos).toEqual(uno(null, '  te\u0301rmino 2  a medias ', true))
    expect(d?.base?.terminos).toEqual(uno(suyo!.id, 'término completo ficticio', false))
  })
})

describe('lo demás que la 1.0.0 dejó a medias', () => {
  it.each([
    ['a', 'edicionDeAutor'],
    ['b', 'edicionDeTermino'],
    ['b', 'edicionDeAutor'],
    ['b', 'edicionDeObra'],
    ['b', 'edicionDeEdicion'],
  ] as const)('la foto «%s», %s: se lee igual que entonces, sin perder un campo', async (foto, caso) => {
    const { congelado } = await abrirFoto(foto)
    const { clave } = (congelado.casos as Record<string, { clave: string }>)[caso]!
    const { base, escrito } = leido(clave) as { base: Valores; escrito: Valores }
    expect(leido(clave)).toEqual(JSON.parse(congelado.localStorage[clave]!))
    // (`base`: lo que había guardado al empezar a escribir.)
    const r = recuperarEdicion(clave.slice(PREFIJO.length), base)
    expect(r).toEqual({ escrito, base, recuperado: { cambiadoDespues: false } })
  })
})

describe('de cuál es el término que no se tocó', () => {
  const anotado = { v: 1, termino: 'uno ficticio', preferida: true, base: { v: 1, termino: 'uno ficticio', preferida: false } }

  it('si solo está en uno, ese, aunque ahora se llame de otra manera', () => {
    const d = definicionAMedias(anotado, [{ id: 't-1', nombre: 'uno con otro nombre' }])
    expect(d?.terminos).toEqual(uno('t-1', 'uno ficticio', true))
    expect(d?.base?.terminos).toEqual(uno('t-1', 'uno ficticio', false))
  })

  it('si ya está en varios, el que se llama exactamente así; si no hay ninguno, no se adivina', () => {
    const varios = [
      { id: 't-2', nombre: 'Uno ficticio' },
      { id: 't-3', nombre: 'uno ficticio' },
    ]
    expect(definicionAMedias(anotado, varios)?.terminos).toEqual(uno('t-3', 'uno ficticio', true))
    expect(definicionAMedias(anotado, varios.slice(0, 1).concat({ id: 't-4', nombre: 'dos ficticio' }))?.terminos).toEqual(uno(null, 'uno ficticio', true))
    // Ya no está en ninguno (o no está).
    expect(definicionAMedias(anotado)?.base?.terminos).toEqual(uno(null, 'uno ficticio', false))
  })

  it('una nueva no se corrige: su término es el que se escribió', () => {
    expect(definicionAMedias({ v: 1, termino: 'uno ficticio' }, [{ id: 't-1', nombre: 'uno ficticio' }])?.terminos).toEqual(uno(null, 'uno ficticio', false))
  })
})

describe('una definición a medias en varios términos', () => {
  const terminos: TerminoEscrito[] = [
    { id: 't-1', nombre: 'uno ficticio', preferida: false },
    { id: 'p-d-1', nombre: 'recuperado ficticio', preferida: true },
    { id: null, nombre: ' uno nuevo:  «ñ», 𐍈 \ud800\n', preferida: true },
  ]
  const deAntes = [{ id: 't-1', nombre: 'uno ficticio', preferida: true }]

  it('cabe en lo que se anota y vuelve tal cual, también tras un cierre de golpe', async () => {
    const primera = await abrir(nombre)
    const escrito = { v: 1, termino: 'uno ficticio', preferida: false, terminos, cita: 'Cita inventada', base: { v: 1, termino: 'uno ficticio', preferida: true, terminos: deAntes } }
    await formularios.anotar('d-1', JSON.stringify(escrito))
    primera.cerrar()
    // localStorage no había llegado al disco.
    almacen.clear()
    await abrir(nombre)
    expect(definicionAMedias(leido(PREFIJO + 'd-1'), [{ id: 't-9', nombre: 'otro' }])).toEqual(escrito)
  })

  it('lo que no sea un término se deja fuera; si no queda ninguno, vale el nombre', () => {
    const roto = [{ id: 7, nombre: 'a', preferida: true }, { id: null, nombre: null, preferida: true }, { id: null, nombre: 'a' }, null, 'a', terminos[0]]
    expect(definicionAMedias({ v: 1, termino: 'por el nombre', terminos: roto })?.terminos).toEqual([terminos[0]])
    for (const malos of [roto.slice(0, 5), [], 'uno', null, { 0: terminos[0] }]) {
      expect(definicionAMedias({ v: 1, termino: 'por el nombre', terminos: malos })?.terminos).toEqual(uno(null, 'por el nombre', false))
    }
  })

  it('lo que no es de este formulario no se lee', () => {
    for (const x of [null, undefined, 'texto', 7, [], {}, { v: 2, termino: 'a' }, { termino: 'a' }]) expect(definicionAMedias(x)).toBeNull()
    // Sin término escrito todavía, hay uno por escribir.
    expect(definicionAMedias({ v: 1 })?.terminos).toEqual(uno(null, '', false))
  })
})
