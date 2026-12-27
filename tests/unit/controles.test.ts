import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DE_BIBLIOTECA_O_PAGINA, FIRMAS } from '../../scripts/controles/archivos.mjs'
import { controlar, controlarCommits } from '../../scripts/controles/controlar.mjs'

/**
 * Trampas para los controles de «npm run controles». Cada una va en un proyecto de mentira, con su git y su app
 * construida, y se mira qué avisos da, en qué archivo y en qué línea.
 *
 * Todo es ficticio. El nombre de los dos servidores se arma aquí por trozos: en las pruebas no puede haber ninguna
 * dirección suya, tampoco inventada, y los controles leen también este archivo.
 */
const RAIZ = fileURLToPath(new URL('../../', import.meta.url))
const SEDE = ['www', 'vatican', 'va'].join('.')
const SIN_WWW = SEDE.slice(4)
const CEE = ['www', ['conferencia', 'episcopal'].join(''), 'es'].join('.')
const RUTA = '/inventada/es/pagina-ficticia.html'
const DIRECCION = `https://${SEDE}${RUTA}`

/**
 * Las listas y los topes de los controles, escritos aquí otra vez a propósito: si las pruebas los tomaran del programa,
 * lo que se quitara de allí se quitaría también de las pruebas, y nadie lo notaría.
 */
const TERMINACIONES = [
  'biblioteca', 'gbib', 'jsonl', 'ndjson', 'sqlite', 'sqlite3', 'db', 'bin',
  'gz', 'tgz', 'br', 'zst', 'xz', 'bz2', 'lz4', 'zip', '7z', 'rar', 'tar',
  'htm', 'mht', 'mhtml', 'warc', 'pdf', 'epub',
]
/** Cada clase de archivo que no puede estar, y cómo empieza por dentro. */
const EMPIEZA: Record<string, string> = {
  gzip: '\x1f\x8b\x08\0', zstd: '\x28\xb5\x2f\xfd', xz: '\xfd7zXZ\0', bzip2: 'BZh91AY&SY', lz4: '\x04\x22\x4d\x18',
  zip: 'PK\x03\x04', '7z': '7z\xbc\xaf\x27\x1c', rar: 'Rar!\x1a\x07', tar: `${'a'.repeat(257)}ustar`,
  SQLite: 'SQLite format 3\0', PDF: '%PDF-1.7', biblioteca: 'GLBIBLI0',
}
const CARPETAS_DE_SU_WEB = [
  'content', 'archive', 'holy_father', 'roman_curia', 'news_services', 'liturgical_year', 'jubilee_2000', 'libreria_editrice',
]
const MUCHAS_ETIQUETAS = 20
const UN_MEGA = 1_000_000

type Contenido = string | Buffer
type Archivos = Record<string, Contenido>

const PAGINA_DE_LA_APP = '<!doctype html>\n<html lang="es"><body><div id="app"></div></body></html>\n'
const APP: Archivos = { 'index.html': PAGINA_DE_LA_APP, 'src/main.ts': 'export const app = 1\n' }
const BUILD: Archivos = { 'index.html': PAGINA_DE_LA_APP, 'assets/app.js': 'const clave=`a\0b`;\n' }

// ---------------------------------------------------------------------------
// Proyectos de mentira
// ---------------------------------------------------------------------------

const carpeta = mkdtempSync(path.join(tmpdir(), 'controles-'))
afterAll(() => rmSync(carpeta, { recursive: true, force: true }))

// Si las pruebas se lanzan desde un gancho de git, estas variables harían que git mirase el proyecto de verdad.
for (const nombre of Object.keys(process.env)) if (nombre.startsWith('GIT_')) delete process.env[nombre]
// Y sin los ajustes de git de cada máquina, que también pueden ignorar archivos o pedir firmas.
process.env.GIT_CONFIG_NOSYSTEM = '1'
process.env.GIT_CONFIG_GLOBAL = path.join(carpeta, 'ajustes-de-git')
writeFileSync(process.env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Prueba\n\temail = prueba@ejemplo.invalid\n')

const git = (raiz: string, ...orden: string[]): string => execFileSync('git', orden, { cwd: raiz, stdio: 'pipe' }).toString()

function escribir(raiz: string, archivos: Archivos): void {
  for (const [ruta, contenido] of Object.entries(archivos)) {
    mkdirSync(path.dirname(path.join(raiz, ruta)), { recursive: true })
    writeFileSync(path.join(raiz, ruta), contenido)
  }
}

let proyectos = 0
/** Lo que no se diga, es lo mínimo que pasa sin avisos. `build: null`: sin construir. */
function proyecto(archivos: Archivos = {}, build: Archivos | null = {}): string {
  const raiz = path.join(carpeta, String(++proyectos))
  escribir(raiz, { '.gitignore': 'dist/\n', ...APP, ...archivos })
  if (build !== null) escribir(path.join(raiz, 'dist'), { ...BUILD, ...build })
  git(raiz, 'init', '--quiet')
  return raiz
}

/** Los avisos de cada archivo, así: «direcciones:2» (el control y la línea). */
function avisosPorArchivo(raiz: string): Record<string, string[]> {
  const porArchivo: Record<string, string[]> = {}
  for (const { control, archivo, linea } of controlar(raiz).avisos) {
    ;(porArchivo[archivo] ??= []).push(linea === undefined ? control : `${control}:${linea}`)
  }
  return porArchivo
}

const reglasDe = (raiz: string, archivo: string): string[] =>
  controlar(raiz).avisos.filter((a) => a.archivo === archivo).map((a) => a.regla)

/** Pone cada texto en su propio archivo y lanza los controles una sola vez para todos. */
function unoPorArchivo<T extends readonly [nombre: string, contenido: Contenido]>(casos: readonly T[], ruta: (i: number) => string) {
  let avisos: Record<string, string[]> = {}
  beforeAll(() => {
    avisos = avisosPorArchivo(proyecto(Object.fromEntries(casos.map(([, texto], i) => [ruta(i), texto]))))
  })
  return { filas: casos.map(([nombre], i) => [nombre, ruta(i)] as const), avisosDe: (archivo: string) => avisos[archivo] ?? [] }
}

const enBase64 = (texto: string): string => Buffer.from(texto).toString('base64')
/** Las mismas letras, pero de las que ocupan el doble. */
const aLoAncho = (texto: string): string => texto.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))
const cambiar = (con: string): string => DIRECCION.replaceAll('/', con)

// ---------------------------------------------------------------------------

describe('Controles: un proyecto sin nada que señalar', () => {
  it('pasa, y dice cuántos archivos ha mirado', () => {
    expect(controlar(proyecto())).toEqual({ avisos: [], revisados: { proyecto: 3, build: 2 } })
  })
})

