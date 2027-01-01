/**
 * El punto b) del apartado 2 de DATOS-v2.md (los términos unidos), dicho otra vez y sin mirar cómo lo hace el núcleo. El núcleo pasa los
 * apuntes de término en término; aquí se mira cada apunte por su cuenta: en qué término acaba y si alguien lo quitó de allí.
 */
import type { Id } from '../../../../src/dominio/tipos'
import type { Apunte, Crudo, Definicion, Enlace, EnlaceExpresion, EnlaceFamilia, VersiculoDeTermino } from '../../../../src/datos/nucleo/tipos'
import { comoEsta, unaVez } from './guardado'

/** Un apunte en el término en el que acaba: el más reciente de los puestos (o de los quitados, si no queda ninguno puesto). */
export interface EnSuSitio<A> {
  a: A
  terminos: readonly Id[]
  puesto: boolean
}
export interface Uniones {
  /** De cada círculo, el que se ve: cuenta como vivo. */
  cabezas: ReadonlySet<Id>
  enlacesDe(d: Definicion): EnSuSitio<Enlace>[]
  versiculos: ReadonlyMap<string, EnSuSitio<VersiculoDeTermino>>
  familias: ReadonlyMap<string, EnSuSitio<EnlaceFamilia>>
  expresiones: ReadonlyMap<string, EnSuSitio<EnlaceExpresion>>
}

/** El primero, según esos valores, de mayor a menor. */
export function elMayor<T>(lista: readonly T[], valores: (x: T) => readonly (number | string)[]): T {
  return [...lista].sort((x, y) => {
    const [a, b] = [valores(x), valores(y)]
    const i = a.findIndex((n, j) => n !== b[j])
    return i < 0 ? 0 : a[i]! < b[i]! ? 1 : -1
  })[0]!
}

/** Con quién se unió cada término que no está vivo, si su cadena acaba en uno que tenga ficha o marca. */
const conQuienSeUnieron = unaVez(seguirLasUniones)

function seguirLasUniones(c: Crudo): { siguiente: ReadonlyMap<Id, Id>; cabezas: ReadonlySet<Id> } {
  const suya = (t: Id) => (c.marcas.get(t)?.tabla === 'terminos' ? c.marcas.get(t) : undefined)
  const seUnio = (t: Id): Id | undefined => (comoEsta(c, 'terminos', t) === 'viva' ? undefined : (c.terminos.get(t) ?? suya(t))?.unidoA)
  const todos = new Set([...c.terminos.keys(), ...[...c.marcas.values()].filter((m) => m.tabla === 'terminos').map((m) => m.id)])
  const cabezas = new Set<Id>()
  for (const t of todos) {
    const camino: Id[] = []
    for (let s: Id | undefined = t; s !== undefined; s = seUnio(s)) {
      const vuelta = camino.indexOf(s)
      if (vuelta >= 0) cabezas.add(camino.slice(vuelta).sort()[0]!)
      if (vuelta >= 0) break
      camino.push(s)
    }
  }
  const pasos = new Map([...todos].flatMap((t): [Id, Id][] => (seUnio(t) === undefined || cabezas.has(t) ? [] : [[t, seUnio(t)!]])))
  return { siguiente: new Map([...pasos].filter(([t]) => comoEsta(c, 'terminos', alFinal(t, pasos)) !== 'ausente')), cabezas }
}

function alFinal(t: Id, siguiente: ReadonlyMap<Id, Id>): Id {
  while (siguiente.has(t)) t = siguiente.get(t)!
  return t
}

/** El término en el que se ve lo de ese: el que queda, si se unió a otro; si no, él mismo. */
export const dondeAcaba = (c: Crudo, t: Id): Id => alFinal(t, conQuienSeUnieron(c).siguiente)

/** La versión 1 solo sabía de un término por definición: el enlace que sale de lo último que dijo de ella, se haya quitado después o no. */
function loUltimoEnLaV1(c: Crudo, definicion: Id): Enlace | undefined {
  const suyos = [...c.enlaces.values()].filter((l) => l.definicionId === definicion && l.segunV1 !== undefined)
  return suyos.length > 0 ? elMayor(suyos, (l) => [l.segunV1!, l.terminoId]) : undefined
}

/** ¿Lleva ese enlace una marca de preferida que cuente? La que puso la versión 1, si nadie la ha tocado en la 2, solo en lo último que dijo ella. */
export function llevaLaMarca(c: Crudo, l: Enlace): boolean {
  const laPusoLaV1 = l.preferidaEn === 0 && l.segunV1 !== undefined
  return l.preferida && (!laPusoLaV1 || loUltimoEnLaV1(c, l.definicionId)?.id === l.id)
}

