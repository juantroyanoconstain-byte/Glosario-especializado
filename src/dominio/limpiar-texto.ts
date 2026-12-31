/**
 * Limpia una cita pegada de un PDF o de una página: los saltos a mitad de frase, los espacios repetidos o raros, lo que no se ve y las letras
 * pegadas en un solo carácter («ﬁ»). No limpia nada por su cuenta: propone el texto limpio y la lista de lo que cambia, para enseñarlo antes de
 * aceptar y poder deshacerlo entero.
 *
 * NUNCA cambia una palabra, una tilde, un número ni un signo. Se parte el texto con la función de siempre (`partir`) y solo se toca lo que hay
 * entre trozo y trozo, que son espacios, saltos y caracteres que no se ven. La única excepción es el guion de una palabra partida al final del
 * renglón, y solo cuando es seguro que es de eso. Lo dudoso no se toca y se dice: un guion que puede ser de la palabra («físico-químico»), un salto
 * que puede ser de otro párrafo y un número que puede ser el de una nota.
 */
import { claveDeTermino } from './biblia/claves'
import { ARTICULOS_Y_PREPOSICIONES } from './biblia/formas'
import { enumerar } from './enumerar'
import { partir, type Trozo } from './palabras'

export type ClaseDeCambio = 'salto' | 'corte' | 'invisible' | 'espacio' | 'letras'

export interface CambioDeTexto {
  clase: ClaseDeCambio
  /** Dónde estaba, en el texto pegado. */
  inicio: number
  antes: string
  despues: string
  /** Solo en un corte: la palabra, ya entera. */
  palabra?: string
}

/** Algo que puede sobrar, pero no es seguro: no se ha tocado. */
export interface DudaDeTexto {
  clase: 'guion' | 'salto' | 'nota'
  /** Dónde está, en el texto limpio. */
  inicio: number
  fin: number
  frase: string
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
  const sobra = loQueSobra(texto)
  const trozos = partir(texto)
  const dentro = trozos.map((trozo) => dentroDelTrozo(trozo, sobra))
  const huecos = losHuecos(texto, trozos, sobra)
  const comoQuedan = trozos.map((trozo, i) => ({ ...trozo, texto: aplicar(trozo.texto, dentro[i]!, trozo.inicio) }))
  decidirGuiones(texto, comoQuedan, huecos)
  decidirSaltos(comoQuedan, huecos)

  const cambios = [...dentro.flat(), ...huecos.flatMap(cambioDelHueco)].sort(porSitio)
  // Lo que sobra al principio y al final ya lo quita la app al guardar: si es lo único, no se propone nada.
  const enElBorde = ({ clase, inicio, antes }: CambioDeTexto) => clase === 'espacio' && (inicio === 0 || inicio + antes.length === texto.length)
  if (cambios.every(enElBorde)) cambios.length = 0
  return componer(texto, cambios, huecos.flatMap((h) => h.duda ?? []))
}

