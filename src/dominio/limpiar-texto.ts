/**
 * Limpia una cita pegada de un PDF o de una página: los saltos a mitad de frase, los espacios repetidos o raros, lo que no se ve y las letras
 * pegadas en un solo carácter («ﬁ»). No limpia nada por su cuenta: propone el texto limpio y la lista de lo que cambia, para enseñarlo antes de
 * aceptar y poder deshacerlo entero.
 *
 * NUNCA cambia una palabra, una tilde, un número ni un signo. Se parte el texto con la función de siempre (`partir`) y solo se toca lo que hay
 * entre trozo y trozo, que son espacios, saltos y caracteres que no se ven. La única excepción es el guion de una palabra partida al final del
 * renglón, y solo cuando es seguro que es de eso. Lo dudoso no se toca y se dice: un guion que puede ser de la palabra («físico-químico»), uno que no se
 * ve y puede ser de verdad («1-4» no es «14»), un salto que puede ser de otro párrafo y un número que puede ser el de una nota.
 */
import { claveDeTermino } from './biblia/claves'
import { ARTICULOS_Y_PREPOSICIONES } from './biblia/formas'
import { enumerar } from './enumerar'
import { numerosDeNota } from './numeros-de-nota'
import { esPalabraPartida, estaEnEspañol, unaNoEsPalabra } from './palabra-partida'
import { partir, type Trozo } from './palabras'

/**
 * «salto»: el que hay a mitad de una frase. «corte»: el de una palabra partida. «lineas»: las que hay en blanco de más. «renglon»: un salto de línea raro o con
 * espacios. «borde»: lo que sobra al principio y al final. «guion»: uno que no se veía y el dueño ha dicho que es de verdad.
 */
export type ClaseDeCambio = 'salto' | 'corte' | 'guion' | 'lineas' | 'renglon' | 'borde' | 'invisible' | 'espacio' | 'letras'

export interface CambioDeTexto {
  clase: ClaseDeCambio
  /** Dónde estaba, en el texto pegado. */
  inicio: number
  antes: string
  despues: string
  /** La palabra que une un corte, entera. Si tiene varios, la lleva el primero. */
  palabra?: string
}

/** Algo que puede sobrar, pero no es seguro: no se ha tocado. */
export interface DudaDeTexto {
  clase: 'guion' | 'salto' | 'nota'
  /** Dónde está, en el texto limpio. */
  inicio: number
  fin: number
  frase: string
  /** El trozo de la frase que no cambia al resolver las demás. */
  puedeSer: string
  /** Lo que puede elegir el dueño (`resolverDuda`). Para un número de nota no hay nada: si sobra, lo quita él. */
  opciones: readonly OpcionDeDuda[]
}

export interface OpcionDeDuda {
  boton: string
  cambio: CambioDeTexto
}

export interface Limpieza {
  limpio: string
  /** Por orden. Ninguno, si el texto ya estaba limpio. */
  cambios: readonly CambioDeTexto[]
  dudas: readonly DudaDeTexto[]
}

export function limpiarTexto(texto: string): Limpieza {
  const visto = conSusGuiones(texto)
  const sobra = loQueSobra(visto)
  const trozos = partir(visto)
  const dentro = trozos.map((trozo) => dentroDelTrozo(trozo, sobra))
  const huecos = losHuecos(visto, trozos, sobra)
  const visibles = trozos.map((trozo) => ({ ...trozo, texto: [...trozo.texto].map(comoSeVe).join('') }))
  const comoVenian = losRenglones(lasPiezas(visibles, huecos))
  decidirGuiones(texto, visibles, huecos)
  decidirSaltos(visibles, huecos, comoVenian)

  const cambios = [...dentro.flat(), ...huecos.flatMap(cambioDelHueco)].sort(porSitio)
  if (cambios.every((c) => c.clase === 'borde')) cambios.length = 0 // ya lo quita la app al guardar: si es lo único, no se propone nada
  return componer(texto, cambios, [...huecos.flatMap((h) => h.duda ?? []), ...losDemasEscondidos(texto, lasPiezas(visibles, huecos))])
}

/** La misma limpieza, con una duda resuelta como ha elegido el dueño. Si ya lo estaba, vale lo último que elija. */
export function resolverDuda(limpieza: Limpieza, { cambio }: OpcionDeDuda): Limpieza {
  const fuera = limpieza.cambios.filter((c) => c.inicio < cambio.inicio || c.inicio >= cambio.inicio + cambio.antes.length)
  const quedan = limpieza.dudas.filter((d) => d.clase !== 'nota' && d.opciones[0]!.cambio.inicio !== cambio.inicio)
  return componer(deshacerLimpieza(limpieza), [...fuera, cambio].sort(porSitio), quedan)
}

/** El texto pegado, tal como estaba. */
export function deshacerLimpieza({ limpio, cambios }: Limpieza): string {
  let texto = ''
  let hasta = 0
  for (const { inicio, antes, despues } of cambios) {
    const igual = hasta + inicio - texto.length // lo que va entre dos cambios mide lo mismo antes y después
    texto += limpio.slice(hasta, igual) + antes
    hasta = igual + despues.length
  }
  return texto + limpio.slice(hasta)
}

