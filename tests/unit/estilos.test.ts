/**
 * El sistema de diseño (src/ui/estilos/), leído como texto: aquí no hay navegador. Lo que se ve (sitio, zonas de toque,
 * que nada se salga) lo miran las pruebas e2e; esto vigila lo que se estropea sin que se note a la primera: un color
 * que falta en uno de los dos temas, uno escrito a mano, un texto que no se lee sobre su fondo o una variable que no existe.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const RAIZ = new URL('../../', import.meta.url)
const ESTILOS = new URL('src/ui/estilos/', RAIZ)

const leer = (ruta: string, desde = RAIZ): string => readFileSync(new URL(ruta, desde), 'utf8').replace(/\r\n/g, '\n')
const huella = (ruta: string): string =>
  createHash('sha256').update(readFileSync(new URL(ruta, RAIZ))).digest('hex')

/** Los archivos de estilo, con su ruta desde src/ui/estilos/ («componentes.css», «pantallas/ficha.css»…). */
const ARCHIVOS: string[] = existsSync(ESTILOS)
  ? readdirSync(ESTILOS, { recursive: true, encoding: 'utf8' })
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => f.endsWith('.css'))
      .sort()
  : []

interface Declaracion {
  /** «base.css:12», para encontrarla. */
  donde: string
  /** Las reglas que la envuelven, de fuera adentro: ['@media (…)', ':root']. */
  dentro: string[]
  propiedad: string
  valor: string
}

/** Las declaraciones de un CSS sencillo (sin comentarios, con reglas dentro de @media), con su línea. */
function declaraciones(archivo: string, css: string): Declaracion[] {
  const salida: Declaracion[] = []
  // Los comentarios se cambian por espacios, sin quitar los saltos de línea: las líneas siguen siendo las del archivo.
  const texto = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  const dentro: string[] = []
  let inicio = 0
  let parentesis = 0
  let comilla = ''
  const guardar = (fin: number) => {
    const trozo = texto.slice(inicio, fin)
    const m = /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(trozo)
    if (m?.[1] && m[2]) {
      const linea = texto.slice(0, inicio + (trozo.length - trozo.trimStart().length)).split('\n').length
      salida.push({ donde: `${archivo}:${linea}`, dentro: [...dentro], propiedad: m[1], valor: m[2].replace(/\s+/g, ' ') })
    }
  }
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!
    if (comilla) {
      if (c === comilla) comilla = ''
    } else if (c === '"' || c === "'") comilla = c
    else if (c === '(') parentesis++
    else if (c === ')') parentesis--
    else if (parentesis > 0) continue
    else if (c === ';') {
      guardar(i)
      inicio = i + 1
    } else if (c === '{') {
      dentro.push(texto.slice(inicio, i).trim().replace(/\s+/g, ' '))
      inicio = i + 1
    } else if (c === '}') {
      guardar(i)
      dentro.pop()
      inicio = i + 1
    }
  }
  return salida
}

const TODAS: Declaracion[] = ARCHIVOS.flatMap((f) => declaraciones(f, leer(f, ESTILOS)))
const VARIABLES = TODAS.filter((d) => d.donde.startsWith('variables.css:'))

/** Las variables que pone una regla de variables.css, elegida por las reglas que la envuelven. */
function variablesDe(...dentro: string[]): Map<string, string> {
  const deEsa = VARIABLES.filter((d) => d.dentro.length === dentro.length && d.dentro.every((x, i) => x === dentro[i]))
  return new Map(deEsa.map((d) => [d.propiedad, d.valor]))
}