describe('Controles · direcciones: se encuentran escritas de cualquier forma', () => {
  const [, medio = '', fin = ''] = SEDE.split('.')
  /** El único «/» de este base64 cae justo donde acaba el servidor: si se corta ahí, no se ve la dirección. */
  const EN_BASE64_CON_BARRA = enBase64(` https://${SEDE}?pagina=1`)
  const TRAMPAS = [
    ['con https://', `const u = '${DIRECCION}'`],
    ['con http://', `const u = 'http://${SEDE}${RUTA}'`],
    ['empezando por //', `const u = '//${SEDE}${RUTA}'`],
    ['empezando por www.', `// Está en ${SEDE}${RUTA}`],
    ['sin nada delante', `// Está en ${SIN_WWW}${RUTA}`],
    ['solo con la barra del final', `const u = 'https://${SEDE}/'`],
    ['en otro servidor suyo', `const u = 'press.${SIN_WWW}${RUTA}'`],
    ['en mayúsculas', `const U = '${DIRECCION.toUpperCase()}'`],
    ['en mayúsculas y sin nada delante', `// ESTÁ EN ${(SIN_WWW + RUTA).toUpperCase()}`],
    ['con puerto', `const u = 'https://${SEDE}:443${RUTA}'`],
    ['con usuario', `const u = 'https://alguien:clave@${SEDE}${RUTA}'`],
    ['con un punto al final del servidor', `const u = 'https://${SEDE}.${RUTA}'`],
    ['con una pregunta', `const u = 'https://${SEDE}?pagina=1'`],
    ['con un ancla', `const u = 'https://${SEDE}#parte'`],
    ['en un enlace', `const e = '<a href="${DIRECCION}">ver</a>'`],
    ['dentro de la de un archivo de webs', `const u = 'https://archivo.invalid/2020/${DIRECCION}'`],
    ['a través de un traductor', `const u = 'https://${SEDE.replaceAll('.', '-')}.traductor.invalid${RUTA}'`],
    ['de otra web suya, sin nada delante', `// Está en ${medio}inventada.${fin}${RUTA}`],
    ['de otra web acabada en .va, con https://', `const u = 'https://inventada.${fin}${RUTA}'`],
    ['de otra web acabada en .va, con www.', `const u = 'www.inventada.${fin}${RUTA}'`],

    ['con \\/', `{"u":"${cambiar('\\/')}"}`],
    ['con \\/ y \\., en una expresión regular', `const r = /${cambiar('\\/').replaceAll('.', '\\.')}/`],
    ['con \\u002F', `const u = '${cambiar('\\u002F')}'`],
    ['con \\u{2f}', `const u = '${cambiar('\\u{2f}')}'`],
    ['con \\x2f', `const u = '${cambiar('\\x2f')}'`],
    ['con \\57 y \\56', `const u = '${cambiar('\\57').replaceAll('.', '\\56')}'`],
    ['de otra web acabada en .va, detrás de un \\n escrito', `const t = 'Está en:\\nwww.inventada.${fin}${RUTA}'`],
    ['en un JSON metido en otro', JSON.stringify({ a: JSON.stringify({ u: DIRECCION }).replaceAll('/', '\\/') })],
    ['partida por una barra al final de la línea', `const u = 'https://${SEDE}\\\n${RUTA}'`],
    ['con las barras al revés', `const u = String.raw\`https:\\\\${SEDE}\\content\\pagina\``],
    ['con las barras al revés y el punto entre corchetes', `// https:\\\\${SEDE.replaceAll('.', '[.]')}\\content\\pagina`],
    ['con las barras al revés y escapadas', `const u = 'https:\\\\\\\\${SEDE}\\\\content\\\\pagina'`],

    ['con %2F', `const u = '${encodeURIComponent(DIRECCION)}'`],
    ['con %252F', `const u = '${encodeURIComponent(encodeURIComponent(DIRECCION))}'`],
    ['con todas las letras en %', `const u = '${[...DIRECCION].map((c) => `%${c.charCodeAt(0).toString(16)}`).join('')}'`],
    ['con %2F y una letra que no es UTF-8', `const u = 'https://${SEDE}%2F%F3ficticia'`],
    ['con &#47;', `const e = '${cambiar('&#47;')}'`],
    ['con &#x2F;', `const e = '${cambiar('&#x2F;')}'`],
    ['con &#47 sin punto y coma', `const e = '${cambiar('&#47')}'`],
    ['con &sol; y &period;', `const e = '${cambiar('&sol;').replaceAll('.', '&period;')}'`],
    ['con &amp;#47;', `const e = '${cambiar('&amp;#47;')}'`],

    ['en trozos unidos con +', `const u = 'https://${medio}.${fin}' + '${RUTA}'`],
    ['en trozos unidos con +, en dos líneas', `const u = "https://www.${medio}." +\n  "${fin}${RUTA}"`],
    ['metida en una plantilla', `const u = \`\${'https://${SEDE}'}${RUTA}\``],
    ['con el servidor en una constante y la ruta detrás', 'const u = `https://${SERVIDOR}' + ['', 'content', 'inventado', 'es', 'x.html`'].join('/')],
    ...CARPETAS_DE_SU_WEB.map((c) => [`con la ruta sola, en ${c}`, `const u = new URL('${['', c, 'inventado', 'x_sp.htm'].join('/')}', web)`] as const),
    ['con la ruta sola y sin la barra de delante', `const u = BASE + '${['content', 'inventado', 'es', 'x.html'].join('/')}'`],
    ['con la ruta sola, detrás de un punto y una barra', `const u = new URL('${['.', 'archive', 'inventado', 'x.pdf'].join('/')}', web)`],

    ['con letras anchas', `const u = '${aLoAncho(DIRECCION)}'`],
    ['con puntos de otro alfabeto', `const u = 'https://${SEDE.replaceAll('.', '。')}${RUTA}'`],
    ['con barras parecidas', `const u = '${SEDE}${RUTA.replaceAll('/', '\u2215')}'`],
    ['con un guion blando dentro', `const u = 'https://www.va\u00adtican.${fin}${RUTA}'`],
    ['con un espacio de ancho cero dentro', `const u = 'https://www.${medio}\u200b.${fin}${RUTA}'`],
    ['con el punto entre corchetes', `// ${SEDE.replaceAll('.', '[.]')}${RUTA}`],
    ['con «punto» entre paréntesis', `// ${SEDE.replaceAll('.', ' (punto) ')}${RUTA}`],
    ['de una web acabada en .va, con hxxps[://]', `// hxxps[://]inventada[.]${fin}${RUTA}`],
    ['cortada con <wbr>', `const e = '${SEDE}<wbr>${RUTA}'`],
    ['con etiquetas dentro', `const e = 'www.<b>${medio}</b>.${fin}${RUTA}'`],

    ['en base64', `const d = 'data:text/plain;base64,${enBase64(`Ver ${DIRECCION} y nada más`)}'`],
    ['en base64 con «_» en vez de «/»', `const d = '${EN_BASE64_CON_BARRA.replaceAll('/', '_')}'`],
    ['en base64 pegado a otra cosa', `const d = 'sha512-${enBase64(DIRECCION)}'`],
    ['en base64 cortado en dos líneas', `const d = \`${enBase64(DIRECCION).slice(0, 28)}\n${enBase64(DIRECCION).slice(28)}\``],
    ['en base64 dentro de base64', `const d = '${enBase64(`capa ${enBase64(`Ver ${DIRECCION}`)} fin`)}'`],
    ['en base64 con \\/', `{"d":"${EN_BASE64_CON_BARRA.replaceAll('/', '\\/')}"}`],
    ['en base64, con las letras de dos en dos bytes', `const d = '${Buffer.from(DIRECCION, 'utf16le').toString('base64')}'`],
  ] as const

  const { filas, avisosDe } = unoPorArchivo(
    TRAMPAS.map(([nombre, texto]) => [nombre, `// Una línea cualquiera\n${texto}\n`] as const),
    (i) => `src/trampas/${i}.ts`,
  )
  it.each(filas)('%s', (_, archivo) => {
    expect(avisosDe(archivo)).toEqual(['direcciones:2'])
  })

  it('un archivo entero en UTF-16', () => {
    const raiz = proyecto({ 'src/trampa.ts': Buffer.from(`const u = '${DIRECCION}'\n`, 'utf16le') })
    expect(avisosPorArchivo(raiz)['src/trampa.ts']).toContain('direcciones:1')
  })

  it('varias en la misma línea: un aviso por cada una, con su columna', () => {
    const raiz = proyecto({ 'src/trampa.ts': `['${DIRECCION}', '${cambiar('\\/')}']\n` })
    const columnas = controlar(raiz).avisos.map((a) => [a.archivo, a.linea, a.columna])
    expect(columnas).toEqual([['src/trampa.ts', 1, 3], ['src/trampa.ts', 1, 3 + DIRECCION.length + 4]])
  })
})

