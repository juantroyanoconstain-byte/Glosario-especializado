// @ts-check
/**
 * Encuentra direcciones de la web de la Santa Sede y de la Conferencia Episcopal aunque no estén escritas tal cual: con
 * «%2F», «\/» o «&#47;», en letras anchas, a trozos unidos con «+», dentro de un texto en base64…
 *
 * Dice dónde están, nunca qué ponen: el resultado se enseña en registros públicos.
 *
 * Es para descuidos (copiar y pegar, convertir, incrustar). A quien quiera esconder una dirección a propósito,
 * calculándola letra a letra, no lo puede descubrir nadie leyendo el archivo.
 */
import { Buffer } from 'node:buffer'

/**
 * Un texto a medio descifrar. `sitios` dice, de cada carácter, de qué sitio del original sale; null: es el original.
 * @typedef {{ texto: string, sitios: Int32Array | null }} Vista
 */

/**
 * Un hallazgo. `desde` y `hasta` son sitios del texto original.
 * - `conRuta`: es la dirección de una página (lleva algo detrás del servidor), no solo el nombre del servidor.
 * - `pulsable`: empieza por «//» o «www.», así que GitHub la volvería un enlace aunque no lleve ruta.
 * @typedef {{ web: Web, desde: number, hasta: number, conRuta: boolean, pulsable: boolean }} Direccion
 * @typedef {'santa-sede' | 'conferencia'} Web
 */

// ---------------------------------------------------------------------------
// Las muchas formas de escribir lo mismo
// ---------------------------------------------------------------------------

/**
 * Cambia lo que diga `cambio` sin perder de qué sitio del original sale cada carácter.
 * @param {Vista} vista
 * @param {RegExp} patron
 * @param {(...grupos: string[]) => string} cambio
 * @returns {Vista} la misma, si no había nada que cambiar
 */
function cambiar(vista, patron, cambio) {
  const { texto, sitios } = vista
  const sitio = (/** @type {number} */ i) => (sitios === null ? i : /** @type {number} */ (sitios[i]))
  const cambios = []
  let largo = texto.length
  for (const m of texto.matchAll(patron)) {
    const nuevo = cambio(...m)
    if (nuevo === m[0]) continue
    cambios.push({ desde: m.index, hasta: m.index + m[0].length, nuevo })
    largo += nuevo.length - m[0].length
  }
  if (cambios.length === 0) return vista

  const nuevos = new Int32Array(largo)
  const trozos = []
  let puestos = 0
  let leidos = 0
  const copiarHasta = (/** @type {number} */ fin) => {
    trozos.push(texto.slice(leidos, fin))
    for (; leidos < fin; leidos++) nuevos[puestos++] = sitio(leidos)
  }
  for (const { desde, hasta, nuevo } of cambios) {
    copiarHasta(desde)
    trozos.push(nuevo)
    nuevos.fill(sitio(desde), puestos, puestos + nuevo.length)
    puestos += nuevo.length
    leidos = hasta
  }
  copiarHasta(texto.length)
  return { texto: trozos.join(''), sitios: nuevos }
}

/** Lo que no se ve: caracteres de control (los bytes nulos de un UTF-16), guiones blandos, espacios de ancho cero… */
const INVISIBLES = /[\p{Cf}\u034f\u115f\u1160\u180b-\u180d\u3164\ufe00-\ufe0f\uffa0\0-\u0008\u000e-\u001f\u007f]+/gu

/** «\/», «\u002F», «\u{2f}», «\x2F», «\57», una barra al final de la línea… */
const ESCAPES =
  /\\(?:u\{([0-9a-f]{1,6})\}|u([0-9a-f]{4})|x([0-9a-f]{2})|([0-3][0-7]{0,2}|[4-7][0-7]?)|(\r\n|[\s\S]))/giu
/** @type {Record<string, string>} */
const LETRAS_DE_ESCAPE = { n: '\n', r: '\r', t: '\t', b: ' ', f: ' ', v: ' ', '\n': '', '\r': '', '\r\n': '' }

