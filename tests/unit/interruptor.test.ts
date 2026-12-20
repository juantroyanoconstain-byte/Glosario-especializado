/**
 * El interruptor de emergencia (DESACTIVAR_SIN_CONEXION en vite.config.ts) tiene que poder publicarse. La publicación
 * espera a que pasen las pruebas (npm run verificar): con él encendido, las pruebas de navegador deben seguir probando
 * la app normal (con él apagado) y, aparte, la de emergencia (la versión C de tests/e2e/actualizacion.spec.ts).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import configuracionPruebas from '../../playwright.config.ts'
import { interruptorEncendido } from '../../vite.config.ts'

describe('interruptor de emergencia: con él encendido, las pruebas siguen pasando y se puede publicar', () => {
  it('la variable de entorno DESACTIVAR_SIN_CONEXION (1 o 0), si está puesta, manda sobre la constante de vite.config.ts', () => {
    expect(interruptorEncendido(false, undefined)).toBe(false)
    expect(interruptorEncendido(true, undefined)).toBe(true)
    expect(interruptorEncendido(true, '')).toBe(true)
    expect(interruptorEncendido(false, '1')).toBe(true)
    expect(interruptorEncendido(true, '0')).toBe(false)
  })

  it('las pruebas de navegador construyen su propia app normal (no sirven dist/, que con él encendido es la de emergencia)', () => {
    const [normal] = [configuracionPruebas.webServer].flat()
    expect(normal?.env?.DESACTIVAR_SIN_CONEXION).toBe('0')
    expect(normal?.command).toMatch(/^npx vite build --outDir (\S+) .*&& npx vite preview --outDir \1 /)
  })

  it('el servidor de dos versiones construye la A y la B con él apagado, y la C encendido', () => {
    const servidor = readFileSync(new URL('../e2e/servidor-dos-versiones.mjs', import.meta.url), 'utf8')
    const valores = Object.fromEntries(
      [...servidor.matchAll(/^\s*([abc]): \{[^}\n]*desactivarSinConexion: '([01])'/gm)].map((m) => [m[1], m[2]]),
    )
    expect(valores).toEqual({ a: '0', b: '0', c: '1' })
    expect(servidor).toContain('DESACTIVAR_SIN_CONEXION: desactivarSinConexion')
  })
})