describe('Controles · direcciones: lo que no es una dirección no se señala', () => {
  const CORRIENTES = [
    ['el nombre del servidor', `export const SERVIDOR = '${SEDE}'`],
    ['el servidor sin página', `const origen = 'https://${SEDE}'`],
    ['el nombre en una frase', `// Se coteja en ${SIN_WWW} (el enlace indicado). ¿Está en ${SEDE}? Sí: ${SEDE}.`],
    ['el nombre antes de un salto de línea escrito', `const t = 'Texto de ${SIN_WWW}\\nOtra línea'`],
    ['el nombre en un comentario cerrado', `/*${SEDE}*/`],
    ['el nombre en una expresión regular', `const r = /(^|\\.)${SIN_WWW.replace('.', '\\.')}$/`],
    ['un correo', `// alguien@${SIN_WWW}`],
    ['otro servidor que empieza igual', `const u = 'https://${SEDE}.ejemplo.invalid${RUTA}'`],
    ['otro servidor que lo lleva dentro', `const u = 'https://no${SIN_WWW}lido.invalid/x'`],
    ['programa comprimido', 'const a=e.va/2+t.va/n,b=o.va?1:2'],
    ['una carpeta con el mismo nombre en otra web', `const u = 'https://fuentes.invalid${['', 'content', 'x', 'pagina.html'].join('/')}'`],
    ['una carpeta del programa', "import x from './archive/x.ts'"],
    ['una carpeta que acaba igual', `const u = '${['mi-content', 'x', 'pagina.html'].join('/')}'`],
    ['una carpeta con el mismo nombre dentro de otra', `const u = '${['docs', 'archive', 'x', 'pagina.html'].join('/')}'`],
    ['base64 corriente', `const d = '${enBase64('Un texto cualquiera, bastante largo, sin direcciones')}'`],
    ['el nombre del servidor en base64', `const d = '${enBase64(`Un texto que solo nombra ${SEDE}, sin más`)}'`],
  ] as const
  const { filas, avisosDe } = unoPorArchivo(CORRIENTES, (i) => `src/corrientes/${i}.ts`)
  it.each(filas)('%s', (_, archivo) => {
    expect(avisosDe(archivo)).toEqual([])
  })
})

describe('Controles · direcciones: dónde pueden estar', () => {
  const enCodigo = `Está en \`${DIRECCION}\`.\n`
  const deLaBiblia = `Está en \`https://${CEE}${RUTA}\`.\n`

  it('las de la Santa Sede, solo en docs/: ni en README.md, ni en CLAUDE.md, ni en ningún otro documento', () => {
    const raiz = proyecto({
      'docs/dentro.md': enCodigo, 'docs/mas/adentro.md': enCodigo,
      'README.md': enCodigo, 'CLAUDE.md': enCodigo, 'tests/datos/LEEME.md': enCodigo, 'src/docs/nota.md': enCodigo,
    })
    expect(avisosPorArchivo(raiz)).toEqual({
      'README.md': ['direcciones:1'], 'CLAUDE.md': ['direcciones:1'],
      'tests/datos/LEEME.md': ['direcciones:1'], 'src/docs/nota.md': ['direcciones:1'],
    })
  })

  it('en ningún archivo que no sea un documento, sea de la clase que sea', () => {
    const rutas = [
      'index.html', 'package.json', 'package-lock.json', '.github/workflows/publicar.yml', 'public/dibujo.svg', 'src/estilos.css',
      'scripts/programa.mjs', 'tests/unit/prueba.test.ts', 'tests/datos/v1/copia.json', 'docs/dibujo.svg',
    ]
    const raiz = proyecto(Object.fromEntries(rutas.map((r) => [r, `${r === 'index.html' ? PAGINA_DE_LA_APP : ''}"\`${DIRECCION}\`"`])))
    const avisos = avisosPorArchivo(raiz)
    for (const r of rutas) expect(avisos[r], r).toContain(r === 'index.html' ? 'direcciones:3' : 'direcciones:1')
    expect(Object.keys(avisos).sort()).toEqual([...rutas].sort())
  })

  it('en la app construida, tampoco, aunque el programa lleve bytes nulos', () => {
    const raiz = proyecto({}, {
      'assets/app.js': `const c=\`a\0b\`;\nconst u="${DIRECCION}";`,
      'assets/app.css': `a{background:url(${DIRECCION})}`,
      'manifest.webmanifest': JSON.stringify({ u: cambiar('\\/') }),
    })
    expect(avisosPorArchivo(raiz)).toEqual({
      'dist/assets/app.js': ['direcciones:2'],
      'dist/assets/app.css': ['direcciones:1'],
      'dist/manifest.webmanifest': ['direcciones:1'],
    })
  })

  it('ni en el nombre de un archivo o de una carpeta, como lo deja un programa que guarda páginas', () => {
    const nombres = [
      `${SEDE}/inventada/nota.md`, `${SEDE}_inventada_nota.md`, `${SEDE.replaceAll('.', '_')}.md`, `${CEE}.md`,
      `${SEDE.toUpperCase()}.md`, `${CEE.toUpperCase()}/nota.md`,
    ]
    const raiz = proyecto(Object.fromEntries(nombres.map((n) => [`docs/${n}`, 'Nada.\n'])), { [`${CEE}/biblia.svg`]: '<svg></svg>' })
    expect(avisosPorArchivo(raiz)).toEqual(
      Object.fromEntries([...nombres.map((n) => `docs/${n}`), `dist/${CEE}/biblia.svg`].map((r) => [r, ['direcciones']])),
    )
  })

  it('las de la Conferencia Episcopal: en la tabla de libros, en la app construida y en docs/ con formato de código', () => {
    const suya = `export const web = 'https://${CEE}${RUTA}'\n`
    const raiz = proyecto(
      {
        'src/dominio/biblia/libros.ts': suya, 'docs/dentro.md': deLaBiblia,
        'src/dominio/biblia/otro.ts': suya, 'tests/unit/biblia.test.ts': suya, 'README.md': deLaBiblia,
        'docs/suelta.md': deLaBiblia.replaceAll('`', ''),
      },
      { 'assets/app.js': suya },
    )
    expect(avisosPorArchivo(raiz)).toEqual({
      'src/dominio/biblia/otro.ts': ['direcciones:1'], 'tests/unit/biblia.test.ts': ['direcciones:1'],
      'README.md': ['direcciones:1'], 'docs/suelta.md': ['direcciones:1'],
    })
    expect(reglasDe(raiz, 'tests/unit/biblia.test.ts')).toEqual([expect.stringContaining('fuera de docs/ y de src/dominio/biblia/libros.ts')])
  })

  it('al que solo quiere comparar el servidor, el aviso le dice cómo', () => {
    const raiz = proyecto({
      'src/mal.ts': `export const vale = (u: string) => u.startsWith('https://${SEDE}/')\n`,
      'src/bien.ts': `export const vale = (u: string) => new URL(u).hostname === '${SEDE}'\n`,
    })
    expect(avisosPorArchivo(raiz)).toEqual({ 'src/mal.ts': ['direcciones:1'] })
    expect(reglasDe(raiz, 'src/mal.ts')).toEqual([expect.stringContaining('`hostname`')])
  })

  it('la tabla de libros no puede llevar las de la Santa Sede', () => {
    const raiz = proyecto({ 'src/dominio/biblia/libros.ts': `export const web = '${DIRECCION}'\n` })
    expect(avisosPorArchivo(raiz)).toEqual({ 'src/dominio/biblia/libros.ts': ['direcciones:1'] })
  })
})

