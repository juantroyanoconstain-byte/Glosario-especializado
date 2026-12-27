// @ts-check
/**
 * Qué clase de archivos puede haber en el proyecto y en la app publicada, y si cada uno es lo que dice ser.
 *
 * Las bibliotecas de documentos y las páginas leídas de las dos webs solo van en los aparatos del dueño y en su almacén
 * privado (encargo de la versión 2, secciones 5 y 10). Como podrían llegar con cualquier nombre, las listas de aquí son
 * cerradas: lo que no está en ellas no pasa, y añadir algo es una decisión que se toma a propósito.
 *
 * Lo que esto no ve: el texto de un documento copiado en un archivo corriente, sin sus etiquetas o con muy pocas. Eso lo
 * busca el control de fragmentos del almacén privado, que es el que tiene los textos para comparar.
 */
import { base64De, buscar } from './direcciones.mjs'

/** @typedef {import('./direcciones.mjs').Vista} Vista */
/** @typedef {'texto' | 'datos' | 'pagina' | 'imagen' | 'letra'} Clase */
/** @typedef {{ regla: string, sitio?: number }} Problema */

/** Nadie necesita aquí un archivo así de grande; una parte de la biblioteca, sí. */
const TAMANO_MAXIMO = 1_000_000

/** Desde cuántas etiquetas (</p>, </td>… o <p>, <br>…) un texto es un trozo de página, y no código que escribe un poco. */
const MUCHAS_ETIQUETAS = 20

/** Los archivos admitidos en el proyecto. @type {[RegExp, Clase][]} */
const DEL_PROYECTO = [
  [/^(?:\.gitignore|\.nvmrc|package\.json|package-lock\.json|tsconfig\.json)$/, 'datos'],
  [/^index\.html$/, 'pagina'],
  [/\.(?:ts|mjs|md)$/, 'texto'],
  [/\.(?:css|svg)$/, 'datos'],
  [/^\.github\/workflows\/[^/]+\.yml$/, 'datos'],
  // Lo que dejó la 1.0.0. En ninguna otra carpeta: una parte de una biblioteca es también un .json. Si unas pruebas
  // necesitan otros datos, su carpeta se añade aquí, a propósito.
  [/^tests\/datos\/v1\/[^/]+\.json$/, 'datos'],
  [/^(?:public|docs)\/.+\.png$/, 'imagen'],
  // Las letras de la app (fase 1) y sus licencias, que se publican con ella.
  [/^src\/ui\/letras\/[^/]+\.woff2$/, 'letra'],
  [/^public\/licencias\/[^/]+\.txt$/, 'datos'],
]

/** Los admitidos en dist/ (rutas desde dist/). Sin «.map»: llevaría dentro el código con sus comentarios. @type {[RegExp, Clase][]} */
const DE_LA_BUILD = [
  [/^index\.html$/, 'pagina'],
  [/\.js$/, 'texto'],
  [/\.(?:css|svg|webmanifest)$/, 'datos'],
  [/\.png$/, 'imagen'],
  [/\.woff2$/, 'letra'],
  [/^licencias\/[^/]+\.txt$/, 'datos'],
]

/**
 * Terminaciones de bibliotecas, de archivos comprimidos y de páginas guardadas. Ninguna está en las listas de arriba:
 * esta solo sirve para explicarlo mejor y para comprobar que .gitignore las ignora todas.
 */
export const DE_BIBLIOTECA_O_PAGINA = [
  'biblioteca', 'gbib', 'jsonl', 'ndjson', 'sqlite', 'sqlite3', 'db', 'bin',
  'gz', 'tgz', 'br', 'zst', 'xz', 'bz2', 'lz4', 'zip', '7z', 'rar', 'tar',
  'htm', 'mht', 'mhtml', 'warc', 'pdf', 'epub',
]

