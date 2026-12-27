// @ts-check
/**
 * Los tres controles de «npm run controles», sin red: direcciones, bibliotecas o páginas leídas, y la app construida.
 *
 * Lee todo lo que podría hacerse público: los archivos que sigue git (los del disco y, si son distintos, los que ya
 * están preparados para el commit), los nuevos que .gitignore no excluye, y dist/. Lo lee siempre como texto, también
 * lo que parezca otra cosa: el JavaScript de dist/ lleva bytes nulos y un buscador corriente se lo saltaría.
 *
 * Si no puede mirar algo, eso también es un aviso: nunca da por bueno lo que no ha visto.
 */
import { execFileSync } from 'node:child_process'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { claseDe, problemasDelArchivo } from './archivos.mjs'
import { buscar, buscarDirecciones, vistas, WEB_EN_UN_NOMBRE } from './direcciones.mjs'
import { comoSeVe } from './markdown.mjs'

/** @typedef {'direcciones' | 'archivos' | 'build'} Control */
/** @typedef {{ control: Control, archivo: string, linea?: number, columna?: number, regla: string }} Aviso */
/** @typedef {{ ruta: string, bytes?: Buffer, problema?: string, nota?: string }} Archivo */

/** El único archivo del programa que puede llevar direcciones de la Conferencia Episcopal: abre cada libro en su web. */
const TABLA_DE_LIBROS = 'src/dominio/biblia/libros.ts'

const NOMBRE_DE_LA_WEB = { 'santa-sede': 'la Santa Sede', conferencia: 'la Conferencia Episcopal' }

/** Lo que nunca puede llevar la app publicada. @type {[RegExp, string][]} */
const PROHIBIDO_EN_LA_BUILD = [
  [/fuentes\.invalid/gi, 'lleva el servidor de las pruebas (fuentes.invalid) en vez del de verdad'],
  [/cargar\s+ejemplos/gi, 'lleva «Cargar ejemplos»: la app empieza vacía y sin ejemplos'],
  [/(?<![\p{L}\p{N}])ejemplo-(?!\s)/giu, 'lleva un identificador «ejemplo-…»: los ejemplos ya no van en la app'],
]

/**
 * @param {string} raiz la carpeta del proyecto
 * @returns {{ avisos: Aviso[], revisados: { proyecto: number, build: number } }}
 */
export function controlar(raiz) {
  /** @type {Aviso[]} */
  const avisos = []

  /** @type {Archivo[]} */
  let delProyecto = []
  try {
    delProyecto = archivosDelProyecto(raiz)
  } catch {
    avisos.push({ control: 'archivos', archivo: '.', regla: 'no se ha podido preguntar a git qué archivos hay' })
  }
  for (const archivo of delProyecto) avisos.push(...revisar(archivo, false))

  const deLaBuild = archivosDeLaBuild(path.join(raiz, 'dist'))
  for (const archivo of deLaBuild) avisos.push(...revisar(archivo, true))

  if (delProyecto.length === 0 && avisos.length === 0) {
    avisos.push({ control: 'archivos', archivo: '.', regla: 'git no da ningún archivo: no se ha revisado nada' })
  }
  if (!deLaBuild.some((a) => a.ruta === 'index.html') || !deLaBuild.some((a) => a.ruta.endsWith('.js'))) {
    avisos.push({ control: 'build', archivo: 'dist/', regla: 'no está la app construida: lanza antes «npm run build»' })
  }
  return { avisos, revisados: { proyecto: delProyecto.length, build: deLaBuild.length } }
}

// ---------------------------------------------------------------------------
// Qué se lee
// ---------------------------------------------------------------------------

/** Un archivo del disco, o por qué no se puede admitir; undefined, si no está. @param {string} sitio @returns {Omit<Archivo, 'ruta'> | undefined} */
function delDisco(sitio) {
  try {
    const que = lstatSync(sitio)
    if (que.isSymbolicLink()) return { problema: 'es un enlace a otro sitio del disco, no un archivo' }
    if (!que.isFile()) return { problema: 'no es un archivo' }
    return { bytes: readFileSync(sitio) }
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT'
      ? undefined
      : { problema: 'no se puede leer, así que no se ha revisado' }
  }
}

