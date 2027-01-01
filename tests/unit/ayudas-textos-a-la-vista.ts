/**
 * Los textos de la app que lee el dueño, sacados del código. Coge todas las cadenas y deja fuera las que, por el sitio en el
 * que están, son cosa del código: lo que se importa o se compara, las claves, las clases, los selectores… Lo que no se sabe
 * qué es se da por texto: así, lo nuevo no se escapa.
 *
 * Para verlos todos, con su archivo y su línea (sin decir cuáles, los que vigila textos-a-la-vista.test.ts):
 *   node tests/unit/ayudas-textos-a-la-vista.ts [carpetas o archivos]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { argv } from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseSync } from 'vite'

/** Lo que se vigila. */
const LO_QUE_SE_VIGILA = ['index.html', 'src/main.ts', 'src/configuracion.ts', 'src/datos', 'src/dominio', 'src/pwa', 'src/ui']

/** Y lo que de ahí se deja fuera. */
const SE_DEJA_FUERA: readonly { archivo: string; sitio?: string }[] = [
  // El lector de la 1.0.0 no puede cambiar. Lo que dice se pasa a las palabras de hoy al salir de él: `conPalabrasDeHoy`, en formato2.ts.
  { archivo: 'src/datos/v1/lector.ts' },
  // Las palabras corrientes con las que se comparan los nombres («obrar, obras…»): no salen en ninguna pantalla.
  { archivo: 'src/dominio/parecidos.ts', sitio: 'Set(0)' },
]

/** Lo que no se dice en ninguna pantalla, y qué se dice en su lugar. */
const NO_SE_DICE: readonly { palabra: RegExp; mejor: string }[] = [
  { palabra: /\bobras?\b/i, mejor: 'documento' },
  { palabra: /\burls?\b/i, mejor: 'enlace' },
  { palabra: /\bjson\b/i, mejor: 'archivo' },
  { palabra: /almacenamiento/i, mejor: 'los datos guardados en este navegador' },
]

interface Texto {
  archivo: string
  linea: number
  /** Quién lo recibe: «avisar(0)», «confirmar(0).texto», «GRUPOS[1]», «atributo aria-label», «una frase»… */
  sitio: string
  /** En una plantilla, «${}» es cada dato. */
  texto: string
}

/** Lo que nunca se lee, esté donde esté: lo que no tiene letras y los tipos de archivo («application/json»). */
const NUNCA_SE_LEE = /^(?:\P{L}*|(?:application|text)\/\w+)$/u

/** Donde nunca hay un texto de la app, ponga lo que ponga. */
const SIN_TEXTO = new Set([
  'una comparación', 'h(0)', 'createElement(0)', 'setAttribute(0)', '.className',
  'classList.add(0)', 'classList.remove(0)', 'classList.toggle(0)', 'classList.contains(0)',
  'querySelector(0)', 'querySelectorAll(0)', 'closest(0)', 'matches(0)',
  // Los tipos de documento («Obra mística») son una lista del dueño.
  'LISTAS_POR_DEFECTO.tiposDocumento',
])

/** Los atributos que se leen, o que dice en voz alta un lector de pantalla. Los demás (class, id, data-campo…), no. */
const ATRIBUTOS_QUE_SE_LEEN = new Set([
  'alt', 'aria-description', 'aria-label', 'aria-placeholder', 'aria-roledescription', 'aria-valuetext',
  'content', 'label', 'placeholder', 'title', 'value',
])

/** Una sola palabra, escrita como los nombres del código: «obras», «url», «fechaObra», «lista-obras». */
const SUELTA = /^[a-z][\w-]*(?:[:/.][\w-]+)*$/

/**
 * Donde una palabra suelta es el nombre de una tabla o de un campo, y no un texto. Si la prueba se queja de una que no se lee
 * en ninguna pantalla, su sitio va aquí. Los que empiezan por un punto valen para ese dato, lo reciba quien lo reciba.
 */
const NOMBRES_DEL_CODIGO = new Set([
  '.tabla', '.campo', '.tipo', '.modoEntrada', '.extension', 'campoTexto(0).nombre',
  // Las tablas.
  'vivos(0)', 'vivos(1)', 'registroEditable(1)', 'yaGuardadoDe(1)', 'noEncontrado(1)', 'conBorrador(0)', 'mandarAPapelera(2)',
  'TABLAS_EDITABLES', 'TABLA_DE.obra', 'GRUPOS[0]', 'lineaEnUso(1)', 'avisosDe(0)',
  'nombreDe(1)',
  // Los campos de los formularios y sus partes.
  'registrar(0)', 'tramo(0)', 'idUnico(0)', 'campoDe(1)', 'get(0)', 'conCampo(1).titulo', 'texto(0)', 'texto(1)', 'texto(3)',
  'ENFOQUE.consulta', 'ENFOQUE.titulo', 'destino', 'NECESARIO[0]',
])

