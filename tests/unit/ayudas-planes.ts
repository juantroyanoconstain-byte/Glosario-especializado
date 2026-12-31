/**
 * Lo que una pantalla no puede hacer por su cuenta, buscado en su código:
 * - Un plan. Si entretanto otra pestaña guarda algo, `repo.hacer(plan)` no hace nada y no lanza ningún error: quien no lo mire dirá «hecho»
 *   sin haberlo hecho. Lo hace, y lo mira, `anunciarYHacer`.
 * - Una copia. `repo.exportar()` la da sin volver a leerla: quien no la lea puede dar por buena una que no sirve. La lee `prepararCopia`.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseSync } from 'vite'

/** Un trozo del código, como lo da el analizador de Vite (ESTree). */
interface Nodo {
  type: string
  start: number
  [dato: string]: unknown
}

const esNodo = (x: unknown): x is Nodo => typeof x === 'object' && x !== null && typeof (x as Nodo).type === 'string'
const nodos = (x: unknown): Nodo[] => (Array.isArray(x) ? x : [x]).filter(esNodo)
const seLlama = (n: unknown, nombre: string) => esNodo(n) && (n.type === 'Identifier' ? n['name'] === nombre : n.type === 'Literal' && n['value'] === nombre)
/** «algo.nombre» o «algo['nombre']». */
const es = (n: unknown, nombre: string): boolean => esNodo(n) && n.type === 'MemberExpression' && seLlama(n['property'], nombre)

/**
 * Lo único que vale es `repo.hacer(gesto(…))`, con el gesto hecho ahí mismo: así se ve que no es un plan. Lo demás (lo que da `preparar`, una
 * variable, la función `hacer` suelta, para llamarla en otro sitio…) podría serlo. Llamado sin nada, `hacer()` no es del repositorio.
 */
function* sospechas(n: Nodo): Generator<number> {
  if (n.type === 'CallExpression' && es(n['callee'], 'hacer')) {
    const [primero] = nodos(n['arguments'])
    if (primero && (primero.type !== 'CallExpression' || es(primero['callee'], 'preparar'))) yield n.start
    // La llamada ya está mirada: solo queda lo que lleve dentro.
    yield* dentroDe([(n['callee'] as Nodo)['object'], n['arguments']])
    return
  }
  if (es(n, 'hacer') || (n.type === 'ObjectPattern' && nodos(n['properties']).some((p) => seLlama(p['key'], 'hacer')))) yield n.start
  yield* dentroDe(Object.values(n))
}

function* dentroDe(partes: unknown[]): Generator<number> {
  for (const x of partes.flatMap(nodos)) yield* sospechas(x)
}

/** Con lo que se hace el archivo de una copia sin volver a leerlo, se llame como se llame. */
function* copias(n: Nodo): Generator<number> {
  if (['exportar', 'crearCopia', 'textoCopia'].some((nombre) => seLlama(n, nombre))) yield n.start
  for (const x of Object.values(n).flatMap(nodos)) yield* copias(x)
}

function lineas(archivo: string, codigo: string, buscar: (n: Nodo) => Iterable<number>): number[] {
  const { program, errors } = parseSync(archivo, codigo)
  if (errors.length > 0) throw new Error(`No se entiende ${archivo}: ${errors[0]!.message}`)
  return [...new Set([...buscar(program as unknown as Nodo)].map((inicio) => codigo.slice(0, inicio).split('\n').length))]
}

/** Las líneas de ese código en las que se hace un plan, o puede que se haga. */
export const dondeSeHaceUnPlan = (archivo: string, codigo: string): number[] => lineas(archivo, codigo, sospechas)

/** Las líneas en las que se hace una copia que nadie ha vuelto a leer. */
export const dondeSeHaceUnaCopia = (archivo: string, codigo: string): number[] => lineas(archivo, codigo, copias)

const PANTALLAS = fileURLToPath(new URL('../../src/ui/', import.meta.url))

/** En qué archivos de las pantallas, y en qué línea. */
const enLasPantallas = (donde: (archivo: string, codigo: string) => number[]): string[] =>
  readdirSync(PANTALLAS, { recursive: true, encoding: 'utf8' })
    .map((a) => a.replaceAll('\\', '/'))
    .filter((a) => a.endsWith('.ts'))
    .sort()
    .flatMap((a) => donde(a, readFileSync(PANTALLAS + a, 'utf8')).map((linea) => `src/ui/${a}:${linea}`))

export const pantallasQueHacenUnPlan = (): string[] => enLasPantallas(dondeSeHaceUnPlan)
export const pantallasQueHacenUnaCopia = (): string[] => enLasPantallas(dondeSeHaceUnaCopia)