/** La misma limpieza, con una duda resuelta como ha elegido el dueño. */
export function resolverDuda(limpieza: Limpieza, duda: DudaDeTexto, { cambio }: OpcionDeDuda): Limpieza {
  const fuera = limpieza.cambios.filter((c) => c.inicio < cambio.inicio || c.inicio >= cambio.inicio + cambio.antes.length)
  const quedan = limpieza.dudas.filter((d) => d !== duda && d.clase !== 'nota')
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

/** Lo que cambia, contado: «Une una palabra partida («corazón») y quita 2 saltos a mitad de frase. Ninguna palabra cambia.» */
export function resumenDeLimpieza(cambios: readonly CambioDeTexto[]): string {
  const cuantos = (clase: ClaseDeCambio, uno: string, varios: string): string[] => {
    const n = cambios.filter((c) => c.clase === clase).length
    return n === 0 ? [] : [n === 1 ? uno : varios.replace('#', String(n))]
  }
  const palabras = enumerar(cambios.flatMap((c) => c.palabra ?? []))
  const hace = [
    ...cuantos('corte', `une una palabra partida (${palabras})`, `une # palabras partidas (${palabras})`),
    ...cuantos('salto', 'quita un salto a mitad de frase', 'quita # saltos a mitad de frase'),
    ...cuantos('invisible', 'quita algo que no se ve en un sitio', 'quita algo que no se ve en # sitios'),
    ...cuantos('espacio', 'deja un solo espacio donde había varios o uno raro', 'deja un solo espacio en # sitios donde había varios o uno raro'),
    ...cuantos('letras', 'separa dos letras que venían pegadas en una', 'separa letras que venían pegadas en una en # sitios'),
  ]
  if (hace.length === 0) return ''
  const frase = hace.length === 1 ? hace[0]! : `${hace.slice(0, -1).join('; ')}; y ${hace.at(-1)}`
  return `${frase.charAt(0).toLocaleUpperCase('es')}${frase.slice(1)}. Ninguna palabra cambia.`
}

const porSitio = (a: { inicio: number }, b: { inicio: number }): number => a.inicio - b.inicio

/** Hace los cambios en un texto, o en el trozo de él que empieza en `desde`. */
function aplicar(texto: string, cambios: readonly CambioDeTexto[], desde = 0): string {
  let limpio = ''
  let hasta = 0
  for (const { inicio, antes, despues } of cambios) {
    limpio += texto.slice(hasta, inicio - desde) + despues
    hasta = inicio - desde + antes.length
  }
  return limpio + texto.slice(hasta)
}

/** Una duda antes de saber dónde queda en el texto limpio. La primera de sus opciones abarca todo su sitio. */
type DudaSinSitio = Omit<DudaDeTexto, 'inicio' | 'fin'>

function componer(texto: string, cambios: readonly CambioDeTexto[], dudas: readonly DudaSinSitio[]): Limpieza {
  const limpio = aplicar(texto, cambios)
  const enElLimpio = (sitio: number) => cambios.reduce((s, c) => (c.inicio + c.antes.length <= sitio ? s + c.despues.length - c.antes.length : s), sitio)
  const conSitio = dudas.flatMap((duda) => {
    const { cambio } = duda.opciones[0]!
    return [{ ...duda, inicio: enElLimpio(cambio.inicio), fin: enElLimpio(cambio.inicio + cambio.antes.length) }]
  })
  return { limpio, cambios, dudas: [...conSitio, ...numerosDeNota(limpio)].sort(porSitio) }
}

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
  const losNecesita = LOS_NECESITA.test(texto)
  return (caracter) => claseDe(caracter) === 'invisible' && !(losNecesita && UNEN_O_GIRAN.test(caracter))
}

/** Dos o tres letras en un solo carácter. Las que son una letra de verdad («œ», «æ») no están. */
const LETRAS_PEGADAS = /^[\ufb00-\ufb06]$/

