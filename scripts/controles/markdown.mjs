// @ts-check
/**
 * Dice si GitHub enseñaría un trozo de un documento con formato de código, que es lo único que no vuelve enlace.
 *
 * Es más estricto que GitHub a propósito: ante cualquier cosa que pudiera leerse de dos maneras (una comilla suelta más
 * arriba, HTML, un bloque dentro de una lista…) contesta que no. Lo que acepta es lo sencillo:
 * - entre comillas invertidas abiertas y cerradas en la misma línea y, si es una tabla, en la misma celda;
 * - dentro de un bloque ``` pegado al margen, de un tipo que GitHub enseña tal cual, y cerrado.
 */

/** @typedef {'codigo' | 'fuera' | 'dudoso'} Lugar */

/** Tipos de bloque que GitHub enseña tal cual. Otros («mermaid», «geojson»…) los dibuja, y el dibujo lleva enlaces. */
const TIPOS_DE_BLOQUE = new Set([
  '', 'text', 'txt', 'json', 'js', 'mjs', 'ts', 'javascript', 'typescript', 'html', 'css', 'xml', 'svg', 'yaml', 'yml',
  'sh', 'bash', 'shell', 'console', 'diff', 'md', 'markdown', 'py', 'python', 'sql',
])

/** Lo que puede ir antes de lo que de verdad dice una línea: sangría, citas, listas y notas al pie. */
const PRINCIPIO = String.raw`^(?:[ \t>*+\-\d.)]|\[\^[^\]]*\]:)*`

const EMPIEZA_CON_HTML = new RegExp(`${PRINCIPIO}<[a-z/!?]`, 'i')
/** «[texto]: dirección»: lo que sigue, aquí o en la línea de abajo, es a donde lleva un enlace. */
const DEFINE_UN_ENLACE = new RegExp(`${PRINCIPIO}\\[(?!\\^[^\\]\\s])(?:[^\\]\\\\]|\\\\.)*\\]:`)
/** Un bloque que no está pegado al margen: según dónde esté la lista o la cita, acaba en un sitio o en otro. */
const BLOQUE_METIDO = new RegExp(`${PRINCIPIO}(?:\`{3,}(?!.*\`)|~{3,})`)

/** HTML que no acaba en la primera línea en blanco, sino donde se cierra: [cómo empieza, cómo acaba]. */
const HTML_LARGO = /** @type {const} */ ([
  ['<!--', '-->'],
  ['<\\?', '\\?>'],
  ['<!\\[CDATA\\[', '\\]\\]>'],
  ['<![a-z]', '>'],
  ['<(?:pre|script|style|textarea)(?![\\w-])', '</(?:pre|script|style|textarea)>'],
]).map(([empieza, acaba]) => ({ empieza: new RegExp(PRINCIPIO + empieza, 'i'), acaba: new RegExp(acaba, 'i') }))

/** @param {string} linea */
const quedaHtmlAbierto = (linea) =>
  HTML_LARGO.some(({ empieza, acaba }) => {
    const principio = empieza.exec(linea)?.[0]
    return principio !== undefined && !acaba.test(linea.slice(principio.length))
  })