const esColor = (valor: string) => /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(/i.test(valor)
const soloColores = (v: Map<string, string>) => new Map([...v].filter(([, valor]) => esColor(valor)))

const CLARO = variablesDe(':root')
const OSCURO_DEL_APARATO = variablesDe('@media (prefers-color-scheme: dark)', ":root:not([data-tema='claro'])")
const OSCURO_ELEGIDO = variablesDe(":root[data-tema='oscuro']")

// --- Contraste (WCAG 2): de 1:1 (iguales) a 21:1 (negro sobre blanco) ---

function luminancia(hex: string): number {
  const largo = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = Number.parseInt(largo.slice(i, i + 2), 16) / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Cada color de texto, con los fondos sobre los que se escribe con él. Si uno se usa sobre un fondo nuevo, va aquí. */
const TEXTOS: Record<string, string[]> = {
  tinta: ['fondo', 'superficie', 'hundido', 'acento-suave', 'ojo-suave', 'mal-suave'],
  'tinta-2': ['fondo', 'superficie', 'hundido', 'acento-suave', 'ojo-suave', 'mal-suave'],
  acento: ['fondo', 'superficie', 'hundido', 'acento-suave', 'ojo-suave', 'mal-suave'],
  bien: ['fondo', 'superficie', 'hundido', 'acento-suave', 'mal-suave'],
  ojo: ['fondo', 'superficie', 'hundido', 'acento-suave', 'ojo-suave'],
  mal: ['fondo', 'superficie', 'hundido', 'mal-suave'],
  'sobre-acento': ['acento', 'acento-fuerte'],
  'sobre-palabra': ['palabra'],
}

/** Lo que no es texto pero hay que ver: bordes de botones y casillas, el aro del foco, los iconos y la barra de avance. */
const CONTROLES: Record<string, string[]> = {
  control: ['fondo', 'superficie', 'hundido', 'acento-suave', 'ojo-suave', 'mal-suave'],
  acento: ['fondo', 'superficie', 'hundido', 'acento-suave', 'ojo-suave', 'mal-suave', 'riel'],
  mal: ['fondo', 'superficie', 'hundido', 'mal-suave'],
}

/** Los nombres de color de CSS (los de todos los navegadores). */
const NOMBRES_DE_COLOR = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue ' +
    'chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey ' +
    'darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray ' +
    'darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen ' +
    'fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen ' +
    'lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime ' +
    'limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue ' +
    'mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive ' +
    'olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver ' +
    'skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white ' +
    'whitesmoke yellow yellowgreen'
  ).split(' '),
)

/** Los colores que pone el sistema: solo valen con los colores forzados de Windows, donde manda la persona. */
const COLORES_DEL_SISTEMA = new Set(
  'canvas canvastext linktext visitedtext activetext buttonface buttontext buttonborder field fieldtext highlight highlighttext mark marktext graytext accentcolor accentcolortext selecteditem selecteditemtext'.split(' '),
)

/** Las palabras sueltas de un valor, sin nombres de variable, direcciones ni textos entre comillas. */
const palabrasDe = (valor: string) =>
  valor
    .replace(/var\(\s*--[\w-]+/g, ' ')
    .replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g, ' ')
    .toLowerCase()
    .match(/[a-z][a-z-]*/g) ?? []

/** El menor tamaño de letra: 0,875 rem, con la letra del navegador sin tocar (16 px). */
const LETRA_MINIMA = 14

/** Las partes de «a, max(b, c)», sin cortar por las comas de dentro de un paréntesis. */
function partes(texto: string): string[] {
  const salida = ['']
  let nivel = 0
  for (const c of texto) {
    if (c === '(') nivel++
    if (c === ')') nivel--
    if (c === ',' && nivel === 0) salida.push('')
    else salida[salida.length - 1] += c
  }
  return salida
}

/**
 * Cuánto mide, en píxeles, un tamaño de letra en el teléfono más estrecho (320 px de ancho, y así su columna); null si
 * aquí no se puede saber (p. ej., en «em» o en «%», que dependen de dónde esté).
 */
function pixeles(valor: string): number | null {
  const v = valor.trim()
  const variable = /^var\((--[\w-]+)\)$/.exec(v)?.[1]
  if (variable) {
    const definida = CLARO.get(variable)
    return definida === undefined ? null : pixeles(definida)
  }
  const [, funcion, dentro] = /^(min|max|clamp)\((.+)\)$/.exec(v) ?? []
  if (funcion && dentro) {
    const medidas = partes(dentro).map(pixeles)
    if (medidas.some((m) => m === null)) return null
    const [a, b, c] = medidas as [number, number, number]
    if (funcion === 'clamp') return Math.max(a, Math.min(b, c))
    return Math[funcion as 'min' | 'max'](...(medidas as number[]))
  }
  const m = /^(\d*\.?\d+)(rem|px|vw|cqi)$/.exec(v)
  if (!m?.[1]) return null
  return Number(m[1]) * { rem: 16, px: 1, vw: 3.2, cqi: 3.2 }[m[2] as 'rem' | 'px' | 'vw' | 'cqi']
}