describe('Controles · documentos: lo que GitHub podría hacer pulsable', () => {
  const U = DIRECCION
  const TRAMPAS = [
    ['sin formato', `Ver ${U} aquí`],
    ['solo «www.» y el servidor', `Ver ${SEDE} aquí`],
    ['solo «https://» y el servidor', `Ver https://${SEDE} aquí`],
    ['en un enlace', `[ver](${U})`],
    ['en un enlace cuyo texto va en código', `[\`ver\`](${U})`],
    ['en el destino de un enlace, entre comillas invertidas', `[ver](\`${U}\`)`],
    ['en un enlace definido aparte', `[ver]: ${U}`],
    ['en un enlace definido aparte, entre comillas invertidas', `[ver]: \`${U}\``],
    ['en un enlace definido en dos líneas', `[ver]:\n\`${U}\``],
    ['entre < y >', `<${U}>`],
    ['en una imagen', `![x](${U})`],
    ['en un título', `# ${U}`],
    ['en una nota al pie', `[^1]: ${U}`],
    ['con el servidor en código y la ruta fuera', `\`https://${SEDE}\`${RUTA}`],

    ['con la comilla invertida sin cerrar', `Ver \`${U} aquí`],
    ['con la comilla que cierra en otra línea', `Ver \`${U}\ny aquí\` acaba`],
    ['con dos comillas al abrir y una al cerrar', `Ver \`\`${U}\` aquí`],
    ['con las comillas anuladas', `Ver \\\`${U}\\\` aquí`],
    ['con la comilla de abrir anulada', `Ver \\\`${U}\` aquí`],
    ['tras una comilla suelta en la misma línea', `Una \` suelta y \`${U}\``],
    ['tras una comilla suelta en la línea de arriba', `Una \` suelta\ny \`${U}\``],
    ['tras una comilla suelta dos líneas más arriba', `Una \` suelta\notra línea\ny \`${U}\``],
    ['tras una comilla suelta, con saltos de línea de Windows', `Una \` suelta\r\ny \`${U}\``],
    ['con las comillas en dos celdas de una tabla', `| \`a | ${U} | b\` |`],
    ['tras una comilla suelta en otra celda', `| \`a | \`${U}\` |`],

    ['en un bloque sin cerrar', `\`\`\`\n${U}\n`],
    ['en un bloque cerrado con menos comillas', `\`\`\`\`\n${U}\n\`\`\`\n`],
    ['en un bloque cerrado con otros signos', `~~~\n${U}\n\`\`\`\n`],
    ['en un bloque cuyo cierre lleva texto', `\`\`\`\n${U}\n\`\`\` fin\n`],
    ['en un bloque cuyo cierre va demasiado adentro', `\`\`\`\n${U}\n    \`\`\`\n`],
    ['en la línea que abre un bloque', `\`\`\`text ${U}\nx\n\`\`\`\n`],
    ['entre dos bloques', `\`\`\`\nx\n\`\`\`\n\n${U}\n\n\`\`\`\nx\n\`\`\`\n`],
    ['tras un bloque dentro de una lista', `- a\n  \`\`\`\n  x\n\`\`\`\n${U}\n\`\`\`\n`],
    ['tras un bloque dentro de una cita', `> \`\`\`\n> x\n\n\`\`\`\n${U}\n\`\`\`\n`],
    ['en un dibujo de mermaid', `\`\`\`mermaid\nclick A href "${U}"\n\`\`\`\n`],
    ['con sangría de código', `texto\n\n    ${U}\n`],

    ['dentro de HTML', `<div>\n\`${U}\`\n</div>`],
    ['dentro de HTML, varias líneas más abajo', `<div>\nuna\ndos\n\`${U}\``],
    ['dentro de HTML, en una lista', `- <div>\n  \`${U}\``],
    ['dentro de HTML, en un bloque', `<div>\n\`\`\`\n${U}\n\`\`\`\n</div>`],
    ['dentro de <pre>, tras una línea en blanco', `<pre>\n\n\`${U}\`\n</pre>`],
    ['dentro de un comentario, tras una línea en blanco', `<!-- a\n\n\`${U}\`\n-->`],
    ['entre <code> y </code>', `Ver <code>${U}</code>`],
    ['en una etiqueta', `Ver <a href="\`${U}\`">x</a>`],
    ['en una etiqueta partida en dos líneas', `texto <a title="\n\` " href="${U}" lang="\`">x</a>`],
    ['en la cabecera del documento', `---\nweb: \`${U}\`\n---\n`],
    ['tras el «$» de una fórmula', `$\`${U}\`$`],
  ] as const
  const { filas, avisosDe } = unoPorArchivo(TRAMPAS, (i) => `docs/trampas/${i}.md`)
  it.each(filas)('%s: no vale', (_, archivo) => {
    expect(avisosDe(archivo)).toHaveLength(1)
    expect(avisosDe(archivo)[0]).toMatch(/^direcciones:\d+$/)
  })

  const BUENOS = [
    ['entre comillas invertidas', `Ver \`${U}\` aquí, y otra vez \`${U}\`.`],
    ['entre comillas dobles invertidas', `Ver \`\` ${U} \`\``],
    ['en una celda', `| a | b |\n|---|---|\n| x | \`y \\| z\` y \`${U}\` |`],
    ['en una lista, en una cita y en un título', `- uno \`x\`\n- \`${U}\`\n\n> \`${U}\`\n\n# \`${U}\``],
    ['en una nota al pie', `Algo[^1].\n\n[^1]: \`${U}\``],
    ['al final de una línea cortada a propósito', `Ver \`${U}\`\\\ny seguir`],
    ['en un párrafo de varias líneas con otro código', `Uno \`x\` y \\\` dos,\n1 < 2 y\n\`${U}\``],
    ['tras una etiqueta entera', `a<br>\`${U}\``],
    ['en un bloque', `texto\n\`\`\`json\n"${U}"\n\`\`\`\n`],
    ['en un bloque con otro escrito dentro', `\`\`\`\`\n\`\`\`\n${U}\n\`\`\`\n\`\`\`\`\n`],
    ['en un bloque de ~~~', `~~~\n${U}\n~~~`],
    ['en un bloque, con saltos de línea de Windows', `\`\`\`\r\n${U}\r\n\`\`\`\r\n`],
    ['en un bloque, partida en dos líneas', `\`\`\`sh\ncurl https://${SEDE}\\\n${RUTA}\n\`\`\`\n`],
    ['en un bloque plegable', `<details>\n<summary>x</summary>\n\n\`\`\`\n${U}\n\`\`\`\n\n</details>`],
    ['tras un comentario cerrado', `<!-- x -->\n\n\`${U}\``],
    ['otras webs que empiezan parecido', `Ver https://${SEDE}.ejemplo.invalid y www.inventada.${SEDE.slice(-2)}lle.invalid`],
    ['el nombre del servidor, que GitHub no enlaza', `Está en ${SIN_WWW}, y en \`${SEDE}\`.`],
  ] as const
  const buenos = unoPorArchivo(BUENOS, (i) => `docs/buenos/${i}.md`)
  it.each(buenos.filas)('%s: vale', (_, archivo) => {
    expect(buenos.avisosDe(archivo)).toEqual([])
  })

  it('el aviso dice cómo arreglarlo, según qué le pase', () => {
    const raiz = proyecto({ 'docs/suelta.md': `Ver ${U}\n`, 'docs/dudosa.md': `Una \` suelta\ny \`${U}\`\n` })
    expect(reglasDe(raiz, 'docs/suelta.md')).toEqual([expect.stringContaining('ponla entre comillas invertidas')])
    expect(reglasDe(raiz, 'docs/dudosa.md')).toEqual([expect.stringContaining('una comilla invertida suelta')])
  })
})

