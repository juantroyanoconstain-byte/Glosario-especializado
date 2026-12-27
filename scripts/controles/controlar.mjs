// @ts-check
/**
 * Los tres controles de «npm run controles», sin red: direcciones, bibliotecas o páginas leídas, y la app construida.
 *
 * Lee todo lo que podría hacerse público: los archivos que sigue git (los del disco y, si son distintos, los que ya
 * están preparados para el commit), los nuevos que .gitignore no excluye, y dist/. Lo lee siempre como texto, también
 * lo que parezca otra cosa: el JavaScript de dist/ lleva bytes nulos y un buscador corriente se lo saltaría.
 *
 * Si no puede mirar algo, eso también es un aviso: nunca da por bueno lo que no ha visto.
 *
 * Lo que entra en un commit y se quita en otro ya no está ahí, pero al subirlo queda a la vista de todos en el historial,
 * y de él no se borra sin reescribirlo. Eso lo mira aparte `controlarCommits`, antes de subir.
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

/**
 * Lo mismo, con los commits que aún no se han subido: todo lo que cada uno añade o cambia, aunque otro lo quite después,
 * y sus mensajes. Las reglas son las de hoy.
 * @param {string} raiz la carpeta del proyecto
 * @param {string} tramo cómo se le dice a git qué commits son: «origin/main..HEAD»
 * @returns {{ avisos: Aviso[], revisados: { commits: number, archivos: number } }}
 */
export function controlarCommits(raiz, tramo) {
  const git = gitEn(raiz)
  /** @type {string[]} */
  let commits = []
  try {
    commits = git('rev-list', '--reverse', '--end-of-options', tramo, '--').toString('utf8').split('\n').filter(Boolean)
  } catch {
    // Sin commits: lo dice el aviso de abajo.
  }
  if (commits.length === 0) {
    const regla = 'git no da ningún commit en ese tramo: no se ha revisado nada'
    return { avisos: [{ control: 'archivos', archivo: tramo, regla }], revisados: { commits: 0, archivos: 0 } }
  }

  /** @type {Aviso[]} */
  const avisos = []
  /** Una unión, o un cambio que se deshace, puede volver a traer lo mismo: se mira una sola vez. @type {Set<string>} */
  const vistos = new Set()
  for (const commit of commits) {
    const nota = `en el commit ${commit.slice(0, 7)}`
    for (const { ruta, modo, objeto } of archivosDelCommit(git, commit)) {
      if (vistos.has(`${objeto} ${ruta}`)) continue
      vistos.add(`${objeto} ${ruta}`)
      const problema = NO_SON_ARCHIVOS[modo]
      avisos.push(...revisar(problema ? { ruta, problema, nota } : { ruta, bytes: git('cat-file', 'blob', objeto), nota }, false))
    }
    const mensaje = git('show', '--no-patch', '--format=%B', commit).toString('utf8')
    for (const { web, desde, conRuta, pulsable } of buscarDirecciones(vistas(mensaje))) {
      // GitHub hace pulsable también el nombre del servidor, si lleva «https://» o «www.» delante.
      if (!conRuta && !pulsable) continue
      const regla = `dirección de la web de ${NOMBRE_DE_LA_WEB[web]} en el mensaje de un commit: ahí no puede haber ninguna`
      avisos.push({ control: 'direcciones', archivo: `mensaje del commit ${commit.slice(0, 7)}`, ...lugarEn(mensaje, desde), regla })
    }
  }
  return { avisos, revisados: { commits: commits.length, archivos: vistos.size } }
}

// ---------------------------------------------------------------------------
// Qué se lee
// ---------------------------------------------------------------------------

/** @param {string} raiz */
const gitEn = (raiz) => (/** @type {string[]} */ ...orden) =>
  execFileSync('git', orden, { cwd: raiz, maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'] })

/** Lo que git guarda con estos modos no es un archivo. @type {Record<string, string>} */
const NO_SON_ARCHIVOS = {
  160000: 'es otro repositorio metido dentro de este',
  120000: 'es un enlace a otro sitio del disco, no un archivo',
}

/** Un archivo del disco, o por qué no se puede admitir; undefined, si no está. @param {string} sitio @returns {Omit<Archivo, 'ruta'> | undefined} */
function delDisco(sitio) {
  try {
    const que = lstatSync(sitio)
    if (que.isSymbolicLink()) return { problema: NO_SON_ARCHIVOS['120000'] }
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
  const git = gitEn(raiz)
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
      archivos.push({ ruta, problema: NO_SON_ARCHIVOS[modo] })
      continue
    }
    if (aLaFuerza.has(ruta)) {
      archivos.push({ ruta, problema: 'está en git a la fuerza: .gitignore dice que no debe estar' })
    }
    const enDisco = modo === '120000' ? { problema: NO_SON_ARCHIVOS[modo] } : delDisco(path.join(raiz, ruta))
    if (enDisco !== undefined) archivos.push({ ruta, ...enDisco })
    if (enDisco === undefined || distintos.has(ruta)) {
      archivos.push({ ruta, bytes: git('cat-file', 'blob', objeto), nota: 'en lo preparado para el commit' })
    }
  }
  for (const ruta of lista('ls-files', '--others', '--exclude-standard')) {
    if (ruta.endsWith('/')) archivos.push({ ruta, problema: NO_SON_ARCHIVOS['160000'] })
    else archivos.push({ ruta, ...(delDisco(path.join(raiz, ruta)) ?? { problema: 'ha desaparecido mientras se revisaba' }) })
  }
  return archivos
}

/**
 * Lo que un commit añade o cambia, como lo deja. De una unión, solo lo que no viene igual de ninguna de sus ramas (lo que
 * se escribió al juntarlas): lo demás entró con otro commit.
 * @param {ReturnType<typeof gitEn>} git @param {string} commit
 * @returns {{ ruta: string, modo: string, objeto: string }[]}
 */
function archivosDelCommit(git, commit) {
  const lista = git('diff-tree', '--root', '-r', '-c', '--no-renames', '--no-commit-id', '-z', commit).toString('utf8').split('\0')
  const archivos = []
  for (let i = 0; i + 1 < lista.length; i += 2) {
    // «:modos objetos estado» y, aparte, la ruta. En los modos y en los objetos, el último es el de como queda.
    const partes = /** @type {string} */ (lista[i]).replace(/^:+/, '').split(' ')
    const cuantos = (partes.length - 1) / 2
    const objeto = partes[2 * cuantos - 1] ?? ''
    // (Todo ceros: lo borra.)
    if (!/^0*$/.test(objeto)) archivos.push({ ruta: lista[i + 1] ?? '', modo: partes[cuantos - 1] ?? '', objeto })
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

/** La línea y la columna de un sitio de un texto. @param {string} texto @param {number} sitio */
function lugarEn(texto, sitio) {
  const antes = texto.slice(0, sitio).split('\n')
  return { linea: antes.length, columna: (antes.at(-1)?.length ?? 0) + 1 }
}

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
    const donde = sitio === undefined ? undefined : lugarEn(texto, sitio)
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