/** Lo que cambia, contado: «Une una palabra partida («corazón») y quita 2 saltos de línea a mitad de frase. Ninguna palabra cambia.» */
export function resumenDeLimpieza(cambios: readonly CambioDeTexto[]): string {
  const cuantos = (clase: ClaseDeCambio, uno: string, varios: string): string[] => {
    const n = cambios.filter((c) => c.clase === clase && (clase !== 'corte' || c.palabra !== undefined)).length
    return n === 0 ? [] : [n === 1 ? uno : varios.replace('#', String(n))]
  }
  const palabras = enumerar([...new Set(cambios.flatMap((c) => c.palabra ?? []))])
  // De lo del principio y el final no se dice nada: la app lo quita siempre, al guardar.
  const hace = [
    ...cuantos('corte', `une una palabra partida (${palabras})`, `une # palabras partidas (${palabras})`),
    ...cuantos('guion', 'pone un guion que no se veía', 'pone # guiones que no se veían'),
    ...cuantos('salto', 'quita un salto de línea a mitad de frase', 'quita # saltos de línea a mitad de frase'),
    ...cuantos('lineas', 'quita líneas en blanco de más', 'quita líneas en blanco de más en # sitios'),
    ...cuantos('renglon', 'arregla un salto de línea raro o con espacios', 'arregla # saltos de línea raros o con espacios'),
    ...cuantos('invisible', 'quita algo que no se ve en un sitio', 'quita algo que no se ve en # sitios'),
    ...cuantos('espacio', 'deja un solo espacio donde había varios o uno raro', 'deja un solo espacio en # sitios donde había varios o uno raro'),
    ...cuantos('letras', 'separa dos letras que venían pegadas en una', 'separa letras que venían pegadas en una en # sitios'),
  ]
  if (hace.length === 0) return ''
  const frase = hace.length === 1 ? hace[0]! : `${hace.slice(0, -1).join('; ')}; y ${hace.at(-1)}`
  return `${frase.charAt(0).toLocaleUpperCase('es')}${frase.slice(1)}. Ninguna palabra cambia.`
}

const porSitio = (a: { inicio: number }, b: { inicio: number }): number => a.inicio - b.inicio

function aplicar(texto: string, cambios: readonly CambioDeTexto[]): string {
  let limpio = ''
  let hasta = 0
  for (const { inicio, antes, despues } of cambios) {
    limpio += texto.slice(hasta, inicio) + despues
    hasta = inicio + antes.length
  }
  return limpio + texto.slice(hasta)
}

/** Una duda antes de saber dónde queda en el texto limpio, y entre qué palabras. Todas sus opciones son del mismo sitio. */
interface DudaSinSitio extends Pick<DudaDeTexto, 'clase' | 'puedeSer'> {
  opciones: readonly Pick<OpcionDeDuda, 'cambio'>[]
}

/** Las palabras que se nombran se leen en el texto limpio: así son las que han quedado, también si venían en tres trozos o se acaba de resolver otra duda. */
function componer(texto: string, cambios: readonly CambioDeTexto[], dudas: readonly DudaSinSitio[]): Limpieza {
  const limpio = aplicar(texto, cambios)
  const enElLimpio = (sitio: number) => cambios.reduce((s, c) => (c.inicio + c.antes.length <= sitio ? s + c.despues.length - c.antes.length : s), sitio)

  let unida = 0 // hasta dónde llega la última palabra unida
  const conPalabra = cambios.map((cambio): CambioDeTexto => {
    if (cambio.clase !== 'corte') return cambio
    const inicio = enElLimpio(cambio.inicio)
    if (inicio < unida) return { ...cambio, palabra: undefined }
    const [a, b] = lasDeAlLado(limpio, inicio, inicio + cambio.despues.length)
    unida = inicio + cambio.despues.length + b.length
    return { ...cambio, palabra: a + cambio.despues + b }
  })
  const conSitio = dudas.map((duda): DudaDeTexto => {
    const { inicio, antes } = duda.opciones[0]!.cambio
    const sitio = { inicio: enElLimpio(inicio), fin: enElLimpio(inicio + antes.length) }
    return { ...duda, ...sitio, ...comoSeDice(duda, limpio, sitio) }
  })
  const notas = numerosDeNota(limpio.replace(ESCONDIDOS, (guiones) => DE_UN_PDF.repeat(guiones.length))).map((nota): DudaDeTexto => ({ clase: 'nota', ...nota, puedeSer: '', opciones: [] }))
  return { limpio, cambios: conPalabra, dudas: [...conSitio, ...notas].sort(porSitio) }
}

/** La frase de una duda y sus botones. */
function comoSeDice({ clase, puedeSer, opciones }: DudaSinSitio, limpio: string, { inicio, fin }: { inicio: number; fin: number }): Pick<DudaDeTexto, 'frase' | 'opciones'> {
  const conBoton = (boton: (despues: string) => string) => opciones.map(({ cambio }): OpcionDeDuda => ({ boton: boton(cambio.despues), cambio }))
  if (clase === 'salto') {
    const palabras = (renglon: string) => renglon.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [renglon.replaceAll(DE_UN_PDF, '-').trim()]
    const [delante, detras] = losDosLados(limpio, inicio, fin)
    return {
      frase: `El salto de línea entre «${palabras(delante).at(-1)}» y «${palabras(detras)[0]}» ${puedeSer}. No se ha tocado.`,
      opciones: conBoton(() => 'Unir los dos renglones'),
    }
  }
  const [a, b] = lasDeAlLado(limpio, inicio, fin)
  const junto = (con: string) => (a + con + b).trim()
  const conGuion = opciones.find(({ cambio }) => /[-\u2010\u2011]/.test(cambio.despues))!.cambio.despues
  return { frase: `No se sabe si «${junto(conGuion)}» ${puedeSer}. No se ha tocado.`, opciones: conBoton((despues) => (junto(despues) ? `Es «${junto(despues)}»` : 'Sobra')) }
}