describe('Controles · bibliotecas y páginas leídas, se llamen como se llamen', () => {
  /** Etiquetas de cierre (con <div>, que en las que no se cierran no cuenta): con una menos de las que delatan una página no se avisa. */
  const parrafos = (n: number): string => '<div>Párrafo ficticio</div>\n'.repeat(n)
  const pagina = `<!DOCTYPE HTML>\n<HTML><BODY>${parrafos(1)}</BODY></HTML>\n`
  const icono = readFileSync(path.join(RAIZ, 'public/icons/icon-192.png'))
  const conTrozo = (nombre: string, datos = Buffer.from('Comentario\0Un texto ficticio')): Buffer => {
    const cabeza = Buffer.alloc(8)
    cabeza.writeUInt32BE(datos.length)
    cabeza.write(nombre, 4, 'latin1')
    return Buffer.concat([icono.subarray(0, 33), cabeza, datos, Buffer.alloc(4), icono.subarray(33)])
  }
  const letra = (sobra = 0): Buffer => {
    const bytes = Buffer.alloc(64 + sobra)
    bytes.write('wOF2', 'latin1')
    bytes.writeUInt32BE(64, 8)
    return bytes
  }

  const TRAMPAS: [nombre: string, ruta: string, contenido: Contenido, regla: RegExp][] = [
    ['gzip llamado .txt', 'public/licencias/licencia.txt', gzipSync('Un texto ficticio'), /otra clase \(gzip\)/],
    ['gzip llamado .png', 'docs/captura.png', gzipSync('Un texto ficticio'), /otra clase \(gzip\)/],
    ['brotli llamado .ts', 'src/datos.ts', brotliCompressSync('Un texto ficticio bastante largo'), /no es texto/],
    ['bytes sueltos llamados .md', 'docs/nota.md', Buffer.from([0x61, 0xff, 0xfe, 0x62]), /no es texto/],
    ['un texto con un byte nulo', 'src/datos.ts', 'a\0b', /caracteres que un texto no tiene/],
    ['una página llamada .json', 'tests/datos/v1/pagina.json', pagina, /página web guardada/],
    ['una página dentro de un JSON', 'tests/datos/v1/pagina.json', JSON.stringify({ pagina }), /página web guardada/],
    [
      'una página con \\/ en un JSON', 'tests/datos/v1/pagina.json',
      `{"p":"${parrafos(MUCHAS_ETIQUETAS).replaceAll('/', '\\/').replaceAll('\n', '')}"}`, /página web guardada/,
    ],
    ['una página llamada .md', 'docs/pagina.md', `\ufeff<!-- guardada -->\n${pagina}`, /página web guardada/],
    ['una página de XHTML llamada .ts', 'src/pagina.ts', `<?xml version="1.0"?>\n${pagina}`, /página web guardada/],
    ['una página en un .svg', 'public/dibujo.svg', `<svg><foreignObject><body>x</body></foreignObject></svg>`, /página web guardada/],
    ['un trozo de página en un programa', 'src/trozo.ts', `const p = \`${parrafos(MUCHAS_ETIQUETAS)}\``, /página web guardada/],
    ['un trozo de página en mayúsculas', 'src/trozo.ts', `const p = \`${parrafos(MUCHAS_ETIQUETAS).toUpperCase()}\``, /página web guardada/],
    [
      'un trozo de página con los párrafos sin cerrar', 'src/trozo.ts',
      `const p = \`${'<P align="left">Párrafo ficticio\n'.repeat(MUCHAS_ETIQUETAS)}\``, /página web guardada/,
    ],
    ['un trozo de página con <br> en vez de párrafos', 'docs/trozo.md', 'Un texto ficticio<br>\n'.repeat(MUCHAS_ETIQUETAS), /página web guardada/],
    ['un trozo de página con &lt; y &gt;', 'docs/trozo.md', parrafos(MUCHAS_ETIQUETAS).replaceAll('<', '&lt;').replaceAll('>', '&gt;'), /página web guardada/],
    ['una página en otro .html', 'docs/pagina.html', 'hola', /no está en la lista cerrada/],
    ['otra página en el sitio de la app', 'index.html', pagina, /página web guardada/],
    ['la página de la app con otra dentro', 'index.html', PAGINA_DE_LA_APP + parrafos(MUCHAS_ETIQUETAS), /página web guardada/],
    ['un JSON fuera de su sitio', 'src/datos/documentos.json', '{}', /no está en la lista cerrada/],
    ['un JSON que se publicaría', 'public/documentos.json', '{}', /no está en la lista cerrada/],
    ['un JSON de prueba en otra carpeta', 'tests/datos/parte.json', '{}', /no está en la lista cerrada/],
    ['un texto suelto en docs/', 'docs/nota.txt', 'hola', /no está en la lista cerrada/],
    ['una clase de archivo desconocida', 'docs/tabla.csv', 'a,b', /no está en la lista cerrada/],
    ['un archivo sin terminación', 'docs/LEEME', 'hola', /no está en la lista cerrada/],
    ['una terminación en mayúsculas', 'docs/NOTA.MD', 'hola', /no está en la lista cerrada/],
    ['un archivo muy grande', 'src/datos.ts', 'a'.repeat(UN_MEGA + 1), /más de 1 MB: parece una biblioteca/],
    ['una imagen muy grande', 'docs/captura.png', conTrozo('IDAT', Buffer.alloc(UN_MEGA)), /más de 1 MB: redúcela/],
    ['un texto que dice ser una imagen', 'docs/captura.png', 'hola', /no es una imagen PNG/],
    ...['tEXt', 'iTXt', 'zTXt', 'eXIf'].map((t): [string, string, Contenido, RegExp] =>
      [`una imagen con otros datos dentro (${t})`, 'docs/captura.png', conTrozo(t), /datos que no son la imagen/]),
    ['una imagen con una dirección dentro', 'docs/captura.png', conTrozo('tEXt', Buffer.from(`Origen\0${DIRECCION}`)), /dirección de la web de la Santa Sede/],
    ['una imagen con algo pegado detrás', 'docs/captura.png', Buffer.concat([icono, Buffer.from('x')]), /pegado detrás/],
    ['una imagen cortada', 'docs/captura.png', icono.subarray(0, 60), /está cortada/],
    ['otro archivo que dice ser una letra', 'src/ui/letras/letra.woff2', letra().fill('hola', 0, 4), /no es .* una letra/],
    ['una letra con algo pegado detrás', 'src/ui/letras/letra.woff2', letra(1), /no es .* una letra/],
    ['gzip en base64 dentro de un programa', 'src/datos.ts', `const d = '${gzipSync('Un texto ficticio').toString('base64')}'`, /incrustado/],
    [
      'gzip en base64 con \\/ dentro de un JSON', 'tests/datos/v1/d.json',
      `{"d":"${gzipSync('¿Un texto ficticio?').toString('base64').replaceAll('/', '\\/')}"}`, /incrustado/,
    ],
    [
      'datos de prueba con una dirección que podría ser de verdad', 'tests/datos/v1/copia.json',
      '{"u":"https:\\/\\/fuentes.invalid.example/x"}', /no es de un dominio «.invalid»/,
    ],
    ['datos de prueba con una dirección http, sin «s»', 'tests/datos/v1/copia.json', '{"u":"http://inventada.example/x"}', /no es de un dominio «.invalid»/],
    ['datos de prueba con una dirección que empieza por www.', 'tests/datos/v1/copia.json', '{"u":"www.inventada.example"}', /no es de un dominio «.invalid»/],
  ]
  it.each(TRAMPAS)('%s', (_, ruta, contenido, regla) => {
    const raiz = proyecto({ [ruta]: contenido })
    expect(reglasDe(raiz, ruta)).toContainEqual(expect.stringMatching(regla))
    expect(Object.keys(avisosPorArchivo(raiz))).toEqual([ruta])
  })

  it.each(TERMINACIONES)('un archivo .%s, aunque por dentro sea un texto corriente', (terminacion) => {
    const ruta = `tests/datos/algo.${terminacion}`
    expect(reglasDe(proyecto({ [ruta]: 'hola' }), ruta)).toEqual([expect.stringContaining('por su nombre es una biblioteca')])
  })

  it.each(Object.entries(EMPIEZA))('por dentro, un archivo de clase %s', (clase, empieza) => {
    const contenido = Buffer.from(`${empieza}resto`, 'latin1')
    expect(reglasDe(proyecto({ 'docs/nota.md': contenido }), 'docs/nota.md')).toContainEqual(expect.stringContaining(`(${clase})`))
  })

  it('las listas del programa son estas, ni una más: lo que se añada allí se prueba también aquí', () => {
    expect(DE_BIBLIOTECA_O_PAGINA).toEqual(TERMINACIONES)
    expect(FIRMAS.map(([clase]) => clase)).toEqual(Object.keys(EMPIEZA))
  })

  it('si no está en la lista, un solo aviso, que dice en qué lista mirar', () => {
    const foto = Buffer.from('\xff\xd8\xff\xe0\0\x10JFIF\0', 'latin1')
    const raiz = proyecto({ 'docs/foto.jpg': foto }, { 'foto.jpg': foto })
    expect(reglasDe(raiz, 'docs/foto.jpg')).toEqual([expect.stringMatching(/lista cerrada .*\(DEL_PROYECTO, en scripts\/controles\/archivos\.mjs\)$/)])
    expect(reglasDe(raiz, 'dist/foto.jpg')).toEqual([expect.stringMatching(/lista cerrada .*\(DE_LA_BUILD, en scripts\/controles\/archivos\.mjs\)$/)])
  })

  it('en dist/ manda otra lista: ni páginas, ni datos, ni mapas del programa', () => {
    const raiz = proyecto({}, {
      'otra.html': PAGINA_DE_LA_APP, 'datos/copia.json': '{}', 'assets/app.js.map': '{}', 'biblioteca.txt': 'hola',
      'src/main.ts': 'x', 'assets/a.js': gzipSync('Un texto ficticio'), 'assets/b.js': Buffer.from([0x61, 0xff]),
      'assets/motor.wasm': Buffer.from('\0asm\x01\0\0\0', 'latin1'),
    })
    expect(avisosPorArchivo(raiz)).toEqual({
      'dist/otra.html': ['archivos', 'archivos:1'],
      'dist/datos/copia.json': ['archivos'], 'dist/assets/app.js.map': ['archivos'],
      'dist/biblioteca.txt': ['archivos'], 'dist/src/main.ts': ['archivos'],
      'dist/assets/a.js': ['archivos'], 'dist/assets/b.js': ['archivos'], 'dist/assets/motor.wasm': ['archivos'],
    })
  })

  it('lo de siempre sigue pasando', () => {
    const raiz = proyecto(
      {
        'public/icons/icono.png': icono, 'docs/captura.png': icono, 'public/favicon.svg': '<svg><title>x</title></svg>',
        'src/ui/letras/letra.woff2': letra(), 'public/licencias/letra.txt': 'Licencia de una letra ficticia, © 2026',
        'tests/datos/v1/copia.json': '{"u":["https://ejemplo.invalid/a","http://localhost:4173/","www.otra.invalid"],"t":"<b>ñ</b> www. https://"}',
        'scripts/dibujar.mjs': 'const p = `<!doctype html><html><body>${dibujo}</body></html>`\n',
        'src/casi.ts': `const p = \`${parrafos(MUCHAS_ETIQUETAS - 1)}\``,
        'src/casi-sin-cerrar.ts': `const p = \`${'Un texto ficticio<br>\n'.repeat(MUCHAS_ETIQUETAS - 1)}\``,
        'docs/nota.md': 'La página empieza por `<html lang="es">` y lleva «ñandú» 𝄞.\r\n',
        '.nvmrc': '26\n', 'package.json': '{}', 'package-lock.json': '{}', 'tsconfig.json': '{}',
        '.github/workflows/publicar.yml': 'name: x\n',
        'src/justo.ts': 'a'.repeat(UN_MEGA),
      },
      {
        'icons/icono.png': icono, 'assets/letra.woff2': letra(), 'licencias/letra.txt': 'Licencia de una letra ficticia, © 2026',
        'manifest.webmanifest': '{}', 'sw.js': 'x',
      },
    )
    expect(avisosPorArchivo(raiz)).toEqual({})
  })
})

