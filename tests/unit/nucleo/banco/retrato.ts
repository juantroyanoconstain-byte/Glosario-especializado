/**
 * Lo que ve el dueño, dicho cosa a cosa y sin fechas, para poder comparar dos momentos, dos aparatos o las dos versiones. Mira
 * directamente lo que da la vista: no usa consultas.ts ni efecto.ts, que son de lo que se comprueba.
 */
import { clave } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Calculo, Crudo } from '../../../../src/datos/nucleo/tipos'
import type { Estado as EstadoV1 } from '../../../datos/v1/codigo/datos/estado'
import { comoEsta, unaVez } from './guardado'
import type { Aparato } from './mundo'
import { VACIAS } from './pedidos'

/**
 * De cada cosa que se ve, cómo se ve:
 * - «terminos:t1», «obras:o1»… → «viva», «en uso» o «papelera», y lo que pone en ella;
 * - «en:d1~t1» (la definición se ve en el término) → «sí» o «preferida»;
 * - «versiculo:t1~lucas.1.2» → «misma» u «otra»; «familia:t1» → los demás de su familia; «expresion:e~p»; «capitulo:lucas.1».
 */
export type Retrato = ReadonlyMap<string, string>

/** Lo que se lee en una ficha de cada tabla: los campos de su formulario. */
export const CAMPOS = Object.fromEntries(TABLAS.map((t) => [t, Object.keys(VACIAS[t])])) as Record<Tabla, string[]>
const contenido = (tabla: Tabla, ficha: object): string => {
  const suya = ficha as Record<string, unknown> // una ficha es también un objeto cualquiera: aquí se miran sus campos por su nombre
  return JSON.stringify(CAMPOS[tabla].map((k) => suya[k]))
}

export const retrato = unaVez(hacerRetrato)
export const retratoV1 = unaVez(hacerRetratoV1)
export const retratoDe = (a: Aparato): Retrato => (a.version === 1 ? retratoV1(a.datos) : retrato(a.calculo))

function hacerRetrato({ visto, derivado }: Calculo): Retrato {
  const r = new Map<string, string>()
  const seVe = (tabla: Tabla, id: Id): boolean => visto[tabla].get(id)?.borradoEn === null
  for (const tabla of TABLAS) {
    for (const ficha of visto[tabla].values()) {
      const clave = `${tabla}:${ficha.id}` as const
      const donde = ficha.borradoEn !== null ? 'papelera' : derivado.porNecesidad.has(clave) ? 'en uso' : 'viva'
      r.set(clave, `${donde} ${contenido(tabla, ficha)}`)
    }
  }
  for (const l of visto.enlaces.values()) {
    if (l.borradoEn === null && seVe('definiciones', l.definicionId) && seVe('terminos', l.terminoId)) r.set(`en:${l.id}`, l.preferida ? 'preferida' : 'sí')
  }
  for (const a of visto.versiculos.values()) {
    if (a.borradoEn !== null || !seVe('terminos', a.terminoId)) continue
    const donde = `versiculo:${a.terminoId}~${a.libro}.${a.capitulo}.${a.versiculo}`
    if (!a.otraForma || !r.has(donde)) r.set(donde, a.otraForma ? 'otra' : 'misma')
  }
  for (const x of visto.expresiones.values()) {
    if (x.borradoEn === null && seVe('terminos', x.expresionId) && seVe('terminos', x.palabraId)) r.set(`expresion:${x.id}`, 'sí')
  }
  for (const x of visto.capitulos.values()) if (x.borradoEn === null) r.set(`capitulo:${x.id}`, 'sí')
  const enteros = (id: Id): boolean => seVe('terminos', id) && derivado.porNecesidad.get(`terminos:${id}`)?.parcial !== true
  for (const grupo of gruposDe([...visto.familias.values()].filter((x) => x.borradoEn === null))) {
    const suyos = grupo.filter(enteros).sort()
    if (suyos.length > 1) for (const id of suyos) r.set(`familia:${id}`, suyos.filter((x) => x !== id).join(' '))
  }
  return r
}

