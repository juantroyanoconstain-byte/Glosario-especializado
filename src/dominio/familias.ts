/**
 * Familias y expresiones: lo que necesitan la ficha de un término y los formularios.
 *
 * Una familia son las formas de una misma palabra: «testigo», «testigos», «testiga». Una expresión son dos palabras o más, como
 * «testigos oculares»: se enlaza con las suyas, pero no es otra forma de ninguna y no entra en sus familias. La base de datos no lo
 * impide, así que de eso se encarga `alUnir`: quien vaya a unir pregunta antes aquí.
 *
 * Nada de esto cambia los datos. Dice lo que hay y lo que pasaría, y decide el dueño. Lo que se calcula vale para una versión de los
 * datos: al cambiar, se crea otro, como con las «Consultas».
 */
import { claveDeTermino, claveSinTildes, limpiarTermino } from './biblia/claves'
import { otraForma } from './biblia/formas'
import type { CuentaDefiniciones } from './datos-termino'
import { enumerar } from './enumerar'
import { comparar } from './normalizar'
import { partir } from './palabras'
import type { Id } from './tipos'

/** Lo que se pregunta a los datos: lo contestan las `Consultas` de src/datos/nucleo/consultas.ts. */
export interface ConsultasDeFamilias {
  /** Los demás de su familia. Uno que está en la papelera, o que se ve solo en parte, hace de puente y no sale. */
  familiaDe(terminoId: Id): readonly Id[]
  expresionesDe(palabraId: Id): readonly Id[]
  palabrasDe(expresionId: Id): readonly Id[]
  enlacesDeTermino(terminoId: Id): readonly { definicionId: Id }[]
  enlacesDeDefinicion(definicionId: Id): readonly { terminoId: Id }[]
}

export interface TerminoVisto {
  nombre: string
  /** «En la papelera, pero en uso»: se ve porque otra cosa lo necesita. Se puede leer, pero no cambiar. */
  enUso: boolean
}

/** Una de las casillas de «¿a qué términos pertenece?». */
export interface Casilla {
  terminoId: Id
  nombre: string
  marcada: boolean
  /** No es de la familia: sale porque la definición ya es suya. */
  aparte: boolean
  /** Está en la papelera: la definición ya es suya, y por eso sale. Se enseña sin poder tocarla. */
  enUso: boolean
}

/** Lo que tiene un término y lo que solo tienen otros de su familia. Cada cosa sale una vez. */
export interface Reparto {
  suyas: readonly Id[]
  /** `de`: los de la familia que la tienen, por orden alfabético. */
  deSuFamilia: readonly { id: Id; de: readonly Id[] }[]
}

/** Lo que pasaría, para decirlo antes de hacerlo. */
export type Anuncio =
  /** `grupos`: cómo quedan los términos de los que se habla, cada uno con los que seguirán con él. */
  | { sePuede: true; grupos: readonly (readonly Id[])[]; frase: string }
  /** `frase`: por qué no. */
  | { sePuede: false; frase: string }

export interface Familias {
  /**
   * Las casillas de una definición, en su orden: el término desde el que se trabaja, los demás de su familia y, al corregir, los de fuera
   * que ya la tienen. Al empezar va marcado solo el primero; al corregir, los que ya la tienen. Si no se viene de ningún término, se parte
   * de los que ya la tienen. Uno que está «en uso» solo sale si ya la tiene, aunque se venga de él.
   */
  casillas(desde: Id | null, definicionId?: Id): Casilla[]
  /** Sus definiciones y, aparte, las «De su familia», que no cuentan como suyas. */
  definicionesDe(terminoId: Id): Reparto
  /** Las expresiones en las que aparece, por orden alfabético, y aquellas en las que solo aparece otra forma suya. */
  expresionesDe(palabraId: Id): Reparto
  /** Las palabras que forman una expresión, en el orden en que se leen en ella. */
  palabrasDe(expresionId: Id): Id[]
  /** Para una lista: prepara la cuenta de cada fila. Lo de cada familia se calcula una sola vez. */
  contar(estaDocumentada: (definicionId: Id) => boolean): (terminoId: Id) => CuentaDefiniciones
  /** Unir la familia de uno con la del otro: quiénes quedarán juntas, o por qué no se puede. */
  alUnir(a: Id, b: Id): Anuncio
  /** Sacar a uno de su familia. */
  alSacar(terminoId: Id): Anuncio
  /** Cambiarle el nombre: si con el nuevo ya no puede seguir en su familia, hay que sacarlo de ella a la vez. Si no, null. */
  alRenombrar(terminoId: Id, nombre: string): Anuncio | null
}