/** Las palabras de los dos lados de un sitio, con sus guiones y con los signos que haya en medio. */
function lasDeAlLado(texto: string, inicio: number, fin: number): [string, string] {
  const [delante, detras] = losDosLados(texto, inicio, fin)
  return [LA_DE_DELANTE.exec(delante)![0], LA_DE_DETRAS.exec(detras)![0]]
}
const LA_DE_DELANTE = /(?:[\p{L}\p{M}\p{N}]+(?:[-\u2010\u2011][\p{L}\p{M}\p{N}]+)*)?[^\s\p{L}\p{M}\p{N}\ufffe]*$/u
const LA_DE_DETRAS = /^[^\s\p{L}\p{M}\p{N}\ufffe]*(?:[\p{L}\p{M}\p{N}]+(?:[-\u2010\u2011][\p{L}\p{M}\p{N}]+)*)?/u

/**
 * Lo que se ve en el mismo renglón de un sitio, delante y detrás, y los guiones que no (como U+FFFE): si siguen ahí, es que se pregunta por ellos. Solo lo
 * que hay cerca: así, un renglón larguísimo con muchas dudas no se lee entero para cada una.
 */
function losDosLados(texto: string, inicio: number, fin: number): [string, string] {
  let [desde, hasta] = [inicio, fin]
  while (desde > Math.max(0, inicio - CERCA) && !ACABA_UN_RENGLON.test(texto[desde - 1]!)) desde--
  while (hasta < Math.min(texto.length, fin + CERCA) && !ACABA_UN_RENGLON.test(texto[hasta]!)) hasta++
  const loQueSeVe = (renglon: string) => [...renglon].map((c) => (ES_ESCONDIDO.test(c) ? DE_UN_PDF : claseDe(c) === 'invisible' ? '' : c)).join('')
  return [loQueSeVe(texto.slice(desde, inicio)), loQueSeVe(texto.slice(fin, hasta))]
}
const CERCA = 100
const ACABA_UN_RENGLON = /[\n\v\f\r\u0085\u2028\u2029]/

// ---------------------------------------------------------------------------
// Carácter a carácter
// ---------------------------------------------------------------------------

type ClaseDeCaracter = 'visible' | 'invisible' | 'blanco'
const clases = new Map<string, ClaseDeCaracter>()

/** Si un carácter se ve, si no se ve o si separa. Lo dice `partir`: aquí no hay otra tabla. */
function claseDe(caracter: string): ClaseDeCaracter {
  let clase = clases.get(caracter)
  if (clase === undefined) {
    clase = partir(caracter).length > 0 ? 'visible' : partir(`a${caracter}a`).length === 1 ? 'invisible' : 'blanco'
    clases.set(caracter, clase)
  }
  return clase
}

/** Los que no se ven pero, en hebreo, en árabe o en un emoji, cambian cómo se ve lo de al lado. */
const UNEN_O_GIRAN = /^[\u034f\u061c\u180b-\u180f\u200c-\u200f\u202a-\u202e\u2066-\u2069\ufe00-\ufe0f\u{e0000}-\u{e0fff}]$/u
const LOS_NECESITA = /[\u0590-\u1cff\u20e3\u2e80-\ua4cf\ua800-\uabff\ufb1d-\ufdff\ufe70-\ufefc]|\p{Extended_Pictographic}/u

function loQueSobra(texto: string): (caracter: string) => boolean {
  const losNecesita = LOS_NECESITA.test(texto) && [...texto].some((c) => claseDe(c) === 'visible' && LOS_NECESITA.test(c))
  return (caracter) => claseDe(caracter) === 'invisible' && !(losNecesita && UNEN_O_GIRAN.test(caracter))
}

/** Dos o tres letras en un solo carácter. Las que son una letra de verdad («œ», «æ») no están. */
const LETRAS_PEGADAS = /^[\ufb00-\ufb06]$/
const separar = (letras: string): string => letras.normalize('NFKC')

/** Un carácter como lo miran las reglas de abajo: nada, si no se ve; las letras, si venían pegadas. */
const comoSeVe = (c: string): string => (claseDe(c) === 'invisible' ? '' : LETRAS_PEGADAS.test(c) ? separar(c) : c)

function dentroDelTrozo({ texto, inicio }: Trozo, sobra: (caracter: string) => boolean): CambioDeTexto[] {
  const cambios: CambioDeTexto[] = []
  let sitio = inicio
  for (const caracter of texto) {
    if (LETRAS_PEGADAS.test(caracter)) cambios.push({ clase: 'letras', inicio: sitio, antes: caracter, despues: separar(caracter) })
    if (sobra(caracter)) cambios.push({ clase: 'invisible', inicio: sitio, antes: caracter, despues: '' })
    sitio += caracter.length
  }
  return cambios
}

// ---------------------------------------------------------------------------
// Entre trozo y trozo
// ---------------------------------------------------------------------------

/** Lo que hay entre un trozo y el siguiente, o al principio y al final: puede no ser nada. */
interface Hueco {
  inicio: number
  antes: string
  despues: string
  /** 0, 1 o 2, que es una línea en blanco o más. */
  saltos: number
  /** Solo si cambia algo más que los espacios. */
  clase?: 'salto' | 'corte'
  /** Está detrás del guion que cierra un inciso: «…dice el autor-\n«lago»». */
  trasUnInciso?: boolean
  duda?: DudaSinSitio
}

const SALTO = /\r\n|[\n\v\f\r\u0085\u2028\u2029]/g
const cuantosSaltos = (texto: string): number => texto.replaceAll('\u2029', '\n\n').match(SALTO)?.length ?? 0 // U+2029 separa párrafos