describe('Controles · app construida', () => {
  const TRAMPAS: [string, string][] = [
    ['el servidor de las pruebas', 'const s="fuentes.invalid"'],
    ['el servidor de las pruebas en una expresión regular', 'const s=/fuentes\\.invalid$/'],
    ['«Cargar ejemplos»', 'h("button",{},"Cargar ejemplos")'],
    ['«Cargar ejemplos» en dos líneas', 'h("button",{},"Cargar\\nejemplos")'],
    ['un identificador de los ejemplos', 'const t={id:"ejemplo-termino-ficticio"}'],
    ['el principio de esos identificadores', 'const t=id.startsWith("ejemplo-")'],
    ['esos identificadores en una plantilla', 'const t=`ejemplo-${n}`'],
  ]
  it.each(TRAMPAS)('no puede llevar %s', (_, texto) => {
    const raiz = proyecto({ 'src/igual.ts': texto }, { 'assets/app.js': `const c="\0";\n${texto};\n` })
    expect(avisosPorArchivo(raiz)).toEqual({ 'dist/assets/app.js': ['build:2'] })
  })

  it('lo que solo se parece no se señala', () => {
    const texto = 'const t=["por ejemplo","ejemplo - uno","un ejemplo- y","contraejemplo-uno","Cargar","los ejemplos","ejemplo.invalid"]'
    expect(avisosPorArchivo(proyecto({}, { 'assets/app.js': texto }))).toEqual({})
  })

  it.each([
    ['sin dist/', null, (_raiz: string) => {}],
    ['sin la página de la app', {}, (raiz: string) => rmSync(path.join(raiz, 'dist/index.html'))],
    ['sin programa', {}, (raiz: string) => rmSync(path.join(raiz, 'dist/assets'), { recursive: true })],
    ['con dist/ en otro sitio', {}, (raiz: string) => {
      renameSync(path.join(raiz, 'dist'), path.join(carpeta, 'otra-dist'))
      symlinkSync(path.join(carpeta, 'otra-dist'), path.join(raiz, 'dist'))
    }],
  ])('%s, no da por buena una app que no ha visto', (_, build, preparar) => {
    const raiz = proyecto({ '.gitignore': 'dist\n' }, build)
    preparar(raiz)
    expect(avisosPorArchivo(raiz)).toEqual({ 'dist/': ['build'] })
  })
})