/** «&#47;», «&#x2F;», «&sol;»… (con números, el punto y coma no es obligatorio). */
const ENTIDADES = /&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,16}));?/giu
const NOMBRES_DE_ENTIDAD = new Map(Object.entries({
  amp: '&', sol: '/', bsol: '\\', period: '.', colon: ':', quest: '?', num: '#', percnt: '%', commat: '@',
  lt: '<', gt: '>', quot: '"', apos: "'", lsqb: '[', lbrack: '[', rsqb: ']', rbrack: ']', lpar: '(', rpar: ')',
  shy: '', zerowidthspace: '', nobreak: '', zwj: '', zwnj: '', lrm: '', rlm: '',
}))

/** «%2F»; si está dos veces («%252F»), se deshace en otra vuelta. */
const PORCENTAJES = /(?:%[0-9a-f]{2})+/gi

/** Puntos y barras de otros alfabetos: el navegador, o quien lee, los toma por los de siempre. */
/** @type {Record<string, string>} */
const PARECIDOS = { '。': '.', '｡': '.', '⁄': '/', '∕': '/', '⧸': '/', '╱': '/' }

/** @param {number} codigo @param {string} original */
const caracter = (codigo, original) => (codigo <= 0x10ffff ? String.fromCodePoint(codigo) : original)

/** @param {string} grupo */
function sinPorcentajes(grupo) {
  try {
    return decodeURIComponent(grupo)
  } catch {
    return grupo.replace(/%([0-7][0-9a-f])/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  }
}

/**
 * Quita una capa de cada disfraz.
 * @param {Vista} vista
 * @param {boolean} conEscapes las barras invertidas, ¿son de un programa («\/») o de una ruta («va\content»)?
 */
function descifrar(vista, conEscapes) {
  let v = cambiar(vista, INVISIBLES, () => '')
  if (conEscapes) {
    v = cambiar(v, ESCAPES, (todo, llaves, u, x, octal, otro) => {
      if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8))
      if (otro !== undefined) return LETRAS_DE_ESCAPE[otro] ?? otro
      return caracter(parseInt(/** @type {string} */ (llaves ?? u ?? x), 16), /** @type {string} */ (todo))
    })
  }
  v = cambiar(v, ENTIDADES, (todo, hex, decimal, nombre) => {
    if (nombre !== undefined) return NOMBRES_DE_ENTIDAD.get(nombre.toLowerCase()) ?? /** @type {string} */ (todo)
    return caracter(hex !== undefined ? parseInt(hex, 16) : Number(decimal), /** @type {string} */ (todo))
  })
  v = cambiar(v, PORCENTAJES, (grupo) => sinPorcentajes(/** @type {string} */ (grupo)))
  // Letras anchas, redondeadas, en negrita matemática…: el navegador las convierte en las normales.
  v = cambiar(v, /[^\0-\x7f]/gu, (c) => PARECIDOS[/** @type {string} */ (c)] ?? /** @type {string} */ (c).normalize('NFKC'))
  // «vatican[.]va», «vatican (punto) va», «https[:]//», «hxxps».
  v = cambiar(v, /\s?[[({]\s?(?:\.|dot|punto)\s?[\])}]\s?/gi, () => '.')
  v = cambiar(v, /[[({]\s?(:|:?\/{1,2})\s?[\])}]/g, (_, signo) => /** @type {string} */ (signo))
  v = cambiar(v, /hxxp/gi, () => 'http')
  // 'a' + 'b'  y  `${'a'}b`
  v = cambiar(v, /["'`]\s*\+\s*["'`]|\$\{\s*["'`]|["'`]\s*\}/g, () => '')
  return v
}

/**
 * El texto tal cual y cada paso de descifrarlo. Se busca en todos: lo que en uno se rompe, en otro se ve entero.
 * @param {string} texto
 * @returns {Vista[]}
 */