/** El hueco `i` es el de delante del trozo `i`. */
function losHuecos(texto: string, trozos: readonly Trozo[], sobra: (caracter: string) => boolean): Hueco[] {
  const haceFalta = (caracter = ' ') => claseDe(caracter) === 'invisible' && !sobra(caracter)
  return Array.from({ length: trozos.length + 1 }, (_, i) => {
    let inicio = trozos[i - 1]?.fin ?? 0
    const caracteres = [...texto.slice(inicio, trozos[i]?.inicio ?? texto.length)]
    while (haceFalta(caracteres[0])) inicio += caracteres.shift()!.length // se queda con la palabra a la que va pegado
    while (haceFalta(caracteres.at(-1))) caracteres.pop()
    const antes = caracteres.join('')
    if (caracteres.some(haceFalta)) return { inicio, antes, despues: antes, saltos: 0 } // como si fuera parte del texto
    const saltos = Math.min(2, cuantosSaltos(antes))
    const enMedio = i > 0 && i < trozos.length && caracteres.some((c) => claseDe(c) === 'blanco')
    return { inicio, antes, despues: enMedio ? '\n'.repeat(saltos) || ' ' : '', saltos }
  })
}

function cambioDelHueco({ inicio, antes, despues, clase }: Hueco): CambioDeTexto[] {
  return antes.replace(/\r\n?/g, '\n') === despues ? [] : [{ clase: clase ?? queSobraba(antes, despues), inicio, antes, despues }]
}

function queSobraba(antes: string, despues: string): ClaseDeCambio {
  if (despues !== '' && cuantosSaltos(antes) > 2) return 'lineas'
  if ([...antes].some((c) => claseDe(c) === 'invisible')) return 'invisible'
  return despues === '' ? 'borde' : despues === ' ' ? 'espacio' : 'renglon'
}

/** Una palabra, un número o un signo tal como va quedando (y sin lo que no se ve), con el hueco que lleva detrás. */
interface Pieza extends Trozo {
  detras: Hueco
  /** Venía partida entre dos renglones. */
  partida?: boolean
}

function lasPiezas(trozos: readonly Trozo[], huecos: readonly Hueco[]): Pieza[] {
  const piezas: Pieza[] = []
  trozos.forEach((trozo, i) => {
    const [delante, detras] = [huecos[i]!, huecos[i + 1]!]
    const ultima = piezas.at(-1)
    if (detras.inicio < trozo.fin) {
      // Es el guion de un corte, que ya va en su cambio: solo queda si era de la palabra.
      if (detras.despues !== '') piezas.push({ ...trozo, texto: detras.despues, detras: { ...detras, despues: '', saltos: 0 }, partida: detras.saltos > 0 })
    } else if (ultima && delante.clase === 'corte' && delante.despues === '') {
      Object.assign(ultima, { texto: ultima.texto + trozo.texto, fin: trozo.fin, detras, partida: ultima.partida || delante.saltos > 0 })
    } else piezas.push({ ...trozo, detras })
  })
  return piezas
}

// ---------------------------------------------------------------------------
// El guion del final de un renglón
// ---------------------------------------------------------------------------

const GUION = /^[-\u2010\u2011\ufffe]$/
/** El «guion que no se parte»: si está, es de la palabra. */
const NO_SE_PARTE = '\u2011'
/** Lo ponen algunos programas donde el PDF partía una palabra. Tampoco se ve, pero `partir` lo cuenta como un signo. */
const DE_UN_PDF = '\ufffe'
/** El guion opcional, el de Word y el carácter que usan otros programas para lo mismo; y U+001E, el «guion que no se parte» de Word. */
const ESCONDIDOS = /[\u0002\u001e\u001f\u00ad]+/g
const ES_ESCONDIDO = /[\u0002\u001e\u001f\u00ad]/
const NO_SE_PARTE_EN_WORD = '\u001e'

/**
 * Un guion que no se ve puede ser uno opcional, que sobra, o uno de verdad: algunos PDF copian así todos los suyos. Solo es seguro que sobra pegado a dos
 * letras o a un signo, o donde el final de un renglón parte una palabra; y ni ahí, si en el mismo texto hay otro donde nadie pone uno opcional, junto a un
 * número o a un espacio. Los que pueden ser de verdad se cambian aquí por otro que mide lo mismo y sí cuenta como un trozo.
 */
function conSusGuiones(texto: string): string {
  const escondidos = [...texto.matchAll(ESCONDIDOS)]
  if (escondidos.length === 0) return texto
  const trozos = partir(texto)
  const hayBlanco = (t: string) => [...t].some((c) => claseDe(c) === 'blanco')
  let i = 0
  const como = escondidos.map(({ 0: guiones, index }): 'sobra' | 'no se sabe' | 'es de verdad' => {
    while (trozos[i] && trozos[i]!.fin <= index) i++
    const b = trozos[i]
    const a = b && b.inicio < index ? b : trozos[i - 1] // está dentro de un trozo o entre dos
    if (!a) return b ? 'no se sabe' : 'sobra'
    if (hayBlanco(texto.slice(a.fin, index))) return 'es de verdad'
    if (!b) return 'sobra'
    const detras = texto.slice(index + guiones.length, b.inicio)
    const entrePalabras = a.clase === 'palabra' && b.clase === 'palabra'
    if (!hayBlanco(detras)) return entrePalabras || a.clase === 'signo' || b.clase === 'signo' ? 'sobra' : 'es de verdad'
    const saltos = cuantosSaltos(detras)
    if (!entrePalabras || saltos === 0) return 'es de verdad'
    return saltos === 1 ? 'sobra' : 'no se sabe'
  })
  const esDeWord = (guiones: string) => guiones.startsWith(NO_SE_PARTE_EN_WORD)
  const todos = como.some((c, k) => c === 'es de verdad' && !esDeWord(escondidos[k]![0]))
  let k = 0
  return texto.replace(ESCONDIDOS, (guiones) => {
    const sobra = como[k++] === 'sobra' && !todos
    return esDeWord(guiones) ? NO_SE_PARTE + guiones.slice(1) : sobra ? guiones : DE_UN_PDF + guiones.slice(1)
  })
}

