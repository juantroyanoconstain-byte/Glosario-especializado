/**
 * Ruta base de la app: el ÚNICO sitio donde se define.
 * - GitHub Pages (sitio de proyecto): '/Glosario-especializado/'
 * - Dominio propio o Cloudflare: '/'
 * Vite, el manifest, el service worker y las pruebas la toman de aquí.
 * Se puede cambiar sin tocar código con la variable de entorno RUTA_BASE.
 */
const porDefecto = '/Glosario-especializado/'

function normalizar(ruta: string): string {
  let r = ruta.trim()
  if (!r.startsWith('/')) r = '/' + r
  if (!r.endsWith('/')) r = r + '/'
  return r
}

export const RUTA_BASE: string = normalizar(process.env.RUTA_BASE ?? porDefecto)
