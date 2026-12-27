/**
 * «La otra forma» de una palabra: el plural de una en singular y el singular de una en plural. Se propone al añadir
 * palabras desde un versículo («testigos» → «testigo»).
 *
 * La regla solo mira cómo termina la palabra: no sabe gramática, no distingue un nombre de un verbo («dijo» → «dijos»)
 * y también se equivoca con algunos nombres («caos» → «cao»). Por eso solo propone: la pantalla pide repasar las formas
 * y siempre deja añadir otra a mano. Ante la duda, calla: la forma que falta se escribe en un momento; la que no existe
 * estorba en el glosario. En tests/unit/biblia-formas.test.ts están la tabla de 40 palabras del plan y ejemplos de cada
 * clase de silencio y de fallo que se conoce; no todas las palabras en que falla.
 */

export interface OtraForma {
  texto: string
  /** Si no es segura, se enseña sin marcar: con la misma terminación, «altar» tiene plural y «hablar» no. */
  segura: boolean
}

// ---------------------------------------------------------------------------
// Palabras que la regla no toca (se comparan en minúsculas y con sus tildes)
// ---------------------------------------------------------------------------

const lista = (palabras: string): ReadonlySet<string> => new Set(palabras.trim().split(/\s+/))

/** Con las tildes: «el» es un artículo y «él» no. */
export const ARTICULOS_Y_PREPOSICIONES = lista(`
  el la los las lo un una unos unas al del
  a ante bajo con contra de desde durante en entre hacia hasta mediante para por según sin sobre tras
`)

/**
 * Conjunciones, pronombres (con los posesivos, los demostrativos y los de cantidad) y adverbios corrientes: casi nunca
 * son lo que se quiere anotar. Lista cerrada, una línea por clase. No están, a propósito, «bien», «mal», «mañana» ni
 * «solo» sin tilde, que pueden ser justo la palabra que se busca, ni ningún verbo.
 */
export const CORRIENTES = lista(`
  y e ni o u que si pero mas sino aunque porque pues como cuando donde mientras
  yo tú él ella ello ellos ellas nosotros nosotras vosotros vosotras usted ustedes
  me te se nos os le les mí ti sí conmigo contigo consigo
  mi mis tu tus su sus mío mía míos mías tuyo tuya tuyos tuyas suyo suya suyos suyas
  nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras
  este esta esto estos estas ese esa eso esos esas aquel aquella aquello aquellos aquellas
  éste ésta éstos éstas ése ésa ésos ésas aquél aquélla aquéllos aquéllas
  todo toda todos todas cada uno otro otra otros otras algo alguien algún alguno alguna algunos algunas nada nadie ningún ninguno ninguna
  mismo misma mismos mismas tal tales ambos ambas varios varias cualquier cualquiera demás
  mucho mucha muchos muchas poco poca pocos pocas tanto tanta tantos tantas bastante bastantes demasiado demasiada demasiados demasiadas
  quien quienes cual cuales cuanto cuanta cuantos cuantas cuyo cuya cuyos cuyas
  qué quién quiénes cuál cuáles cómo cuándo dónde cuánto cuánta cuántos cuántas
  no también tampoco muy más menos tan así apenas casi sólo además incluso quizá quizás acaso
  ya aún aun todavía ahora entonces luego después antes pronto hoy ayer siempre nunca jamás
  aquí ahí allí acá allá cerca lejos dentro fuera adentro afuera arriba abajo delante detrás adelante atrás encima debajo enfrente alrededor
`)

/**
 * Las más corrientes entre las que acaban en -s sin ser un plural («dios» daría «dio») o no tienen otra forma. No están
 * todas: es una ayuda, y la lista entera sería un diccionario.
 */
export const SIN_OTRA_FORMA = lista(`
  lunes martes miércoles jueves viernes gracias dios mesías mies atlas caries víveres
  dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince
  veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa
  hay soy voy doy estoy eres
`)

// ---------------------------------------------------------------------------
// La regla
// ---------------------------------------------------------------------------

/** La otra forma de una palabra, si la regla propone alguna. */
export function otraForma(palabra: string): OtraForma | null {
  const p = palabra.normalize('NFC')
  // Una mayúscula inicial (un nombre propio), un signo, una cifra o una letra de otro idioma; o menos de 3 letras.
  if (!/^[a-zñüáéíóú]{3,}$/.test(p)) return null
  if (ARTICULOS_Y_PREPOSICIONES.has(p) || CORRIENTES.has(p) || SIN_OTRA_FORMA.has(p)) return null
  // Puede ser un nombre o un verbo: «altar» o «hablar», «pan» o «van».
  if (/[aei]r$/.test(p) || (p.endsWith('n') && esMonosilaba(p))) return { texto: `${p}es`, segura: false }
  const texto = p.endsWith('s') ? singular(p) : plural(p)
  return texto === null ? null : { texto, segura: true }
}

/** De una palabra que no acaba en -s. */
function plural(p: string): string | null {
  if (/mente$|[ae]ndo$/.test(p)) return null // «claramente», «hablando»
  if (/[aeou]$/.test(p)) return `${p}s`
  if (p.endsWith('z')) return `${p.slice(0, -1)}ces`
  if (/[aeiouáéíóú][ly]$|or$|[dt]ad$|ud$/.test(p)) return `${p}es`
  if (/[óí]n$/.test(p)) return `${sinTilde(p)}es`
  return null // también si acaba en vocal con tilde, que suele ser un verbo: «salió», «vendrá»
}

/** De una palabra que acaba en -s. */
function singular(p: string): string | null {
  if (p.length < 4 || !/[aeo]s$/.test(p)) return null // «mes»; «crisis», «virus», «jamás»
  if (/[ae]mos$|^[^áéíóú]*imos$/.test(p)) return null // «andamos», «vemos», «vivimos»; pero «últimos» sí es un plural
  if (!p.endsWith('es')) return p.slice(0, -1)
  const raiz = p.slice(0, -2)
  if (/[síú]$/.test(raiz)) return null // «clases», «rubíes»
  if (/[aeiouáéíóú]c$/.test(raiz)) return `${raiz.slice(0, -1)}z`
  if (/[aeiou]n$/.test(raiz)) {
    if (/[áéíóú]/.test(raiz)) return sinTilde(raiz) // «jóvenes» → «joven»
    return esMonosilaba(raiz) ? raiz : conTildeAlFinal(raiz) // «panes» → «pan»; «corazones» → «corazón»
  }
  return /[aeiouáéíóú][lry]$|[aeu]d$/.test(raiz) ? raiz : p.slice(0, -1) // «verdades» → «verdad»; «noches» → «noche»
}

/** Una sola sílaba y sin tilde: un solo grupo de vocales («bien»), sin dos fuertes seguidas («le-on»). */
function esMonosilaba(s: string): boolean {
  const vocales = s.match(/[aeiouüáéíóú]+/g) ?? []
  return vocales.length === 1 && !/[aeo]{2}|[áéíóú]/.test(vocales.join(''))
}

const TILDE = '\u0301'

/** Quita la tilde y deja la ñ y la ü: «corazón» → «corazon». */
const sinTilde = (s: string): string => s.normalize('NFD').replaceAll(TILDE, '').normalize('NFC')

/** Pone la tilde en la vocal de delante de la n final: «corazon» → «corazón». */
const conTildeAlFinal = (s: string): string => s.replace(/[aeiou](?=n$)/, (vocal) => (vocal + TILDE).normalize('NFC'))
