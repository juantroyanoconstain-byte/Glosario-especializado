/**
 * El apartado b) de la vista (vista.ts): términos unidos.
 *
 * Unir no copia nada. El término absorbido va a la papelera con `unidoA`, y lo suyo (definiciones, versículos, familia y
 * expresiones) se ve en el que queda, con sus mismas fechas. Si hay una cadena (x se unió a y, y a z), pasa salto a
 * salto, empezando por el más lejano. Al restaurar el absorbido deja de tener `unidoA`, y recupera lo suyo.
 */
import type { Id } from '../../dominio/tipos'
import { borradaDesde, claveDeApunte, estadoGuardado, idEnlace, idExpresion, idFamilia, idVersiculo, marcaDe, porTexto } from './crudo'
import { mezclarEnlaces } from './fusion'
import type { Apunte, ClaveDeApunte, Crudo, Enlace, EnlaceExpresion, EnlaceFamilia, TablaDeApuntes, VersiculoDeTermino } from './tipos'
import { agrupar, type EnCurso, type TablaVista } from './vista-comun'

/** `deAntes`: los enlaces que se ven quitados por el apartado a), como se verían si siguieran puestos. */
export function juntarLosUnidos(v: EnCurso, deAntes: Map<string, Enlace>): void {
  const cadenas = seguirCadenas(v)
  // Empieza por el más lejano, para que cada uno pase también lo que ha recibido; entre iguales, siempre en el mismo orden.
  const unidos = [...cadenas].filter(([, c]) => c.pasos > 0 && c.fin !== null).sort(([x, c], [y, d]) => d.pasos - c.pasos || porTexto(x, y))
  if (unidos.length === 0) return
  for (const [x, { fin }] of unidos) if (fin !== null) v.derivado.destino.set(x, fin)

  /** El enlace que ya tiene el que queda, si es de los que quitó a), se mira como si siguiera puesto: lo que llega dice que lo está. */
  const llegaEnlace = (propio: Enlace, llega: Enlace): Enlace => {
    const puesto = llega.borradoEn === null ? deAntes.get(propio.id) : undefined
    if (puesto) deAntes.delete(propio.id) // solo con el primero que llega: desde ahí, lo que ya se ha juntado
    const suyo = puesto ?? propio
    return suyo.borradoEn === null && llega.borradoEn === null ? mezclarEnlaces(suyo, llega) : llegaApunte(suyo, llega)
  }
  /** Desde cuándo se ve en `n` lo de `x`: la más reciente de las uniones que llevan de uno a otro. Si no llevan, nunca. */
  const desdeCuando = (x: Id, n: Id): number => {
    let desde = -Infinity
    for (let y: Id | undefined = x; y !== undefined; y = cadenas.get(y)?.siguiente) {
      if (y === n) return desde
      desde = Math.max(desde, borradaDesde(v.crudo, 'terminos', y))
    }
    return Infinity
  }
  const { destino } = v.derivado
  const pasan = [
    traslado('enlaces', v.enlaces, destino, desdeCuando, enlaceEn, llegaEnlace),
    traslado('versiculos', v.versiculos, destino, desdeCuando, versiculoEn, llegaApunte),
    traslado('familias', v.familias, destino, desdeCuando, familiaEn, llegaApunte),
    traslado('expresiones', v.expresiones, destino, desdeCuando, expresionEn, llegaApunte),
  ]
  for (const [x, { siguiente }] of unidos) {
    if (siguiente !== undefined) v.derivado.aportes.set(x, { a: siguiente, apuntes: pasan.flatMap((pasar) => pasar(x, siguiente)).sort() })
  }
}

// ---------------------------------------------------------------------------
// Quién se unió a quién
// ---------------------------------------------------------------------------

interface Cadena {
  siguiente: Id | undefined
  /** El término en el que acaba, o null si acaba en uno que no consta en ningún sitio: entonces no hay a quién dar nada. */
  fin: Id | null
  /** Cuántos saltos hay hasta el final. */
  pasos: number
}

