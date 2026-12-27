import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { comprobarCodigo, comprobarLoServido, comprobarPuertoLibre } from '../datos/v1/app-1.0.0.mjs'
import { carpeta, escribir, git, type Archivos } from './ayudas-git'

/**
 * El programa que fabricó los datos congelados de la 1.0.0 (tests/datos/v1/) solo vale si maneja esa app y no otra: lo que
 * escribe se toma como «lo que dejaba la 1.0.0» y no se rehace nunca. Aquí se prueba que, si no puede estar seguro, se
 * niega. (Fabricarlos de verdad necesita el código de la 1.0.0: cómo se hizo está en LEEME.md, en esa carpeta.)
 */

const CODIGO: Archivos = {
  'package.json': '{ "version": "1.0.0", "scripts": {} }\n',
  'package-lock.json': '{}\n',
  'index.html': '<p>la app</p>\n',
  'vite.config.ts': 'export {}\n',
  'ruta-base.ts': 'export {}\n',
  'public/icono.svg': '<svg/>\n',
  'src/main.ts': 'export const app = 1\n',
  'tests/prueba.ts': 'export {}\n',
  '.gitignore': '*.log\nnode_modules/\n.pruebas/\n',
}

let copias = 0
/** Una copia de trabajo de mentira, con su «1.0.0» en un commit. */
function copiaDeTrabajo(): { raiz: string; commit: string } {
  const raiz = path.join(carpeta, `copia-${++copias}`)
  escribir(raiz, CODIGO)
  git(raiz, 'init', '--quiet')
  return { raiz, commit: guardar(raiz) }
}

/** Guarda en un commit todo lo que haya en la carpeta. */
function guardar(raiz: string, archivos: Archivos = {}): string {
  escribir(raiz, archivos)
  git(raiz, 'add', '--all')
  git(raiz, 'commit', '--quiet', '-m', 'x')
  return git(raiz, 'rev-parse', 'HEAD').trim()
}

const alAcabar: (() => void)[] = []
afterEach(() => {
  for (const hacer of alAcabar.splice(0)) hacer()
  vi.unstubAllEnvs()
})

/** Un servidor que contesta siempre lo mismo. Da su puerto. */
async function servir(texto: string, direccion = 'localhost'): Promise<number> {
  const servidor = createServer((_, respuesta) => respuesta.end(texto))
  await new Promise<void>((listo) => servidor.listen(0, direccion, listo))
  alAcabar.push(() => servidor.close())
  return (servidor.address() as AddressInfo).port
}

describe('El generador de los datos de la 1.0.0 · el código es el de la 1.0.0', () => {
  it('vale el de su commit, aunque después cambien las pruebas, los documentos o las órdenes de package.json', () => {
    const { raiz, commit } = copiaDeTrabajo()
    expect(() => comprobarCodigo(raiz, commit)).not.toThrow()
    const deOtraCosa = { 'tests/prueba.ts': 'export const otra = 1\n', 'docs/nota.md': 'hola\n' }
    guardar(raiz, { ...deOtraCosa, 'package.json': '{ "version": "1.0.0", "scripts": { "nueva": "x" } }\n' })
    escribir(raiz, { 'tests/sin-guardar.ts': 'export {}\n' })
    expect(() => comprobarCodigo(raiz, commit)).not.toThrow()
  })

  it.each([
    ['un archivo de la app cambiado', { 'src/main.ts': 'export const app = 2\n' }],
    ['un archivo de más en la app', { 'src/nuevo.ts': 'export {}\n' }],
    ['la página', { 'index.html': '<p>otra app</p>\n' }],
    ['la forma de construirla', { 'vite.config.ts': 'export const x = 1\n' }],
    ['la ruta base', { 'ruta-base.ts': 'export const x = 1\n' }],
    ['las dependencias', { 'package-lock.json': '{ "otras": 1 }\n' }],
    ['un archivo público', { 'public/icono.svg': '<svg></svg>\n' }],
    ['un archivo público que git no mira', { 'public/suelto.log': 'x\n' }],
  ] satisfies [string, Archivos][])('no vale con otro código: %s', (_, cambio) => {
    const archivo = Object.keys(cambio)[0]!
    const sinGuardar = copiaDeTrabajo()
    escribir(sinGuardar.raiz, cambio)
    expect(() => comprobarCodigo(sinGuardar.raiz, sinGuardar.commit)).toThrow(`no están como en su commit, ${sinGuardar.commit}.\n  ${archivo}`)

    // Y tampoco si ese cambio ya está en un commit posterior (por ejemplo, en la rama de una versión nueva).
    const guardado = copiaDeTrabajo()
    escribir(guardado.raiz, cambio)
    git(guardado.raiz, 'add', '--force', archivo)
    git(guardado.raiz, 'commit', '--quiet', '-m', 'x')
    expect(() => comprobarCodigo(guardado.raiz, guardado.commit)).toThrow(archivo)
  })

  it('no vale si falta un archivo de la app', () => {
    const { raiz, commit } = copiaDeTrabajo()
    rmSync(path.join(raiz, 'src/main.ts'))
    expect(() => comprobarCodigo(raiz, commit)).toThrow('src/main.ts')
  })

  it('no vale si package.json dice otra versión', () => {
    const { raiz, commit } = copiaDeTrabajo()
    escribir(raiz, { 'package.json': '{ "version": "2.0.0" }\n' })
    expect(() => comprobarCodigo(raiz, commit)).toThrow('package.json dice que es la 2.0.0')
  })

  it('no vale si no se puede saber: git no tiene ese commit', () => {
    const { raiz } = copiaDeTrabajo()
    expect(() => comprobarCodigo(raiz, '0123456789abcdef0123456789abcdef01234567')).toThrow('No se puede saber si esta app es la 1.0.0')
  })
})