/** Cómo empieza por dentro cada clase de archivo que no puede estar, se llame como se llame. @type {[string, RegExp][]} */
export const FIRMAS = [
  ['gzip', /^\x1f\x8b\x08[\0-\x1f]/],
  ['zstd', /^\x28\xb5\x2f\xfd/],
  ['xz', /^\xfd7zXZ\0/],
  ['bzip2', /^BZh[1-9]1AY&SY/],
  ['lz4', /^\x04\x22\x4d\x18/],
  ['zip', /^PK(?:\x03\x04|\x05\x06|\x07\x08)/],
  ['7z', /^7z\xbc\xaf\x27\x1c/],
  ['rar', /^Rar!\x1a\x07/],
  ['tar', /^[^]{257}ustar/],
  ['SQLite', /^SQLite format 3\0/],
  ['PDF', /^%PDF-/],
  // Las bibliotecas que se ensayaron en la fase 0.
  ['biblioteca', /^GLBIB/],
]

/** @param {Buffer} bytes */
const firmaDe = (bytes) => FIRMAS.find(([, firma]) => firma.test(bytes.toString('latin1', 0, 300)))?.[0]

/** @param {string} ruta desde la raíz del proyecto o desde dist/ @param {boolean} enBuild @returns {Clase | undefined} */
export const claseDe = (ruta, enBuild) => (enBuild ? DE_LA_BUILD : DEL_PROYECTO).find(([patron]) => patron.test(ruta))?.[1]

// ---------------------------------------------------------------------------
// ¿Es lo que dice ser?
// ---------------------------------------------------------------------------

/** Los trozos de un PNG que son la imagen. Los demás llevan texto o datos sueltos (tEXt, iTXt, eXIf…). */
const TROZOS_DE_PNG = new Set(
  ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'sBIT', 'sRGB', 'bKGD', 'pHYs', 'hIST', 'tIME'],
)