/** El término al que se unió otro que no está vivo. Manda su ficha; el dato de la marca solo cuenta si no hay ficha. */
function siguienteDe(c: Crudo, x: Id): Id | undefined {
  const ficha = c.terminos.get(x)
  return ficha ? ficha.unidoA : marcaDe(c, 'terminos', x)?.unidoA
}

/** Sigue cada cadena hasta el final. */
function seguirCadenas(v: EnCurso): Map<Id, Cadena> {
  const siguiente = (x: Id) => (v.vivos.has(x) ? undefined : siguienteDe(v.crudo, x))
  const unidos: Id[] = []
  for (const t of v.crudo.terminos.values()) if (siguiente(t.id) !== undefined) unidos.push(t.id)
  for (const m of v.crudo.marcas.values()) if (m.tabla === 'terminos' && siguiente(m.id) !== undefined) unidos.push(m.id)
  cortarCirculos(v, unidos, siguiente)

  const cadenas = new Map<Id, Cadena>()
  for (const x of unidos) {
    const camino: Id[] = []
    for (let y: Id | undefined = x; y !== undefined && !cadenas.has(y); y = siguiente(y)) camino.push(y)
    // De atrás adelante: cada uno, cuando ya se sabe cómo acaba el siguiente.
    for (const y of camino.reverse()) {
      const s = siguiente(y)
      const resto = s === undefined ? undefined : cadenas.get(s)
      if (resto) cadenas.set(y, { siguiente: s, fin: resto.fin, pasos: resto.pasos + 1 })
      else cadenas.set(y, { siguiente: undefined, fin: estadoGuardado(v.crudo, 'terminos', y) === 'ausente' ? null : y, pasos: 0 })
    }
  }
  return cadenas
}

/**
 * Un círculo (x se unió a y en un aparato, y a x en otro) se corta en el término de menor identificador: ese se ve vivo, y
 * los demás le aportan lo suyo. Desde aquí, toda cadena acaba.
 */
function cortarCirculos(v: EnCurso, unidos: readonly Id[], siguiente: (x: Id) => Id | undefined): void {
  const mirados = new Set<Id>()
  for (const x of unidos) {
    const camino = new Set<Id>()
    let y: Id | undefined = x
    while (y !== undefined && !mirados.has(y)) {
      mirados.add(y)
      camino.add(y)
      y = siguiente(y)
    }
    if (y === undefined || !camino.has(y)) continue
    const circulo = [y]
    for (let z = siguiente(y); z !== undefined && z !== y; z = siguiente(z)) circulo.push(z)
    const queda = circulo.reduce((a, b) => (b < a ? b : a))
    v.vivos.add(queda)
    v.circulos.set(queda, circulo)
  }
}

// ---------------------------------------------------------------------------
// Pasar lo de uno al otro
// ---------------------------------------------------------------------------

/** Un apunte de `x`, escrito en `n`; null si uniría a `n` consigo mismo: entonces desaparece. */
type EscribirEn<A> = (a: A, x: Id, n: Id) => A | null

const enlaceEn: EscribirEn<Enlace> = (l, _x, n) => ({ ...l, id: idEnlace(l.definicionId, n), terminoId: n })
const versiculoEn: EscribirEn<VersiculoDeTermino> = (a, _x, n) => ({ ...a, id: idVersiculo(n, a, a.otraForma), terminoId: n })
const familiaEn: EscribirEn<EnlaceFamilia> = (f, x, n) => {
  const uno = f.a === x ? n : f.a
  const otro = f.b === x ? n : f.b
  return uno === otro ? null : { ...f, id: idFamilia(uno, otro), a: uno < otro ? uno : otro, b: uno < otro ? otro : uno }
}
const expresionEn: EscribirEn<EnlaceExpresion> = (e, x, n) => {
  const expresionId = e.expresionId === x ? n : e.expresionId
  const palabraId = e.palabraId === x ? n : e.palabraId
  return expresionId === palabraId ? null : { ...e, id: idExpresion(expresionId, palabraId), expresionId, palabraId }
}

