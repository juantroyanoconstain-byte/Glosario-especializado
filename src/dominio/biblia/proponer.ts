/**
 * Lo que se propone al añadir palabras desde un versículo.
 *
 * - `proponer`: del texto que escribe el dueño salen la expresión (si son dos palabras o más), cada palabra y su otra
 *   forma. Ninguna se guarda sola: él repasa la lista y marca o desmarca.
 * - `clasificar`: compara lo propuesto con los términos que ya hay, y entre sí, para no crear dos veces el mismo.
 * - `juntarTocadas`: la regla del recuadro de paso, donde se pega un texto y se tocan sus palabras.
 *
 * Nada de lo que se guarda depende de cómo se parten las palabras (`partir`): si un día cambia, no hay que migrar.
 */
import { partir, type Trozo } from '../palabras'
import { claveDeTermino, claveSinTildes, limpiarTermino } from './claves'
import { ARTICULOS_Y_PREPOSICIONES, CORRIENTES, otraForma } from './formas'
import type { Ref } from './libros'
import { mismaRef } from './referencias'

// ---------------------------------------------------------------------------
// Proponer
// ---------------------------------------------------------------------------

/** Por qué se propone algo sin marcar. */
export type MotivoSinMarcar = 'articulo-o-preposicion' | 'corriente' | 'dudosa'

export interface Propuesta {
  /** El nombre que tendría el término: como se escribió, sin los signos de los extremos. */
  texto: string
  clase: 'expresion' | 'palabra' | 'otra-forma'
  /** Solo en «otra forma»: el texto de la palabra de la que sale. */
  de: string | null
  marcada: boolean
  /** null si va marcada. */
  motivo: MotivoSinMarcar | null
  /** Expresión de 8 palabras o más: la pantalla sugiere el recuadro de paso. No impide crearla. */
  larga: boolean
}

const PALABRAS_DE_UNA_LARGA = 8

/** Primero la expresión, después cada palabra, en su orden, y al final las otras formas; sin repetir ninguna. */
export function proponer(texto: string): Propuesta[] {
  // Limpio desde el principio: si no, algunos caracteres que no se ven partirían en dos una palabra.
  const limpio = limpiarTermino(texto)
  const trozos = partir(limpio)
  // Los números y los signos no son términos: solo se conservan los que quedan dentro de la expresión.
  const palabras = trozos.filter((trozo) => trozo.clase === 'palabra')
  const primera = palabras[0]
  const ultima = palabras.at(-1)
  if (!primera || !ultima) return []

  const propuestas: Propuesta[] = []
  if (palabras.length > 1) {
    const expresion = recortar(limpio, trozos, primera.inicio, ultima.fin)
    propuestas.push({ texto: expresion, clase: 'expresion', de: null, marcada: true, motivo: null, larga: palabras.length >= PALABRAS_DE_UNA_LARGA })
  }

  const escritas = new Map<string, string>() // cada palabra distinta, por su clave, como se propone
  for (const { texto: escrita } of palabras) {
    const clave = claveDeTermino(escrita)
    // Escrita con mayúscula y sin ella, vale sin ella: no es un nombre propio y puede tener otra forma.
    if (!escritas.has(clave) || escrita === clave) escritas.set(clave, escrita)
  }
  const formas = new Map<string, Propuesta>()
  for (const [clave, escrita] of escritas) {
    // Si solo se ha escrito «él», es que se quiere «él».
    const motivo = palabras.length > 1 ? motivoPorLista(clave) : null
    propuestas.push({ texto: escrita, clase: 'palabra', de: null, marcada: motivo === null, motivo, larga: false })

    const otra = otraForma(escrita)
    if (!otra || formas.has(otra.texto) || escritas.has(otra.texto)) continue // si ya está escrita, sale en su sitio
    const reparo = motivoPorLista(otra.texto) ?? (otra.segura ? null : 'dudosa')
    formas.set(otra.texto, { texto: otra.texto, clase: 'otra-forma', de: escrita, marcada: reparo === null, motivo: reparo, larga: false })
  }
  return [...propuestas, ...formas.values()]
}

/** Los signos que van en pareja, el que abre y el que cierra. Las comillas rectas abren y cierran con el mismo. */
const PAREJAS = new Map([['«', '»'], ['“', '”'], ['‘', '’'], ['(', ')'], ['[', ']'], ['¿', '?'], ['¡', '!'], ['"', '"'], ["'", "'"]])