/** De «600 var(--t-dato) / 1.4 var(--letra)», el tamaño: lo que va antes del «/» o de la letra. */
function tamanoDeFont(valor: string): string {
  if (valor === 'inherit') return valor
  const sinLetra = valor.replace(/\s*var\(--(?:letra|lectura)\)$/, '').replace(/\s*\/\s*[\d.]+$/, '')
  return sinLetra.replace(/^\d{3}\s+/, '')
}

describe('los estilos entran todos, y en su orden', () => {
  it('main.ts carga indice.css, que trae cada archivo una sola vez: primero lo común y al final las pantallas', () => {
    expect(leer('src/main.ts')).toContain("import './ui/estilos/indice.css'")
    const traidos = [...leer('indice.css', ESTILOS).matchAll(/^@import '\.\/(.+)';$/gm)].map((m) => m[1]!)
    expect(traidos.slice(0, 5)).toEqual(['variables.css', 'letras.css', 'base.css', 'armazon.css', 'componentes.css'])
    expect(traidos.slice(5).every((f) => f.startsWith('pantallas/'))).toBe(true)
    expect([...traidos].sort()).toEqual(ARCHIVOS.filter((f) => f !== 'indice.css'))
  })
})

describe('colores', () => {
  it('el oscuro del aparato y el elegido en Ajustes son el mismo, y tienen todos los colores del claro', () => {
    const claros = [...soloColores(CLARO).keys()].sort()
    expect(claros.length).toBeGreaterThan(15)
    expect([...OSCURO_ELEGIDO]).toEqual([...OSCURO_DEL_APARATO])
    expect([...soloColores(OSCURO_ELEGIDO).keys()].sort()).toEqual(claros)
    // Con el oscuro elegido, también lo que pinta el navegador (barras de desplazamiento, calendario…) va en oscuro.
    expect(CLARO.get('color-scheme')).toBe('light')
    expect(OSCURO_ELEGIDO.get('color-scheme')).toBe('dark')
  })

  for (const [tema, oscuro] of [['claro', false], ['oscuro', true]] as const) {
    const color = (nombre: string): string => {
      const c = (oscuro ? OSCURO_ELEGIDO : CLARO).get(`--${nombre}`)
      expect(c, `falta --${nombre} en ${tema}`).toMatch(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i)
      return c!
    }
    const flojos = (tabla: Record<string, string[]>, minimo: number) =>
      Object.entries(tabla)
        .flatMap(([a, fondos]) => fondos.map((b) => ({ pareja: `${a} sobre ${b}`, k: contraste(color(a), color(b)) })))
        .filter((x) => x.k < minimo)
        .map((x) => `${x.pareja}: ${x.k.toFixed(2)}`)

    it(`en ${tema}, todo texto se lee sobre su fondo (4,5:1 o más)`, () => {
      expect(flojos(TEXTOS, 4.5)).toEqual([])
    })

    it(`en ${tema}, bordes de controles, iconos, foco y barra de avance se ven (3:1 o más)`, () => {
      expect(flojos(CONTROLES, 3)).toEqual([])
    })
  }

  it('ningún color escrito a mano fuera de variables.css; los del sistema, solo con los colores forzados de Windows', () => {
    const aMano = TODAS.filter((d) => !d.donde.startsWith('variables.css:')).filter((d) => {
      const forzados = d.dentro.some((x) => x.startsWith('@media (forced-colors'))
      const palabras = palabrasDe(d.valor)
      return (
        esColor(d.valor.replace(/url\([^)]*\)/g, '')) ||
        /\b(?:color-mix|light-dark)\(/.test(d.valor) ||
        palabras.some((p) => NOMBRES_DE_COLOR.has(p)) ||
        (!forzados && palabras.some((p) => COLORES_DEL_SISTEMA.has(p)))
      )
    })
    expect(aMano.map((d) => `${d.donde} ${d.propiedad}: ${d.valor}`)).toEqual([])
  })
})

