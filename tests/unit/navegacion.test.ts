/**
 * Lo que la navegación (src/ui/navegacion.ts) apunta en el historial, que no necesita navegador: la marca de cada entrada
 * y la huella de la pantalla de la que se venía. Ir y volver de verdad se mira en tests/e2e/navegacion.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { huella, leerMarca, type Marca } from '../../src/ui/navegacion'
import type { Ruta } from '../../src/ui/rutas'

describe('la marca de cada entrada del historial', () => {
  it('se lee como se escribió', () => {
    const marcas: Marca[] = [
      { n: 0, y: 0 },
      { n: 3, y: 1204.5 },
      { n: 12, y: 0, pintados: 240 },
      { n: 1, y: 80, antes: 4_294_967_295 },
      { n: 2, y: 80, pintados: 80, antes: 0 },
      // Cada pantalla cuenta los suyos: el Glosario, por qué término va la lista.
      { n: 4, y: 0, faltan: 1, alLado: 1, lugar: 130, aCuanto: 12.5 },
    ]
    // El navegador guarda una copia, no el objeto.
    for (const m of marcas) expect(leerMarca(structuredClone(m))).toEqual(m)
  })

  it('lo que no es una marca (nada, algo de otro programa, números imposibles) no se toma por una', () => {
    const raros = [
      null,
      undefined,
      0,
      'n',
      [],
      [1, 2],
      {},
      { n: 1 },
      { y: 1 },
      { n: '1', y: 0 },
      { n: 1, y: '0' },
      { n: -1, y: 0 },
      { n: 1.5, y: 0 },
      { n: Number.NaN, y: 0 },
      { n: 1, y: Number.POSITIVE_INFINITY },
      { n: 1, y: -40 },
    ]
    for (const r of raros) expect(leerMarca(r), JSON.stringify(r)).toBeNull()
  })

  it('si lo raro es lo que puede faltar, vale lo demás', () => {
    expect(leerMarca({ n: 1, y: 40, pintados: '80', antes: null })).toEqual({ n: 1, y: 40 })
    expect(leerMarca({ n: 1, y: 40, pintados: -1, antes: {}, otro: 'algo' })).toEqual({ n: 1, y: 40 })
    expect(leerMarca({ n: 1, y: 40, lugar: Number.NaN, aCuanto: Number.POSITIVE_INFINITY, faltan: true })).toEqual({ n: 1, y: 40 })
  })
})

describe('la huella de una pantalla', () => {
  const pantallas: Ruta[] = [
    { vista: 'inicio' },
    { vista: 'biblia' },
    { vista: 'glosario' },
    { vista: 'localizar' },
    { vista: 'mas' },
    { vista: 'copias' },
    { vista: 'borradores' },
    { vista: 'papelera' },
    { vista: 'ajustes' },
    { vista: 'instalar' },
    { vista: 'nueva' },
    { vista: 'nueva', terminoId: 'a' },
    { vista: 'termino', slug: 'a' },
    { vista: 'termino', slug: 'b' },
    { vista: 'termino', slug: 'palabra-ficticia' },
    { vista: 'autor', id: 'a' },
    { vista: 'definicion', id: 'a' },
    { vista: 'editar', tabla: 'terminos', id: 'a' },
    { vista: 'editar', tabla: 'obras', id: 'a' },
  ]

  it('es un número, siempre el mismo para la misma pantalla y distinto para otra', () => {
    const huellas = pantallas.map(huella)
    expect(pantallas.map((p) => huella({ ...p }))).toEqual(huellas)
    expect(new Set(huellas).size).toBe(pantallas.length)
    for (const x of huellas) expect(Number.isInteger(x) && x >= 0 && x < 2 ** 32, String(x)).toBe(true)
  })

  it('no cambia con la etiqueta elegida: «‹ Glosario» y «Guardar» vuelven a la ficha se vea como se vea', () => {
    expect(huella({ vista: 'termino', slug: 'a', autor: 'uno' })).toBe(huella({ vista: 'termino', slug: 'a' }))
  })
})