/** Una etiqueta entera, un comentario o un enlace «<https://…>»: dentro, las comillas invertidas no cuentan. */
const ETIQUETA =
  /<(?:[a-z][\w-]*(?:\s+[\w:.-]+(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?|\/[a-z][\w-]*\s*|!--.*?--|\?.*?\?|[a-z][a-z\d+.-]{1,31}:[^\s<>]*)>/iy

/**
 * Los tramos de código de una línea, leída sola y como la lee GitHub: de izquierda a derecha, y gana lo que empieza
 * antes. `duda`: el primer sitio de lo que queda sin cerrar y podría cambiar lo que viene detrás, también en las líneas
 * siguientes: una comilla invertida, una etiqueta o el «$» de una fórmula.
 * @param {string} linea
 */
function leerLinea(linea) {
  /** @type {{ desde: number, hasta: number }[]} */
  const codigo = []
  let duda = Infinity
  for (let i = 0; i < linea.length; ) {
    if (linea[i] === '\\') {
      i += 2
    } else if (linea[i] === '`') {
      const comillas = largoDe(linea, i)
      let fin = linea.indexOf('`', i + comillas)
      while (fin !== -1 && largoDe(linea, fin) !== comillas) fin = linea.indexOf('`', fin + largoDe(linea, fin))
      if (fin === -1) duda = Math.min(duda, i)
      else codigo.push({ desde: i + comillas, hasta: fin })
      i = (fin === -1 ? i : fin) + comillas
    } else if (linea[i] === '<' && /[a-z/!?]/i.test(linea[i + 1] ?? '')) {
      ETIQUETA.lastIndex = i
      const etiqueta = ETIQUETA.exec(linea)?.[0]
      if (etiqueta === undefined || etiqueta.includes('`')) duda = Math.min(duda, i)
      i += etiqueta?.length ?? 1
    } else {
      if (linea[i] === '$') duda = Math.min(duda, i)
      i++
    }
  }
  return { codigo, duda }
}

/** Cuántas comillas invertidas seguidas hay desde un sitio. @param {string} linea @param {number} i */
function largoDe(linea, i) {
  let n = 0
  while (linea[i + n] === '`') n++
  return n
}

/** @param {string} linea @param {number} desde @param {number} hasta @returns {Lugar} */
function lugarEnLinea(linea, desde, hasta) {
  const { codigo, duda } = leerLinea(linea)
  if (duda < desde) return 'dudoso'
  const tramo = codigo.find((c) => c.desde <= desde && hasta <= c.hasta)
  // En [texto](`dirección`) las comillas son parte del enlace.
  return tramo === undefined || /\]\(\s*<?`+$/.test(linea.slice(0, tramo.desde)) ? 'fuera' : 'codigo'
}

/** Las celdas de una fila: GitHub las corta en cada «|», también dentro del código. @param {string} linea */
function celdasDe(linea) {
  const celdas = []
  let desde = 0
  for (let i = 0; i <= linea.length; i++) {
    if (linea[i] === '\\' && i + 1 < linea.length) i++
    else if (i === linea.length || linea[i] === '|') {
      celdas.push({ desde, hasta: i })
      desde = i + 1
    }
  }
  return celdas
}

/** @param {string} texto */
function lineasDe(texto) {
  const lineas = []
  let desde = 0
  for (const salto of [...texto.matchAll(/\r\n|\n|\r/g), null]) {
    const hasta = salto?.index ?? texto.length
    lineas.push({ desde, hasta, texto: texto.slice(desde, hasta) })
    desde = hasta + (salto?.[0].length ?? 0)
  }
  return lineas
}

/**
 * Prepara un documento y devuelve la función que dice cómo se ve cada trozo suyo.
 * @param {string} documento
 * @returns {(desde: number, hasta: number) => Lugar}
 */
export function comoSeVe(documento) {
  const lineas = lineasDe(documento)
  /** @type {('normal' | 'blanca' | 'codigo' | 'dudosa')[]} */
  const clases = lineas.map(() => 'dudosa')
  const texto = (/** @type {number} */ i) => lineas[i]?.texto ?? ''

  /** ¿Empieza con HTML alguna línea de las que van pegadas encima de esta (contándola)? */
  const conHtml = (/** @type {number} */ i) => {
    for (let j = i; j >= 0 && (j === i || clases[j] === 'normal'); j--) {
      if (EMPIEZA_CON_HTML.test(texto(j))) return true
    }
    return false
  }

  // Una cabecera «---» al principio la enseña GitHub como una tabla: del resto del documento ya no nos fiamos.
  let deFiar = !/^\ufeff?---\s*$/.test(texto(0))
  /** @type {{ linea: number, signos: string, tipo: string } | null} */
  let bloque = null
  for (let i = 0; i < lineas.length && deFiar; i++) {
    const linea = texto(i)
    if (bloque !== null) {
      const cierre = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(linea)?.[1] ?? ''
      if (cierre[0] === bloque.signos[0] && cierre.length >= bloque.signos.length) {
        if (TIPOS_DE_BLOQUE.has(bloque.tipo)) clases.fill('codigo', bloque.linea + 1, i)
        bloque = null
      }
      continue
    }
    const abre = /^(`{3,}(?!.*`)|~{3,})\s*([^\s{]*)/.exec(linea)
    if (abre !== null && !conHtml(i)) {
      bloque = { linea: i, signos: abre[1] ?? '', tipo: (abre[2] ?? '').toLowerCase() }
    } else if (BLOQUE_METIDO.test(linea) || quedaHtmlAbierto(linea)) {
      deFiar = false
    } else {
      clases[i] = /^[ \t]*$/.test(linea) ? 'blanca' : 'normal'
    }
  }

  return (desde, hasta) => {
    const i = lineas.findLastIndex((l) => l.desde <= desde)
    const ultima = lineas.findLastIndex((l) => l.desde < hasta)
    if (clases.slice(i, ultima + 1).every((c) => c === 'codigo')) return 'codigo'
    const linea = lineas[i]
    if (linea === undefined || clases[i] !== 'normal' || conHtml(i)) return 'dudoso'
    if (DEFINE_UN_ENLACE.test(linea.texto)) return 'dudoso'
    // Una comilla sin cerrar más arriba, en el mismo párrafo, se casaría con la que abre este trozo.
    for (let j = i - 1; j >= 0 && clases[j] === 'normal'; j--) {
      if (leerLinea(texto(j)).duda !== Infinity || DEFINE_UN_ENLACE.test(texto(j))) return 'dudoso'
    }
    const [a, b] = [desde - linea.desde, hasta - linea.desde]
    const lugar = lugarEnLinea(linea.texto, a, b)
    if (lugar !== 'codigo') return lugar
    const celda = celdasDe(linea.texto).find((c) => c.desde <= a && b <= c.hasta)
    if (celda === undefined) return 'fuera'
    return lugarEnLinea(linea.texto.slice(celda.desde, celda.hasta), a - celda.desde, b - celda.desde)
  }
}
