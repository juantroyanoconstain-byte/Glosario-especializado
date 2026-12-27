/** Lo guardado, mirado registro a registro y sin usar nada de fusion.ts ni de escritura.ts: qué cambia, y si algo se ha perdido. */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Crudo, Enlace, Marca, Registro } from '../../../../src/datos/nucleo/tipos'
import { TODAS_LAS_TABLAS, type TablaGuardada } from './mundo'

/** Una ficha son dos registros, y un enlace también; un apunte de los otros o una marca, uno. */
export type Parte = 'contenido' | 'existencia' | 'preferida' | 'apunte' | 'marca'
export interface Cambio {
  tabla: TablaGuardada
  id: string
  parte: Parte
  antes: object | undefined
  despues: object | undefined
}

/** Lo que se calcula de un objeto, una sola vez: los registros no cambian nunca, y de un paso a otro casi todos son los mismos. */
export function unaVez<T extends object, V>(calcular: (x: T) => V): (x: T) => V {
  const hechos = new WeakMap<T, V>()
  return (x) => {
    const hecho = hechos.get(x) ?? calcular(x)
    hechos.set(x, hecho)
    return hecho
  }
}

/** Un texto que es el mismo si el valor es el mismo, tenga las claves en el orden que las tenga. */
export const texto = (x: unknown): string => (x !== null && typeof x === 'object' ? delObjeto(x) : String(JSON.stringify(x)))
const delObjeto = unaVez((x: object) => {
  if (Array.isArray(x)) return `[${x.map(texto).join()}]`
  const campos = Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))
  return `{${campos.map(([k, v]) => `${k}:${texto(v)}`).join()}}`
})

const separar = (suyos: readonly string[]): ((registro: object) => [object, object]) =>
  unaVez((registro: object) => {
    const [suyo, resto]: [string, unknown][][] = [[], []]
    for (const x of Object.entries(registro)) (suyos.includes(x[0]) ? suyo! : resto!).push(x)
    return [Object.fromEntries(suyo!), Object.fromEntries(resto!)]
  })
const deLaFicha = separar(['existeEn', 'borradoEn', 'unidoA'])
const delEnlace = separar(['preferida', 'preferidaEn', 'segunV1'])
/** Las partes de una fila, cada una con sus campos. */
export function partesDe(tabla: TablaGuardada, fila: object): Partial<Record<Parte, object>> {
  if ((TABLAS as readonly string[]).includes(tabla)) {
    const [existencia, contenido] = deLaFicha(fila)
    return { contenido, existencia }
  }
  if (tabla !== 'enlaces') return tabla === 'marcas' ? { marca: fila } : { apunte: fila }
  const [preferida, existencia] = delEnlace(fila)
  return { existencia, preferida }
}

export const filas = (c: Crudo, tabla: TablaGuardada): ReadonlyMap<string, object> => c[tabla]

/** Lo que hay distinto en lo guardado, registro a registro. */
export function cambiosDe(antes: Crudo, despues: Crudo): Cambio[] {
  const cambios: Cambio[] = []
  for (const tabla of TODAS_LAS_TABLAS) {
    const [a, b] = [filas(antes, tabla), filas(despues, tabla)]
    for (const id of new Set([...a.keys(), ...b.keys()])) {
      const [x, y] = [a.get(id), b.get(id)]
      if (x === y || (x && y && texto(x) === texto(y))) continue
      const [px, py] = [x ? partesDe(tabla, x) : {}, y ? partesDe(tabla, y) : {}]
      for (const parte of Object.keys({ ...px, ...py }) as Parte[]) {
        if (texto(px[parte]) !== texto(py[parte])) cambios.push({ tabla, id, parte, antes: px[parte], despues: py[parte] })
      }
    }
  }
  return cambios
}

/** Todo lo guardado, en un texto que no depende del orden de las filas. */
export const textoDe = unaVez((c: Crudo): string =>
  TODAS_LAS_TABLAS.map((tabla) => [...filas(c, tabla)].map(([id, fila]) => `${id} ${texto(fila)}`).sort().join('\n')).join('\n\n'),
)