/** @param {string} raiz @returns {Archivo[]} */
function archivosDelProyecto(raiz) {
  const git = (/** @type {string[]} */ ...orden) =>
    execFileSync('git', orden, { cwd: raiz, maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'] })
  const lista = (/** @type {string[]} */ ...orden) => git(...orden, '-z').toString('utf8').split('\0').filter(Boolean)

  const distintos = new Set(lista('diff-files', '--name-only', '--relative'))
  const aLaFuerza = new Set(lista('ls-files', '--cached', '--ignored', '--exclude-standard'))
  /** @type {Archivo[]} */
  const archivos = []

  for (const entrada of lista('ls-files', '--stage')) {
    // «modo objeto etapa⇥ruta»; en la ruta puede haber de todo, también tabuladores.
    const [modo, objeto = ''] = entrada.split(' ')
    const ruta = entrada.slice(entrada.indexOf('\t') + 1)
    if (modo === '160000') {
      archivos.push({ ruta, problema: 'es otro repositorio metido dentro de este' })
      continue
    }
    if (aLaFuerza.has(ruta)) {
      archivos.push({ ruta, problema: 'está en git a la fuerza: .gitignore dice que no debe estar' })
    }
    const enDisco = modo === '120000' ? { problema: 'es un enlace a otro sitio del disco, no un archivo' } : delDisco(path.join(raiz, ruta))
    if (enDisco !== undefined) archivos.push({ ruta, ...enDisco })
    if (enDisco === undefined || distintos.has(ruta)) {
      archivos.push({ ruta, bytes: git('cat-file', 'blob', objeto), nota: 'en lo preparado para el commit' })
    }
  }
  for (const ruta of lista('ls-files', '--others', '--exclude-standard')) {
    if (ruta.endsWith('/')) archivos.push({ ruta, problema: 'es otro repositorio metido dentro de este' })
    else archivos.push({ ruta, ...(delDisco(path.join(raiz, ruta)) ?? { problema: 'ha desaparecido mientras se revisaba' }) })
  }
  return archivos
}

/** @param {string} dist @param {string} [dentro] @returns {Archivo[]} rutas desde dist/ */
function archivosDeLaBuild(dist, dentro = '') {
  /** @type {import('node:fs').Dirent[]} */
  let entradas
  try {
    if (!lstatSync(dist).isDirectory()) return []
    entradas = readdirSync(path.join(dist, dentro), { withFileTypes: true })
  } catch {
    return dentro === '' ? [] : [{ ruta: dentro, problema: 'no se puede leer, así que no se ha revisado' }]
  }
  return entradas.flatMap((entrada) => {
    const ruta = path.posix.join(dentro, entrada.name)
    if (entrada.isDirectory()) return archivosDeLaBuild(dist, ruta)
    return [{ ruta, ...(delDisco(path.join(dist, ruta)) ?? { problema: 'ha desaparecido mientras se revisaba' }) }]
  })
}

// ---------------------------------------------------------------------------
// Qué se mira en cada archivo
// ---------------------------------------------------------------------------

/** @param {Archivo} archivo @param {boolean} enBuild @returns {Aviso[]} */
function revisar({ ruta, bytes, problema, nota }, enBuild) {
  const archivo = (enBuild ? 'dist/' : '') + ruta
  const clase = claseDe(ruta, enBuild)
  // Una imagen o una letra no lleva texto dentro (problemasDelArchivo lo comprueba): basta con mirarla tal cual.
  const deTexto = clase !== 'imagen' && clase !== 'letra'
  const texto = bytes?.toString(deTexto ? 'utf8' : 'latin1') ?? ''
  /** @type {Aviso[]} */
  const avisos = []
  /** @param {Control} control @param {string} regla @param {number} [sitio] del texto */
  const avisar = (control, regla, sitio) => {
    const antes = sitio === undefined ? undefined : texto.slice(0, sitio).split('\n')
    const donde = antes && { linea: antes.length, columna: (antes.at(-1)?.length ?? 0) + 1 }
    avisos.push({ control, archivo, ...donde, regla: nota ? `${regla} (${nota})` : regla })
  }

  if (WEB_EN_UN_NOMBRE.test(ruta)) {
    avisar('direcciones', 'el nombre del archivo o de su carpeta lleva el de una de las dos webs')
  }
  if (problema !== undefined) avisar('archivos', problema)
  if (bytes === undefined) return avisos

  const formas = deTexto ? vistas(texto) : [{ texto, sitios: null }]
  for (const { regla, sitio } of problemasDelArchivo(ruta, bytes, formas, enBuild)) avisar('archivos', regla, sitio)

  /** @type {ReturnType<typeof comoSeVe> | undefined} */
  let lugarDe
  for (const direccion of buscarDirecciones(formas)) {
    const regla = reglaDeDireccion(direccion)
    if (regla !== undefined) avisar('direcciones', regla, direccion.desde)
  }
  if (enBuild) {
    for (const [patron, regla] of PROHIBIDO_EN_LA_BUILD) {
      for (const { desde } of buscar(formas, patron)) avisar('build', regla, desde)
    }
  }
  return avisos

  /** @param {import('./direcciones.mjs').Direccion} direccion @returns {string | undefined} */
  function reglaDeDireccion({ web, desde, hasta, conRuta, pulsable }) {
    const enMarkdown = !enBuild && ruta.endsWith('.md')
    // El nombre del servidor puede estar (la app comprueba con él la biblioteca), salvo donde GitHub lo haría enlace.
    if (!conRuta && !(enMarkdown && pulsable)) return undefined
    if (web === 'conferencia' && (enBuild || ruta === TABLA_DE_LIBROS)) return undefined
    const de = `dirección de la web de ${NOMBRE_DE_LA_WEB[web]}`
    if (conRuta && !(enMarkdown && ruta.startsWith('docs/'))) {
      if (enBuild) return `${de}: en la app publicada no puede haber ninguna`
      const sitios = web === 'conferencia' ? `docs/ y de ${TABLA_DE_LIBROS}` : 'docs/'
      const regla = `${de} fuera de ${sitios}: ni en el código, ni en las pruebas, ni en README.md o CLAUDE.md puede haber ninguna`
      return `${regla} (para comparar, basta el nombre del servidor, que es lo que da \`hostname\`: sin «https://» y sin barra detrás)`
    }
    lugarDe ??= comoSeVe(texto)
    const lugar = lugarDe(desde, hasta)
    if (lugar === 'codigo') return undefined
    return lugar === 'fuera'
      ? `${de} sin formato de código, y GitHub la haría pulsable: ponla entre comillas invertidas, en una sola línea`
      : `${de} que GitHub podría hacer pulsable: antes hay HTML, un «$», una comilla invertida suelta o un bloque sin cerrar`
  }
}