describe('letra', () => {
  it('ningún tamaño por debajo de 0,875rem, tampoco en el teléfono más estrecho', () => {
    const conLetra = TODAS.filter((d) => d.propiedad === 'font-size' || d.propiedad === 'font' || /^--t-/.test(d.propiedad))
    expect(conLetra.length).toBeGreaterThan(20)
    const malos = conLetra.filter((d) => {
      const valor = d.propiedad === 'font' ? tamanoDeFont(d.valor) : d.valor
      if (valor === 'inherit') return false
      // El tamaño de la página entera (la letra grande de Ajustes): un tanto por ciento, y nunca por debajo del 100.
      const porcentaje = /^(\d+(?:\.\d+)?)%$/.exec(valor)?.[1]
      if (porcentaje && d.dentro.at(-1)?.startsWith(':root')) return Number(porcentaje) < 100
      const px = pixeles(valor)
      return px === null || px < LETRA_MINIMA
    })
    expect(malos.map((d) => `${d.donde} ${d.propiedad}: ${d.valor}`)).toEqual([])
  })

  /** Los archivos de letra, tal como están en las maquetas elegidas. */
  const LETRAS = {
    'literata-latin-ext-wght-normal.woff2': '46792f7cd10b28fb512161caeaaa11b049feb2221ccaa72bb4d4ccc286199155',
    'literata-latin-wght-normal.woff2': '9adbeac5b167fe5ad6c49d9e29aa0c76e2f1bb3b46bf4ebf12a9eca7d3525384',
    'source-sans-3-latin-ext.woff2': 'a85a7459bdb3cdc1136751e151a506bae653fc29ada3ca86237477df6f1b59e6',
    'source-sans-3-latin.woff2': '19143dca075972bc84e3fd9eab7416dd40cc565dccb2435a044bdfabe060c7d5',
  }

  it('las letras van con la app, son las de las maquetas y son las que usan los estilos', () => {
    const carpeta = new URL('src/ui/letras/', RAIZ)
    expect(existsSync(carpeta) ? readdirSync(carpeta).sort() : []).toEqual(Object.keys(LETRAS))
    for (const [archivo, sha256] of Object.entries(LETRAS)) expect(huella(`src/ui/letras/${archivo}`), archivo).toBe(sha256)
    // Nada de otros sitios ni metido en el propio CSS: lo único que se carga desde los estilos son esos cuatro archivos.
    const cargados = TODAS.flatMap((d) => [...d.valor.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1]!))
    expect(cargados.sort()).toEqual(Object.keys(LETRAS).map((f) => `../letras/${f}`))
  })

  /** Quién tiene los derechos de cada una, tal como lo lleva escrito dentro su woff2 (la tabla «name»). */
  const DERECHOS = {
    'letra-literata-OFL.txt': 'Copyright 2017 The Literata Project Authors (https://github.com/googlefonts/literata)',
    'letra-source-sans-3-OFL.txt': '© 2023 Adobe (http://www.adobe.com/), with Reserved Font Name ‘Source’',
  }

  it('sus licencias se publican con la app, y se pueden leer sin conexión', () => {
    // Lo que hay en public/ se copia tal cual al publicar. La licencia obliga a las dos cosas: el aviso de los derechos,
    // en el primer renglón, y su texto entero y sin tocar, que es el mismo para las dos letras.
    for (const [archivo, derechos] of Object.entries(DERECHOS)) {
      expect(existsSync(new URL(`public/licencias/${archivo}`, RAIZ)), archivo).toBe(true)
      const [primero, ...texto] = leer(`public/licencias/${archivo}`).split('\n')
      expect(primero, archivo).toBe(derechos)
      expect(createHash('sha256').update(texto.join('\n')).digest('hex'), archivo).toBe(
        '04baac5531a32a8d5993c4656837f05feff7387ddb983d870c8931ce3775a5b2',
      )
    }
    const guardados = /globPatterns: \['\*\*\/\*\.\{([^}]+)\}'\]/.exec(leer('vite.config.ts'))?.[1]?.split(',')
    expect(guardados).toEqual(expect.arrayContaining(['css', 'woff2', 'txt']))
  })
})

describe('variables', () => {
  it('toda variable que se usa existe', () => {
    const definidas = new Set(TODAS.filter((d) => d.propiedad.startsWith('--')).map((d) => d.propiedad))
    const usadas = TODAS.flatMap((d) => [...d.valor.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => ({ variable: m[1]!, donde: d.donde })))
    expect(usadas.length).toBeGreaterThan(50)
    expect(usadas.filter((u) => !definidas.has(u.variable)).map((u) => `${u.donde} ${u.variable}`)).toEqual([])
  })
})