/** Dos palabras o más, estén separadas por lo que estén: lo mismo que decide `proponer` al añadir palabras desde un versículo. */
export function esExpresion(nombre: string): boolean {
  return palabrasDelNombre(nombre).length > 1
}

const palabrasDelNombre = (nombre: string): string[] =>
  partir(limpiarTermino(nombre)).filter((trozo) => trozo.clase === 'palabra').map((trozo) => trozo.texto)

/** `verTermino`: cómo es un término que se ve, o nada si no se ve o está en la papelera. */
export function crearFamilias(consultas: ConsultasDeFamilias, verTermino: (id: Id) => TerminoVisto | undefined): Familias {
  const nombreDe = (id: Id): string => verTermino(id)?.nombre ?? ''
  const nombres = (ids: readonly Id[]): string => enumerar(ids.map(nombreDe))
  const esUnaExpresion = (id: Id): boolean => esExpresion(nombreDe(id))
  const porNombre = (ids: Iterable<Id>): Id[] => [...ids].sort((a, b) => comparar(nombreDe(a), nombreDe(b)) || (a < b ? -1 : 1))

  /** Término → su familia, con él, por orden alfabético. Es la misma lista para todos los de la familia: se calcula una vez. */
  const calculadas = new Map<Id, readonly Id[]>()
  function familiaCon(id: Id): readonly Id[] {
    const calculada = calculadas.get(id)
    if (calculada) return calculada
    const familia = porNombre([id, ...consultas.familiaDe(id)])
    for (const t of familia) calculadas.set(t, familia)
    return familia
  }
  const losDemas = (id: Id): Id[] => familiaCon(id).filter((t) => t !== id)

  const definicionesDe = (id: Id): Id[] => consultas.enlacesDeTermino(id).map((l) => l.definicionId)
  const expresionesDe = (id: Id): Id[] => porNombre(consultas.expresionesDe(id))

  function repartir(id: Id, loQueTiene: (t: Id) => readonly Id[]): Reparto {
    const suyas = new Set(loQueTiene(id))
    const deSuFamilia = new Map<Id, Id[]>()
    for (const pariente of losDemas(id)) {
      for (const cosa of loQueTiene(pariente)) {
        // En una familia mezclada, la expresión de una palabra puede ser ese mismo término.
        if (suyas.has(cosa) || cosa === id) continue
        const de = deSuFamilia.get(cosa)
        if (de) de.push(pariente)
        else deSuFamilia.set(cosa, [pariente])
      }
    }
    return { suyas: [...suyas], deSuFamilia: [...deSuFamilia].map(([cosa, de]) => ({ id: cosa, de })) }
  }

  /** Por qué no se puede tocar la familia de ese término; null si se puede. */
  function noSePuedeCambiar(id: Id): string | null {
    const termino = verTermino(id)
    if (!termino) return 'Esa palabra ya no está: puede que se borrara en otra pestaña.'
    return termino.enUso ? `«${termino.nombre}» está en la papelera: restáurala antes.` : null
  }

  /** Por qué no pueden estar juntas: una familia es toda de palabras o toda de expresiones. null si pueden. */
  function seMezclarian(a: Id, b: Id): string | null {
    if (esUnaExpresion(a) !== esUnaExpresion(b)) {
      const [expresion, palabra] = esUnaExpresion(a) ? [a, b] : [b, a]
      const porQue = `${nombres([expresion])} es una expresión, no otra forma de ${nombres([palabra])}: no puede entrar en su familia.`
      const enlazadas = consultas.palabrasDe(expresion).includes(palabra)
      return enlazadas ? `${porQue} Ya están enlazadas: cada una sale en la ficha de la otra.` : porQue
    }
    // Con datos de otro aparato, o al cambiar un nombre, puede haber ya una familia mezclada.
    const sobran = porNombre([...losDemas(a), ...losDemas(b)].filter((t) => esUnaExpresion(t) !== esUnaExpresion(a)))
    if (sobran.length === 0) return null
    const son = sobran.length === 1 ? 'es una expresión' : 'son expresiones'
    const noSon = sobran.length === 1 ? 'no es una expresión' : 'no son expresiones'
    return `Antes hay que sacar ${nombres(sobran)} de su familia: ${esUnaExpresion(a) ? `${noSon}, y las demás sí` : `${son}, y las demás no`}.`
  }

  const no = (frase: string): Anuncio => ({ sePuede: false, frase })

  return {
    casillas(desde, definicionId) {
      const yaLaTienen = definicionId === undefined ? [] : porNombre(consultas.enlacesDeDefinicion(definicionId).map((l) => l.terminoId))
      const partida = desde === null ? yaLaTienen : [desde]
      const deLaFamilia = new Set([...partida, ...porNombre(new Set(partida.flatMap(losDemas)))])
      const marcadas = new Set(definicionId === undefined ? partida : yaLaTienen)
      const casillas: Casilla[] = []
      for (const terminoId of new Set([...deLaFamilia, ...yaLaTienen])) {
        const termino = verTermino(terminoId)
        if (!termino || (termino.enUso && !yaLaTienen.includes(terminoId))) continue
        casillas.push({ terminoId, nombre: termino.nombre, marcada: marcadas.has(terminoId), aparte: !deLaFamilia.has(terminoId), enUso: termino.enUso })
      }
      return casillas
    },

    definicionesDe: (id) => repartir(id, definicionesDe),
    expresionesDe: (id) => repartir(id, expresionesDe),

    palabrasDe(expresionId) {
      const seLeen = palabrasDelNombre(nombreDe(expresionId))
      const puestos = new Map(consultas.palabrasDe(expresionId).map((id) => [id, puestoEn(seLeen, nombreDe(id))]))
      return porNombre(puestos.keys()).sort((a, b) => puestos.get(a)! - puestos.get(b)!)
    },

    contar(estaDocumentada) {
      /** La familia → cuántas definiciones documentadas tiene entre todos, cada una una vez. */
      const enTotal = new Map<readonly Id[], number>()
      return (id) => {
        const suyas = definicionesDe(id)
        const documentadas = suyas.filter(estaDocumentada).length
        const familia = familiaCon(id)
        let total = enTotal.get(familia)
        if (total === undefined) {
          total = familia.length === 1 ? documentadas : [...new Set(familia.flatMap(definicionesDe))].filter(estaDocumentada).length
          enTotal.set(familia, total)
        }
        return { documentadas, borradores: suyas.length - documentadas, enSuFamilia: total - documentadas }
      }
    },

    alUnir(a, b) {
      if (a === b) return no('Es el mismo término: elige otro.')
      const impide = noSePuedeCambiar(a) ?? noSePuedeCambiar(b)
      if (impide !== null) return no(impide)
      if (familiaCon(a).includes(b)) return no(`${nombres([a, b])} ya son de la misma familia.`)
      const mezcla = seMezclarian(a, b)
      if (mezcla !== null) return no(mezcla)
      const juntas = [a, ...losDemas(a), b, ...losDemas(b)]
      return { sePuede: true, grupos: [juntas], frase: `${nombres(juntas)} quedarán juntas.` }
    },

    alSacar(id) {
      const impide = noSePuedeCambiar(id)
      if (impide !== null) return no(impide)
      const demas = losDemas(id)
      if (demas.length === 0) return no(`${nombres([id])} no tiene familia.`)
      const frase =
        demas.length === 1 ? `${nombres([id, ...demas])} dejarán de estar juntas.` : `${nombres([id])} quedará sola. ${nombres(demas)} seguirán juntas.`
      return { sePuede: true, grupos: [[id], demas], frase }
    },

    alRenombrar(id, nombre) {
      const sera = esExpresion(nombre)
      const demas = losDemas(id)
      if (sera === esUnaExpresion(id) || !demas.some((t) => esUnaExpresion(t) !== sera)) return null
      const que = sera ? 'es una expresión' : 'ya no es una expresión'
      return { sePuede: true, grupos: [[id], demas], frase: `Con ese nombre ${que}: dejará de estar junto a ${nombres(demas)}.` }
    },
  }
}

/** En qué puesto de la expresión se lee esa palabra: tal cual, sin mirar las tildes o en su otra forma. Si no se reconoce, detrás de todas. */
function puestoEn(seLeen: readonly string[], palabra: string): number {
  const clave = claveDeTermino(palabra)
  const formas = [
    (leida: string) => leida === clave,
    (leida: string) => claveSinTildes(leida) === claveSinTildes(clave),
    (leida: string) => otraForma(leida)?.texto === clave || otraForma(clave)?.texto === leida,
  ]
  for (const esEsta of formas) {
    const puesto = seLeen.findIndex((leida) => esEsta(claveDeTermino(leida)))
    if (puesto >= 0) return puesto
  }
  return seLeen.length
}