function dentroDelTrozo({ texto, inicio }: Trozo, sobra: (caracter: string) => boolean): CambioDeTexto[] {
  const cambios: CambioDeTexto[] = []
  let sitio = inicio
  for (const caracter of texto) {
    if (LETRAS_PEGADAS.test(caracter)) cambios.push({ clase: 'letras', inicio: sitio, antes: caracter, despues: caracter.normalize('NFKC') })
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
  palabra?: string
  duda?: DudaSinSitio
}

const SALTO = /\r\n|[\n\v\f\r\u0085\u2028\u2029]/g

/** El hueco `i` es el de delante del trozo `i`. */
function losHuecos(texto: string, trozos: readonly Trozo[], sobra: (caracter: string) => boolean): Hueco[] {
  return Array.from({ length: trozos.length + 1 }, (_, i) => {
    const inicio = trozos[i - 1]?.fin ?? 0
    const antes = texto.slice(inicio, trozos[i]?.inicio ?? texto.length)
    if ([...antes].some((c) => claseDe(c) === 'invisible' && !sobra(c))) return { inicio, antes, despues: antes, saltos: 0 } // como si fuera parte del texto
    const saltos = Math.min(2, antes.replaceAll('\u2029', '\n\n').match(SALTO)?.length ?? 0) // U+2029 separa párrafos
    const enMedio = i > 0 && i < trozos.length && [...antes].some((c) => claseDe(c) === 'blanco')
    return { inicio, antes, despues: enMedio ? '\n'.repeat(saltos) || ' ' : '', saltos }
  })
}

function cambioDelHueco({ inicio, antes, despues, clase, palabra }: Hueco): CambioDeTexto[] {
  if (clase === 'corte') return [{ clase, inicio, antes, despues, palabra }]
  if (antes.replace(/\r\n?/g, '\n') === despues) return []
  const hayInvisible = [...antes].some((c) => claseDe(c) === 'invisible')
  return [{ clase: clase ?? (hayInvisible ? 'invisible' : 'espacio'), inicio, antes, despues }]
}

/** Una palabra, un número o un signo tal como va quedando, con el hueco que lleva detrás. */
interface Pieza extends Trozo {
  detras: Hueco
}

function lasPiezas(trozos: readonly Trozo[], huecos: readonly Hueco[]): Pieza[] {
  const piezas: Pieza[] = []
  trozos.forEach((trozo, i) => {
    const [delante, detras] = [huecos[i]!, huecos[i + 1]!]
    if (detras.inicio < trozo.fin) return // el guion de un corte: ya va en su cambio
    const ultima = piezas.at(-1)
    if (ultima && delante.clase === 'corte') Object.assign(ultima, { texto: ultima.texto + delante.despues + trozo.texto, fin: trozo.fin, detras })
    else piezas.push({ ...trozo, detras })
  })
  return piezas
}

// ---------------------------------------------------------------------------
// El guion del final de un renglón
// ---------------------------------------------------------------------------

/** El último lo ponen algunos programas donde el PDF partía una palabra. El guion «que no se parte» (U+2011) nunca es de un corte. */
const GUION = /^[-\u2010\ufffe]$/
const DE_UN_PDF = '\ufffe'
/** El guion opcional y el carácter que usan otros programas para lo mismo. */
const GUION_QUE_NO_SE_VE = /[\u00ad\u0002]/

interface Corte {
  a: Pieza
  /** Falta si es un guion opcional. */
  guion?: Pieza
  b: Pieza
  hueco: Hueco
}

/** Dos palabras, o dos números, con un guion en medio y un salto o un espacio detrás de él. */
function losCortes(piezas: readonly Pieza[]): Corte[] {
  return piezas.flatMap((a, i): Corte[] => {
    const [siguiente, otra] = [piezas[i + 1], piezas[i + 2]]
    if (a.clase === 'signo' || !siguiente) return []
    if (siguiente.clase === 'palabra' && a.clase === 'palabra' && a.detras.despues !== '' && GUION_QUE_NO_SE_VE.test(a.detras.antes)) {
      return [{ a, b: siguiente, hueco: a.detras }]
    }
    if (!otra || otra.clase !== a.clase || a.detras.despues !== '' || !GUION.test(siguiente.texto)) return []
    if (siguiente.detras.despues === '' && siguiente.texto !== DE_UN_PDF) return [] // «físico-químico», en el mismo renglón
    return SUELTAS.has(claveDeTermino(otra.texto)) ? [] : [{ a, guion: siguiente, b: otra, hueco: siguiente.detras }]
  })
}

/** Detrás de un guion que se queda abierto: «pre- y posconciliar». */
const SUELTAS = new Set(['y', 'e', 'o', 'u', 'ni'])

/**
 * Un guion y un salto (o un espacio, en lo que se copia con los saltos ya perdidos): ¿parte una palabra o es suyo? Se une solo si es seguro: si es
 * un guion opcional, si la palabra entera está en el mismo texto o si una de las dos mitades no puede ser una palabra. Si en el texto está la
 * palabra con su guion, solo sobra el salto. Y si no se sabe, se deja y se dice. Se repite, porque unir una puede aclarar otra: «ora-ción» se une
 * por la tilde y, si más abajo está «o-ración», ya se sabe qué palabra es.
 */
function decidirGuiones(texto: string, trozos: readonly Trozo[], huecos: readonly Hueco[]): void {
  for (let seguir = true; seguir; ) {
    seguir = false
    const piezas = lasPiezas(trozos, huecos)
    const cortes = losCortes(piezas)
    const mitades = new Set(cortes.flatMap(({ a, b }) => [a, b]))
    const conocidas = new Set<string>()
    if (cortes.length > 0) {
      piezas.forEach((pieza, i) => {
        const [guion, otra] = [piezas[i + 1], piezas[i + 2]]
        if (pieza.clase !== 'palabra' || mitades.has(pieza)) return
        conocidas.add(claveDeTermino(pieza.texto))
        const llevaGuion = guion && otra?.clase === 'palabra' && GUION.test(guion.texto) && pieza.detras.despues + guion.detras.despues === ''
        if (llevaGuion && !mitades.has(otra)) conocidas.add(`${claveDeTermino(pieza.texto)}-${claveDeTermino(otra.texto)}`)
      })
    }
    for (const corte of cortes) {
      const { a, guion, b, hueco } = corte
      const inicio = guion?.inicio ?? hueco.inicio
      const juntar = (con: string): CambioDeTexto => {
        return { clase: 'corte', inicio, antes: texto.slice(inicio, b.inicio), despues: con, palabra: a.texto + con + b.texto }
      }
      const [sinGuion, conGuion] = [juntar(''), juntar(guion?.texto === '\u2010' ? '\u2010' : '-')]
      const cual = queEs(corte, conocidas, texto)
      if (cual === 'partida' || cual === 'con guion') {
        Object.assign(hueco, cual === 'partida' ? sinGuion : conGuion, { duda: undefined })
        seguir = true
      } else if (cual === 'no se sabe') {
        const frase = `No se sabe si «${conGuion.palabra}» lleva guion o es una palabra partida al final de un renglón. No se ha tocado.`
        const opciones = [sinGuion, conGuion].map((cambio) => ({ boton: `Es «${cambio.palabra}»`, cambio }))
        hueco.duda = { clase: 'guion', frase, opciones }
      } else if (hueco.saltos > 0) hueco.duda = dudaDeSalto(hueco, '', a.texto, b.texto, false)
    }
  }
}

function queEs({ a, guion, b, hueco }: Corte, conocidas: ReadonlySet<string>, texto: string): 'partida' | 'con guion' | 'no se sabe' | 'dos nombres' {
  if (!guion) return 'partida'
  const minusculas = /^\p{Ll}/u.test(b.texto)
  if (!minusculas && !/^\p{Lu}{2,} \p{Lu}{2,}$/u.test(`${a.texto} ${b.texto}`)) return 'dos nombres' // «Ana-María», «1545-1563»: el guion es suyo
  const [claveA, claveB] = [claveDeTermino(a.texto), claveDeTermino(b.texto)]
  const [entera, conGuion] = [conocidas.has(claveA + claveB), conocidas.has(`${claveA}-${claveB}`)]
  if (hueco.saltos === 2 || (entera && conGuion)) return 'no se sabe'
  if (conGuion) return guion.texto === DE_UN_PDF ? 'no se sabe' : 'con guion'
  const porLaTilde = noEsPalabra(claveA) || noEsPalabra(claveB)
  const porElFinal = minusculas && ACABA_PALABRA.test(claveB)
  const porLaEme = /\p{Ll}m$/u.test(a.texto) && /^[bp]/.test(claveB) && !ACABAN_EN_EME.has(claveA)
  return entera || ((porLaTilde || porElFinal || porLaEme) && estaEnEspañol(texto)) ? 'partida' : 'no se sabe'
}

/** Las reglas de las tildes son las del español: no valen si hay letras de otra lengua en más de una de cada veinte palabras. */
function estaEnEspañol(texto: string): boolean {
  const palabras = partir(texto).filter((t) => t.clase === 'palabra')
  const deOtra = palabras.filter((t) => /[^\P{Script=Latin}a-zñáéíóúüªº\ufb00-\ufb06]/iu.test(t.texto.normalize('NFC')))
  return deOtra.length <= palabras.length / 20
}

/** Llevan una tilde que las reglas no piden, o que antes se ponía: son palabras enteras, no media palabra. */
const CON_TILDE_PROPIA = new Set(`
  él tú mí sí té tés dé dés sé más qué quién quiénes cuál cuáles cuán cómo cuándo cuánto cuánta cuántos cuántas dónde adónde sólo
  éste ésta esté éstos éstas ése ésa ésos ésas ésto éso aquél aquélla aquéllos aquéllas á é ó ú dá vá fé pié piés trás fué fuí dió vió ví dí
  rió lió crió guió guié crié guión ión sión prión sér pré pró pós né nés recém clés
`.trim().split(/\s+/))

/** Dos vocales en dos sílabas («león», «día», «búho»): ahí la tilde sigue otras reglas. */
const HIATO = /[aeoáéó]h?[aeoáéó]|[aeoáéó]h?[íú]|[íú]h?[aeoáéó]/
/** Las tildes que no puede llevar una palabra: en una sola sílaba, en la penúltima si acaba en vocal, o en la última si no acaba en vocal, -n ni -s. */
const TILDE_IMPOSIBLE = /^[^aeiouáéíóúü]*[iuü]?[áéíóú][iu]?[^aeiouáéíóúü]*$|[áéíóú][iu]?[^aeiouáéíóúü]+[aeiouü]+$|[áéíóú][^aeiouáéíóúüns]+$/
/** «Acercóse», «déme»: así se escribían los verbos con el pronombre detrás. */
const VERBO_CON_PRONOMBRE = /[áéó](?:me|te|se|nos|l[aeo]s?)$/

/** ¿Es seguro, por su tilde, que esto no es una palabra sino un trozo de otra? */
function noEsPalabra(mitad: string): boolean {
  return TILDE_IMPOSIBLE.test(mitad) && !CON_TILDE_PROPIA.has(mitad) && !HIATO.test(mitad) && !VERBO_CON_PRONOMBRE.test(mitad)
}

/** Lo que solo puede ser el final de una palabra: ninguna es así ni, menos las que se dicen, empieza así. */
const ACABA_PALABRA = new RegExp(
  '^(?:[csxgnt]iones|[^aeiou]+idad(?:es)?|dades|mientos|[dt]or(?:es)?|[cgn]i[oa]s?|b?lic[oa]s?|[ts]iv[oa]s?|bles?|blos?|br[eoa]s?|dres?|tr[oa]|tros|gr[oa]s?|[gp]los?)$' +
    '|^rr|^ñ(?!andú|ame|oñ|oqui|us?$)',
)
const ACABAN_EN_EME = new Set('islam imam harem ítem item álbum album quórum quorum film módem tándem tótem réquiem requiem currículum referéndum ultimátum memorándum'.split(' '))

// ---------------------------------------------------------------------------
// Los saltos
// ---------------------------------------------------------------------------

/** Con renglones así de largos no son versos. */
const ANCHO_DE_PROSA = 50
/** Un renglón de una página no es más largo: si lo es, el salto que lo acaba lo puso alguien. */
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
  if (CIERRA_FRASE.test(renglon) || MARCA_DE_LISTA.test(siguiente)) return false
  if (!/\p{L}/u.test(renglon) || !/\p{L}/u.test(siguiente)) return false // el número de una página
  return EMPIEZA_EN_MINUSCULA.test(siguiente) || loCortaElAncho(renglon) || /[,(«“¿¡[]$|\s[-–—]$/.test(renglon)
}
const EMPIEZA_EN_MINUSCULA = /^[^\p{L}\p{N}]*\p{Ll}/u

/**
 * Un salto a mitad de frase se cambia por un espacio si el texto viene de una página partida en renglones. No si puede ser un verso o una lista: el
 * renglón es corto y la palabra siguiente cabía en él, o todos son cortos y ninguno acaba en «de», «la», «que»… Los demás se dejan. Se repite hasta
 * que no hay más que unir: así, al limpiar lo que ya está limpio, no sale nada nuevo.
 */
function decidirSaltos(trozos: readonly Trozo[], huecos: readonly Hueco[]): void {
  const seCorto = huecos.some((h) => h.saltos > 0 && h.clase === 'corte')
  let hayRenglones = seCorto || huecos.some((h) => h.saltos > 0 && h.duda)
  const eranCortos = new Set<Hueco>()
  for (let vuelta = 1; ; vuelta++) {
    const renglones = losRenglones(lasPiezas(trozos, huecos))
    const sueltos = renglones.filter(({ hueco }) => hueco?.saltos === 1 && !hueco.duda)
    const cuantos = (cumple: (renglon: string) => boolean) => sueltos.filter((r) => cumple(r.texto)).length
    const largos = sueltos.filter((r) => r !== renglones[0]).map((r) => r.texto.length) // el primero puede venir empezado
    const ancho = largos.sort((a, b) => a - b)[Math.floor((largos.length * 2) / 3)] ?? 0
    const esProsa =
      sueltos.length === 1 ||
      (vuelta === 1 && seCorto) ||
      cuantos(loCortaElAncho) >= sueltos.length / 5 ||
      (ancho >= ANCHO_DE_PROSA && cuantos((r) => /[,;:]$/.test(r)) < sueltos.length / 2)

    const unidos: Hueco[] = []
    const quedan: { hueco: Hueco; antes: string; despues: string }[] = []
    renglones.forEach(({ texto: antes, hueco }, i) => {
      const despues = renglones[i + 1]?.texto
      if (!hueco || despues === undefined) return
      const esCorto = (i > 0 && antes.length + 1 + despues.split(' ', 1)[0]!.length <= ancho * 0.75) || antes.length > RENGLON_MAS_LARGO
      if (vuelta === 1 && esCorto) eranCortos.add(hueco)
      if (hueco.duda) return
      if (hueco.saltos === 1 && esProsa && !esCorto && sigueLaFrase(antes, despues)) unidos.push(hueco)
      else quedan.push({ hueco, antes, despues })
    })
    for (const hueco of unidos) Object.assign(hueco, { despues: ' ', clase: 'salto' })
    if (unidos.length > 0) {
      hayRenglones = true
      continue
    }
    for (const { hueco, antes, despues } of quedan) {
      const aMitad = sigueLaFrase(antes, despues)
      const esDeUnaLista = /^[•·▪◦‣*●○■□\uf0a7\uf0b7]/.test(despues) || (MARCA_DE_LISTA.test(despues) && (MARCA_DE_LISTA.test(antes) || /[.,;:!?…]$/.test(antes)))
      const puedeSobrar = hueco.saltos === 1 && !eranCortos.has(hueco) && !esDeUnaLista && (hayRenglones || !CIERRA_FRASE.test(antes))
      if (aMitad || puedeSobrar) hueco.duda = dudaDeSalto(hueco, ACABA_EN_GUION.test(antes) ? '' : ' ', antes, despues, aMitad)
    }
    return
  }
}

/** Los renglones tal como van quedando, cada uno con el hueco que lo separa del siguiente. */
function losRenglones(piezas: readonly Pieza[]): { texto: string; hueco?: Hueco }[] {
  const renglones: { texto: string; hueco?: Hueco }[] = [{ texto: '' }]
  for (const { texto, detras } of piezas) {
    const renglon = renglones.at(-1)!
    renglon.texto += texto
    if (detras.saltos === 0 || !detras.despues.startsWith('\n')) renglon.texto += detras.despues
    else {
      renglon.hueco = detras
      renglones.push({ texto: '' })
    }
  }
  return renglones
}

function dudaDeSalto({ inicio, antes }: Hueco, por: string, renglon: string, siguiente: string, aMitad: boolean): DudaSinSitio {
  const palabras = (de: string) => de.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [de]
  const puedeSer = aMitad ? 'parece a mitad de frase, pero puede ser de un verso o de una lista' : 'puede separar dos párrafos o ser solo el final de un renglón'
  return {
    clase: 'salto',
    frase: `El salto entre «${palabras(renglon).at(-1)}» y «${palabras(siguiente)[0]}» ${puedeSer}. No se ha tocado.`,
    opciones: [{ boton: 'Quitar el salto', cambio: { clase: 'salto', inicio, antes, despues: por } }],
  }
}

// ---------------------------------------------------------------------------
// Los números de nota
// ---------------------------------------------------------------------------

/** Detrás de estas y un punto, un número pegado es el suyo: «cap.3». También tras una sola letra y tras las de dos, como las de los libros. */
const ABREVIATURA = /^(?:\p{L}|\p{Lu}\p{Ll}|pp|págs?|pags?|n[nr]o?|núms?|nums?|caps?|cc|vols?|tt|tom|arts?|aa|qq|cfr?|vv|vers|ib[ií]d|op|cit|eds?|ff|fol|ss|secc?|párr|lib)$/u
const UNIDAD = /^[kcdhm]?m$/
const CIERRAN = '.,;:!?…»”"’\')]'

/** Los números que pueden ser de una nota: pegados a una palabra o a su signo («lago12», «lago.»12»), entre corchetes o volados. Solo se señalan. */
function numerosDeNota(limpio: string): DudaDeTexto[] {
  const trozos = partir(limpio)
  const pegado = (i: number): Trozo | undefined => (trozos[i]?.fin === trozos[i + 1]?.inicio ? trozos[i] : undefined) // el `i`, si va pegado al siguiente
  return trozos.flatMap((numero, i): DudaDeTexto[] => {
    if (numero.clase !== 'numero' || numero.texto.length > 3) return []
    const alrededor = `${pegado(i - 1)?.texto ?? ''} ${pegado(i) && trozos[i + 1]!.texto}`
    const [desde, hasta] = alrededor === '[ ]' || alrededor === '( )' ? [i - 1, i + 1] : [i, i]
    let j = desde
    while (pegado(j - 1) && CIERRAN.includes(trozos[j - 1]!.texto)) j--
    const delante = pegado(j - 1)?.clase === 'palabra' ? trozos[j - 1]!.texto : ''
    const detras = pegado(hasta) ? trozos[hasta + 1] : undefined

    const volado = /[⁰¹²³⁴-⁹]/.test(numero.texto)
    const esPotencia = /^[²³]$/.test(numero.texto) && ((j === i && UNIDAD.test(delante)) || pegado(i - 1)?.clase === 'numero')
    const sigueElNumero = detras !== undefined && (detras.clase !== 'signo' || (/^[.,:/–-]$/.test(detras.texto) && pegado(hasta + 1)?.clase !== undefined && trozos[hasta + 2]!.clase === 'numero'))
    const trasPalabra = delante !== '' && !sigueElNumero && (j < desde ? !(trozos[j]!.texto === '.' && ABREVIATURA.test(delante)) : /[\p{L}\p{M}]\p{Ll}$/u.test(delante) && !UNIDAD.test(delante))
    const antesDePalabra = delante === '' && desde === i && !/^\p{L}/u.test(pegado(i - 1)?.texto ?? '') && detras?.clase === 'palabra' && /^(?:\p{Lu}\p{Ll}|\p{Ll}{4})/u.test(detras.texto)
    if (!(alrededor === '[ ]' || (volado ? !esPotencia : trasPalabra || antesDePalabra))) return []

    const [inicio, fin] = [trozos[desde]!.inicio, trozos[hasta]!.fin]
    const vecina = delante || (antesDePalabra ? detras.texto : '')
    const frase = `«${limpio.slice(inicio, fin)}»${vecina && `, junto a «${vecina}»,`} puede ser el número de una nota. No se ha quitado.`
    return [{ clase: 'nota', inicio, fin, frase, opciones: [] }]
  })
}