/** Los grupos que salen de ir de lazo en lazo. */
export function gruposDe(lazos: readonly { a: Id; b: Id }[]): Id[][] {
  const grupoDe = new Map<Id, Id[]>()
  for (const { a, b } of lazos) {
    const [uno, otro] = [grupoDe.get(a) ?? [a], grupoDe.get(b) ?? [b]]
    if (uno === otro) continue
    const juntos = [...uno, ...otro]
    for (const id of juntos) grupoDe.set(id, juntos)
  }
  return [...new Set(grupoDe.values())]
}

/** Lo mismo, en la versión 1. */
function hacerRetratoV1(e: EstadoV1): Retrato {
  const r = new Map<string, string>()
  for (const tabla of TABLAS) {
    for (const ficha of e[tabla].values()) r.set(`${tabla}:${ficha.id}`, `${ficha.borradoEn === null ? 'viva' : 'papelera'} ${contenido(tabla, ficha)}`)
  }
  for (const d of e.definiciones.values()) if (d.borradoEn === null) r.set(`en:${d.id}~${d.terminoId}`, d.preferida ? 'preferida' : 'sí')
  return r
}

export const situacion = (r: Retrato, clave: string): string => /^(viva|en uso|papelera)/.exec(r.get(clave) ?? '')?.[0] ?? 'no se ve'
export const seVe = (r: Retrato, clave: string): boolean => ['viva', 'en uso'].includes(situacion(r, clave))
export const terminosDe = (r: Retrato, definicionId: Id): Id[] =>
  [...r.keys()].filter((k) => k.startsWith(`en:${definicionId}~`)).map((k) => k.slice(k.lastIndexOf('~') + 1))
export const definicionesDe = (r: Retrato, terminoId: Id): Id[] =>
  [...r.keys()].filter((k) => k.startsWith('en:') && k.endsWith(`~${terminoId}`)).map((k) => k.slice(3, k.lastIndexOf('~')))

/** Las cosas que se ven de distinta manera. */
export const distintas = (a: Retrato, b: Retrato): string[] => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort()

/** Las diferencias, para leerlas. */
export const comparados = (a: Retrato, b: Retrato, claves = distintas(a, b)): string =>
  claves.slice(0, 8).map((k) => `${k}: ${a.get(k) ?? '(nada)'} → ${b.get(k) ?? '(nada)'}`).join(' | ') + (claves.length > 8 ? ` | y ${claves.length - 8} más` : '')

/** Solo lo que se ve vivo: sin la papelera. */
export const loVivo = (r: Retrato): Retrato => new Map([...r].filter(([, como]) => !como.startsWith('papelera')))

/** P6. Lo que tiene que cumplir lo que se ve, siempre. Devuelve lo que no se cumple. */
export function invariantes(c: Calculo): string[] {
  const { visto, derivado } = c
  const malos: string[] = []
  const vivo = (tabla: Tabla, id: Id | null): boolean => id !== null && visto[tabla].get(id)?.borradoEn === null
  const preferidas = new Map<string, Id>()
  const conTermino = new Set<Id>()
  for (const l of visto.enlaces.values()) {
    if (!visto.definiciones.has(l.definicionId)) malos.push(`el enlace ${l.id} es de una definición que no se ve`)
    if (l.borradoEn !== null || !vivo('definiciones', l.definicionId) || !vivo('terminos', l.terminoId)) continue
    conTermino.add(l.definicionId)
    if (!l.preferida) continue
    const grupo = `${l.terminoId} ${clave(visto.definiciones.get(l.definicionId)!.acepcion)}`
    if (preferidas.has(grupo)) malos.push(`dos preferidas en ${grupo}: ${preferidas.get(grupo)} y ${l.definicionId}`)
    preferidas.set(grupo, l.definicionId)
  }
  for (const d of visto.definiciones.values()) {
    if (d.borradoEn !== null) continue
    if (!conTermino.has(d.id)) malos.push(`la definición ${d.id} se ve sin ningún término`)
    if (d.obraId !== null && !vivo('obras', d.obraId)) malos.push(`la definición ${d.id} enseña una obra que no se ve: ${d.obraId}`)
    if (d.edicionId !== null && !vivo('ediciones', d.edicionId)) malos.push(`la definición ${d.id} enseña una edición que no se ve: ${d.edicionId}`)
    if (d.edicionId !== null && visto.ediciones.get(d.edicionId)?.obraId !== d.obraId) malos.push(`la definición ${d.id} enseña una edición de otra obra`)
  }
  for (const o of visto.obras.values()) {
    if (o.borradoEn !== null) continue
    for (const id of [o.autorId, o.promulgadoPorId]) if (id !== null && !vivo('autores', id)) malos.push(`la obra ${o.id} enseña un autor que no se ve: ${id}`)
  }
  for (const e of visto.ediciones.values()) if (e.borradoEn === null && !vivo('obras', e.obraId)) malos.push(`la edición ${e.id} se ve viva sin su obra`)
  for (const t of visto.terminos.values()) if (t.borradoEn === null && t.unidoA !== undefined) malos.push(`el término ${t.id} se ve vivo y unido a otro`)
  for (const clave of derivado.porNecesidad.keys()) {
    const [tabla, id] = clave.split(':') as [Tabla, Id]
    if (!vivo(tabla, id)) malos.push(`${clave} está «en uso» y no se ve`)
  }
  for (const [id, { tabla }] of visto.marcas) if (visto[tabla].has(id)) malos.push(`${tabla}:${id} se ve, y consta que no`)
  return malos
}