interface Corte {
  a: Pieza
  /** Falta si es un guion opcional. */
  guion?: Pieza
  b: Pieza
  hueco: Hueco
  /** Antes se ha abierto un inciso: el guion puede ser el que lo cierra, «el lago -dice el autor- es pequeño». */
  enUnInciso: boolean
  /** Si no puede ser el de un inciso, para unir basta un indicio. Si puede, solo se une lo que no puede ser otra cosa. */
  bastaUnIndicio: boolean
}

/** Dos palabras o números con un guion en medio y un salto o un espacio detrás de él. */
function losCortes(piezas: readonly Pieza[]): Corte[] {
  // Lo que empieza en minúscula puede venir de dentro de uno, que se cierra más adelante.
  const vieneDeDentro = /^\p{Ll}/u.test(piezas.find((pieza) => pieza.clase === 'palabra')?.texto ?? '')
  let [enUnInciso, haHabidoIncisos] = [false, false]
  return piezas.flatMap((a, i): Corte[] => {
    const [siguiente, otra] = [piezas[i + 1], piezas[i + 2]]
    if (abreUnInciso(piezas, i)) enUnInciso = haHabidoIncisos = true
    if (!siguiente || a.clase === 'signo') return []
    if (a.detras.despues !== '' && ES_ESCONDIDO.test(a.detras.antes)) { // entre dos palabras: los de otros sitios ya cuentan como un trozo
      return [{ a, b: siguiente, hueco: a.detras, enUnInciso: false, bastaUnIndicio: true }]
    }
    if (a.detras.despues !== '' || !GUION.test(siguiente.texto)) return []
    const { saltos, despues } = siguiente.detras
    const b = otra?.clase === 'signo' ? undefined : otra
    const pegado = b !== undefined && despues === '' // «físico-químico», en el mismo renglón
    if (pegado && siguiente.texto !== DE_UN_PDF) return []
    if (b && SUELTAS.has(claveDeTermino(b.texto))) return []
    const puedeCerrarlo = vieneDeDentro || (saltos > 0 ? enUnInciso : haHabidoIncisos)
    const corte = { a, guion: siguiente, hueco: siguiente.detras, enUnInciso, bastaUnIndicio: !puedeCerrarlo }
    if (!b || (saltos === 0 && !pegado)) {
      siguiente.detras.trasUnInciso = enUnInciso // «…el autor- es» o «…el autor-, es»: lo cierra este
      enUnInciso = false
    }
    return b ? [{ ...corte, b }] : []
  })
}

/**
 * ¿Es un guion que abre un inciso? Va suelto por delante: «el lago -dice», «(-dice» o «el lago - dice»; pero no «- dice» al empezar un renglón, que es la marca
 * de una lista. También una raya que no cierra otra: «–dice el autor- es» es lo que dejan los programas que solo cambian el primer guion.
 */
function abreUnInciso(piezas: readonly Pieza[], i: number): boolean {
  const abre = (j: number) => {
    const delante = piezas[j - 1]?.detras.despues
    return piezas[j]!.detras.despues === '' && (delante !== '' || (piezas[j - 1]!.clase === 'signo' && !VA_PEGADO.test(piezas[j + 1]?.texto ?? '')))
  }
  const { texto } = piezas[i]!
  if (GUION.test(texto)) return abre(i) || piezas[i - 1]?.detras.despues === ' '
  if (!/^[–—]$/.test(texto) || !abre(i)) return false
  for (let j = i + 1; j < piezas.length; j++) if (piezas[j]!.texto === texto) return abre(j)
  return true
}

/** Detrás de un guion que se queda abierto: «pre- y posconciliar». */
const SUELTAS = new Set(['y', 'e', 'o', 'u', 'ni'])

/**
 * Un guion y un salto (o un espacio, en lo que se copia con los saltos ya perdidos): ¿parte una palabra o es suyo? Se une solo si es seguro: si es
 * un guion opcional, si la palabra entera está en el mismo texto o si una de las dos mitades no puede ser una palabra. Si en el texto está la
 * palabra con su guion, solo sobra el salto. Y si no se sabe, se deja y se dice. Si puede ser el guion que cierra un inciso, no basta con que la palabra
 * esté en el texto: comerse un guion y un espacio que hacían falta es peor que dejar una palabra partida. Se repite, porque unir una puede aclarar otra:
 * «ora-ción» se une por la tilde y, si más abajo está «o-ración», ya se sabe qué palabra es.
 */
function decidirGuiones(texto: string, trozos: readonly Trozo[], huecos: readonly Hueco[]): void {
  for (;;) {
    const piezas = lasPiezas(trozos, huecos)
    const cortes = losCortes(piezas)
    const conocidas = lasEnteras(piezas, cortes)
    const enEspañol = estaEnEspañol(piezas.flatMap((p) => (p.clase === 'palabra' ? [p.texto] : [])))
    const puedeCerrar = ({ enUnInciso, hueco }: Corte) => enUnInciso && hueco.saltos === 0
    // «mise-ri-cordia»: «ri» no se sabe de cuál de los dos es. Pero en «-…cora-zón- es» el segundo guion cierra el inciso.
    const segundas = new Set(cortes.map((c) => c.b))
    const primeras = new Set(cortes.filter((c) => !puedeCerrar(c)).map((c) => c.a))

    let seUnen = false
    for (const corte of cortes) {
      const { a, guion, b, hueco } = corte
      const inicio = guion?.inicio ?? hueco.inicio
      const antes = texto.slice(inicio, hueco.inicio + hueco.antes.length)
      const juntar = (con: string): CambioDeTexto => ({ clase: 'corte', inicio, antes, despues: con })
      const [sinGuion, conGuion] = [juntar(''), juntar(!guion || guion.texto === DE_UN_PDF ? '-' : guion.texto)]
      const que = queEs(corte, conocidas, enEspañol)
      const escondido = ES_ESCONDIDO.test(texto[inicio]!)
      const sePregunta = segundas.has(a) || primeras.has(b) || (escondido && hueco.despues === ' ')
      const cual = guion && que !== 'otra cosa' && sePregunta ? 'no se sabe' : que
      const noSeVe = guion !== undefined && (escondido || guion.texto === DE_UN_PDF)
      hueco.duda = undefined
      if (cual === 'partida' || cual === 'con guion') {
        Object.assign(hueco, cual === 'partida' ? sinGuion : conGuion)
        seUnen = true
      } else if (cual === 'no se sabe' || noSeVe || (corte.enUnInciso && hueco.saltos > 0)) {
        hueco.duda = dudaDeGuion(corte, cual === 'no se sabe' ? [sinGuion, conGuion] : noSeVe ? [conGuion, sinGuion] : [conGuion], noSeVe)
      } else if (hueco.saltos > 0) hueco.duda = dudaDeSalto(hueco, '', 'párrafo')
    }
    if (!seUnen) return
  }
}

