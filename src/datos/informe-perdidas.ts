/**
 * Lo que se ha perdido de vista al importar: una línea por causa.
 *
 * Casi nada se va solo. Un término se lleva sus definiciones, y un documento, sus ediciones; y lo que ya estaba borrado y se seguía viendo
 * porque algo lo usaba se va con ello. La línea es de la ficha que se fue por sí misma y nombra lo que se fue con ella: al devolverla, vuelve
 * todo. Por eso, si no es seguro que vaya a volver, cada una tiene su línea.
 */
import type { Id, Tabla } from '../dominio/tipos'
import { borradaDesdeAhora, linea, loQueSeMueve, nombrar, seBorroSola, seVe, type ClaseDeLinea, type Comparacion, type Linea, type Nombrada } from './informe-linea'
import { devolver, sePuedeDevolver } from './informe-recuperar'
import { elQueSeLaLlevo, fraseDeLaPerdida, losQueSeLaLlevaron } from './informe-frases'
import { seHaUnido, type Uniones } from './informe-uniones'
import { claveDeFicha, idEnlace, marcaDe, partirClave, porTexto } from './nucleo/crudo'
import { situacionDe } from './nucleo/efecto'
import type { ClaveDeFicha } from './nucleo/tipos'
import { agrupar, elMayor } from './nucleo/vista-comun'

export function lasPerdidas(c: Comparacion, uniones: Uniones): Linea[] {
  const caidas = c.efecto.fichas.filter((f) => loQueSeMueve(f) < 0).map((f) => claveDeFicha(f.tabla, f.id))
  const nombrada = (clave: ClaveDeFicha): Nombrada => {
    const { tabla, id } = partirClave(clave)
    return nombrar(c, tabla, id)
  }
  const porCausa = agrupar(caidas, (ficha) => laCausa(c, ficha))
  return [...porCausa].flatMap(([causa, fichas]) => lineaDe(c, uniones, nombrada(causa), fichas.filter((f) => f !== causa).map(nombrada)) ?? [])
}

// ---------------------------------------------------------------------------
// Con qué se fue cada una
// ---------------------------------------------------------------------------

const antesSeVeia = ({ antes }: Comparacion, tabla: Tabla, id: Id): boolean => seVe(situacionDe(antes.calculo, tabla, id))

const haCaido = (c: Comparacion, tabla: Tabla, id: Id): boolean => {
  const f = c.cambios.get(claveDeFicha(tabla, id))
  return f !== undefined && loQueSeMueve(f) < 0
}

/** De una en otra, hasta la que se fue por sí misma. */
function laCausa(c: Comparacion, ficha: ClaveDeFicha): ClaveDeFicha {
  const vistas = new Set([ficha])
  let causa = ficha
  for (;;) {
    const otra = seFueCon(c, causa)
    if (otra === null || vistas.has(otra)) return causa
    vistas.add(otra)
    causa = otra
  }
}

/** La ficha que se la llevó, si al devolver esa vuelve ella. */
function seFueCon(c: Comparacion, ficha: ClaveDeFicha): ClaveDeFicha | null {
  const { tabla, id } = partirClave(ficha)
  if (tabla === 'definiciones') {
    const suyos = losQueSeLaLlevaron(c, id)
    const termino = suyos ? elUltimoDe(c, id, suyos) : elQueTampocoTraeLaCopia(c, id)
    return termino === undefined ? null : claveDeFicha('terminos', termino)
  }
  if (tabla === 'ediciones') {
    const documento = elQueSeLaLlevo(c, id)
    // Si el documento ya estaba borrado, y solo se veía porque algo lo usaba, no se la llevó él: devolverlo no la traería.
    if (documento !== undefined && haCaido(c, 'obras', documento) && seBorroSola(c, 'obras', documento)) return claveDeFicha('obras', documento)
    if (!c.ahora.crudo.ediciones.has(id)) {
      const suyo = c.antes.calculo.visto.ediciones.get(id)?.obraId ?? ''
      return noLoTraeLaCopia(c, 'obras', suyo) ? claveDeFicha('obras', suyo) : null
    }
  }
  return quienLaUsaba(c, tabla, id)
}

/**
 * De sus términos, el que se ha borrado más tarde. Uno que ya estaba borrado no se la llevó: ella se veía en otro. Ni uno del que solo quedaba el
 * nombre: ese se ha ido porque se ha ido ella. Y si ninguno se ha borrado, es que el suyo se ha unido a uno que no se ve, o que estaba unido a
 * otro y ya no.
 */
function elUltimoDe(c: Comparacion, definicion: Id, suyos: readonly Id[]): Id | undefined {
  const estabaALaVista = antesSeVeia(c, 'definiciones', definicion)
  const caidos = suyos.filter((t) => haCaido(c, 'terminos', t) && seBorroSola(c, 'terminos', t) && (!estabaALaVista || antesSeVeia(c, 'terminos', t)))
  const masTarde = (t: Id, u: Id) => borradaDesdeAhora(c, 'terminos', t) - borradaDesdeAhora(c, 'terminos', u) || porTexto(u, t)
  if (caidos.length > 0) return elMayor(caidos, masTarde)

  const { destino } = c.ahora.calculo.derivado
  const eran = c.deAntes.enlacesDeDefinicion(definicion).map((l) => l.terminoId)
  const unidos = eran.filter((t) => seHaUnido(c, t) && suyos.includes(destino.get(t) ?? '') && seVeriaEn(c, definicion, t))
  const separados = suyos.filter((t) => c.antes.calculo.derivado.destino.has(t) && !destino.has(t))
  return elMayor([...unidos, ...separados], masTarde)
}

