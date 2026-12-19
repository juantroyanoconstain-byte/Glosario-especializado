/**
 * Servidor para probar «Hay una versión nueva — Actualizar» (criterio 8) con dos builds reales.
 *
 * Al arrancar construye la app dos veces (versiones A y B) en .pruebas/dos-versiones/ y sirve
 * la A. Una petición a /__version/b hace que pase a servir la B (y /__version/a, al revés),
 * como si se publicara una versión nueva. Solo escucha en 127.0.0.1 y solo lo usan las pruebas.
 *
 * Construye además una versión C con el interruptor de emergencia encendido (DESACTIVAR_SIN_CONEXION
 * en vite.config.ts), que se publica con /__version/c. Las A y B lo llevan apagado, valga lo que valga
 * en vite.config.ts (la variable de entorno manda). También sirve el service worker de otro sitio,
 * ficticio, del mismo origen.
 */
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'

const PUERTO = Number(process.env.PUERTO ?? 4174)
const BASE = process.env.RUTA_BASE ?? '/Glosario-especializado/'
const RAIZ = path.resolve('.pruebas/dos-versiones')
const VERSIONES = {
  a: { version: '0.0.0-prueba-a', desactivarSinConexion: '0' },
  b: { version: '0.0.0-prueba-b', desactivarSinConexion: '0' },
  c: { version: '0.0.0-prueba-c', desactivarSinConexion: '1' },
}

for (const [nombre, { version, desactivarSinConexion }] of Object.entries(VERSIONES)) {
  execFileSync('npx', ['vite', 'build', '--outDir', path.join(RAIZ, nombre), '--emptyOutDir', '--logLevel', 'warn'], {
    env: { ...process.env, VERSION_APP: version, RUTA_BASE: BASE, DESACTIVAR_SIN_CONEXION: desactivarSinConexion },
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
  const cambio = /^\/__version\/(a|b|c)$/.exec(url.pathname)
  if (cambio) {
    actual = cambio[1]
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(actual)
    return
  }
  // El service worker (vacío) de otro sitio, ficticio, del mismo origen, como otro proyecto publicado en la misma
  // cuenta de GitHub Pages: la prueba del interruptor de emergencia comprueba que la app no lo toca.
  if (url.pathname === '/otro-sitio-ficticio/sw.js') {
    res
      .writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' })
      .end('// Service worker de un sitio ficticio, solo para las pruebas.\n')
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
