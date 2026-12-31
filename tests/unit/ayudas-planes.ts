/**
 * Dónde hay una pantalla que hace un plan por su cuenta, sacado del código. Si entretanto otra pestaña guarda algo, `repo.hacer(plan)` no
 * hace nada y no lanza ningún error: quien no lo mire dirá «hecho» sin haberlo hecho. Lo hace, y lo mira, `anunciarYHacer`.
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

/** Las líneas de ese código en las que se hace un plan, o puede que se haga. */
export function dondeSeHaceUnPlan(archivo: string, codigo: string): number[] {
  const { program, errors } = parseSync(archivo, codigo)
  if (errors.length > 0) throw new Error(`No se entiende ${archivo}: ${errors[0]!.message}`)
  return [...sospechas(program as unknown as Nodo)].map((inicio) => codigo.slice(0, inicio).split('\n').length)
}

const PANTALLAS = fileURLToPath(new URL('../../src/ui/', import.meta.url))

/** En qué archivos de las pantallas, y en qué línea. */
export const pantallasQueHacenUnPlan = (): string[] =>
  readdirSync(PANTALLAS, { recursive: true, encoding: 'utf8' })
    .map((a) => a.replaceAll('\\', '/'))
    .filter((a) => a.endsWith('.ts'))
    .sort()
    .flatMap((a) => dondeSeHaceUnPlan(a, readFileSync(PANTALLAS + a, 'utf8')).map((linea) => `src/ui/${a}:${linea}`))