/** Las `juntas` son la palabra con su guion y, si puede serlo, sin él. */
function dudaDeGuion({ hueco, enUnInciso }: Corte, juntas: readonly CambioDeTexto[], noSeVe: boolean): DudaSinSitio {
  const conGuion = juntas.find((junta) => junta.despues !== '')!
  const opciones = juntas.map((junta) => (noSeVe && hueco.antes === '' && junta === conGuion ? { ...junta, clase: 'guion' as const } : junta))
  const conEspacio = noSeVe && hueco.despues === ' '
  if (conEspacio || (enUnInciso && hueco.saltos > 0)) opciones.push({ ...conGuion, clase: noSeVe ? 'guion' : 'salto', despues: `${conGuion.despues} ` })
  if (conEspacio) opciones.push({ ...conGuion, clase: 'invisible', despues: ' ' })
  const puedeSer =
    noSeVe ? NO_SE_VE
    : juntas.length === 1 ? 'lleva guion o si el guion cierra un inciso'
    : enUnInciso ? 'lleva guion, si es una palabra partida al final de un renglón o si el guion cierra un inciso'
    : 'lleva guion o es una palabra partida al final de un renglón'
  return { clase: 'guion', puedeSer, opciones: opciones.map((cambio) => ({ cambio })) }
}

const NO_SE_VE = 'lleva guion: en lo pegado hay uno que no se ve'

/** Los guiones que no se ven y no van entre dos palabras o números: el que abre un inciso, el de una lista, el de «pre- y poslunar»… */
function losDemasEscondidos(texto: string, piezas: readonly Pieza[]): DudaSinSitio[] {
  const noSeVe = (pieza?: Pieza) => pieza !== undefined && pieza.detras.clase !== 'corte' && (ES_ESCONDIDO.test(texto[pieza.inicio]!) || pieza.texto === DE_UN_PDF)
  return piezas.flatMap((pieza, i): DudaSinSitio[] => {
    if (!noSeVe(pieza) || pieza.detras.duda?.clase === 'guion') return []
    const [delante, detras] = [piezas[i - 1]?.detras, pieza.detras]
    const [hayDelante, hayDetras] = [delante?.saltos === 0 && delante.despues === ' ' && !noSeVe(piezas[i - 1]), detras.saltos === 0 && detras.despues === ' ']
    const acaba = i === piezas.length - 1 || detras.saltos > 0
    const inicio = hayDelante ? delante!.inicio : pieza.inicio
    const antes = texto.slice(inicio, hayDetras ? detras.inicio + detras.antes.length : pieza.fin)
    const quedaUno = hayDelante ? !acaba : hayDetras && delante?.despues === ''
    return [{
      clase: 'guion',
      puedeSer: NO_SE_VE,
      opciones: [
        { cambio: { clase: 'guion', inicio, antes, despues: `${hayDelante ? ' ' : ''}-${hayDetras ? ' ' : ''}` } },
        { cambio: { clase: 'invisible', inicio, antes, despues: quedaUno ? ' ' : '' } },
      ],
    }]
  })
}

/** Las palabras del texto que no están partidas, y las que llevan un guion por dentro. */
function lasEnteras(piezas: readonly Pieza[], cortes: readonly Corte[]): Set<string> {
  const mitades = new Set(cortes.flatMap(({ a, b }) => [a, b]))
  const esEntera = (pieza: Pieza | undefined): pieza is Pieza => pieza?.clase === 'palabra' && !mitades.has(pieza)
  const enteras = new Set<string>()
  piezas.forEach((pieza, i) => {
    if (!esEntera(pieza)) return
    enteras.add(claveDeTermino(pieza.texto))
    const [guion, otra] = [piezas[i + 1], piezas[i + 2]]
    // «pre- y» no hace falta mirarlo: nunca es un corte. Y las de «cora- zón» son dos mitades.
    if (guion && GUION.test(guion.texto) && pieza.detras.despues === '' && esEntera(otra)) enteras.add(`${claveDeTermino(pieza.texto)}-${claveDeTermino(otra.texto)}`)
  })
  return enteras
}

type Decision = 'partida' | 'con guion' | 'no se sabe' | 'otra cosa'