/** @param {Buffer} bytes @returns {string | undefined} */
function problemaDeImagen(bytes) {
  if (bytes.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') return 'se llama .png y no es una imagen PNG'
  for (let i = 8; i + 12 <= bytes.length; ) {
    const largo = bytes.readUInt32BE(i)
    const trozo = bytes.toString('latin1', i + 4, i + 8)
    if (!TROZOS_DE_PNG.has(trozo)) return 'la imagen lleva dentro datos que no son la imagen: guárdala otra vez sin ellos'
    i += 12 + largo
    if (trozo === 'IEND') return i === bytes.length ? undefined : 'hay algo más pegado detrás de la imagen'
  }
  return 'la imagen está cortada'
}

/** @param {Buffer} bytes @returns {string | undefined} */
function problemaDeLetra(bytes) {
  const esLetra = bytes.length > 48 && bytes.toString('latin1', 0, 4) === 'wOF2'
  // La propia letra dice cuánto ocupa: si sobra algo, no es solo una letra.
  return esLetra && bytes.readUInt32BE(8) === bytes.length ? undefined : 'se llama .woff2 y no es (o no es solo) una letra'
}

/** @param {Buffer} bytes @param {boolean} enBuild @returns {string | undefined} */
function problemaDeTexto(bytes, enBuild) {
  let texto
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return 'no es texto (UTF-8): parece un archivo de datos con otro nombre'
  }
  // El JavaScript de la build sí lleva algún carácter de control suelto (la app separa claves con ellos).
  return !enBuild && /[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(texto)
    ? 'lleva caracteres que un texto no tiene: parece un archivo de datos con otro nombre'
    : undefined
}

const ES_PAGINA = String.raw`<(?:!doctype\s+html|html|head|body)(?![\w-])`
/** Por delante puede llevar comentarios (cada uno acaba en su primer «-->»: si no, con muchos no terminaría nunca). */
const EMPIEZA_COMO_PAGINA = new RegExp(String.raw`^\s*(?:(?:<\?[^>]*>|<!--(?:(?!-->)[^])*-->)\s*)*${ES_PAGINA}`, 'gi')
const PAGINA_DENTRO = new RegExp(String.raw`${ES_PAGINA}|</(?:html|head|body)\s*>`, 'gi')
const CIERRES =
  /<\/(?:p|div|font|span|a|b|i|u|em|strong|sup|sub|h[1-6]|li|ul|ol|dd|dt|dl|td|th|tr|tbody|table|center|blockquote|section|article|main|header|footer|nav)\s*>/gi
/** Las que muchas páginas, sobre todo las antiguas, abren y no cierran. */
const SIN_CERRAR = /<(?:p|br|hr|li|dd|dt|td|th|tr)(?:\s[^<>]*)?\/?>/gi

/**
 * HTML que no es la página de la app.
 * @param {Clase} clase @param {Vista[]} formas @returns {Problema | undefined}
 */
function paginaGuardada(clase, formas) {
  const regla = 'parece una página web guardada, entera o en parte: solo puede estar la de la app'
  for (const etiquetas of [CIERRES, SIN_CERRAR]) {
    const halladas = buscar(formas, etiquetas)
    if (halladas.length >= MUCHAS_ETIQUETAS) return { regla, sitio: halladas[0]?.desde }
  }
  if (clase === 'pagina') {
    return buscar(formas, /\sid="app"/g).length === 1 ? undefined : { regla }
  }
  // Un programa puede escribir una página pequeña (scripts/generar-iconos.mjs) y un documento, nombrar sus etiquetas.
  const [hallada] = buscar(formas, clase === 'texto' ? EMPIEZA_COMO_PAGINA : PAGINA_DENTRO)
  return hallada && { regla, sitio: hallada.desde }
}

/** Una dirección que no es de este aparato ni de un dominio «.invalid». */
const DIRECCION_DE_VERDAD =
  /(?:https?:[/\\]{2}|(?<![\p{L}\p{N}.-])www\.)(?=[\p{L}\p{N}])(?!(?:(?:[\p{L}\p{N}-]+\.)*invalid|localhost|127\.0\.0\.1)(?![\p{L}\p{N}.-]))/giu

/**
 * Los problemas de un archivo.
 * @param {string} ruta desde la raíz del proyecto o desde dist/
 * @param {Buffer} bytes
 * @param {Vista[]} formas su texto, tal cual y descifrado
 * @param {boolean} enBuild
 * @returns {Problema[]}
 */
export function problemasDelArchivo(ruta, bytes, formas, enBuild) {
  /** @type {Problema[]} */
  const problemas = []
  const clase = claseDe(ruta, enBuild)
  const terminacion = /\.([^./]+)$/.exec(ruta)?.[1]?.toLowerCase() ?? ''

  if (clase === undefined) {
    problemas.push({
      regla: DE_BIBLIOTECA_O_PAGINA.includes(terminacion)
        ? 'por su nombre es una biblioteca, un archivo comprimido o una página guardada: aquí no puede estar'
        : `no está en la lista cerrada de archivos admitidos (${enBuild ? 'DE_LA_BUILD' : 'DEL_PROYECTO'}, en scripts/controles/archivos.mjs)`,
    })
  }
  if (bytes.length > TAMANO_MAXIMO) {
    problemas.push({ regla: `pesa más de 1 MB: ${clase === 'imagen' || clase === 'letra' ? 'redúcela' : 'parece una biblioteca'}` })
  }

  const firma = firmaDe(bytes)
  if (firma !== undefined) {
    problemas.push({ regla: `por dentro es un archivo de otra clase (${firma}), se llame como se llame` })
  } else {
    const problema =
      clase === 'imagen' ? problemaDeImagen(bytes)
      : clase === 'letra' ? problemaDeLetra(bytes)
      // Si no está en la lista, ya no pasa: que no sea un texto no es otro problema (una foto .jpg no lo es, y está bien).
      : clase === undefined ? undefined
      : problemaDeTexto(bytes, enBuild)
    if (problema !== undefined) problemas.push({ regla: problema })
  }

  const escondido = base64De(formas).find(({ bytes: b }) => firmaDe(b) !== undefined)
  if (escondido) {
    problemas.push({ regla: 'lleva incrustado un archivo comprimido o una biblioteca', sitio: escondido.desde })
  }
  if (clase !== 'imagen' && clase !== 'letra') {
    const pagina = paginaGuardada(clase ?? 'datos', formas)
    if (pagina) problemas.push(pagina)
  }
  if (!enBuild && /^tests\/datos\/.+\.json$/.test(ruta)) {
    for (const { desde } of buscar(formas, DIRECCION_DE_VERDAD)) {
      problemas.push({ regla: 'datos de prueba con una dirección que no es de un dominio «.invalid»', sitio: desde })
    }
  }
  return problemas
}
