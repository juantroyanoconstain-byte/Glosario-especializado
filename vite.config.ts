import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { RUTA_BASE } from './ruta-base.ts'
import { NOMBRE_APP } from './src/configuracion.ts'

const paquete = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/**
 * Interruptor de emergencia: desactiva el uso sin conexión. Solo para un problema grave que no se arregle
 * publicando una versión corregida (p. ej., la app se queda atascada en una versión vieja).
 * Con true, la versión que se publique quita del navegador el «service worker» de esta app y borra las copias
 * de la app guardadas para usarla sin conexión (OJO: el sw.js de emergencia de vite-plugin-pwa borra TODAS las
 * cachés del origen, también las de otros sitios de la misma cuenta de GitHub Pages); desde entonces la app
 * necesita internet y lo dice: «Uso sin conexión desactivado temporalmente: por ahora necesita internet».
 * No toca los datos (IndexedDB, también las instantáneas) ni lo escrito a medias en los formularios (localStorage).
 * Para volver a la normalidad: false y publicar otra versión. Cómo y cuándo usarlo: docs/mantenimiento.md.
 * Con true, las pruebas automáticas (de las que depende la publicación) siguen pasando: ver interruptorEncendido.
 */
const DESACTIVAR_SIN_CONEXION: boolean = false

/**
 * Si el interruptor va encendido en una build. La variable de entorno DESACTIVAR_SIN_CONEXION, si vale 1 o 0, manda
 * sobre la constante: las pruebas construyen así la app normal (0) y la de emergencia (1) valga lo que valga arriba
 * (ver playwright.config.ts y tests/e2e/servidor-dos-versiones.mjs).
 */
export function interruptorEncendido(constante: boolean, variable: string | undefined): boolean {
  if (variable === '1') return true
  if (variable === '0') return false
  return constante
}
const sinConexionDesactivada = interruptorEncendido(DESACTIVAR_SIN_CONEXION, process.env.DESACTIVAR_SIN_CONEXION)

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
    // La app sabe así si esta versión se publicó con el interruptor de emergencia encendido (src/pwa/registro.ts).
    __SIN_CONEXION_DESACTIVADA__: JSON.stringify(sinConexionDesactivada),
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
      // Interruptor de emergencia (ver DESACTIVAR_SIN_CONEXION arriba): sw.js pasa a ser uno que se quita solo.
      selfDestroying: sinConexionDesactivada,
      // Los iconos ya entran en la precarga por globPatterns: así no salen repetidos.
      includeManifestIcons: false,
      manifest: {
        // Se puede cambiar el nombre, pero no la dirección de inicio ni el alcance: sin «id», es lo que le dice al navegador
        // que esta es la misma app que el dueño ya tiene instalada.
        name: NOMBRE_APP,
        short_name: 'Glosario',
        description: 'Glosario personal de palabras de la Biblia, cada definición con su fuente exacta.',
        lang: 'es',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        // El fondo de la app en claro (--fondo, en variables.css): el manifiesto no admite otro para el oscuro.
        background_color: '#f3f2ee',
        theme_color: '#f3f2ee',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff2,txt}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // La primera vez, el service worker toma el control sin recargar (así se ve «Lista para usar sin conexión»).
        // Las versiones nuevas NO se activan solas: esperan a «Actualizar».
        clientsClaim: true,
      },
    }),
  ],
})