/**
 * Lo que va de la primera palabra a la última. Un signo de dentro cuya pareja se queda fuera sobra también: de «lago
 * (azul)», «lago azul». Los demás se conservan como se escribieron.
 */
function recortar(limpio: string, trozos: readonly Trozo[], inicio: number, fin: number): string {
  const dentro = (trozo: Trozo): boolean => trozo.inicio >= inicio && trozo.fin <= fin
  const sobran = new Set<Trozo>()
  const abiertos = new Map<string, Trozo[]>() // por el signo que los cierra
  for (const [i, trozo] of trozos.entries()) {
    if (esApostrofo(trozo, trozos[i - 1], trozos[i + 1])) continue
    const pareja = abiertos.get(trozo.texto)?.pop()
    const cierre = PAREJAS.get(trozo.texto)
    if (pareja) {
      if (dentro(pareja) !== dentro(trozo)) sobran.add(dentro(pareja) ? pareja : trozo)
    } else if (cierre) {
      const otros = abiertos.get(cierre)
      if (otros) otros.push(trozo)
      else abiertos.set(cierre, [trozo])
    }
  }

  let expresion = ''
  let desde = inicio
  for (const signo of trozos) {
    if (!sobran.has(signo)) continue
    expresion += `${limpio.slice(desde, signo.inicio)}\u0000` // un carácter que un texto limpio no tiene marca su sitio
    desde = signo.fin
  }
  expresion += limpio.slice(desde, fin)
  // En «lago(azul)» queda un espacio, para no juntar las dos palabras; en «(lago), azul», nada.
  return limpiarTermino(expresion.replace(/([\p{L}\p{M}\p{N}])\u0000+(?=[\p{L}\p{N}])/gu, '$1 '))
}