/** Lo que se ve cuando llega un apunte y el que queda ya tiene el mismo: el que esté puesto y, si los dos están igual, el más reciente. */
function llegaApunte<A extends Apunte>(propio: A, llega: A): A {
  const [suyo, otro] = [propio, llega].map((a) => a.borradoEn === null)
  if (suyo !== otro) return suyo ? propio : llega
  return llega.actualizadoEn > propio.actualizadoEn ? llega : propio
}

/**
 * Prepara el paso de los apuntes de una tabla: busca una sola vez los de los términos unidos (`destino`) y devuelve la función
 * que los pasa de `x` a `n` y dice cuáles eran.
 */
function traslado<A extends Apunte & ({ terminoId: Id } | EnlaceFamilia | EnlaceExpresion)>(
  nombre: TablaDeApuntes,
  tabla: TablaVista<A>,
  destino: ReadonlyMap<Id, Id>,
  desdeCuando: (x: Id, n: Id) => number,
  escribirEn: EscribirEn<A>,
  llega: (propio: A, llega: A) => A,
): (x: Id, n: Id) => ClaveDeApunte[] {
  const deCadaUno = new Map<Id, string[]>()
  for (const x of destino.keys()) deCadaUno.set(x, [])
  const apuntar = (a: A) => {
    for (const t of terminosDe(a)) deCadaUno.get(t)?.push(a.id)
  }
  for (const a of tabla.filas.values()) apuntar(a)

  /** La clave que tendrá al final, cuando todo haya pasado. */
  const alFinal = (a: A): string | undefined => {
    let b: A | null = a
    for (const t of terminosDe(a)) if (b) b = escribirEn(b, t, destino.get(t) ?? t)
    return b?.id
  }
  const quitados = agrupar([...tabla.guardada.values()].filter((a) => a.borradoEn !== null), alFinal)
  /**
   * ¿Quitó alguien este apunte de un sitio en el que ya lo veía? Se quitó entonces de un término al que ya se había unido el suyo, y
   * después de ponerlo. Que se quitara de otro que también se unió no dice nada de este.
   */
  const loQuitaron = (a: A): boolean =>
    (quitados.get(alFinal(a)) ?? []).some((q) => {
      const uniones = terminosDe(a).map((x) => Math.min(...terminosDe(q).map((n) => desdeCuando(x, n))))
      return q.actualizadoEn >= Math.max(a.actualizadoEn, ...uniones)
    })
  // Se decide antes de pasar nada: después ya no se sabe de qué término era cada cosa.
  for (const id of new Set([...deCadaUno.values()].flat())) {
    const a = tabla.filas.get(id)
    if (a?.borradoEn === null && loQuitaron(a)) tabla.poner({ ...a, borradoEn: a.actualizadoEn })
  }

  return (x, n) => {
    const pasados: ClaveDeApunte[] = []
    for (const id of deCadaUno.get(x) ?? []) {
      const suyo = tabla.filas.get(id)
      if (!suyo) continue // un lazo que ya se fue con el término del otro lado
      tabla.quitar(id)
      pasados.push(claveDeApunte(nombre, id))
      const nuevo = escribirEn(suyo, x, n)
      if (!nuevo) continue
      const propio = tabla.filas.get(nuevo.id)
      const queda = propio ? llega(propio, nuevo) : nuevo
      tabla.poner(queda)
      apuntar(queda) // `n` puede estar unido a otro: lo pasará él
    }
    return pasados
  }
}

/** Un apunte habla de un término, o de los dos que une. */
function terminosDe(a: { terminoId: Id } | EnlaceFamilia | EnlaceExpresion): Id[] {
  if ('terminoId' in a) return [a.terminoId]
  return 'a' in a ? [a.a, a.b] : [a.expresionId, a.palabraId]
}