describe('El generador de los datos de la 1.0.0 · la app que maneja es la que ha construido', () => {
  // (127.0.0.1 y, en las máquinas que tienen IPv6, también ::1: el navegador podría entrar por cualquiera de las dos.)
  const deEsteOrdenador = Object.values(networkInterfaces()).flatMap((red) => red ?? []).filter((d) => d.internal).map((d) => d.address)

  it('no vale un puerto en el que ya contesta alguien, en ninguna de las direcciones de este ordenador', async () => {
    expect(deEsteOrdenador).toContain('127.0.0.1')
    for (const direccion of deEsteOrdenador) {
      await expect(comprobarPuertoLibre(await servir('otra app', direccion)), direccion).rejects.toThrow('lo está usando otro programa')
    }
    const libre = await servir('ya cerrado')
    alAcabar.pop()!()
    await expect(comprobarPuertoLibre(libre)).resolves.toBeUndefined()
  })

  it('no vale que se sirva otra página', async () => {
    const { raiz } = copiaDeTrabajo()
    await expect(comprobarLoServido(`http://localhost:${await servir('<p>la app</p>\n')}/`, raiz)).resolves.toBeUndefined()
    await expect(comprobarLoServido(`http://localhost:${await servir('<p>la app de otro</p>\n')}/`, raiz)).rejects.toThrow('es de otro programa')
  })

  /** Un «vite» de mentira, que construye una app y sirve otra. */
  const VITE = `
    const orden = process.argv[2], valor = (nombre) => process.argv[process.argv.indexOf(nombre) + 1]
    if (orden === 'build') {
      require('node:fs').mkdirSync(valor('--outDir'), { recursive: true })
      require('node:fs').writeFileSync(valor('--outDir') + '/index.html', 'la app')
    } else require('node:http').createServer((_, r) => r.end('otra app')).listen(Number(valor('--port')), 'localhost')
  `

  it('hace esas tres comprobaciones, por ese orden, antes de manejar nada', async () => {
    const { raiz, commit } = copiaDeTrabajo()
    escribir(raiz, { 'node_modules/vite/bin/vite.js': VITE })
    const puerto = await servir('otra app')
    vi.stubEnv('PUERTO_E2E', String(puerto))
    vi.resetModules()
    const { conLaApp } = await import('../datos/v1/app-1.0.0.mjs')
    const hacer = vi.fn()

    escribir(raiz, { 'src/main.ts': 'export const app = 2\n' })
    await expect(conLaApp(hacer, raiz, commit)).rejects.toThrow('Esta app no es la 1.0.0')
    git(raiz, 'checkout', '--quiet', '--', 'src/main.ts')
    await expect(conLaApp(hacer, raiz, commit)).rejects.toThrow('lo está usando otro programa')
    expect(existsSync(path.join(raiz, '.pruebas'))).toBe(false)
    alAcabar.pop()!()
    await expect(conLaApp(hacer, raiz, commit)).rejects.toThrow('no es la app que se acaba de construir')
    expect(hacer).not.toHaveBeenCalled()
  })
})

describe('Los programas que fabricaron los datos de la 1.0.0, lanzados aquí', () => {
  const RAIZ = path.resolve(import.meta.dirname, '../..')
  const lanzar = (programa: string, ...salida: string[]) =>
    spawnSync(process.execPath, [`tests/datos/v1/${programa}`, ...salida], { cwd: RAIZ, encoding: 'utf8', timeout: 60_000 })

  it.each(['generar.mjs', 'generar-b.mjs'])('%s no escribe nada con el código de ahora, ni encima de lo congelado, ni sin decirle dónde', (programa) => {
    const salida = path.join(carpeta, `salida-de-${programa}`)
    const conEsteCodigo = lanzar(programa, salida)
    // (Lo segundo, en una copia de git que no tenga el historial entero, como la de GitHub Actions.)
    expect(conEsteCodigo.stderr).toMatch(/No se generó nada: Error: (Esta app no es la 1\.0\.0|No se puede saber si esta app es la 1\.0\.0)/)
    expect(conEsteCodigo.status).toBe(1)
    expect(existsSync(salida)).toBe(false)

    const encima = lanzar(programa, 'tests/datos/v1')
    expect(encima.stderr).toContain('ya hay datos congelados')
    expect(encima.status).toBe(1)

    const sinDecirDonde = lanzar(programa)
    expect(sinDecirDonde.stderr).toContain('Falta la carpeta de salida')
    expect(sinDecirDonde.status).toBe(1)
  })
})
