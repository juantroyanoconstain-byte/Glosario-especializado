/** Lo guardado, mirado registro a registro y sin usar nada de fusion.ts ni de escritura.ts: qué cambia, y si algo se ha perdido. */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { APUNTES, type Crudo, type Enlace, type Marca, type Registro } from '../../../../src/datos/nucleo/tipos'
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

/** Un texto que es el mismo si el valor es el mismo, tenga las claves en el orden que las tenga. */
export const texto = (x: unknown): string =>
  JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))

const EXISTENCIA = ['existeEn', 'borradoEn', 'unidoA']
const DE_LA_PREFERIDA = ['preferida', 'preferidaEn', 'segunV1']
const separar = (registro: object, suyos: readonly string[]): [object, object] => {
  const [suyo, resto]: [string, unknown][][] = [[], []]
  for (const x of Object.entries(registro)) (suyos.includes(x[0]) ? suyo! : resto!).push(x)
  return [Object.fromEntries(suyo!), Object.fromEntries(resto!)]
}
/** Las partes de una fila, cada una con sus campos. */
export function partesDe(tabla: TablaGuardada, fila: object): Partial<Record<Parte, object>> {
  if ((TABLAS as readonly string[]).includes(tabla)) {
    const [existencia, contenido] = separar(fila, EXISTENCIA)
    return { contenido, existencia }
  }
  if (tabla !== 'enlaces') return tabla === 'marcas' ? { marca: fila } : { apunte: fila }
  const [preferida, existencia] = separar(fila, DE_LA_PREFERIDA)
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

export const textoDe = (c: Crudo): string =>
  texto(TODAS_LAS_TABLAS.map((tabla) => [...filas(c, tabla)].sort(([a], [b]) => (a < b ? -1 : 1))))

/** Cómo está una ficha en lo guardado, según el apartado 1 de DATOS-v2.md. */
export function comoEsta(c: Crudo, tabla: Tabla, id: Id): 'viva' | 'papelera' | 'tapada' | 'vaciada' | 'ausente' {
  const ficha: Registro | undefined = c[tabla].get(id)
  const m = c.marcas.get(id)
  const marca = m?.tabla === tabla ? m : undefined
  if (!ficha) return marca ? 'vaciada' : 'ausente'
  if (marca && marca.actualizadoEn >= ficha.existeEn) return 'tapada'
  return ficha.borradoEn === null ? 'viva' : 'papelera'
}

/** La mayor fecha de todo lo guardado. */
export function fechaMayor(c: Crudo): number {
  let mayor = 0
  const mirar = (x: unknown): void => void (typeof x === 'number' && x > mayor && (mayor = x))
  for (const tabla of TABLAS) for (const f of (c[tabla] as ReadonlyMap<Id, Registro>).values()) [f.actualizadoEn, f.existeEn, f.borradoEn].forEach(mirar)
  for (const tabla of APUNTES) for (const a of c[tabla].values()) [a.actualizadoEn, a.borradoEn].forEach(mirar)
  for (const l of c.enlaces.values()) [l.preferidaEn, l.segunV1].forEach(mirar)
  for (const m of c.marcas.values()) [m.actualizadoEn, m.borradoEn].forEach(mirar)
  return mayor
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