/** Cómo está una ficha en lo guardado, según el apartado 1 de DATOS-v2.md. */
export function comoEsta(c: Crudo, tabla: Tabla, id: Id): 'viva' | 'papelera' | 'tapada' | 'vaciada' | 'ausente' {
  const ficha: Registro | undefined = c[tabla].get(id)
  const m = c.marcas.get(id)
  const marca = m?.tabla === tabla ? m : undefined
  if (!ficha) return marca ? 'vaciada' : 'ausente'
  if (marca && marca.actualizadoEn >= ficha.existeEn) return 'tapada'
  return ficha.borradoEn === null ? 'viva' : 'papelera'
}

/** La mayor fecha de todo lo guardado, esté donde esté. El año de una obra o de una cita (`fecha`) y un capítulo no lo son. */
export function fechaMayor(x: unknown): number {
  if (typeof x === 'number') return x
  if (x === null || typeof x !== 'object') return 0
  const suyos = x instanceof Map ? [...x.values()] : Object.entries(x).map(([k, v]) => (k === 'fecha' || k === 'capitulo' ? 0 : v))
  return suyos.reduce<number>((mayor, v) => Math.max(mayor, fechaMayor(v)), 0)
}

/** PM. De lo que había guardado, lo que ha desaparecido o es más viejo que antes. */
export function loQueRetrocede(antes: Crudo, despues: Crudo): string[] {
  const malos: string[] = []
  for (const { tabla, id, parte, antes: a, despues: d } of cambiosDe(antes, despues)) {
    if (!a) continue
    const que = `${tabla}:${id} (${parte})`
    if (parte === 'marca') {
      if (!laMarcaSigue(a as Marca, d as Marca | undefined, despues)) malos.push(`${que} ${d ? 'es más vieja o ha perdido parte de su lista' : 'desaparece'}`)
      continue
    }
    if (!d) malos.push(`${que} desaparece`)
    else if (fechasDe(parte, d) < fechasDe(parte, a)) malos.push(`${que} retrocede: ${texto(a)} → ${texto(d)}`)
  }
  return malos
}

/** PM. Las marcas más viejas que la existencia de su ficha: esa ficha ha vuelto, y no se guardan. */
export const marcasViejas = (c: Crudo): string[] =>
  [...c.marcas.values()].filter((m) => ((c[m.tabla].get(m.id) as Registro | undefined)?.existeEn ?? -Infinity) > m.actualizadoEn).map((m) => `${m.tabla}:${m.id} guarda una marca más vieja que ella`)

/** Una marca puede desaparecer solo si su ficha ha vuelto después; y su lista puede perderse solo si gana otra más nueva. */
function laMarcaSigue(a: Marca, d: Marca | undefined, despues: Crudo): boolean {
  if (!d || d.tabla !== a.tabla) return ((despues[a.tabla].get(a.id) as Registro | undefined)?.existeEn ?? 0) > a.actualizadoEn || (d?.actualizadoEn ?? 0) > a.actualizadoEn
  if (d.actualizadoEn !== a.actualizadoEn) return d.actualizadoEn > a.actualizadoEn
  return Object.entries(a.con ?? {}).every(([id, fecha]) => (d.con?.[id] ?? 0) >= fecha)
}

/** Algo que crece cuando el registro es más nuevo, según el orden de la fusión: la fecha y, a la vez, lo borrado antes que lo vivo. */
function fechasDe(parte: Parte, registro: object): number {
  const { actualizadoEn = 0, existeEn = 0, borradoEn = null, preferidaEn = 0, segunV1 = 0 } = registro as Partial<Registro & Enlace>
  if (parte === 'contenido') return actualizadoEn
  if (parte === 'preferida') return preferidaEn || segunV1 / 2 ** 53
  return (parte === 'existencia' && existeEn ? existeEn : actualizadoEn) + (borradoEn === null ? 0 : 0.5)
}
