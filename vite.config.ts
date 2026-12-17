import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { RUTA_BASE } from './ruta-base.ts'

const paquete = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** Política de seguridad (CSP) solo en producción: la app únicamente puede cargar cosas de su propio origen. */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

function politicaDeSeguridad(): Plugin {
  return {
    name: 'glosario-csp',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }]
    },
  }
}

export default defineConfig({
  base: RUTA_BASE,
  define: {
    // VERSION_APP solo se usa en las pruebas (para construir dos versiones distintas de la app).
    __VERSION_APP__: JSON.stringify(process.env.VERSION_APP ?? paquete.version),
  },
  build: {
    target: 'es2022',
  },
  plugins: [
    politicaDeSeguridad(),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      // El registro lo hace la app (src/pwa/registro.ts) para no recargar nunca con un formulario a medias.
      injectRegister: false,
      // Los iconos ya entran en la precarga por globPatterns: así no salen repetidos.
      includeManifestIcons: false,
      manifest: {
        name: 'Glosario espiritual',
        short_name: 'Glosario',
        description: 'Glosario personal de términos espirituales documentados, cada definición con su fuente exacta.',
        lang: 'es',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#faf7f2',
        theme_color: '#6b1d2a',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // La primera vez, el service worker toma el control sin recargar (así se ve «Lista para usar sin conexión»).
        // Las versiones nuevas NO se activan solas: esperan a «Actualizar».
        clientsClaim: true,
      },
    }),
  ],
})
