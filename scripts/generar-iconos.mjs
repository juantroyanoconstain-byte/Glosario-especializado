/**
 * Genera los iconos PNG de la app a partir del mismo dibujo que public/favicon.svg,
 * con el Chromium de Playwright (no hace falta instalar nada más).
 *
 * Uso: node scripts/generar-iconos.mjs
 * Crea: public/icons/icon-192.png, public/icons/icon-512.png, public/icons/icon-maskable-512.png
 *       y public/apple-touch-icon.png (180 × 180).
 */
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const raiz = fileURLToPath(new URL('../', import.meta.url))
// Los colores de la app (--acento y --sobre-acento, en src/ui/estilos/variables.css). Si cambian, también en el favicon.
const FONDO = '#1f4b84'
const TRAZO = '#ffffff'
const DIBUJO = `
  <g fill="none" stroke="${TRAZO}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
    <path d="M256 196c-40-28-96-36-152-28v216c56-8 112 0 152 28c40-28 96-36 152-28V168c-56-8-112 0-152 28z"/>
    <path d="M256 196v216"/>
    <path d="M256 70v84M222 100h68"/>
  </g>`

/** redondeado: esquinas redondeadas y fondo transparente fuera; escala: tamaño del dibujo (1 = como el favicon). */
function svg({ redondeado, escala }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <rect width="512" height="512" ${redondeado ? 'rx="96"' : ''} fill="${FONDO}"/>
    <g transform="translate(256 256) scale(${escala}) translate(-256 -256)">${DIBUJO}</g>
  </svg>`
}

const ICONOS = [
  // Iconos normales: como el favicon.
  { archivo: 'public/icons/icon-192.png', lado: 192, redondeado: true, escala: 1 },
  { archivo: 'public/icons/icon-512.png', lado: 512, redondeado: true, escala: 1 },
  // «Maskable» (Android recorta su forma): fondo a sangre y dibujo dentro de la zona segura (círculo del 80 %).
  { archivo: 'public/icons/icon-maskable-512.png', lado: 512, redondeado: false, escala: 0.8 },
  // iPhone y iPad: cuadrado opaco (el sistema redondea las esquinas).
  { archivo: 'public/apple-touch-icon.png', lado: 180, redondeado: false, escala: 0.85 },
]

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true })
const navegador = await chromium.launch()
try {
  for (const icono of ICONOS) {
    const pagina = await navegador.newPage({ viewport: { width: icono.lado, height: icono.lado }, deviceScaleFactor: 1 })
    await pagina.setContent(
      `<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent}svg{display:block}</style></head><body>${svg(icono)}</body></html>`,
    )
    await pagina.screenshot({ path: raiz + icono.archivo, omitBackground: icono.redondeado })
    await pagina.close()
    console.log(`Creado ${icono.archivo} (${icono.lado} × ${icono.lado})`)
  }
} finally {
  await navegador.close()
}
