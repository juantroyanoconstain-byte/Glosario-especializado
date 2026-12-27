// @ts-check
/**
 * La app de la versión 1.0.0, construida y servida en este ordenador, para los programas que fabrican los datos
 * congelados de esta carpeta (generar.mjs y generar-b.mjs).
 *
 * Lo que hacen se guarda como «lo que dejaba la 1.0.0» y no se rehace nunca. Por eso, antes de manejar la app se
 * comprueba que es esa y no otra: que el código es el suyo, que nadie más contesta en su dirección y que lo que se sirve
 * es lo que se acaba de construir. Si algo no cuadra, o no se puede saber, no se hace nada.
 */
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { connect } from 'node:net'
import path from 'node:path'

const RAIZ = path.resolve(import.meta.dirname, '../../..')
const PUERTO = Number(process.env.PUERTO_E2E ?? 4173)
const RUTA_BASE = process.env.RUTA_BASE ?? '/Glosario-especializado/'
export const URL_APP = `http://localhost:${PUERTO}${RUTA_BASE}`

const VERSION = '1.0.0'
/** El commit cuya app es, archivo por archivo, la 1.0.0 publicada (ver LEEME.md). */
const COMMIT = '3373961e3fc8701d4f8548b19e22533a40d2066c'
/** De lo que sale la app construida. (De package.json, solo la versión: las órdenes que lleva no entran en la app.) */
const CODIGO = ['src', 'index.html', 'public', 'vite.config.ts', 'ruta-base.ts', 'package-lock.json']

/**
 * La app que hay en `raiz` es la de ese commit. Se mira lo que hay en el disco, esté ya en un commit o no.
 * @param {string} raiz @param {string} [commit]
 */
export function comprobarCodigo(raiz, commit = COMMIT) {
  const git = (/** @type {string[]} */ ...orden) => execFileSync('git', orden, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  try {
    git('cat-file', '-e', `${commit}^{commit}`)
  } catch {
    throw new Error(`No se puede saber si esta app es la ${VERSION}: aquí git no tiene su commit, ${commit}.`)
  }
  const { version } = JSON.parse(readFileSync(path.join(raiz, 'package.json'), 'utf8'))
  if (version !== VERSION) throw new Error(`Esta app no es la ${VERSION}: package.json dice que es la ${version}.`)
  const distintos = [git('diff', '--name-only', '-z', commit, '--', ...CODIGO), git('ls-files', '--others', '-z', '--', ...CODIGO)]
    .flatMap((lista) => lista.split('\0'))
    .filter(Boolean)
  if (distintos.length > 0) {
    throw new Error(`Esta app no es la ${VERSION}: estos archivos no están como en su commit, ${commit}.\n  ${distintos.join('\n  ')}`)
  }
}

/**
 * Nadie contesta en ese puerto. Si no, el navegador manejaría la app de ese otro programa.
 * @param {number} puerto
 */
export async function comprobarPuertoLibre(puerto) {
  for (const host of ['127.0.0.1', '::1']) {
    const ocupado = await new Promise((resolver) => {
      const prueba = connect({ host, port: puerto })
      prueba.once('connect', () => resolver(true)).once('error', () => resolver(false))
      prueba.once('connect', () => prueba.destroy())
    })
    if (ocupado) throw new Error(`El puerto ${puerto} lo está usando otro programa. Ciérralo o elige otro puerto (PUERTO_E2E=4273).`)
  }
}

/**
 * Lo que se sirve en `url` es lo que hay construido en `build` (los nombres de los archivos del programa, que cambian con
 * lo que llevan dentro, están en esa página).
 * @param {string} url @param {string} build
 */
export async function comprobarLoServido(url, build) {
  const servida = await (await fetch(url)).text()
  if (servida !== readFileSync(path.join(build, 'index.html'), 'utf8')) {
    throw new Error(`Lo que se sirve en ${url} no es la app que se acaba de construir: es de otro programa.`)
  }
}

/** @param {import('node:child_process').ChildProcess} servidor @returns {Promise<void>} */
function esperarServidor(servidor) {
  const limite = Date.now() + 60_000
  return new Promise((resolver, rechazar) => {
    const probar = async () => {
      if (servidor.exitCode !== null) return rechazar(new Error(`El servidor se cerró (código ${servidor.exitCode}). ¿Está ocupado el puerto ${PUERTO}?`))
      try {
        const r = await fetch(URL_APP)
        if (r.ok) return resolver()
      } catch {
        // aún no responde
      }
      if (Date.now() > limite) return rechazar(new Error(`El servidor no respondió en ${URL_APP}`))
      setTimeout(probar, 300)
    }
    void probar()
  })
}

/**
 * Construye la app de esta copia de trabajo, si es la 1.0.0; la sirve y llama a `hacer` con un navegador y con lo que hay
 * que anotar en los archivos de cómo se hicieron. Al acabar, lo cierra todo.
 * @param {(navegador: import('@playwright/test').Browser, generado: object) => Promise<void>} hacer
 * @param {string} [raiz] @param {string} [commit] (las pruebas usan otros, de mentira)
 */
export async function conLaApp(hacer, raiz = RAIZ, commit = COMMIT) {
  comprobarCodigo(raiz, commit)
  await comprobarPuertoLibre(PUERTO)

  console.log(`Construyendo la app de la versión ${VERSION} (commit ${commit})…`)
  const build = path.join(raiz, '.pruebas/v1-generador')
  const vite = path.join(raiz, 'node_modules/vite/bin/vite.js')
  /** @type {NodeJS.ProcessEnv} */
  const entorno = { ...process.env, RUTA_BASE }
  delete entorno.VERSION_APP
  delete entorno.DESACTIVAR_SIN_CONEXION
  const aqui = { cwd: raiz, env: entorno }
  execFileSync(process.execPath, [vite, 'build', '--outDir', build, '--emptyOutDir', '--logLevel', 'warn'], { ...aqui, stdio: 'inherit' })
  const servidor = spawn(process.execPath, [vite, 'preview', '--outDir', build, '--port', String(PUERTO), '--strictPort'], { ...aqui, stdio: 'ignore' })
  /** @type {import('@playwright/test').Browser | undefined} */
  let navegador
  try {
    await esperarServidor(servidor)
    await comprobarLoServido(URL_APP, build)
    // (Aquí y no arriba: las pruebas de las comprobaciones no necesitan Playwright.)
    const { chromium } = await import('@playwright/test')
    navegador = await chromium.launch()
    await hacer(navegador, { commit, versionApp: VERSION, navegador: `Chromium ${navegador.version()} (Playwright)`, zonaHoraria: 'UTC' })
  } finally {
    await navegador?.close().catch(() => undefined)
    servidor.kill()
  }
}