/** Fuera de las pantallas es al revés: casi todas son nombres de tablas y de campos, y solo se leen las de estos sitios. */
const SUELTAS_QUE_SE_LEEN = new Set(['una frase', 'una página', 'plural(1)', 'plural(2)', '.uno'])

/** Si lo que hay en ese sitio de ese archivo se lee en la app. */
function seLee(archivo: string, sitio: string, texto: string): boolean {
  if (NUNCA_SE_LEE.test(texto) || SIN_TEXTO.has(sitio)) return false
  const atributo = /^atributo (.*)$/.exec(sitio)?.[1]
  if (atributo !== undefined) return ATRIBUTOS_QUE_SE_LEEN.has(atributo)
  if (!SUELTA.test(texto)) return true
  const esDe = (sitios: ReadonlySet<string>) => sitios.has(sitio) || sitios.has(sitio.slice(sitio.lastIndexOf('.')))
  return archivo.startsWith('src/ui/') ? !esDe(NOMBRES_DEL_CODIGO) : esDe(SUELTAS_QUE_SE_LEEN)
}

/** Un trozo del código, como lo da el analizador de Vite (ESTree). */
interface Nodo {
  type: string
  start: number
  [dato: string]: unknown
}

interface Cadena {
  inicio: number
  sitio: string
  texto: string
}

const esNodo = (x: unknown): x is Nodo => typeof x === 'object' && x !== null && typeof (x as Nodo).type === 'string'
const nodos = (x: unknown): Nodo[] => (Array.isArray(x) ? x : [x]).filter(esNodo)

/** De los nodos de TypeScript, los que no son solo un tipo: «x as Tipo», «x satisfies Tipo», «x!». */
const CON_ALGO_DENTRO = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression'])

/** El nombre de una variable, una clave o una función: de «repo.estado.get», «get»; de «x.classList.add», «classList.add». */
function nombreDe(n: unknown): string {
  if (!esNodo(n)) return ''
  if (n.type === 'Identifier') return String(n['name'])
  if (n.type === 'Literal') return String(n['value'])
  if (n.type !== 'MemberExpression') return ''
  const suyo = nombreDe(n['property'])
  return nombreDe(n['object']) === 'classList' ? `classList.${suyo}` : suyo
}

/** Las cadenas que hay en `n`, cada una con quien la recibe. `sitio` es quien recibe `n`. */
function* cadenas(n: Nodo, sitio: string): Generator<Cadena> {
  const seguir = function* (dentro: unknown, suSitio = sitio) {
    for (const x of nodos(dentro)) yield* cadenas(x, suSitio)
  }
  switch (n.type) {
    case 'Literal':
      if (typeof n['value'] === 'string') yield { inicio: n.start, sitio, texto: n['value'] }
      return
    case 'TemplateLiteral': {
      const texto = nodos(n['quasis']).map((q) => (q['value'] as { cooked: string }).cooked).join('${}')
      yield { inicio: n.start, sitio, texto }
      return yield* seguir(n['expressions'], texto.includes(' ') ? 'una frase' : sitio)
    }
    case 'ImportDeclaration':
    case 'ImportExpression':
    case 'ExportAllDeclaration':
      return
    case 'ExportNamedDeclaration':
      return yield* seguir(n['declaration'])
    case 'CallExpression':
    case 'NewExpression': {
      const nombre = nombreDe(n['callee'])
      const args = nodos(n['arguments'])
      yield* seguir(n['callee'])
      for (const [i, x] of args.entries()) {
        const primero = args[0]
        if (nombre === 'h' && i === 1) yield* seguir(x, 'atributo')
        else if (nombre === 'setAttribute' && i === 1 && primero?.type === 'Literal') {
          yield* seguir(x, `atributo ${nombreDe(primero)}`)
        } else yield* seguir(x, `${nombre}(${i})`)
      }
      return
    }
    case 'MemberExpression':
      return yield* seguir(n['object'])
    case 'Property':
    case 'PropertyDefinition':
      return yield* seguir(n['value'], `${sitio}${sitio === 'atributo' ? ' ' : '.'}${nombreDe(n['key'])}`)
    case 'ArrayExpression':
      // En una lista de listas («[['obras', 'Documentos'], …]»), también cuál es de las suyas: la primera suele ser la clave.
      for (const x of nodos(n['elements'])) {
        if (x.type !== 'ArrayExpression') yield* seguir(x)
        else for (const [i, y] of nodos(x['elements']).entries()) yield* seguir(y, `${sitio}[${i}]`)
      }
      return
    case 'BinaryExpression':
      return yield* seguir([n['left'], n['right']], n['operator'] === '+' ? sitio : 'una comparación')
    case 'ConditionalExpression':
      yield* seguir(n['test'], 'una comparación')
      return yield* seguir([n['consequent'], n['alternate']])
    case 'SwitchCase':
      yield* seguir(n['test'], 'una comparación')
      return yield* seguir(n['consequent'])
    case 'VariableDeclarator':
      yield* seguir(n['id'])
      return yield* seguir(n['init'], nombreDe(n['id']))
    case 'FunctionDeclaration':
      return yield* seguir([...nodos(n['params']), n['body']], nombreDe(n['id']))
    case 'AssignmentPattern':
    case 'AssignmentExpression': {
      const quien = nombreDe(n['left'])
      yield* seguir(n['left'])
      return yield* seguir(n['right'], esNodo(n['left']) && n['left'].type === 'MemberExpression' ? `.${quien}` : quien)
    }
  }
  if (n.type.startsWith('TS') && !CON_ALGO_DENTRO.has(n.type)) return
  for (const x of Object.values(n)) yield* seguir(x)
}