describe('Controles · qué se lee', () => {
  const mala = `const u = '${DIRECCION}'\n`

  it('lo que sigue git y lo nuevo, pero no lo que .gitignore deja fuera', () => {
    const raiz = proyecto({ '.gitignore': 'dist/\naparte/\n', 'src/seguido.ts': mala, 'aparte/x.ts': mala })
    git(raiz, 'add', 'src')
    escribir(raiz, { 'src/nuevo.ts': mala, 'src/con tabulador\t y eñe.ts': mala })
    expect(avisosPorArchivo(raiz)).toEqual({
      'src/seguido.ts': ['direcciones:1'], 'src/nuevo.ts': ['direcciones:1'], 'src/con tabulador\t y eñe.ts': ['direcciones:1'],
    })
  })

  it('lo que ya está preparado para el commit, aunque en el disco esté arreglado o borrado', () => {
    const raiz = proyecto({ 'src/arreglado.ts': mala, 'src/borrado.ts': mala, 'src/igual.ts': 'const u = 1\n' })
    git(raiz, 'add', 'src')
    escribir(raiz, { 'src/arreglado.ts': 'const u = 1\n' })
    rmSync(path.join(raiz, 'src/borrado.ts'))
    expect(avisosPorArchivo(raiz)).toEqual({ 'src/arreglado.ts': ['direcciones:1'], 'src/borrado.ts': ['direcciones:1'] })
    expect(reglasDe(raiz, 'src/arreglado.ts')).toEqual([expect.stringMatching(/\(en lo preparado para el commit\)$/)])
  })

  it('lo que está en el disco, aunque lo preparado esté bien', () => {
    const raiz = proyecto({ 'src/estropeado.ts': 'const u = 1\n' })
    git(raiz, 'add', 'src')
    escribir(raiz, { 'src/estropeado.ts': mala })
    expect(avisosPorArchivo(raiz)).toEqual({ 'src/estropeado.ts': ['direcciones:1'] })
  })

  it('lo que se ha añadido a la fuerza se señala, aunque por dentro esté bien', () => {
    const raiz = proyecto({ '.gitignore': 'dist/\nlecturas/\n', 'lecturas/nota.md': 'hola\n' })
    git(raiz, 'add', '--force', 'lecturas')
    expect(reglasDe(raiz, 'lecturas/nota.md')).toEqual([expect.stringContaining('a la fuerza')])
  })

  it('un enlace a otro sitio del disco no se sigue: se señala', () => {
    const raiz = proyecto({}, {})
    const fuera = path.join(carpeta, 'fuera.md')
    writeFileSync(fuera, 'hola\n')
    for (const donde of ['docs/seguido.md', 'docs/nuevo.md', 'dist/assets/enlace.js']) {
      mkdirSync(path.dirname(path.join(raiz, donde)), { recursive: true })
      symlinkSync(fuera, path.join(raiz, donde))
    }
    git(raiz, 'add', 'docs/seguido.md')
    for (const donde of ['docs/seguido.md', 'docs/nuevo.md', 'dist/assets/enlace.js']) {
      expect(reglasDe(raiz, donde), donde).toEqual([expect.stringContaining('un enlace a otro sitio')])
    }
  })

  it('otro repositorio metido dentro se señala, esté añadido o no', () => {
    const raiz = proyecto()
    for (const dentro of ['nuevo', 'seguido']) {
      mkdirSync(path.join(raiz, dentro))
      git(path.join(raiz, dentro), 'init', '--quiet')
      git(path.join(raiz, dentro), 'commit', '--quiet', '--allow-empty', '-m', 'x')
    }
    git(raiz, '-c', 'advice.addEmbeddedRepo=false', 'add', 'seguido')
    expect(reglasDe(raiz, 'nuevo/')).toEqual([expect.stringContaining('otro repositorio')])
    expect(reglasDe(raiz, 'seguido')).toEqual([expect.stringContaining('otro repositorio')])
  })

  it('lo que no se puede leer, no lo da por bueno', () => {
    // Un archivo de 2 GB (vacío: en el disco no ocupa) no se puede leer de una vez.
    const raiz = proyecto({ 'docs/nota.md': '' }, { 'assets/letra.woff2': '' })
    for (const enorme of ['docs/nota.md', 'dist/assets/letra.woff2']) {
      truncateSync(path.join(raiz, enorme), 2 ** 31)
      expect(reglasDe(raiz, enorme), enorme).toEqual([expect.stringContaining('no se puede leer')])
    }
  })

  it('si no puede preguntar a git o git no le da nada, no lo da por bueno', () => {
    const sinGit = proyecto()
    rmSync(path.join(sinGit, '.git'), { recursive: true })
    writeFileSync(path.join(sinGit, '.git'), 'gitdir: no-existe\n')
    expect(controlar(sinGit).avisos).toEqual([{ control: 'archivos', archivo: '.', regla: expect.stringContaining('git') }])

    const vacio = proyecto({ '.gitignore': '*\n' })
    expect(controlar(vacio).avisos).toEqual([{ control: 'archivos', archivo: '.', regla: expect.stringContaining('no se ha revisado nada') }])
  })
})

describe('Controles · los commits que aún no se han subido', () => {
  const mala = `const u = '${DIRECCION}'\n`
  const borrar = (raiz: string, ...rutas: string[]) => rutas.forEach((r) => rmSync(path.join(raiz, r)))
  /** Guarda en un commit todo lo que haya en la carpeta. Da su número, como lo dicen los avisos. */
  const guardar = (raiz: string, archivos: Archivos = {}, mensaje = 'x'): string => {
    escribir(raiz, archivos)
    git(raiz, 'add', '--all')
    git(raiz, 'commit', '--quiet', '--allow-empty', '-m', mensaje)
    return git(raiz, 'rev-parse', 'HEAD').slice(0, 7)
  }
  /** Un proyecto con lo ya subido marcado así: los commits nuevos son «subido..HEAD». */
  const conLoSubido = (archivos?: Archivos): string => {
    const raiz = proyecto(archivos)
    guardar(raiz)
    git(raiz, 'tag', 'subido')
    return raiz
  }

  it('lo que entra en uno y se quita en otro ya no está en el proyecto, pero se quedaría en el historial', () => {
    const raiz = conLoSubido()
    const malo = guardar(raiz, { 'src/mala.ts': `// uno\n${mala}`, 'src/datos/parte.json': '{}', 'docs/nota.md': 'hola\n' })
    borrar(raiz, 'src/mala.ts', 'src/datos/parte.json')
    guardar(raiz)
    expect(controlar(raiz).avisos).toEqual([])
    expect(controlarCommits(raiz, 'subido..HEAD')).toEqual({
      avisos: [
        { control: 'archivos', archivo: 'src/datos/parte.json', regla: expect.stringMatching(`lista cerrada.*\\(en el commit ${malo}\\)$`) },
        {
          control: 'direcciones', archivo: 'src/mala.ts', linea: 2, columna: 12,
          regla: expect.stringMatching(`Santa Sede fuera de docs/.*\\(en el commit ${malo}\\)$`),
        },
      ],
      revisados: { commits: 2, archivos: 3 },
    })
  })

  it('todo lo que ha llevado un archivo, y cada cosa una sola vez', () => {
    const raiz = conLoSubido({ 'src/a.ts': 'const u = 1\n' })
    const uno = guardar(raiz, { 'src/a.ts': mala })
    guardar(raiz, { 'src/a.ts': 'const u = 2\n' })
    guardar(raiz, { 'src/a.ts': mala })
    const dos = guardar(raiz, { 'src/a.ts': `// Otra vez\n${mala}` })
    guardar(raiz, { 'src/a.ts': 'const u = 2\n' })
    const { avisos, revisados } = controlarCommits(raiz, 'subido..HEAD')
    expect(avisos.map((a) => [a.archivo, a.linea, /en el commit (\w+)/.exec(a.regla)?.[1]])).toEqual([['src/a.ts', 1, uno], ['src/a.ts', 2, dos]])
    expect(revisados).toEqual({ commits: 5, archivos: 3 })
  })

  it('en una unión, lo que se escribió al juntar las dos ramas', () => {
    const raiz = conLoSubido({ 'src/a.ts': 'const u = 1\n' })
    git(raiz, 'checkout', '--quiet', '-b', 'otra')
    const enLaRama = guardar(raiz, { 'src/rama.ts': mala })
    git(raiz, 'checkout', '--quiet', '-b', 'mia', 'subido')
    guardar(raiz, { 'src/mia.ts': 'export {}\n' })
    git(raiz, 'merge', '--quiet', '--no-commit', 'otra')
    const union = guardar(raiz, { 'src/nuevo.ts': mala, 'src/a.ts': mala })
    const { avisos } = controlarCommits(raiz, 'subido..HEAD')
    expect(avisos.map((a) => [a.archivo, /en el commit (\w+)/.exec(a.regla)?.[1]])).toEqual([
      ['src/rama.ts', enLaRama], ['src/a.ts', union], ['src/nuevo.ts', union],
    ])
  })

  it('un enlace a otro sitio del disco', () => {
    const raiz = conLoSubido()
    symlinkSync(path.join(carpeta, 'fuera.md'), path.join(raiz, 'enlace.md'))
    guardar(raiz)
    borrar(raiz, 'enlace.md')
    guardar(raiz)
    expect(controlarCommits(raiz, 'subido..HEAD').avisos).toEqual([
      { control: 'archivos', archivo: 'enlace.md', regla: expect.stringMatching(/un enlace a otro sitio.*\(en el commit \w{7}\)$/) },
    ])
  })

  it('sus mensajes: ahí no puede haber ninguna dirección, ni siquiera el servidor si GitHub lo haría enlace', () => {
    const raiz = conLoSubido()
    const uno = guardar(raiz, {}, `Quitar ${DIRECCION}`)
    const dos = guardar(raiz, {}, `Un título\n\nSe coteja en ${SEDE}.`)
    guardar(raiz, {}, `Cambiar el servidor (${SIN_WWW})`)
    const regla = expect.stringMatching(/^dirección de la web de la Santa Sede en el mensaje de un commit/)
    expect(controlarCommits(raiz, 'subido..HEAD').avisos).toEqual([
      { control: 'direcciones', archivo: `mensaje del commit ${uno}`, linea: 1, columna: 8, regla },
      { control: 'direcciones', archivo: `mensaje del commit ${dos}`, linea: 3, columna: 14, regla },
    ])
  })

  it.each(['subido..HEAD', 'no-existe..HEAD', '--all', ''])('si no hay ninguno, no lo da por bueno: «%s»', (tramo) => {
    expect(controlarCommits(conLoSubido(), tramo)).toEqual({
      avisos: [{ control: 'archivos', archivo: tramo, regla: expect.stringContaining('no se ha revisado nada') }],
      revisados: { commits: 0, archivos: 0 },
    })
  })
})

