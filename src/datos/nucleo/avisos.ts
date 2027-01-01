/** Lo que el dueño debe saber de lo que se ve: cada caso como dato, y además con su frase en español llano. */
import type { Id, Tabla } from '../../dominio/tipos'
import { claveDeFicha, idEnlace, marcaDe, partirClave, porTexto } from './crudo'
import type { Aviso, ClaseDeAviso, Crudo, Derivado, Estado, Necesidad } from './tipos'
import { agrupar, NOMBRE_RECUPERADO } from './vista-comun'

const SIN_NOMBRE = 'sin nombre'
/** «a», «b» y «c». */
const LISTA = new Intl.ListFormat('es')
/** Hasta tres nombres, y cuántos más hay: una lista larga no se lee. */
function hastaTres(nombres: readonly string[]): string {
  const resto = nombres.length - 3
  return LISTA.format([...nombres.slice(0, 3).map((n) => `«${n}»`), ...(resto > 0 ? [`${resto} más`] : [])])
}

/** Los avisos, en un orden que no depende del de los datos. */
export function avisosDe(crudo: Crudo, visto: Estado, d: Omit<Derivado, 'avisos'>): Aviso[] {
  const avisos: Aviso[] = []
  const avisar = (clase: ClaseDeAviso, tabla: Tabla, id: Id, con: Aviso['con'], frase: string) => avisos.push({ clase, tabla, id, con, frase })
  const cual = (tabla: Tabla, id: Id) => `${QUE[tabla].que} «${nombreDe(visto, tabla, id)}»`

  for (const [clave, necesidad] of d.porNecesidad) {
    const { tabla, id } = partirClave(clave)
    const nombre = nombreDe(visto, tabla, id)
    if (sinSuPalabra(necesidad, nombre)) {
      // El aviso es de cada definición, y nombra el término que le falta: él no lleva otro por ellas.
      for (const x of necesidad.por.definiciones) {
        const frase = `${cual('definiciones', x)} se ha quedado sin su palabra: se enseña en «${nombre}». Ponle la que le corresponda.`
        avisar('sin-palabra', 'definiciones', x, [claveDeFicha(tabla, id)], frase)
      }
      continue
    }
    const { clase, frase } = porNecesidad(crudo, visto, tabla, id, nombre, necesidad)
    avisar(clase, tabla, id, quienLaNecesita(id, necesidad), frase)
  }

  for (const id of d.devueltos) {
    const l = visto.enlaces.get(id)
    if (!l || visto.definiciones.get(l.definicionId)?.borradoEn !== null) continue // no se ve, o está en la papelera con ese término
    const [definicion, termino] = [nombreDe(visto, 'definiciones', l.definicionId), nombreDe(visto, 'terminos', l.terminoId)]
    const frase = `A la definición «${definicion}» se le quitaron todos sus términos: se sigue viendo en «${termino}». Cámbiaselo si no es el suyo.`
    avisar('devuelta', 'definiciones', l.definicionId, [claveDeFicha('terminos', l.terminoId)], frase)
  }

  // Lo vaciado no se ve: su nombre se toma de lo guardado o, si de una palabra no hay ficha, del que recuerda su enlace.
  for (const [id, terminos] of d.conTerminoVaciado) {
    const nombres = terminos.map((t) => `«${crudo.terminos.get(t)?.nombre || visto.enlaces.get(idEnlace(id, t))?.nombre || SIN_NOMBRE}»`)
    const todos = LISTA.format(nombres)
    const sinEllas = nombres.length === 1 ? `sin su palabra, ${todos}, que se vació` : `sin sus palabras, ${todos}, que se vaciaron`
    const frase = `${cual('definiciones', id)} se ha quedado ${sinEllas} de la papelera: está en la papelera.`
    avisar('termino-vaciado', 'definiciones', id, terminos.map((t) => claveDeFicha('terminos', t)), frase)
  }
  for (const [id, obraId] of d.conDocumentoVaciado) {
    const porque = marcaDe(crudo, 'obras', obraId)
      ? `se ha quedado sin su documento, «${nombreDe(crudo, 'obras', obraId)}», que se vació de la papelera`
      : 'es de un documento que ya no existe'
    avisar('documento-vaciado', 'ediciones', id, [claveDeFicha('obras', obraId)], `${cual('ediciones', id)} ${porque}: está en la papelera.`)
  }

  for (const [clave, { obraId, edicionId, autorId, promulgadoPorId }] of d.referenciasVacias) {
    const { tabla, id } = partirClave(clave)
    if (obraId !== undefined) {
      const frase = `${cual(tabla, id)} apunta a un documento que ya no existe: queda en Borradores, sin documento.`
      avisar('sin-obra', tabla, id, [claveDeFicha('obras', obraId)], frase)
    } else if (edicionId !== undefined) {
      const con = [claveDeFicha('ediciones', edicionId)]
      const deOtra = crudo.ediciones.has(edicionId)
      const frase = `${cual(tabla, id)} apunta a una edición ${deOtra ? 'de otro documento' : 'que ya no existe'}: se ve sin edición.`
      avisar(deOtra ? 'edicion-de-otra-obra' : 'sin-edicion', tabla, id, con, frase)
    }
    if (autorId !== undefined) {
      const frase = `${cual(tabla, id)} apunta a un autor que ya no existe: se ve sin autor (sus definiciones quedan en Borradores).`
      avisar('sin-autor', tabla, id, [claveDeFicha('autores', autorId)], frase)
    }
    if (promulgadoPorId !== undefined) {
      const frase = `${cual(tabla, id)} apunta a un «promulgado por» que ya no existe: se ve sin ese dato.`
      avisar('sin-promulgador', tabla, id, [claveDeFicha('autores', promulgadoPorId)], frase)
    }
  }

  // No se dice cuántas hay ni que se enseña la más reciente: con dos relojes, a veces no es verdad.
  for (const [queda, apagadas] of agrupar(d.apagadas, ([, queda]) => queda)) {
    const definiciones = [queda, ...apagadas.map(([id]) => id).sort()].flatMap((id) => visto.enlaces.get(id)?.definicionId ?? [])
    const terminoId = visto.enlaces.get(queda)?.terminoId ?? ''
    const [laQueSeEnsena = '', ...otras] = definiciones.map((x) => nombreDe(visto, 'definiciones', x))
    const acepcion = visto.definiciones.get(definiciones[0] ?? '')?.acepcion.trim()
    const donde = `«${nombreDe(visto, 'terminos', terminoId)}»${acepcion ? ` (acepción «${acepcion}»)` : ''}`
    const frase = `En ${donde} hay más de una definición marcada como preferida: se enseña «${laQueSeEnsena}». También: ${hastaTres(otras)}.`
    avisar('preferidas', 'terminos', terminoId, definiciones.map((x) => claveDeFicha('definiciones', x)), frase)
  }
  return avisos.sort((a, b) => porTexto(claveDeAviso(a), claveDeAviso(b)))
}

