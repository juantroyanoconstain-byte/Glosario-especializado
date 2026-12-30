/**
 * Lo que se elige en Ajustes para este aparato: qué se guarda, qué no, y qué pasa si el navegador no deja o lo guardado no
 * vale (src/ui/en-este-aparato.ts, apariencia.ts y atajos.ts). Que se note de verdad se mira en tests/e2e/apariencia.spec.ts
 * y en tests/e2e/atajo.spec.ts.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RESTOS_FASE0 } from '../../src/datos/limpieza-fase0'
import { letra, tema } from '../../src/ui/apariencia'
import { atajoBuscar } from '../../src/ui/atajos'
import { eleccion } from '../../src/ui/en-este-aparato'

const leer = (ruta: string) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8')

const falla = () => {
  throw new Error('No se puede usar (prueba).')
}

function almacenEnMemoria(dentro: Record<string, string> = {}) {
  const datos = new Map(Object.entries(dentro))
  return {
    datos,
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    removeItem: (clave: string) => void datos.delete(clave),
  }
}

describe('lo que se elige para este aparato', () => {
  const CLAVE = 'prueba-de-color'
  const color = (almacen: ReturnType<typeof almacenEnMemoria> | null) => eleccion(CLAVE, ['el de siempre', 'claro', 'oscuro'], () => almacen)

  it('se guarda y se lee tal cual, sin tocar nada más; elegir lo de siempre no deja nada', () => {
    const almacen = almacenEnMemoria({ 'otra-cosa': 'sigue aquí' })
    expect(color(almacen).valor()).toBe('el de siempre')
    expect(color(almacen).elegir('oscuro')).toBe(true)
    expect([...almacen.datos]).toEqual([
      ['otra-cosa', 'sigue aquí'],
      [CLAVE, 'oscuro'],
    ])
    expect(color(almacen).valor()).toBe('oscuro')
    expect(color(almacen).elegir('el de siempre')).toBe(true)
    expect([...almacen.datos]).toEqual([['otra-cosa', 'sigue aquí']])
    expect(color(almacen).valor()).toBe('el de siempre')
  })

  it('si se cambia en otra pestaña, vale lo último', () => {
    const almacen = almacenEnMemoria()
    const aqui = color(almacen)
    expect(aqui.elegir('claro')).toBe(true)
    almacen.setItem(CLAVE, 'oscuro')
    expect(aqui.valor()).toBe('oscuro')
    almacen.removeItem(CLAVE)
    expect(aqui.valor()).toBe('el de siempre')
  })

  it('si lo guardado no vale, como si no se hubiera elegido nada', () => {
    for (const raro of ['', 'Oscuro', 'negro', '"oscuro"', 'constructor', '0', ' oscuro']) {
      expect(color(almacenEnMemoria({ [CLAVE]: raro })).valor(), raro).toBe('el de siempre')
    }
  })

  it('si el navegador no deja, no falla: lo elegido vale mientras la app siga abierta, y se dice que no se guardó', () => {
    const roto = { ...almacenEnMemoria(), getItem: falla, setItem: falla, removeItem: falla }
    const sinSitio = { ...almacenEnMemoria({ [CLAVE]: 'claro' }), setItem: falla }
    const denegado = eleccion(CLAVE, ['el de siempre', 'claro', 'oscuro'], falla)
    for (const [c, antes] of [[color(null), 'el de siempre'], [color(roto), 'el de siempre'], [denegado, 'el de siempre'], [color(sinSitio), 'claro']] as const) {
      expect(c.valor()).toBe(antes)
      expect(c.elegir('oscuro')).toBe(false)
      expect(c.valor()).toBe('oscuro')
    }
    // En cuanto se puede guardar, manda lo guardado.
    const otraVez = color(sinSitio)
    expect(otraVez.elegir('oscuro')).toBe(false)
    expect(otraVez.elegir('el de siempre')).toBe(true)
    expect(otraVez.valor()).toBe('el de siempre')
  })

  it('cada cosa con su nombre: ni los que se limpian de la página de prueba ni los de los formularios a medias', () => {
    const claves = [tema, letra, atajoBuscar].map((e) => e.clave)
    // Escritos a mano: si cambiaran, al dueño se le olvidaría lo que eligió.
    expect(claves).toEqual(['glosario-espiritual:tema', 'glosario-espiritual:letra', 'glosario-espiritual:atajo-buscar'])
    for (const c of claves) expect(RESTOS_FASE0.clavesLocales as readonly string[]).not.toContain(c)
    expect([tema, letra, atajoBuscar].map((e) => e.valor())).toEqual(['automatico', 'normal', 'encendido'])
  })
})

describe('los colores que se dicen fuera de los estilos', () => {
  const variables = leer('src/ui/estilos/variables.css')
  /** El color del fondo en claro y en oscuro, tal como está en los estilos. */
  const [claro, ...oscuros] = [...variables.matchAll(/--fondo:\s*(#[0-9a-f]{6})/g)].map((m) => m[1])

  it('la barra del navegador lleva el color del fondo, en claro y en oscuro', () => {
    expect(oscuros).toHaveLength(2)
    const barras = [...leer('index.html').matchAll(/<meta name="theme-color" content="([^"]+)" media="\(prefers-color-scheme: (\w+)\)" \/>/g)]
    expect(barras.map(([, color, esquema]) => [esquema, color])).toEqual([
      ['light', claro],
      ['dark', oscuros[0]],
    ])
  })

  it('el dibujo del icono es el mismo en el favicon y en el programa que hace los demás, con el color de la app', () => {
    const acento = /--acento:\s*(#[0-9a-f]{6})/.exec(variables)?.[1]
    const [favicon, programa] = [leer('public/favicon.svg'), leer('scripts/generar-iconos.mjs')]
    expect(favicon).toContain(`rx="96" fill="${acento}"`)
    expect(programa).toContain(`const FONDO = '${acento}'`)
    const trazos = (texto: string) => [...texto.matchAll(/ d="([^"]+)"/g)].map((m) => m[1])
    expect(trazos(favicon)).toHaveLength(3)
    expect(trazos(programa)).toEqual(trazos(favicon))
    expect(/stroke="(#[0-9a-f]{6})"/.exec(favicon)?.[1]).toBe(/const TRAZO = '([^']+)'/.exec(programa)?.[1])
  })
})