/** Si ese término volviera, ¿se vería en él? Lo tiene puesto ella, o tiene puesto uno que se le unió y sigue unido a él. */
function seVeriaEn({ antes, ahora: { crudo }, laPasoLaV1 }: Comparacion, definicion: Id, termino: Id): boolean {
  const suEnlace = (t: Id) => crudo.enlaces.get(idEnlace(definicion, t))
  const loTiene = (t: Id): boolean => {
    const l = suEnlace(t)
    return l?.borradoEn === null && !laPasoLaV1(l)
  }
  /** De ese término unido hasta el que volviera. Si de alguno del camino se quitó ella, lo que llega no la trae. */
  const llegaDesde = (t: Id): boolean => {
    const pasos = new Set<Id>()
    for (let s: Id | undefined = t; s !== undefined && !pasos.has(s) && (suEnlace(s)?.borradoEn ?? null) === null; s = siguiente(s)) pasos.add(s)
    return pasos.has(termino)
  }
  const siguiente = (t: Id): Id | undefined => (marcaDe(crudo, 'terminos', t) ?? crudo.terminos.get(t))?.unidoA
  const unidosAEl = [...antes.calculo.derivado.destino].flatMap(([t, otro]) => (otro === termino ? [t] : []))
  return [termino, ...unidosAEl].some((t) => loTiene(t) && llegaDesde(t))
}

/** Al reemplazarlo todo, una definición que no trae la copia va con su término, si tampoco lo trae. */
function elQueTampocoTraeLaCopia(c: Comparacion, definicion: Id): Id | undefined {
  if (c.ahora.crudo.definiciones.has(definicion)) return undefined
  const suyos = c.deAntes.enlacesDeDefinicion(definicion).map((l) => l.terminoId)
  return suyos.find((t) => noLoTraeLaCopia(c, 'terminos', t))
}

/** De uno que no trae, una copia dañada puede traer el nombre, y seguirse viendo por él: ese no se ha ido. */
const noLoTraeLaCopia = (c: Comparacion, tabla: 'terminos' | 'obras', id: Id): boolean =>
  haCaido(c, tabla, id) && !c.ahora.crudo[tabla].has(id) && situacionDe(c.ahora.calculo, tabla, id) === 'no se ve'

/** Lo que ya estaba borrado y se veía porque algo lo usaba. Si eso se ha ido y todavía apunta a ello, volverán juntos. */
function quienLaUsaba(c: Comparacion, tabla: Tabla, id: Id): ClaveDeFicha | null {
  const por = c.antes.calculo.derivado.porNecesidad.get(claveDeFicha(tabla, id))?.por
  if (!por || seBorroSola(c, tabla, id)) return null
  const { crudo } = c.ahora
  const quien = (deQue: 'definiciones' | 'ediciones' | 'obras', laUsa: (x: Id) => boolean): ClaveDeFicha | null => {
    const x = por[deQue].find((y) => haCaido(c, deQue, y) && laUsa(y))
    return x === undefined ? null : claveDeFicha(deQue, x)
  }
  switch (tabla) {
    case 'obras':
      return quien('definiciones', (d) => crudo.definiciones.get(d)?.obraId === id) ?? quien('ediciones', (e) => crudo.ediciones.get(e)?.obraId === id)
    case 'ediciones': {
      const suDocumento = crudo.ediciones.get(id)?.obraId
      return quien('definiciones', (d) => crudo.definiciones.get(d)?.edicionId === id && crudo.definiciones.get(d)?.obraId === suDocumento)
    }
    case 'autores':
      return quien('obras', (o) => crudo.obras.get(o)?.autorId === id || crudo.obras.get(o)?.promulgadoPorId === id)
    case 'terminos':
      // De uno que tiene su ficha no es seguro que vuelva con la definición (depende de sus otros términos): va en su línea.
      return crudo.terminos.has(id) ? null : quien('definiciones', (d) => crudo.enlaces.get(idEnlace(d, id))?.borradoEn === null)
    case 'definiciones':
      return null
  }
}

// ---------------------------------------------------------------------------
// Su línea
// ---------------------------------------------------------------------------

function lineaDe(c: Comparacion, uniones: Uniones, causa: Nombrada, con: readonly Nombrada[]): Linea | null {
  const { tabla, id, donde } = causa
  // Sin nada que se haya ido con ella, una unión no ha perdido nada (tiene su línea), y de lo que se sigue viendo basta su aviso.
  if (con.length === 0 && (uniones.has(claveDeFicha(tabla, id)) || donde === 'en uso')) return null
  const algoSeVeia = [causa, ...con].some((f) => antesSeVeia(c, f.tabla, f.id))
  const clase: ClaseDeLinea = !algoSeVeia ? 'vaciada' : donde === 'no se ve' ? 'no-se-ve' : 'papelera'
  return linea({
    ...causa,
    clase,
    con,
    frase: fraseDeLaPerdida(c, uniones, clase, causa, con),
    recuperar: sePuedeDevolver(c.ahora, tabla, id) ? devolver(tabla, id) : null,
  })
}
