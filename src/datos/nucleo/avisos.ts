/** Lo que el dueño debe saber de lo que se ve: cada caso como dato, y además con su frase en español llano. */
import type { Id, Tabla } from '../../dominio/tipos'
import { claveDeFicha, marcaDe, partirClave, porTexto } from './crudo'
import type { Aviso, ClaseDeAviso, Crudo, Derivado, Estado, Necesidad } from './tipos'
import { agrupar, NOMBRE_RECUPERADO } from './vista-comun'

const FRASE = {
  sinPalabra: `Una definición se ha quedado sin su palabra: se enseña en «${NOMBRE_RECUPERADO}». Ponle la que le corresponda.`,
  terminoVaciado: 'Una definición se ha quedado sin su palabra, que se vació en otro aparato: está en la papelera.',
  sinObra: 'Una definición apunta a una obra que ya no existe: queda en Borradores, sin obra.',
  sinEdicion: 'Una definición apunta a una edición que ya no existe: se ve sin edición.',
  edicionDeOtraObra: 'Una definición apunta a una edición de otra obra: se ve sin edición.',
  preferidas: 'Había dos definiciones preferidas para el mismo término y acepción: queda solo la marcada más recientemente.',
}

/** Los avisos, en un orden que no depende del de los datos. */
export function avisosDe(crudo: Crudo, visto: Estado, d: Omit<Derivado, 'avisos'>): Aviso[] {
  const avisos: Aviso[] = []
  const avisar = (clase: ClaseDeAviso, tabla: Tabla, id: Id, con: Aviso['con'], frase: string) => avisos.push({ clase, tabla, id, con, frase })

  for (const [clave, necesidad] of d.porNecesidad) {
    const { tabla, id } = partirClave(clave)
    const { clase, frase } = porNecesidad(crudo, visto, tabla, id, necesidad)
    avisar(clase, tabla, id, quienLaNecesita(id, necesidad), frase)
  }

  for (const id of d.devueltos) {
    const l = visto.enlaces.get(id)
    if (!l || visto.definiciones.get(l.definicionId)?.borradoEn !== null) continue // no se ve, o está en la papelera con ese término
    const nombre = nombreDe(visto, 'terminos', l.terminoId)
    const frase = `A una definición se le quitaron todos sus términos: se sigue viendo en «${nombre}». Cámbiaselo si no es el suyo.`
    avisar('devuelta', 'definiciones', l.definicionId, [claveDeFicha('terminos', l.terminoId)], frase)
  }

  for (const [id, terminos] of d.conTerminoVaciado) {
    avisar('termino-vaciado', 'definiciones', id, terminos.map((t) => claveDeFicha('terminos', t)), FRASE.terminoVaciado)
  }
  for (const [id, obraId] of d.conDocumentoVaciado) {
    const frase = `La edición «${nombreDe(visto, 'ediciones', id)}» es de una obra que ya no existe: está en la papelera.`
    avisar('documento-vaciado', 'ediciones', id, [claveDeFicha('obras', obraId)], frase)
  }

  for (const [clave, { obraId, edicionId, autorId, promulgadoPorId }] of d.referenciasVacias) {
    const { tabla, id } = partirClave(clave)
    if (obraId !== undefined) avisar('sin-obra', tabla, id, [claveDeFicha('obras', obraId)], FRASE.sinObra)
    else if (edicionId !== undefined) {
      const con = [claveDeFicha('ediciones', edicionId)]
      if (crudo.ediciones.has(edicionId)) avisar('edicion-de-otra-obra', tabla, id, con, FRASE.edicionDeOtraObra)
      else avisar('sin-edicion', tabla, id, con, FRASE.sinEdicion)
    }
    const obra = `La obra «${nombreDe(visto, 'obras', id)}»`
    if (autorId !== undefined) {
      const frase = `${obra} apunta a un autor que ya no existe: se ve sin autor (sus definiciones quedan en Borradores).`
      avisar('sin-autor', tabla, id, [claveDeFicha('autores', autorId)], frase)
    }
    if (promulgadoPorId !== undefined) {
      const frase = `${obra} apunta a un «promulgado por» que ya no existe: se ve sin ese dato.`
      avisar('sin-promulgador', tabla, id, [claveDeFicha('autores', promulgadoPorId)], frase)
    }
  }

  for (const [queda, apagadas] of agrupar(d.apagadas, ([, queda]) => queda)) {
    const definiciones = [queda, ...apagadas.map(([id]) => id).sort()].flatMap((id) => visto.enlaces.get(id)?.definicionId ?? [])
    const terminoId = visto.enlaces.get(queda)?.terminoId ?? ''
    avisar('preferidas', 'terminos', terminoId, definiciones.map((x) => claveDeFicha('definiciones', x)), FRASE.preferidas)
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

function porNecesidad(crudo: Crudo, visto: Estado, tabla: Tabla, id: Id, { desde, por }: Necesidad): Pick<Aviso, 'clase' | 'frase'> {
  const nombre = nombreDe(visto, tabla, id)
  if (por.circulo.length > 0) {
    return { clase: 'circulo', frase: `Varios términos se unieron unos con otros, en círculo: se ve «${nombre}», con lo de todos.` }
  }
  if (desde === 'recreada' && nombre === NOMBRE_RECUPERADO && por.definiciones.length > 0) return { clase: 'sin-palabra', frase: FRASE.sinPalabra }

  // Sin ficha y sin marca, nadie la vació: falta en los datos (una copia dañada).
  const vaciada = marcaDe(crudo, tabla, id) ? 'se vació de la papelera' : 'no consta entre tus datos'
  const donde = desde === 'papelera' ? 'está en la papelera' : vaciada
  const { que, o } = QUE[tabla]
  const frase = `${que} «${nombre}» ${donde}, pero se sigue viendo porque ${motivo(visto, tabla, id, por)}. Restáural${o} si quieres conservarl${o}.`
  return { clase: 'por-necesidad', frase }
}

const QUE: Record<Tabla, { que: string; o: 'o' | 'a' }> = {
  terminos: { que: 'El término', o: 'o' },
  autores: { que: 'El autor', o: 'o' },
  obras: { que: 'La obra', o: 'a' },
  ediciones: { que: 'La edición', o: 'a' },
  definiciones: { que: 'La definición', o: 'a' },
}

function motivo(visto: Estado, tabla: Tabla, id: Id, por: Necesidad['por']): string {
  if (por.definiciones.length > 0) return `l${QUE[tabla].o} usa una definición`
  if (tabla === 'obras') return 'tiene ediciones en uso'
  if (tabla === 'autores') return por.obras.some((o) => visto.obras.get(o)?.autorId === id) ? 'es el autor de una obra' : 'promulgó una obra'
  return por.apuntes.some((a) => a.startsWith('versiculos:')) ? 'se le puso un versículo después' : 'se usó después en una expresión'
}

/** Cómo se nombra una ficha: su nombre, su título o el principio de su cita. */
export function nombreDe(visto: Estado, tabla: Tabla, id: Id): string {
  const e = visto.ediciones.get(id)
  const cita = visto.definiciones.get(id)?.cita ?? ''
  const nombre = {
    terminos: visto.terminos.get(id)?.nombre,
    autores: visto.autores.get(id)?.nombre,
    obras: visto.obras.get(id)?.titulo,
    ediciones: e && (e.titulo || e.traductor || e.editorial),
    definiciones: cita.length > 60 ? `${cita.slice(0, 57)}…` : cita,
  }[tabla]
  return nombre || 'sin nombre'
}