describe('lo que le cuesta al navegador', () => {
  /** Las partes de un selector, de izquierda a derecha («a > b:has(c d) e»: a, b:has(c d), e). */
  const partesDe = (selector: string): string[] => {
    const salida = ['']
    let nivel = 0
    for (const c of selector) {
      if (c === '(' || c === '[') nivel++
      if (c === ')' || c === ']') nivel--
      if (nivel === 0 && /[\s>+~]/.test(c)) salida.push('')
      else salida[salida.length - 1] += c
    }
    return salida.filter(Boolean)
  }

  it('después de un :has() no va una etiqueta suelta: a cada cambio habría que repasar todas las de la página', () => {
    // Con «x:has(y) > span», cada vez que entra o sale algo el navegador mira otra vez todos los <span>. Con el glosario
    // entero a la vista son miles, y un mensaje breve da un tirón. Lo mide tests/e2e/aspecto.spec.ts.
    const selectores = [...new Set(TODAS.map((d) => d.dentro.at(-1)!).filter((s) => !s.startsWith('@')))].flatMap(partes)
    expect(selectores.some((s) => s.includes(':has('))).toBe(true)
    const caros = selectores.filter((selector) => {
      const trozos = partesDe(selector.trim())
      return trozos.slice(0, -1).some((x) => x.includes(':has(')) && !/[.#[]/.test(trozos.at(-1)!)
    })
    expect(caros).toEqual([])
  })

  /** Lo de dentro de cada «:has(…)» de un trozo de selector, también si va dentro de un «:not(…)». */
  const preguntasDe = (trozo: string): string[] => {
    const salida: string[] = []
    for (let i = trozo.indexOf(':has('); i !== -1; i = trozo.indexOf(':has(', i + 1)) {
      let nivel = 0
      let fin = i + 4
      do {
        if (trozo[fin] === '(') nivel++
        if (trozo[fin] === ')') nivel--
        fin++
      } while (nivel > 0 && fin < trozo.length)
      salida.push(trozo.slice(i + 5, fin - 1))
    }
    return salida
  }

  /** «> a > b + c» dice dónde mirar, y nada más; «a b», «.x» o «> a b» dejan que esté a cualquier profundidad. */
  const enSitioFijo = (pregunta: string): boolean => {
    let nivel = 0
    let seguido = ''
    for (const c of pregunta.trim()) {
      if (c === '(' || c === '[') nivel++
      if (c === ')' || c === ']') nivel--
      // Lo de dentro de un paréntesis no cuenta: es parte de la misma pieza.
      if (nivel === 0 && c !== ')' && c !== ']') seguido += c
      else if (nivel === 1 && (c === '(' || c === '[')) seguido += '·'
    }
    // Empieza por > + o ~, y entre pieza y pieza siempre hay uno de ellos.
    return /^[>+~]/.test(seguido) && !/[^\s>+~]\s+[^\s>+~]/.test(seguido)
  }

  it('lo que envuelve la pantalla solo pregunta con :has() por un sitio fijo, nunca por «lo que haya dentro, esté donde esté»', () => {
    // «:root:has(.x)» obliga al navegador a recorrer la página entera cada vez que algo cambia en ella, para saber si ya
    // hay un .x o si ha dejado de haberlo; «:root:has(> body > #app > .x)» mira solo ahí. Con el glosario entero pintado
    // son decenas de miles de elementos, y se recorrían dos o tres veces por cada cosa que se hacía: abrir una ficha
    // tardaba casi la mitad más. En las piezas pequeñas (una opción, un aviso) da igual: dentro tienen cuatro cosas.
    const ENVUELVE = /(?:^|[\s(,>+~])(?::root|html|body|main|section|#app|#contenido|\.contenido|\.dos|\.principal-col|\.hoja|\.panel)(?![\w-])/
    const selectores = [...new Set(TODAS.map((d) => d.dentro.at(-1)!).filter((s) => !s.startsWith('@')))].flatMap(partes)
    const caros = selectores.filter((selector) =>
      partesDe(selector.trim()).some((trozo) => {
        const preguntas = preguntasDe(trozo)
        if (preguntas.length === 0) return false
        // Quién pregunta: el trozo, sin lo que pregunta.
        const quien = preguntas.reduce((resto, p) => resto.replace(`:has(${p})`, ''), trozo)
        return ENVUELVE.test(quien) && preguntas.flatMap(partes).some((p) => !enSitioFijo(p))
      }),
    )
    expect(caros.map((s) => s.trim())).toEqual([])
    // Y la cuenta sabe distinguirlos.
    expect(enSitioFijo('> :where(body) > .avisos > .aviso + .aviso')).toBe(true)
    expect(enSitioFijo('+ .contenido > .dos:not(.sin-terminos)')).toBe(true)
    expect(['.x', '.avisos > .aviso', '> .a .b', '> :where(.a) :where(.b)'].filter(enSitioFijo)).toEqual([])
  })

  it('ninguna regla pregunta por el atributo «class» entero: cada clase que cambiara obligaría a repasar todo lo de dentro', () => {
    // Con «div:not([class]) > *», al poner o quitar cualquier clase (abrir una ficha al lado de la lista) el navegador
    // vuelve a vestir todo lo que hay dentro de ese elemento: con el glosario entero pintado, miles de renglones. Lo que
    // no tiene clase y hace falta señalar, que la lleve. Lo mide tests/e2e/aspecto.spec.ts.
    const selectores = [...new Set(TODAS.flatMap((d) => d.dentro).filter((s) => !s.startsWith('@')))]
    expect(selectores.length).toBeGreaterThan(500)
    expect(selectores.filter((s) => /\[\s*class\b/.test(s))).toEqual([])
  })

  it('lo que cambia con cada mensaje breve no lo hereda nadie: si no, habría que repasar la página entera', () => {
    const queCambian = new Set(VARIABLES.filter((d) => d.dentro.at(-1)!.includes('.aviso)') || d.dentro.at(-1)!.includes('.aviso +')).map((d) => d.propiedad))
    expect([...queCambian]).toEqual(['--mensajes'])
    // Y las que se calculan con ella.
    const conElla = new Set(VARIABLES.filter((d) => d.valor.includes('var(--mensajes)')).map((d) => d.propiedad))
    for (const variable of [...queCambian, ...conElla]) expect(variablesDe(`@property ${variable}`).get('inherits'), variable).toBe('false')
  })
})

describe('teléfonos y tabletas', () => {
  it('lo del teléfono es justo lo contrario de lo del computador: ningún ancho se queda sin lo uno ni lo otro', () => {
    // Con zoom hay anchos con decimales (1023,9 px): entre «max-width: 63.99em» y «min-width: 64em» quedaría un hueco.
    const conTope = TODAS.filter((d) => d.dentro.some((x) => x.startsWith('@media') && /max-width|width\s*</.test(x)))
    expect(conTope.map((d) => `${d.donde} ${d.dentro[0]}`)).toEqual([])
    expect(TODAS.some((d) => d.dentro.includes('@media not all and (min-width: 64em)'))).toBe(true)
  })

  it('lo de «con el ratón encima», solo con ratón: al tocar con el dedo se quedaría puesto', () => {
    const encima = TODAS.filter((d) => d.dentro.some((x) => x.includes(':hover')))
    expect(encima.length).toBeGreaterThan(10)
    const siempre = encima.filter((d) => !d.dentro.some((x) => x.startsWith('@media') && x.includes('(hover: hover)')))
    expect(siempre.map((d) => `${d.donde} ${d.dentro.at(-1)}`)).toEqual([])
  })

  it('el alto de la pantalla va en dvh, sin lo que tapa la barra del navegador; antes, en vh, para el que no lo entienda', () => {
    const enVh = TODAS.flatMap((d, i) => (/\dvh\b/.test(d.valor) ? [{ ...d, siguiente: TODAS[i + 1] }] : []))
    expect(enVh.length).toBeGreaterThan(2)
    const solas = enVh.filter((d) => d.siguiente?.propiedad !== d.propiedad || d.siguiente.valor !== d.valor.replace(/(\d)vh\b/g, '$1dvh'))
    expect(solas.map((d) => `${d.donde} ${d.propiedad}: ${d.valor}`)).toEqual([])
  })
})