describe('Controles · la orden «npm run controles»', () => {
  const lanzar = (raiz: string, ...pedido: string[]) => {
    for (const pieza of ['controles.mjs', 'controles']) cpSync(path.join(RAIZ, 'scripts', pieza), path.join(raiz, 'scripts', pieza), { recursive: true })
    // Desde otra carpeta, para comprobar que mira su proyecto y no donde se lanza.
    return spawnSync(process.execPath, [path.join(raiz, 'scripts/controles.mjs'), ...pedido], { cwd: tmpdir(), encoding: 'utf8' })
  }

  it.each<[string, Archivos, Archivos]>([
    ['direcciones', { 'src/mala.ts': `const u = '${DIRECCION}'\n` }, {}],
    ['bibliotecas y páginas leídas', { 'docs/tabla.csv': 'a,b' }, {}],
    ['la app construida', {}, { 'assets/app.js': 'const s="fuentes.invalid"' }],
  ])('un solo aviso, de %s, basta para que falle', (_, archivos, build) => {
    const { status, stdout } = lanzar(proyecto(archivos, build))
    expect(stdout).toMatch(/\nNO PASA: 1 aviso\n$/)
    expect(status).toBe(1)
  })

  it('con «--commits» revisa esos commits y no lo que hay ahora', () => {
    const raiz = proyecto({ 'src/mala.ts': `const u = '${DIRECCION}'\n` }, null)
    git(raiz, 'add', '--all')
    git(raiz, 'commit', '--quiet', '-m', 'uno')
    git(raiz, 'commit', '--quiet', '--allow-empty', '-m', 'dos')
    const malo = lanzar(raiz, '--commits', 'HEAD')
    expect(malo.stdout).toMatch(/^Commits revisados: 2\. Archivos que añaden o cambian: 4\.\n\nDIRECCIONES: 1 aviso\n/)
    expect(malo.stdout).toMatch(/\(en el commit \w{7}\)\n {4}src\/mala\.ts:1:12\n/)
    expect(malo.stdout).toMatch(/\nNO PASA: 1 aviso\n$/)
    expect(malo.status).toBe(1)
    const bueno = lanzar(raiz, '--commits', 'HEAD^..HEAD')
    expect(bueno.stdout).toMatch(/\nTODO BIEN\n$/)
    expect(bueno.status).toBe(0)
  })

  it.each(['--commits', '--comits a..b', '--commits a..b c', 'a..b'])('si no entiende lo que se le pide, no lo da por bueno: «%s»', (pedido) => {
    const { status, stdout, stderr } = lanzar(proyecto(), ...pedido.split(' '))
    expect({ status, stdout }).toEqual({ status: 1, stdout: '' })
    expect(stderr).toMatch(/^Uso: /)
  })

  it('si no hay nada que señalar, lo dice y termina bien', () => {
    const { status, stdout, stderr } = lanzar(proyecto())
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' })
    expect(stdout).toMatch(/^Revisados: \d+ archivos del proyecto y 2 de dist\/\.\n/)
    expect(stdout).toContain('TODO BIEN')
  })

  it('si hay algo, falla y dice archivo, línea y regla, sin copiar nada de lo que ha encontrado', () => {
    const pagina = `<html><body>Texto inventado que no debe salir</body></html>`
    const { status, stdout, stderr } = lanzar(proyecto({
      'src/mala.ts': `// uno\nconst u = '${DIRECCION}'\n`,
      'tests/datos/v1/pagina.json': JSON.stringify({ pagina }),
      [`docs/${SEDE}/nota.md`]: 'hola\n',
    }, { 'assets/app.js': 'const s="fuentes.invalid"' }))
    expect({ status, stderr }).toEqual({ status: 1, stderr: '' })
    expect(stdout).toMatch(/DIRECCIONES: 2 avisos\n(?:.*\n)*? {2}dirección de la web de la Santa Sede fuera de docs\/.*\n {4}src\/mala\.ts:2:12\n/)
    expect(stdout).toMatch(/BIBLIOTECAS Y PÁGINAS LEÍDAS: 1 aviso\n {2}parece una página web guardada.*\n {4}tests\/datos\/v1\/pagina\.json:1:12\n/)
    expect(stdout).toMatch(/APP CONSTRUIDA \(dist\/\): 1 aviso\n.*\n {4}dist\/assets\/app\.js:1:10\n/)
    expect(stdout).toContain('NO PASA: 4 avisos')
    expect(stdout).not.toContain('inventad')
    // GitHub haría pulsable el nombre de esa carpeta en el registro.
    expect(stdout).not.toContain(SEDE)
    expect(stdout).toContain('/nota.md')
  })
})

describe('.gitignore: páginas leídas y archivos de biblioteca (sección 10 del encargo)', () => {
  /** De estas rutas, las que ignora el .gitignore del proyecto. */
  const ignoradas = (rutas: string[]): string[] => {
    const raiz = proyecto({ '.gitignore': readFileSync(path.join(RAIZ, '.gitignore')) }, null)
    const { stdout } = spawnSync('git', ['check-ignore', '--no-index', '--stdin'], { cwd: raiz, input: rutas.join('\n'), encoding: 'utf8' })
    return stdout.split('\n').filter(Boolean)
  }

  it('las deja fuera, estén donde estén', () => {
    const rutas = [
      ...TERMINACIONES.map((t) => `algo.${t}`),
      ...TERMINACIONES.map((t) => `public/dentro/algo.${t}`),
      'paginas-leidas/pagina.html', 'tests/paginas-leidas/pagina.json', 'bibliotecas/parte.json',
      `${SEDE}/inventada/pagina.html`, `docs/${CEE}/biblia.html`,
      `docs/${SEDE.replaceAll('.', '_')}_inventada/pagina.md`, `${CEE.replaceAll('.', '-')}-biblia/pagina.md`,
      // (Otra web suya: el servidor acaba igual y empieza parecido.)
      `${SIN_WWW.replace(/\.va$/, 'inventada.va')}/pagina.md`,
    ]
    expect(ignoradas(rutas)).toEqual(rutas)
  })

  it('no se lleva por delante los archivos del programa que hablen de ellas', () => {
    expect(ignoradas([
      'src/datos/biblioteca.ts', 'src/ui/vistas/biblioteca.ts', 'src/biblioteca/partes.ts', 'tests/unit/biblioteca.test.ts',
      'docs/formato-biblioteca.md', 'scripts/lector/paginas.mjs', 'tests/datos/v1/copia.json', 'index.html', 'public/favicon.svg',
      'src/datos/bd.ts', 'scripts/controles.mjs',
      'tests/datos/concilio-vaticano-ii/plantilla.json', 'scripts/lector/vaticano/lista.mjs', `docs/${CEE.slice(4, -3)}/nota.md`,
    ])).toEqual([])
  })
})