export function unionesSegunLasReglas(c: Crudo): Uniones {
  const { siguiente, cabezas } = conQuienSeUnieron(c)
  const fin = (t: Id): Id => alFinal(t, siguiente)
  /** Desde cuándo está unido a otro. */
  const unidoEn = (t: Id): number => (comoEsta(c, 'terminos', t) === 'papelera' ? c.terminos.get(t)!.existeEn : c.marcas.get(t)!.actualizadoEn)
  /** ¿Se llega de uno a otro siguiendo uniones de esa fecha o de antes? */
  const llega = (de: Id, a: Id, hasta: number): boolean => {
    let t = de
    while (t !== a && siguiente.has(t) && unidoEn(t) <= hasta) t = siguiente.get(t)!
    return t === a
  }
  /** Lo quitaron de un sitio en el que ya se veía, después de ponerlo o a la vez. */
  const loQuitaron = <A extends Apunte>(a: A, quitados: readonly A[], de: (a: A) => readonly Id[]): boolean =>
    de(a).some((t) => siguiente.has(t)) &&
    quitados.some((q) => q.actualizadoEn >= a.actualizadoEn && de(a).every((t) => de(q).some((n) => llega(t, n, q.actualizadoEn))))

  const enSuSitio = <A extends Apunte>(apuntes: Iterable<A>, de: (a: A) => readonly Id[], clave: (a: A, terminos: readonly Id[]) => string | null) => {
    const grupos = new Map<string, A[]>()
    for (const a of apuntes) {
      const k = clave(a, de(a).map(fin))
      if (k !== null) grupos.set(k, [...(grupos.get(k) ?? []), a])
    }
    return new Map([...grupos].map(([k, suyos]): [string, EnSuSitio<A>] => {
      const quitados = suyos.filter((a) => a.borradoEn !== null)
      const puestos = suyos.filter((a) => a.borradoEn === null && !loQuitaron(a, quitados, de))
      const a = elMayor(puestos.length > 0 ? puestos : suyos, (x) => [x.actualizadoEn])
      return [k, { a, terminos: de(a).map(fin), puesto: puestos.length > 0 }]
    }))
  }

  /** Los puntos a) y b) de los enlaces: lo que dijo la versión 1 vale una vez, y lo que llega se mezcla registro a registro. */
  const enlacesDe = (d: Definicion): EnSuSitio<Enlace>[] => {
    const guardados = [...c.enlaces.values()].filter((l) => l.definicionId === d.id)
    const supuesto = { id: `${d.id}~p-${d.id}`, definicionId: d.id, terminoId: `p-${d.id}`, actualizadoEn: 0, borradoEn: null, nombre: '', preferida: false, preferidaEn: 0 }
    const suyos: Enlace[] = guardados.length > 0 ? guardados : [supuesto]
    const quitados = suyos.filter((l) => l.borradoEn !== null)
    const vale = loUltimoEnLaV1(c, d.id)
    const yaNoCuenta = (l: Enlace): boolean => l.segunV1 !== undefined && l.actualizadoEn === d.creadoEn && l !== vale
    const juntos = (t: Id): { puestos: Enlace[]; fuera: Enlace[] } => {
      const deLosUnidos = [...siguiente].filter(([, s]) => s === t).map(([x]) => x).sort().map(juntos)
      const [puestos, fuera] = [deLosUnidos.flatMap((x) => x.puestos), deLosUnidos.flatMap((x) => x.fuera)]
      for (const l of suyos.filter((x) => x.terminoId === t)) {
        // Uno de la versión 1 que ya no cuenta vuelve a contar, como está guardado, si le llega otro que sí está puesto.
        const puesto = l.borradoEn === null && (yaNoCuenta(l) ? puestos.length > 0 : !loQuitaron(l, quitados, (x) => [x.terminoId]))
        ;(puesto ? puestos : fuera).unshift(l)
      }
      return { puestos, fuera }
    }
    return [...new Set(suyos.map((l) => fin(l.terminoId)))].map((t) => {
      const { puestos, fuera } = juntos(t)
      if (puestos.length === 0) return { a: elMayor(fuera, (l) => [l.actualizadoEn]), terminos: [t], puesto: false }
      const existe = elMayor(puestos, (l) => [l.actualizadoEn, JSON.stringify(l.nombre)])
      const loDice = elMayor(puestos, (l) => [l.preferidaEn, l.preferidaEn === 0 ? (l.segunV1 ?? -1) : 0, Number(llevaLaMarca(c, l))])
      return {
        a: { ...existe, preferida: llevaLaMarca(c, loDice), preferidaEn: loDice.preferidaEn, segunV1: Math.max(...puestos.map((l) => l.segunV1 ?? -1)) },
        terminos: [t],
        puesto: true,
      }
    })
  }

  return {
    cabezas,
    enlacesDe,
    versiculos: enSuSitio(c.versiculos.values(), (v) => [v.terminoId], (v, [t]) => `${t}~${v.libro}.${v.capitulo}.${v.versiculo}${v.otraForma ? '~otra' : ''}`),
    familias: enSuSitio(c.familias.values(), (f) => [f.a, f.b], (_, [a, b]) => (a === b ? null : [a!, b!].sort().join('~'))),
    expresiones: enSuSitio(c.expresiones.values(), (x) => [x.expresionId, x.palabraId], (_, [e, p]) => (e === p ? null : `${e}~${p}`)),
  }
}
