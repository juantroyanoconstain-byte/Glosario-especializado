/**
 * El apartado b) de la vista (vista.ts): términos unidos.
 *
 * Unir no copia nada. El término absorbido va a la papelera con `unidoA`, y lo suyo (definiciones, versículos, familia y
 * expresiones) se ve en el que queda, con sus mismas fechas. Si hay una cadena (x se unió a y, y a z), pasa salto a
 * salto, empezando por el más lejano. Al restaurar el absorbido deja de tener `unidoA`, y recupera lo suyo.
 */
import type { Id } from '../../dominio/tipos'
import { borradaDesde, claveDeApunte, estadoGuardado, idEnlace, idExpresion, idFamilia, idVersiculo, marcaDe, porTexto } from './crudo'
import { compararPreferida } from './fusion'
import type { Apunte, ClaveDeApunte, Crudo, Enlace, EnlaceExpresion, EnlaceFamilia, TablaDeApuntes, VersiculoDeTermino } from './tipos'
import type { EnCurso, TablaVista } from './vista-comun'

/** `deAntes`: los enlaces que se ven quitados por el apartado a). */
export function juntarLosUnidos(v: EnCurso, deAntes: Set<string>): void {
  const cadenas = seguirCadenas(v)
  // Empieza por el más lejano, para que cada uno pase también lo que ha recibido; entre iguales, siempre en el mismo orden.
  const unidos = [...cadenas].filter(([, c]) => c.pasos > 0 && c.fin !== null).sort(([x, c], [y, d]) => d.pasos - c.pasos || porTexto(x, y))
  if (unidos.length === 0) return
  for (const [x, { fin }] of unidos) if (fin !== null) v.derivado.destino.set(x, fin)

  /** El enlace que ya tiene el que queda se mira como está guardado, no como lo dejó a): lo que llega dice que sigue puesto. */
  const llegaEnlace = (propio: Enlace, llega: Enlace, desde: number): Enlace => {
    if (llega.borradoEn !== null) return llegaApunte(propio, llega, desde)
    const suyo = deAntes.delete(propio.id) ? (v.crudo.enlaces.get(propio.id) ?? propio) : propio
    if (suyo.borradoEn !== null) return llegaApunte(suyo, llega, desde)
    return compararPreferida(suyo, llega) >= 0 ? suyo : { ...suyo, preferida: llega.preferida, preferidaEn: llega.preferidaEn }
  }
  const pasan = [
    traslado(v, 'enlaces', v.enlaces, enlaceEn, llegaEnlace),
    traslado(v, 'versiculos', v.versiculos, versiculoEn, llegaApunte),
    traslado(v, 'familias', v.familias, familiaEn, llegaApunte),
    traslado(v, 'expresiones', v.expresiones, expresionEn, llegaApunte),
  ]
  for (const [x, { siguiente }] of unidos) {
    if (siguiente === undefined) continue
    const desde = borradaDesde(v.crudo, 'terminos', x)
    v.derivado.aportes.set(x, { a: siguiente, apuntes: pasan.flatMap((pasar) => pasar(x, siguiente, desde)).sort() })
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

/**
 * Sigue cada cadena hasta el final. Un círculo (x se unió a y en un aparato, y a x en otro) se corta en el término de
 * menor identificador: ese se ve vivo, y los demás le aportan lo suyo.
 */
function seguirCadenas(v: EnCurso): Map<Id, Cadena> {
  const cadenas = new Map<Id, Cadena>()
  const siguiente = (x: Id) => (v.vivos.has(x) ? undefined : siguienteDe(v.crudo, x))
  const empiezan: Id[] = []
  for (const t of v.crudo.terminos.values()) if (siguiente(t.id) !== undefined) empiezan.push(t.id)
  for (const m of v.crudo.marcas.values()) if (m.tabla === 'terminos' && siguiente(m.id) !== undefined) empiezan.push(m.id)

  for (const x of empiezan) {
    const camino = new Set<Id>()
    let y: Id | undefined = x
    while (y !== undefined && !cadenas.has(y) && !camino.has(y)) {
      camino.add(y)
      y = siguiente(y)
    }
    let porResolver = [...camino]
    if (y === undefined) {
      const ultimo = porResolver.pop()
      if (ultimo !== undefined) {
        const consta = estadoGuardado(v.crudo, 'terminos', ultimo) !== 'ausente'
        cadenas.set(ultimo, { siguiente: undefined, fin: consta ? ultimo : null, pasos: 0 })
      }
    } else if (camino.has(y)) {
      const circulo = porResolver.slice(porResolver.indexOf(y))
      const queda = circulo.reduce((a, b) => (b < a ? b : a))
      cadenas.set(queda, { siguiente: undefined, fin: queda, pasos: 0 })
      v.vivos.add(queda)
      v.circulos.set(queda, [...circulo].sort())
      // El círculo se abre por el que queda: detrás de él van los que le siguen, y al final el que se unió a él.
      const i = circulo.indexOf(queda)
      porResolver = [...porResolver.slice(0, porResolver.indexOf(y)), ...circulo.slice(i + 1), ...circulo.slice(0, i)]
    }
    // De atrás adelante: cada uno, cuando ya se sabe cómo acaba el siguiente.
    for (const z of porResolver.reverse()) {
      const s = siguiente(z)
      const resto = s === undefined ? undefined : cadenas.get(s)
      if (resto) cadenas.set(z, { siguiente: s, fin: resto.fin, pasos: resto.pasos + 1 })
    }
  }
  return cadenas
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

/**
 * Lo que se ve cuando llega un apunte del término unido y el que queda ya tiene el mismo. `desde`: cuándo se unieron.
 * - Si lo tiene puesto, sigue puesto.
 * - Si lo tiene quitado, se queda quitado solo si se quitó después de la unión y de lo que llega: quien lo quitó ya lo
 *   veía ahí. Si no, lo que llega se ve puesto.
 */
function llegaApunte<A extends Apunte>(propio: A, llega: A, desde: number): A {
  if (propio.borradoEn === null) return propio
  if (llega.borradoEn !== null) return llega.actualizadoEn > propio.actualizadoEn ? llega : propio
  return propio.actualizadoEn >= desde && propio.actualizadoEn >= llega.actualizadoEn ? propio : llega
}

/** Los términos de los que habla un apunte: uno, o los dos que une. */
function terminosDe(a: { terminoId: Id } | EnlaceFamilia | EnlaceExpresion): readonly Id[] {
  if ('terminoId' in a) return [a.terminoId]
  return 'a' in a ? [a.a, a.b] : [a.expresionId, a.palabraId]
}

/**
 * Prepara el paso de los apuntes de una tabla: busca una sola vez los de los términos unidos y devuelve la función que
 * los pasa de `x` a `n` y dice cuáles eran.
 */
function traslado<A extends Apunte & ({ terminoId: Id } | EnlaceFamilia | EnlaceExpresion)>(
  v: EnCurso,
  nombre: TablaDeApuntes,
  tabla: TablaVista<A>,
  escribirEn: EscribirEn<A>,
  llega: (propio: A, llega: A, desde: number) => A,
): (x: Id, n: Id, desde: number) => ClaveDeApunte[] {
  const deCadaUno = new Map<Id, string[]>()
  const apuntar = (a: A) => {
    for (const t of terminosDe(a)) {
      if (!v.derivado.destino.has(t)) continue
      const suyos = deCadaUno.get(t)
      if (suyos) suyos.push(a.id)
      else deCadaUno.set(t, [a.id])
    }
  }
  for (const a of tabla.filas.values()) apuntar(a)

  return (x, n, desde) => {
    const pasados: ClaveDeApunte[] = []
    for (const id of deCadaUno.get(x) ?? []) {
      const suyo = tabla.filas.get(id)
      if (!suyo) continue // un lazo que ya se fue con el término del otro lado
      tabla.quitar(id)
      pasados.push(claveDeApunte(nombre, id))
      const nuevo = escribirEn(suyo, x, n)
      if (!nuevo) continue
      const propio = tabla.filas.get(nuevo.id)
      const queda = propio ? llega(propio, nuevo, desde) : nuevo
      tabla.poner(queda)
      apuntar(queda) // `n` puede estar unido a otro: lo pasará él
    }
    return pasados
  }
}