export function vistas(texto) {
  const original = { texto, sitios: null }
  /** @type {Set<Vista>} */
  const todas = new Set([original])
  for (const conEscapes of texto.includes('\\') ? [true, false] : [true]) {
    /** @type {Vista} */
    let ultima = original
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      const siguiente = descifrar(ultima, conEscapes)
      if (siguiente === ultima) break
      ultima = siguiente
      todas.add(ultima)
    }
    // Con etiquetas por medio: las páginas cortan las direcciones largas con <wbr>.
    todas.add(cambiar(ultima, /<\/?[a-z][^<>]{0,300}>|`+(?=\/[\p{L}\p{N}])/giu, () => ''))
  }
  return [...todas]
}

/**
 * Los sitios del texto original donde aparece un patrón, en cualquiera de sus formas y sin repetir.
 * @param {Vista[]} formas
 * @param {RegExp} patron con la marca «g»
 * @returns {{ desde: number, hasta: number }[]}
 */
export function buscar(formas, patron) {
  const sitios = formas.flatMap((v) => [...v.texto.matchAll(patron)].map((m) => tramo(v, m.index, m.index + m[0].length)))
  return juntar(sitios.map((s) => ({ ...s, clase: '' })), () => {}).map(({ desde, hasta }) => ({ desde, hasta }))
}

/** @param {Vista} v @param {number} desde @param {number} hasta */
function tramo(v, desde, hasta) {
  if (v.sitios === null) return { desde, hasta }
  const s = v.sitios
  const primero = s[desde] ?? 0
  // El final es donde empieza lo siguiente: así un «\u002F» del final entra entero.
  return { desde: primero, hasta: Math.max(s[hasta] ?? (s[hasta - 1] ?? primero) + 1, primero + 1) }
}

/**
 * Junta los que se pisan: son el mismo, visto de varias formas.
 * @template {{ desde: number, hasta: number, clase: string }} T
 * @param {T[]} lista
 * @param {(a: T, b: T) => void} unir
 * @returns {T[]}
 */
function juntar(lista, unir) {
  /** @type {T[]} */
  const final = []
  for (const uno of [...lista].sort((a, b) => a.desde - b.desde || b.hasta - a.hasta)) {
    const anterior = final.findLast((f) => f.clase === uno.clase)
    if (anterior === undefined || uno.desde >= anterior.hasta) {
      final.push({ ...uno })
      continue
    }
    anterior.hasta = Math.max(anterior.hasta, uno.hasta)
    unir(anterior, uno)
  }
  return final
}

// ---------------------------------------------------------------------------
// Las dos webs
// ---------------------------------------------------------------------------

const L = String.raw`[\p{L}\p{N}-]`
/** Ahí acaba el servidor: «vatican.va.ejemplo.invalid» es de otro. */
const FIN = String.raw`(?!${L}|\.[\p{L}\p{N}])`

/** @type {[Web, RegExp][]} */
const SERVIDORES = [
  // El servidor, o el de otra web suya que empiece igual, lleve lo que lleve delante; y las copias de los traductores.
  ['santa-sede', new RegExp(String.raw`(?:vatican${L}*\.va|(?:www-)?vatican-va(?:\.${L}+)+)${FIN}`, 'giu')],
  // Cualquier otra web acabada en «.va», si lleva «//» o «www.»: sin eso, en un programa «x.va» es otra cosa.
  [
    'santa-sede',
    new RegExp(
      String.raw`(?<=[/\\]{2}(?:[^\s/\\"'${'`'}<>@]{0,80}@)?|(?<!${L})www\.)(?:${L}{1,63}\.){1,6}va${FIN}`,
      'giu',
    ),
  ],
  [
    'conferencia',
    new RegExp(String.raw`(?:conferenciaepiscopal\.es|(?:www-)?conferenciaepiscopal-es(?:\.${L}+)+)${FIN}`, 'giu'),
  ],
]

/** Una de las dos webs en el nombre de un archivo o de una carpeta, como la deja un programa que guarda páginas. */
export const WEB_EN_UN_NOMBRE = new RegExp(
  String.raw`(?:vatican${L}*[._-]va|conferenciaepiscopal[._-]es)(?![\p{L}\p{N}])`,
  'iu',
)

/** Carpetas de la web de la Santa Sede donde están sus documentos. */
const CARPETAS = 'content|archive|holy_father|roman_curia|news_services|liturgical_year|jubilee_2000|libreria_editrice'

/** Lo que puede ir delante del servidor: «https://», «//», «usuario@», «www.», «press.»… */
const DELANTE = /(?:(?:[a-z][a-z\d+.-]*:)?[/\\]{2,}(?:[^\s/\\"'`<>@]*@)?)?(?:[\p{L}\p{N}-]+\.)*$/iu

/**
 * Lo que va detrás si es la dirección de una página: una barra (con o sin puerto), una pregunta o un ancla.
 * Con la barra al revés hay que distinguir «va\content» de un salto de línea escrito «va\n».
 */
const DETRAS = new RegExp(
  String.raw`^\.?(?::\d*)?(?:/|\\{1,2}(?:(?:${CARPETAS})|(?![nrtbfvux0])[\p{L}\p{N}])|[?#][\p{L}\p{N}/%])[^\s"'${'`'}<>|]*`,
  'iu',
)

/** La ruta de un documento, sola, con la barra de delante o sin ella: solo habría que ponerle el nombre del servidor. */
const RUTA_SUELTA = new RegExp(
  String.raw`(?:(?<![\p{L}\p{N}])[/\\]{1,2}|(?<![\p{L}\p{N}_./\\-]))(?:${CARPETAS})[/\\]{1,2}[^\s"'${'`'}<>]*?\.(?:html?|pdf)(?![\p{L}\p{N}])`,
  'giu',
)

/** Un tramo largo en base64, en una línea o en varias (así van las imágenes y los mapas de código incrustados). */
const BASE64 = /[A-Za-z0-9+/_-]{24,}(?:\r?\n[ \t]*[A-Za-z0-9+/_-]{4,})*={0,2}/g

/**
 * Lo que esconden los tramos en base64 de un texto. No sabe dónde empieza cada uno, así que prueba los cuatro comienzos.
 * @param {Vista[]} formas
 * @returns {{ desde: number, hasta: number, bytes: Buffer }[]}
 */
export function base64De(formas) {
  return formas.flatMap((v) =>
    [...v.texto.matchAll(BASE64)].flatMap((m) =>
      [0, 1, 2, 3].map((i) => ({
        ...tramo(v, m.index, m.index + m[0].length),
        bytes: Buffer.from(m[0].slice(i), 'base64'),
      })),
    ),
  )
}

/**
 * Todas las direcciones de las dos webs que hay en un texto, en el orden en que aparecen.
 * @param {Vista[]} formas lo que da `vistas`
 * @param {number} [capas] cuántas veces puede ir un base64 dentro de otro
 * @returns {Direccion[]}
 */
export function buscarDirecciones(formas, capas = 2) {
  /** @type {(Direccion & { clase: string })[]} */
  const halladas = []
  const apuntar = (/** @type {Direccion} */ d) => halladas.push({ ...d, clase: d.web })

  for (const v of formas) {
    for (const [web, servidor] of SERVIDORES) {
      for (const m of v.texto.matchAll(servidor)) {
        const fin = m.index + m[0].length
        const delante = DELANTE.exec(v.texto.slice(Math.max(0, m.index - 300), m.index))?.[0] ?? ''
        const detras = DETRAS.exec(v.texto.slice(fin, fin + 2000))?.[0] ?? ''
        apuntar({
          web,
          ...tramo(v, m.index - delante.length, fin + detras.length),
          conRuta: detras !== '',
          pulsable: /[/\\]{2}|(?:^|[@.])www\./i.test(delante),
        })
      }
    }
    for (const m of v.texto.matchAll(RUTA_SUELTA)) {
      apuntar({ web: 'santa-sede', ...tramo(v, m.index, m.index + m[0].length), conRuta: true, pulsable: false })
    }
  }
  if (capas > 0) {
    for (const { desde, hasta, bytes } of base64De(formas)) {
      const dentro = bytes.toString('latin1')
      if (!/v.?a.?t.?i.?c.?a.?n|e.?p.?i.?s.?c.?o.?p.?a.?l|[A-Za-z0-9+/_-]{24}/is.test(dentro)) continue
      for (const d of buscarDirecciones(vistas(dentro), capas - 1)) {
        if (d.conRuta) apuntar({ ...d, desde, hasta })
      }
    }
  }
  return juntar(halladas, (a, b) => {
    a.conRuta ||= b.conRuta
    a.pulsable ||= b.pulsable
  }).map(({ clase: _, ...d }) => d)
}