function queEs({ a, guion, b, hueco, enUnInciso, bastaUnIndicio }: Corte, conocidas: ReadonlySet<string>, enEspañol: boolean): Decision {
  if (!guion) return 'partida'
  if (guion.texto === NO_SE_PARTE && hueco.saltos < 2 && bastaUnIndicio) return 'con guion'
  const puedeSerDeUna = /^\p{Ll}/u.test(b.texto) || /^\p{Lu}{2,} \p{Lu}{2,}$/u.test(`${a.texto} ${b.texto}`)
  if (a.clase === 'numero' || !puedeSerDeUna) return 'otra cosa' // «Ana-María», «1545-1563»: el guion es suyo
  const [claveA, claveB] = [claveDeTermino(a.texto), claveDeTermino(b.texto)]
  const [entera, conGuion] = [conocidas.has(claveA + claveB) && !NO_SE_CORTA_AHI.test(`${claveA}-${claveB}`), conocidas.has(`${claveA}-${claveB}`)]
  if (hueco.saltos === 2 || (entera && conGuion)) return 'no se sabe'
  if (conGuion) return guion.texto === DE_UN_PDF || !bastaUnIndicio ? 'no se sabe' : 'con guion'
  if (enEspañol && unaNoEsPalabra(a.texto, b.texto)) return 'partida'
  if (entera || (enEspañol && esPalabraPartida(a.texto, b.texto))) return bastaUnIndicio ? 'partida' : 'no se sabe'
  return enUnInciso && hueco.saltos === 0 ? 'otra cosa' : 'no se sabe'
}

/** «Señor-es»: una consonante entre dos vocales va con la segunda, «seño-res». */
const NO_SE_CORTA_AHI = /[^aeiouáéíóúü]-[aeiouáéíóúü]/

// ---------------------------------------------------------------------------
// Los saltos
// ---------------------------------------------------------------------------

/** Un renglón entero de tantas letras no es un verso. */
const ANCHO_DE_PROSA = 50
/** Ni uno de más de tantas lo es de una página: el salto que lo acaba lo puso alguien. */
const RENGLON_MAS_LARGO = 150