/** Lo que distingue a un aviso de otro. Los nuevos, después de importar, son los que antes no estaban. */
export const claveDeAviso = (a: Aviso): string => [a.clase, a.tabla, a.id, ...a.con].join(' ')

// ---------------------------------------------------------------------------
// Algo de la papelera, o vaciado, que se sigue viendo porque otra cosa lo necesita
// ---------------------------------------------------------------------------

const quienLaNecesita = (id: Id, { por }: Necesidad): Aviso['con'] => [
  ...por.circulo.filter((t) => t !== id).map((t) => claveDeFicha('terminos', t)),
  ...por.definiciones.map((x) => claveDeFicha('definiciones', x)),
  ...por.obras.map((x) => claveDeFicha('obras', x)),
  ...por.ediciones.map((x) => claveDeFicha('ediciones', x)),
  ...por.apuntes,
]

/**
 * Un término del que no queda ni el nombre, hecho para las definiciones que se enseñan en él. El que queda de un círculo no es de
 * esos: cuenta como vivo, y ninguna definición lo pide.
 */
const sinSuPalabra = ({ desde, por }: Necesidad, nombre: string): boolean =>
  desde === 'recreada' && nombre === NOMBRE_RECUPERADO && por.definiciones.length > 0

function porNecesidad(crudo: Crudo, visto: Estado, tabla: Tabla, id: Id, nombre: string, { desde, por }: Necesidad): Pick<Aviso, 'clase' | 'frase'> {
  if (por.circulo.length > 0) {
    return { clase: 'circulo', frase: `Varios términos se unieron unos con otros, en círculo: se ve «${nombre}», con lo de todos.` }
  }

  // Sin ficha y sin marca, nadie la vació: falta en los datos (una copia dañada).
  const vaciada = marcaDe(crudo, tabla, id) ? 'se vació de la papelera' : 'no consta entre tus datos'
  const donde = desde === 'papelera' ? 'está en la papelera' : vaciada
  const { que, o } = QUE[tabla]
  const frase = `${que} «${nombre}» ${donde}, pero se sigue viendo porque ${motivo(visto, tabla, id, por)}. Restáural${o} si quieres conservarl${o}.`
  return { clase: 'por-necesidad', frase }
}

/** Cómo se dice cada clase de ficha, y su género. */
export const QUE: Record<Tabla, { que: string; o: 'o' | 'a' }> = {
  terminos: { que: 'El término', o: 'o' },
  autores: { que: 'El autor', o: 'o' },
  obras: { que: 'El documento', o: 'o' },
  ediciones: { que: 'La edición', o: 'a' },
  definiciones: { que: 'La definición', o: 'a' },
}

function motivo(visto: Estado, tabla: Tabla, id: Id, por: Necesidad['por']): string {
  if (por.definiciones.length > 0) return `l${QUE[tabla].o} usa una definición`
  if (tabla === 'obras') return 'se guardó o se restauró después una edición suya'
  if (tabla === 'autores') return por.obras.some((o) => visto.obras.get(o)?.autorId === id) ? 'es el autor de un documento' : 'promulgó un documento'
  return por.apuntes.some((a) => a.startsWith('versiculos:')) ? 'se le puso un versículo después' : 'se usó después en una expresión'
}

/** Cómo se nombra una ficha: su nombre, su título o el principio de su cita. Lo que no se ve solo se encuentra en lo guardado. */
export function nombreDe(fichas: Pick<Estado, Tabla>, tabla: Tabla, id: Id): string {
  const e = fichas.ediciones.get(id)
  const cita = fichas.definiciones.get(id)?.cita ?? ''
  const nombre = {
    terminos: fichas.terminos.get(id)?.nombre,
    autores: fichas.autores.get(id)?.nombre,
    obras: fichas.obras.get(id)?.titulo,
    ediciones: e && (e.titulo || e.traductor || e.editorial),
    definiciones: cita.length > 60 ? `${cita.slice(0, 57)}…` : cita,
  }[tabla]
  return nombre || (tabla === 'definiciones' ? 'sin cita' : SIN_NOMBRE)
}