/** Las de una página: lo que hay entre las etiquetas, y los atributos. */
function* cadenasDeHtml(html: string): Generator<Cadena> {
  // Los comentarios y los programas se cambian por espacios: lo demás sigue en su línea.
  const limpio = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g, (x) => x.replace(/\S/g, ' '))
  for (const m of limpio.matchAll(/(>\s*)([^<]*)/g)) {
    yield { inicio: m.index + m[1]!.length, sitio: 'una página', texto: m[2]!.trimEnd() }
  }
  for (const m of limpio.matchAll(/\s([\w-]+)="([^"]*)"/g)) {
    yield { inicio: m.index + 1, sitio: `atributo ${m[1]}`, texto: m[2]! }
  }
}

/** Los textos que se leen en ese archivo, si tuviera ese código. */
export function textosDe(archivo: string, codigo: string): Texto[] {
  let todas: Iterable<Cadena>
  if (archivo.endsWith('.html')) todas = cadenasDeHtml(codigo)
  else {
    const { program, errors } = parseSync(archivo, codigo)
    if (errors.length > 0) throw new Error(`No se entiende ${archivo}: ${errors[0]!.message}`)
    todas = cadenas(program as unknown as Nodo, '')
  }
  return [...todas]
    .filter(({ sitio, texto }) => seLee(archivo, sitio, texto))
    .sort((a, b) => a.inicio - b.inicio)
    .map(({ inicio, sitio, texto }) => ({ archivo, linea: codigo.slice(0, inicio).split('\n').length, sitio, texto }))
}

const RAIZ = fileURLToPath(new URL('../../', import.meta.url))

/** Los que se leen en esos archivos y en los de esas carpetas, con todas las que tengan dentro, menos lo que se deja fuera. */
export function textosALaVista(rutas: readonly string[] = LO_QUE_SE_VIGILA): Texto[] {
  const archivos = rutas.flatMap((ruta) =>
    statSync(RAIZ + ruta).isFile()
      ? [ruta]
      : readdirSync(RAIZ + ruta, { recursive: true, encoding: 'utf8' })
          .filter((a) => a.endsWith('.ts'))
          .map((a) => `${ruta}/${a.replaceAll('\\', '/')}`)
          .sort(),
  )
  return archivos
    .flatMap((a) => textosDe(a, readFileSync(RAIZ + a, 'utf8')))
    .filter((t) => !SE_DEJA_FUERA.some(({ archivo, sitio }) => t.archivo === archivo && (sitio ?? t.sitio) === t.sitio))
}

/** De esos textos, los que dicen lo que no se dice: dónde está cada uno y qué poner en su lugar. */
export const loQueNoSeDice = (textos: readonly Texto[]): string[] =>
  textos.flatMap(({ archivo, linea, sitio, texto }) =>
    NO_SE_DICE.flatMap(({ palabra, mejor }) => {
      const dicha = palabra.exec(texto)?.[0]
      return dicha === undefined ? [] : [`${archivo}:${linea}, en ${sitio}: «${texto}» (en vez de «${dicha}», «${mejor}»)`]
    }),
  )

if (argv[1] === fileURLToPath(import.meta.url)) {
  const textos = textosALaVista(argv.length > 2 ? argv.slice(2) : LO_QUE_SE_VIGILA)
  const sueltas = new Set(textos.map((t) => t.texto).filter((t) => SUELTA.test(t)))
  for (const { archivo, linea, texto } of textos) {
    if (!sueltas.has(texto)) console.log(`${archivo}:${linea}  ${texto.replaceAll('\n', ' ')}`)
  }
  console.log(`\nPalabras sueltas, que casi siempre son nombres del código: ${[...sueltas].sort().join(', ')}`)
  const mal = loQueNoSeDice(textos)
  console.log(`\nLo que no se dice: ${mal.length === 0 ? 'nada' : `${mal.length}\n${mal.join('\n')}`}`)
}
