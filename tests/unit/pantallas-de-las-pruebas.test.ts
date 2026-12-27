/**
 * Las direcciones de las pantallas (#/…) solo las saben dos archivos de las pruebas de navegador: `ayudas.ts`, que
 * cambia a la vez que la app, y `direcciones-v1.spec.ts`, que guarda las de la 1.0.0 y no cambia nunca. Las demás van a
 * las pantallas con sus ayudas (irA, rutaDe, direccionDe): así, mudar una pantalla no obliga a tocar todas las pruebas.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const CARPETA = new URL('../e2e/', import.meta.url)
const LAS_SABEN = ['ayudas.ts', 'direcciones-v1.spec.ts']

it('ninguna otra prueba de navegador lleva escrita la dirección de una pantalla', () => {
  const archivos = readdirSync(CARPETA).filter((a) => a.endsWith('.ts'))
  expect(archivos).toEqual(expect.arrayContaining(LAS_SABEN))
  const escritas = archivos
    .filter((a) => !LAS_SABEN.includes(a))
    .flatMap((a) =>
      readFileSync(new URL(a, CARPETA), 'utf8')
        .split('\n')
        .flatMap((linea, i) => (linea.includes('#/') ? [`${a}:${i + 1}: ${linea.trim()}`] : [])),
    )
  expect(escritas, 'Ve a esa pantalla con irA, o compruébala con direccionDe (tests/e2e/ayudas.ts)').toEqual([])
})
