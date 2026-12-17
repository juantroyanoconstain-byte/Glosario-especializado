/**
 * Servidor para probar «Hay una versión nueva — Actualizar» (criterio 8) con dos builds reales.
 *
 * Al arrancar construye la app dos veces (versiones A y B) en .pruebas/dos-versiones/ y sirve
 * la A. Una petición a /__version/b hace que pase a servir la B (y /__version/a, al revés),
 * como si se publicara una versión nueva. Solo escucha en 127.0.0.1 y solo lo usan las pruebas.
 */
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'

const PUERTO = Number(process.env.PUERTO ?? 4174)
const BASE = process.env.RUTA_BASE ?? '/Glosario-especializado/'
const RAIZ = path.resolve('.pruebas/dos-versiones')
const VERSIONES = { a: '0.0.0-prueba-a', b: '0.0.0-prueba-b' }

for (const [nombre, version] of Object.entries(VERSIONES)) {
  execFileSync('npx', ['vite', 'build', '--outDir', path.join(RAIZ, nombre), '--emptyOutDir', '--logLevel', 'warn'], {
    env: { ...process.env, VERSION_APP: version, RUTA_BASE: BASE },
    stdio: 'inherit',
  })
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

let actual = 'a'

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const cambio = /^\/__version\/(a|b)$/.exec(url.pathname)
  if (cambio) {
    actual = cambio[1]
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(actual)
    return
  }
  if (!url.pathname.startsWith(BASE)) {
    res.writeHead(404).end()
    return
  }
  let relativa
  try {
    relativa = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html'
  } catch {
    res.writeHead(400).end()
    return
  }
  const carpeta = path.join(RAIZ, actual)
  const archivo = path.resolve(carpeta, relativa)
  if (!archivo.startsWith(carpeta + path.sep)) {
    res.writeHead(404).end()
    return
  }
  try {
    const contenido = await readFile(archivo)
    res
      .writeHead(200, {
        'Content-Type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream',
        // Sin caché del navegador: así se nota enseguida el cambio de versión.
        'Cache-Control': 'no-cache',
      })
      .end(contenido)
  } catch {
    res.writeHead(404).end()
  }
}).listen(PUERTO, '127.0.0.1', () => {
  console.log(`Servidor de dos versiones en http://127.0.0.1:${PUERTO}${BASE}`)
})