/** El apóstrofo se escribe igual que una comilla, pero va pegado a una palabra por cada lado. */
function esApostrofo({ texto, inicio, fin }: Trozo, antes: Trozo | undefined, despues: Trozo | undefined): boolean {
  return /['\u2019]/.test(texto) && antes?.clase === 'palabra' && antes.fin === inicio && despues?.clase === 'palabra' && despues.inicio === fin
}

/** `clave`: en minúsculas y con sus tildes («el» no es «él»). */
function motivoPorLista(clave: string): MotivoSinMarcar | null {
  if (ARTICULOS_Y_PREPOSICIONES.has(clave)) return 'articulo-o-preposicion'
  return CORRIENTES.has(clave) ? 'corriente' : null
}

// ---------------------------------------------------------------------------
// Comparar con los términos que ya hay
// ---------------------------------------------------------------------------

/** Lo justo de un término que ya hay para compararlo. */
export interface TerminoExistente {
  id: string
  nombre: string
  enPapelera: boolean
  /**
   * Los versículos en los que está apuntado; con `enOtraForma`, si ahí no sale tal cual sino otra palabra de su familia.
   * Hacen falta solo si se pregunta por uno.
   */
  versiculos?: readonly (Ref & { enOtraForma?: boolean })[]
}

/** Qué pasaría al añadirlo. */
export type Situacion =
  | { caso: 'nuevo' }
  /** Ya está: solo habría que añadirle el versículo. */
  | { caso: 'existe'; id: string }
  /** Ya está, y con ese versículo: no hay nada que hacer. */
  | { caso: 'ya-en-el-versiculo'; id: string }
  /** Ya está en ese versículo, pero solo como «aparece en otra forma», y ahora se ha escrito tal cual: hay que apuntarlo así. */
  | { caso: 'ahi-en-otra-forma'; id: string }
  /** Hay uno o varios que solo se distinguen en una tilde: se pregunta «Ya tienes “público”. ¿Es la misma?». */
  | { caso: 'solo-la-tilde'; parecidos: { id: string; nombre: string }[] }
  | { caso: 'en-la-papelera'; id: string }
  /** Es el mismo término que otra fila de más arriba, que es la que vale. */
  | { caso: 'repetida' }
  /** Está vacía, o solo tiene signos o números: no hay nada que crear. */
  | { caso: 'sin-palabras' }

/**
 * Le pone a cada propuesta su situación. Manda el término igual que se ve; si no lo hay, el igual de la papelera; si
 * tampoco, los que se ven y solo se distinguen en una tilde. `versiculo`: aquel al que se quieren añadir.
 *
 * Las filas corregidas o añadidas a mano, o las de varias listas juntas, pueden ser iguales o quedar vacías: también se
 * dice. Como de dos iguales vale la primera, las otras formas van siempre al final. Aquí no se sabe cuáles están marcadas:
 * al crear hay que pasar solo esas, o una marcada saldría repetida de otra que no lo está.
 */
export function clasificar<P extends { texto: string; clase?: Propuesta['clase'] }>(
  propuestas: readonly P[],
  existentes: readonly TerminoExistente[],
  versiculo: Ref | null = null,
): (P & { situacion: Situacion })[] {
  const iguales = agrupar(existentes, claveDeTermino)
  const parecidos = agrupar(existentes.filter((t) => !t.enPapelera), claveSinTildes)
  const vistas = new Set<string>()

  function situacionDe({ texto, clase }: P): Situacion {
    const clave = claveDeTermino(texto)
    if (!partir(clave).some((trozo) => trozo.clase === 'palabra')) return { caso: 'sin-palabras' }
    if (vistas.has(clave)) return { caso: 'repetida' }
    vistas.add(clave)
    const mismos = iguales.get(clave) ?? []
    // Puede haber dos iguales, creados en dos aparatos: si uno ya tiene el versículo, es ese.
    const vivos = mismos.filter((t) => !t.enPapelera)
    const enElVersiculo = (talCual: boolean): TerminoExistente | undefined =>
      vivos.find((t) => t.versiculos?.some((v) => versiculo !== null && mismaRef(v, versiculo) && !v.enOtraForma === talCual))
    const talCual = enElVersiculo(true)
    if (talCual) return { caso: 'ya-en-el-versiculo', id: talCual.id }
    const enOtraForma = enElVersiculo(false)
    if (enOtraForma) return { caso: clase === 'otra-forma' ? 'ya-en-el-versiculo' : 'ahi-en-otra-forma', id: enOtraForma.id }
    if (vivos[0]) return { caso: 'existe', id: vivos[0].id }
    if (mismos[0]) return { caso: 'en-la-papelera', id: mismos[0].id }
    const casi = parecidos.get(claveSinTildes(texto))
    return casi ? { caso: 'solo-la-tilde', parecidos: casi.map(({ id, nombre }) => ({ id, nombre })) } : { caso: 'nuevo' }
  }
  return propuestas.map((p) => ({ ...p, situacion: situacionDe(p) }))
}

function agrupar(terminos: readonly TerminoExistente[], claveDe: (nombre: string) => string): Map<string, TerminoExistente[]> {
  const grupos = new Map<string, TerminoExistente[]>()
  for (const termino of terminos) {
    const clave = claveDe(termino.nombre)
    const grupo = grupos.get(clave)
    if (grupo) grupo.push(termino)
    else grupos.set(clave, [termino])
  }
  return grupos
}

// ---------------------------------------------------------------------------
// El recuadro de paso
// ---------------------------------------------------------------------------

/**
 * De las palabras que el dueño toca en un texto pegado, lo que se propone, en el orden del texto. Las que van seguidas
 * forman una expresión; una coma, o cualquier otro signo, la corta. `tocadas`: trozos de `partir(texto)`.
 */
export function juntarTocadas(texto: string, tocadas: readonly Trozo[]): string[] {
  const palabras = tocadas.filter((trozo) => trozo.clase === 'palabra').sort((a, b) => a.inicio - b.inicio)
  const tramos: { inicio: number; fin: number }[] = []
  for (const { inicio, fin } of palabras) {
    const anterior = tramos.at(-1)
    // Una palabra tocada dos veces se junta consigo misma: entre ella y ella no hay nada.
    if (anterior && vanSeguidas(texto.slice(anterior.fin, inicio))) anterior.fin = fin
    else tramos.push({ inicio, fin })
  }
  return tramos.map(({ inicio, fin }) => limpiarTermino(texto.slice(inicio, fin)))
}

/** Si lo que hay entre dos palabras no las separa: solo espacios, un guion, o un apóstrofo pegado a las dos. */
function vanSeguidas(entre: string): boolean {
  const [signo, ...mas] = partir(entre)
  if (!signo) return true
  if (mas.length > 0) return false
  // El apóstrofo se escribe igual que la comilla de cierre: si hay un espacio al lado, es una comilla.
  return /^[-\u2010\u2011]$/.test(signo.texto) || (/^['\u2019\u02bc]$/.test(signo.texto) && !/\s/.test(entre))
}
