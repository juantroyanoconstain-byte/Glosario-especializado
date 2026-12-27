/**
 * Cómo se ve la app en este aparato (src/ui/apariencia.ts): lo que se guarda, lo que no, y qué pasa si lo guardado no vale.
 * Que se vea de verdad se mira en tests/e2e/apariencia.spec.ts.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RESTOS_FASE0 } from '../../src/datos/limpieza-fase0'
import { CLAVE_LETRA, CLAVE_TEMA, leerApariencia } from '../../src/ui/apariencia'
import { guardarEleccion, leerEleccion } from '../../src/ui/en-este-aparato'

const leer = (ruta: string) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8')

const con = (datos: Record<string, string>) => ({ getItem: (clave: string) => datos[clave] ?? null })
const falla = () => {
  throw new Error('No se puede usar (prueba).')
}

const DE_SIEMPRE = { tema: 'automatico', letra: 'normal' }

describe('lo que se eligió en este aparato', () => {
  it('se lee tal cual', () => {
    expect(leerApariencia(con({ [CLAVE_TEMA]: 'oscuro', [CLAVE_LETRA]: 'muy-grande' }))).toEqual({ tema: 'oscuro', letra: 'muy-grande' })
    expect(leerApariencia(con({ [CLAVE_TEMA]: 'claro' }))).toEqual({ tema: 'claro', letra: 'normal' })
    expect(leerApariencia(con({ [CLAVE_LETRA]: 'grande' }))).toEqual({ tema: 'automatico', letra: 'grande' })
  })

  it('si no hay nada, no vale o no se puede leer, automático y normal; una cosa rara no estropea la otra', () => {
    expect(leerApariencia(con({}))).toEqual(DE_SIEMPRE)
    expect(leerApariencia(null)).toEqual(DE_SIEMPRE)
    expect(leerApariencia({ getItem: falla })).toEqual(DE_SIEMPRE)
    for (const raro of ['', 'Oscuro', 'negro', '{"tema":"oscuro"}', 'constructor', '0', ' oscuro']) {
      expect(leerApariencia(con({ [CLAVE_TEMA]: raro, [CLAVE_LETRA]: raro })), raro).toEqual(DE_SIEMPRE)
      expect(leerApariencia(con({ [CLAVE_TEMA]: raro, [CLAVE_LETRA]: 'grande' })), raro).toEqual({ tema: 'automatico', letra: 'grande' })
    }
  })

  it('se guarda y se olvida sin tocar nada más; si el navegador no deja, se dice', () => {
    const datos = new Map([['otra-cosa', 'sigue aquí']])
    const almacen = { setItem: (c: string, v: string) => void datos.set(c, v), removeItem: (c: string) => void datos.delete(c) }
    expect(guardarEleccion(CLAVE_TEMA, 'oscuro', almacen)).toBe(true)
    expect([...datos]).toEqual([
      ['otra-cosa', 'sigue aquí'],
      [CLAVE_TEMA, 'oscuro'],
    ])
    expect(guardarEleccion(CLAVE_TEMA, null, almacen)).toBe(true)
    expect([...datos]).toEqual([['otra-cosa', 'sigue aquí']])
    expect(guardarEleccion(CLAVE_TEMA, 'oscuro', { setItem: falla, removeItem: falla })).toBe(false)
    expect(guardarEleccion(CLAVE_TEMA, null, { setItem: falla, removeItem: falla })).toBe(false)
    expect(guardarEleccion(CLAVE_TEMA, 'oscuro', null)).toBe(false)
    expect(leerEleccion(CLAVE_TEMA, { getItem: falla })).toBeNull()
  })

  it('con nombres propios: ni los que se limpian de la página de prueba ni los de los formularios a medias', () => {
    const claves = [CLAVE_TEMA, CLAVE_LETRA]
    expect(new Set(claves).size).toBe(claves.length)
    for (const c of claves) {
      expect(c).toMatch(/^glosario-espiritual:[a-z]+$/)
      expect(RESTOS_FASE0.clavesLocales as readonly string[]).not.toContain(c)
    }
  })
})

describe('los colores que se dicen fuera de los estilos', () => {
  /** El color del fondo en claro y en oscuro, tal como está en los estilos. */
  const [claro, ...oscuros] = [...leer('src/ui/estilos/variables.css').matchAll(/--fondo:\s*(#[0-9a-f]{6})/g)].map((m) => m[1])

  it('la barra del navegador lleva el color del fondo, en claro y en oscuro', () => {
    expect(oscuros).toHaveLength(2)
    const barras = [...leer('index.html').matchAll(/<meta name="theme-color" content="([^"]+)" media="\(prefers-color-scheme: (\w+)\)" \/>/g)]
    expect(barras.map(([, color, esquema]) => [esquema, color])).toEqual([
      ['light', claro],
      ['dark', oscuros[0]],
    ])
  })
})