/**
 * P6. La vista no trae los enlaces de una definición que no se ve (apartado 2, c): la tapada por su propia marca, la que se vació con su
 * término, la que solo tiene marca y la que no consta. Así nadie tiene que cruzarlos con las definiciones que se ven. Los de una que se ve
 * en la papelera siguen viniendo, cada uno en su término o en el que quedó al unirlo: dicen de qué palabras era.
 */
export function enlacesDeLasQueNoSeVen(crudo: Crudo, { visto, derivado }: Calculo): string[] {
  const porque = { tapada: 'tapada por su marca', vaciada: 'de la que solo queda la marca', ausente: 'que no consta', viva: 'que se vació con su término', papelera: 'que se vació con su término' }
  const sobran = [...visto.enlaces.values()]
    .filter((l) => !visto.definiciones.has(l.definicionId))
    .map((l) => `la vista trae el enlace ${l.id}, de una definición ${porque[comoEsta(crudo, 'definiciones', l.definicionId)]}`)
  const faltan = [...crudo.enlaces.values()]
    .filter((l) => (visto.definiciones.get(l.definicionId)?.borradoEn ?? null) !== null)
    .filter((l) => ![l.terminoId, derivado.destino.get(l.terminoId) ?? l.terminoId].some((t) => visto.enlaces.has(`${l.definicionId}~${t}`)))
    .map((l) => `la vista no trae el enlace ${l.id}, de una definición que se ve en la papelera`)
  return [...sobran, ...faltan]
}

/** El círculo de términos unidos unos con otros en el que está ese, empezando por él; o nada, si no está en ninguno. */
export function circuloDe(crudo: Crudo, t: Id): Id[] | null {
  const seUnio = (x: Id): Id | undefined => (comoEsta(crudo, 'terminos', x) === 'viva' ? undefined : (crudo.terminos.get(x) ?? crudo.marcas.get(x))?.unidoA)
  const camino = [t]
  for (let s = seUnio(t); s !== undefined && !camino.includes(s); s = seUnio(s)) camino.push(s)
  return seUnio(camino[camino.length - 1]!) === t ? camino : null
}

/** P6. De los términos que se unieron unos con otros, en círculo, se ve el de menor identificador, y ninguno más. */
export function circulosMalCortados(crudo: Crudo, c: Calculo): string[] {
  return [...crudo.terminos.keys()].flatMap((t) => {
    const camino = circuloDe(crudo, t)
    if (!camino) return []
    const [seVeEste, tocaba] = [c.visto.terminos.get(t)?.borradoEn === null, [...camino].sort()[0] === t]
    return seVeEste === tocaba ? [] : [`del círculo ${camino.join(' → ')} ${tocaba ? 'no se ve' : 'se ve'} ${t}`]
  })
}