/** Acaba en un signo que cierra frase, con sus comillas y, si acaso, el número de una nota pegado detrás. */
const CIERRA_FRASE = /[.;:!?…][\s"'»”’)\]]*$|[^\d\s][.;:!?…]["'»”’)\]]*[[(]?[\d⁰¹²³⁴-⁹]{1,3}[\])]?$/
/** «• », «- », «1. », «a) »: lo que lleva delante cada cosa de una lista. */
const MARCA_DE_LISTA = /^(?:[•·▪◦‣*●○■□\uf0a7\uf0b7]|[-–—]\s|\(?(?:\d{1,3}|\p{L}|[ivx]{2,4})[.)]\s)/iu
/** Con estas no acaba una frase, ni casi nunca un verso. */
const NO_CIERRAN = new Set([...ARTICULOS_Y_PREPOSICIONES, ...'y e o u ni que si su sus mi mis tu tus se me te le les muy tan cada cuyo cuya cuyos cuyas'.split(' ')])

/** «…de», «…pre-»: un renglón así lo ha cortado el ancho de la página. */
const loCortaElAncho = (renglon: string): boolean =>
  NO_CIERRAN.has(/\p{L}+$/u.exec(renglon)?.[0].toLocaleLowerCase('es') ?? '') || ACABA_EN_GUION.test(renglon)
const ACABA_EN_GUION = /[\p{L}\d][-\u2010\u2011]$/u

/** ¿Sigue la misma frase en el renglón siguiente? */
function sigueLaFrase(renglon: string, siguiente: string): boolean {
  if (VA_PEGADO.test(siguiente)) return true
  if (CIERRA_FRASE.test(renglon) || MARCA_DE_LISTA.test(siguiente)) return false
  if (!/\p{L}/u.test(renglon) || !/\p{L}/u.test(siguiente)) return false // el número de una página
  return EMPIEZA_EN_MINUSCULA.test(siguiente) || loCortaElAncho(renglon) || /[,(«“¿¡[]$|\s[-–—]$/.test(renglon)
}
const EMPIEZA_EN_MINUSCULA = /^[^\p{L}\p{N}]*\p{Ll}/u

/** Con estos no empieza nada: van pegados a lo de antes. */
const VA_PEGADO = /^(?:[)\],;:!?]|\.(?!\.))/
/** Un salto donde no iría un espacio: delante de esos y detrás de «lago-» (menos en «pre- y…» o si cierra un inciso), «1545–», «y/» o «(». */
const sinEspacio = ({ antes, despues, hueco }: Renglon): boolean =>
  VA_PEGADO.test(despues) ||
  (ACABA_EN_GUION.test(antes) && !/^\p{L}/u.test(despues) && !hueco.trasUnInciso) ||
  /(?:\d–\n\d|[/([«“¿¡]\n|\n[»”])/.test(`${antes}\n${despues}`)

/** «LA RANA Y EL LAGO 45», «La rana y el lago 45» o «44 La rana y el lago»: un título, o lo que se repite arriba en cada página. */
const esCabecera = ({ antes, despues }: Renglon): boolean =>
  [antes, despues].some((renglon) => (/\p{Lu}{2}/u.test(renglon) && !/\p{Ll}/u.test(renglon)) || /^[^\p{L}]*\p{Lu}.*\s\d{1,4}$/u.test(renglon)) || /^\d{1,4}\s\p{Lu}/u.test(despues)

/**
 * Un salto a mitad de frase se cambia por un espacio si se ve que esa frase viene de una página partida en renglones: hay en ella una palabra
 * partida, un renglón que acaba en «de», «la», «que»…, o son largos y no cabía en ellos la palabra siguiente. Si no se ve, o si todos los renglones de la
 * frase son cortos, puede ser un verso o una lista: se deja y se dice. Tampoco se quita el de un renglón corto entre otros largos ni el de una cabecera.
 * La primera vuelta mira los renglones como venían; las demás, como van quedando, hasta que no hay más que unir: así, al limpiar lo que ya está limpio,
 * no sale nada nuevo.
 */
function decidirSaltos(trozos: readonly Trozo[], huecos: readonly Hueco[], comoVenian: readonly Renglon[]): void {
  const median = new Map(comoVenian.map((r) => [r.hueco, r.antes.length]))
  let hayRenglones = comoVenian.some((r) => r.hueco.clase === 'corte' || r.hueco.duda)
  const eranCortos = new Set<Hueco>()
  for (let primera = true; ; primera = false) {
    const renglones = losRenglones(lasPiezas(trozos, huecos))
    const ancho = anchoDe(primera ? comoVenian : renglones)
    const largoDe = (r: Renglon) => (primera ? median.get(r.hueco)! : r.antes.length)
    /** ¿Cabía la palabra siguiente? Del primero no se sabe: puede venir a medias. */
    const cabia = (r: Renglon, parte: number) => r !== renglones[0] && largoDe(r) + 1 + r.despues.split(' ', 1)[0]!.length <= ancho * parte
    const esCorto = (r: Renglon) => cabia(r, 0.75) || largoDe(r) > RENGLON_MAS_LARGO
    if (primera) for (const r of renglones) if (esCorto(r)) eranCortos.add(r.hueco)

    let seUnen = false
    for (const frase of porFrases(renglones)) {
      const sueltos = frase.filter((r) => !r.hueco.duda)
      const cuantos = (cumple: (r: Renglon) => boolean) => sueltos.filter(cumple).length
      const vieneDeUnaPagina =
        (primera && frase.some((r) => r.partida)) ||
        cuantos((r) => loCortaElAncho(r.antes)) >= sueltos.length / 5 ||
        (ancho >= ANCHO_DE_PROSA && cuantos((r) => r.antes.endsWith(',')) <= Math.max(1, sueltos.length / 3) && cuantos((r) => cabia(r, 0.85)) <= sueltos.length / 5)
      if (!vieneDeUnaPagina || sueltos.length === 0) continue
      hayRenglones = true
      if (frase.every((r) => Math.max(r.antes.length, r.despues.length) < ANCHO_DE_PROSA)) continue // unos versos o una columna estrecha
      for (const r of sueltos) {
        if (esCorto(r) || sinEspacio(r)) continue
        Object.assign(r.hueco, { despues: ' ', clase: 'salto' })
        seUnen = true
      }
    }
    if (seUnen || primera) continue
    for (const r of renglones) {
      const { hueco, antes, despues } = r
      const aMitad = sigueLaFrase(antes, despues)
      const esDeUnaLista = /^[•·▪◦‣*●○■□\uf0a7\uf0b7]/.test(despues) || (MARCA_DE_LISTA.test(despues) && (MARCA_DE_LISTA.test(antes) || /[.,;:!?…]$/.test(antes)))
      const puedeSobrar = hueco.saltos === 1 && !eranCortos.has(hueco) && !esDeUnaLista && (hayRenglones || !CIERRA_FRASE.test(antes))
      if (!hueco.duda && (aMitad || puedeSobrar)) hueco.duda = dudaDeSalto(hueco, sinEspacio(r) ? '' : ' ', esCabecera(r) ? 'cabecera' : aMitad ? 'verso' : 'párrafo')
    }
    return
  }
}

/** Los saltos a mitad de cada frase, juntos: de un renglón que cierra frase, o de una cabecera, al siguiente. */
function porFrases(renglones: readonly Renglon[]): Renglon[][] {
  const frases: Renglon[][] = [[]]
  for (const r of renglones) {
    if (r.hueco.saltos === 1 && sigueLaFrase(r.antes, r.despues) && !esCabecera(r)) frases.at(-1)!.push(r)
    else frases.push([])
  }
  return frases
}

/** Lo que mide un renglón entero. El primero y el último de cada párrafo pueden venir a medias: solo se miran si no hay otros. */
function anchoDe(renglones: readonly Renglon[]): number {
  const enteros = renglones.slice(1).filter((r) => r.hueco.saltos === 1)
  const largos = enteros.map((r) => r.antes.length).sort((a, b) => a - b)
  return largos[Math.floor((largos.length * 2) / 3)] ?? renglones.reduce((mayor, r) => Math.max(mayor, r.antes.length, r.despues.length), 0)
}

/** Un salto, con el renglón que acaba en él y el siguiente. */
interface Renglon {
  antes: string
  despues: string
  hueco: Hueco
  /** En uno de los dos hay una palabra que venía partida. */
  partida: boolean
}

/** Los renglones tal como van quedando, menos el último. */
function losRenglones(piezas: readonly Pieza[]): Renglon[] {
  const renglon = () => ({ texto: '', partida: false })
  const todos = [renglon()]
  const huecos: Hueco[] = []
  for (const { texto, detras, partida } of piezas) {
    const actual = todos.at(-1)!
    // Uno que no se ve puede ser la marca de una lista. En otro sitio no se cuenta: que no tape el punto con que acaba una frase.
    actual.texto += texto !== DE_UN_PDF ? texto : actual.texto === '' ? '-' : ''
    if (partida) actual.partida = true
    if (detras.saltos > 0 && detras.despues.startsWith('\n')) {
      huecos.push(detras)
      todos.push(renglon())
    } else actual.texto += detras.despues
  }
  return huecos.map((hueco, i) => {
    const [este, siguiente] = [todos[i]!, todos[i + 1]!]
    return { antes: este.texto, despues: siguiente.texto, hueco, partida: este.partida || siguiente.partida }
  })
}

const PUEDE_SER = {
  verso: 'parece a mitad de frase, pero puede ser de un verso o de una lista',
  cabecera: 'puede ser de un título o de lo que se repite arriba en cada página',
  párrafo: 'puede separar dos párrafos o ser solo el final de un renglón',
}

function dudaDeSalto({ inicio, antes }: Hueco, por: string, de: keyof typeof PUEDE_SER): DudaSinSitio {
  return { clase: 'salto', puedeSer: PUEDE_SER[de], opciones: [{ cambio: { clase: 'salto', inicio, antes, despues: por } }] }
}
