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
import { borradaDesde, claveDeFicha, idEnlace, partirClave, porTexto } from './nucleo/crudo'
import { situacionDe } from './nucleo/efecto'
import type { ClaveDeFicha, Registro } from './nucleo/tipos'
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
    if (documento !== undefined) return haCaido(c, 'obras', documento) ? claveDeFicha('obras', documento) : null
    if (!c.ahora.crudo.ediciones.has(id)) {
      const suyo = c.antes.calculo.visto.ediciones.get(id)?.obraId ?? ''
      return haCaido(c, 'obras', suyo) && !c.ahora.crudo.obras.has(suyo) ? claveDeFicha('obras', suyo) : null
    }
  }
  return quienLaUsaba(c, tabla, id)
}

/**
 * De sus términos, el que se ha borrado más tarde. Uno que ya estaba borrado no se la llevó: ella se veía en otro. Y si ninguno se ha borrado,
 * es que el suyo se ha unido a uno que no se ve, o que estaba unido a otro y ya no.
 */
function elUltimoDe(c: Comparacion, definicion: Id, suyos: readonly Id[]): Id | undefined {
  const estabaALaVista = antesSeVeia(c, 'definiciones', definicion)
  const caidos = suyos.filter((t) => haCaido(c, 'terminos', t) && (!estabaALaVista || antesSeVeia(c, 'terminos', t)))
  const masTarde = (t: Id, u: Id) => borradaDesdeAhora(c, 'terminos', t) - borradaDesdeAhora(c, 'terminos', u) || porTexto(u, t)
  if (caidos.length > 0) return elMayor(caidos, masTarde)

  const { destino } = c.ahora.calculo.derivado
  const eran = c.deAntes.enlacesDeDefinicion(definicion).map((l) => l.terminoId)
  const unidos = eran.filter((t) => seHaUnido(c, t) && suyos.includes(destino.get(t) ?? ''))
  const separados = suyos.filter((t) => c.antes.calculo.derivado.destino.has(t) && !destino.has(t))
  return elMayor([...unidos, ...separados], masTarde)
}

/** Al reemplazarlo todo, una definición que no trae la copia va con su término, si tampoco lo trae. */
function elQueTampocoTraeLaCopia(c: Comparacion, definicion: Id): Id | undefined {
  if (c.ahora.crudo.definiciones.has(definicion)) return undefined
  const suyos = c.deAntes.enlacesDeDefinicion(definicion).map((l) => l.terminoId)
  return suyos.find((t) => haCaido(c, 'terminos', t) && !c.ahora.crudo.terminos.has(t))
}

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
  if (loHizoElDespues(c, tabla, id)) return null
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

/** ¿Se fue por algo que hizo el dueño después de importar? Entonces no es cosa de la copia. */
function loHizoElDespues(c: Comparacion, tabla: Tabla, id: Id): boolean {
  if (c.todoDeLaCopia) return false
  return (seBorroSola(c, tabla, id) ? [borradaDesdeAhora(c, tabla, id)] : fechasDeLoQueLaTenia(c, tabla, id)).some(c.esDeDespues)
}

/** De una que se fue porque se fue, o cambió, lo que la mantenía a la vista: cuándo se tocó eso por última vez. */
function fechasDeLoQueLaTenia(c: Comparacion, tabla: Tabla, id: Id): number[] {
  const { crudo } = c.ahora
  const deFicha = (t: Tabla, x: Id): number[] => {
    const ficha: Registro | undefined = crudo[t].get(x)
    return ficha ? [ficha.actualizadoEn, borradaDesde(crudo, t, x)] : []
  }
  const deSusEnlaces = (definicion: Id): number[] =>
    c.deAntes.enlacesDeDefinicion(definicion).flatMap((l) => [crudo.enlaces.get(l.id)?.actualizadoEn ?? 0, borradaDesde(crudo, 'terminos', l.terminoId)])
  if (tabla === 'definiciones') return [...deFicha(tabla, id), ...deSusEnlaces(id)]
  const por = c.antes.calculo.derivado.porNecesidad.get(claveDeFicha(tabla, id))?.por
  return [
    ...deFicha(tabla, id),
    ...(tabla === 'ediciones' ? deFicha('obras', crudo.ediciones.get(id)?.obraId ?? '') : []),
    ...(por?.definiciones ?? []).flatMap((d) => [...deFicha('definiciones', d), ...deSusEnlaces(d)]),
    ...(por?.obras ?? []).flatMap((o) => deFicha('obras', o)),
    ...(por?.ediciones ?? []).flatMap((e) => deFicha('ediciones', e)),
    ...(por?.apuntes ?? []).map((a) => {
      const { tabla: t, id: x } = partirClave(a)
      return crudo[t].get(x)?.actualizadoEn ?? 0
    }),
  ]
}
