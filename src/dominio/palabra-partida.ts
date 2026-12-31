/**
 * «cora-» y «zón»: ¿es seguro que son las dos mitades de una palabra partida al final de un renglón, y no dos palabras unidas por su guion, como
 * «físico-químico»? Solo si una de las dos no puede ser una palabra. Las reglas son las del español; en la duda, la limpieza lo pregunta.
 */
import { claveDeTermino } from './biblia/claves'

export function esPalabraPartida(a: string, b: string): boolean {
  const [primera, segunda] = [claveDeTermino(a), claveDeTermino(b)]
  return (
    unaNoEsPalabra(a, b) ||
    (puedeSerUna(primera + segunda) &&
      (noEsPalabra(primera) || // «Lám-para», y «Ruíz-por»: un nombre puede llevar una tilde que las reglas no piden
        (segunda === 'mente' && ADJETIVO.test(primera)) ||
        (/^\p{Ll}+m$/u.test(a) && /^[bp]/.test(segunda) && !ACABAN_EN_EME.has(primera)))) // «tiem-po»; no «Abraham-preguntó»
  )
}

/** Una de las dos no puede ser una palabra: es un corte aunque el guion pudiera ser también el que cierra un inciso. */
export function unaNoEsPalabra(a: string, b: string): boolean {
  const [primera, segunda] = [claveDeTermino(a), claveDeTermino(b)]
  return (
    puedeSerUna(primera + segunda) &&
    ((noEsPalabra(primera) && !/^\p{Lu}\p{Ll}/u.test(a)) || noEsPalabra(segunda) || (/^\p{Ll}/u.test(b) && primera !== segunda && ACABA_PALABRA.test(segunda))) // «cha-cha» no
  )
}

/** Ninguna lleva dos tildes. Y con otras letras, «déjà-vu», no valen las reglas de aquí. */
const puedeSerUna = (junta: string): boolean => /^[a-zñáéíóúü]+$/.test(junta) && !/[áéíóú].*[áéíóú]/.test(junta) && !noEsPalabra(junta)

/** Las que más salen en otras lenguas y no son del español. */
const DE_OTRA_LENGUA = new Set(
  'the of and to is that this with for was not by et est du dans qui il che gli della nel sono ed per non cum quod sunt ut ad em ao uma der die und ist von zu mit'.split(' '),
)
const LETRA_DE_OTRA_LENGUA = /[^\P{Script=Latin}a-zñáéíóúüªº\ufb00-\ufb06]/iu

/** Si el texto está en otra lengua, o casi todo, las reglas de aquí no valen. */
export function estaEnEspañol(palabras: readonly string[]): boolean {
  const deOtra = palabras.filter((palabra) => LETRA_DE_OTRA_LENGUA.test(palabra.normalize('NFC')) || DE_OTRA_LENGUA.has(claveDeTermino(palabra)))
  return deOtra.length <= palabras.length / 20
}

// ---------------------------------------------------------------------------
// Lo que no puede ser una palabra
// ---------------------------------------------------------------------------

/** Llevan una tilde que las reglas no piden, o que antes se ponía: son palabras enteras, no media palabra. */
const CON_TILDE_PROPIA = new Set(`
  él tú mí sí té tés dé dés sé más qué quién quiénes cuál cuáles cuán cómo cuándo cuánto cuánta cuántos cuántas dónde adónde sólo
  éste ésta esté éstos éstas ése ésa ésos ésas ésto éso aquél aquélla aquéllos aquéllas á é ó ú tí dá vá vé fé pié piés trás fué fuí dió vió ví dí
  rió lió crió guió guié crié guión ión sión prión sér pré pró pós né nés recém clés
`.trim().split(/\s+/))

/** Dos vocales en dos sílabas («león», «día», «búho»), o que antes se escribían como si lo fueran («huí», «constituído»): ahí la tilde sigue otras reglas. */
const HIATO = /[aeoáéó]h?[aeoáéó]|[aeoáéó]h?[íú]|[íú]h?[aeoáéó]|(?:^|[^gq])uí|iú/
/** Las tildes que no puede llevar una palabra: en una sola sílaba, en la penúltima si acaba en vocal, o en la última si no acaba en vocal, -n ni -s. */
const TILDE_IMPOSIBLE = /^[^aeiouáéíóúü]*[iuü]?[áéíóú][iu]?[^aeiouáéíóúü]*$|[áéíóú][iu]?[^aeiouáéíóúü]+[aeiouü]+$|[áéíóú][^aeiouáéíóúüns]+$/
/** «Acercóse», «déme»: así se escribían los verbos con el pronombre detrás. */
const VERBO_CON_PRONOMBRE = /[áéó](?:me|te|se|nos|l[aeo]s?)$/

/** ¿Es seguro, por su tilde, que esto no es una palabra sino un trozo de otra? */
function noEsPalabra(mitad: string): boolean {
  return TILDE_IMPOSIBLE.test(mitad) && !CON_TILDE_PROPIA.has(mitad) && !HIATO.test(mitad) && !VERBO_CON_PRONOMBRE.test(mitad)
}

/**
 * Lo que detrás de un guion solo puede ser el final de una palabra: no hay ninguna entera que sea así (o, en las tres últimas, que empiece así) o la que
 * hay no forma palabras con guion ni sigue a las rayas de un inciso: «do», «ce», «cía», «tos», «res», «ras», «ron».
 */
const ACABA_PALABRA = new RegExp(
  `^(?:${[
    '[bcgmnrstz]a|[bcdgjmprtvz]o|cha|cho|lla|llo|ce|ne|gue', // «bíbli-ca», «peca-do», «na-cho»…
    '[bcjnrst]as|[bcgjmtz]os|chas|chos|llas|llos|[cnrst]es',
    '[bcdgmnprst]ias?|[cgmnpst]ios?|[rv]ios|[bcgns]ías?|[bcdgnstv]ían', // «concor-dia», «princi-pio», «teolo-gía»…
    '(?:[cst]i|n|r)al(?:es)?|[lnrst]ari[oa]s?|[st]ori[oa]s?|(?:te)?rior(?:es)?', // «perso-nal», «santua-rios», «inte-rior»…
    '[bcn]en|guen|[bgjrz]an|ron|tad|sión|gun[oa]s?|crit[oa]s?|tulos?', // «habla-ban», «liber-tad», «mi-sión», «al-guna»…
    '[^aeiou]+ibles?|bles?|blos?|br[eoa]s?|dres?|tr[oa]|tros|gr[oa]s?|[gp]los?',
    '(?:[gjmtz]|bl|ch|ll|tr)ad[oa]s?|[cr]ados?|cadas|(?:[bcdgjlt]|qu)id[oa]s?', // «cuida-dos», «parti-das»…
    '(?:[cgjnrstv]|bl|br|ch|tr)ar|(?:[bcgmnr]|ll)er|(?:[cdgntv]|br|gu|qu)ir',
    '[dt]or(?:es)?|b?lic[oa]s?|[st]iv[oa]s?|mentos?|mientos|turas?|tual(?:es)?|logías?',
    '(?![dnr])[^aeiou]+aci(?:ón|ones)|(?!l)[^aeiou]+i?amente|(?:[bp]l|t)emente', // «nación», «ración» y «lamente» sí son palabras
    '[^aeiou]+idad(?:es)?|bilidad(?:es)?|dades|(?!ci|r|fr)[^aeiou]+[iu]?[ae]ncias?', // «ciencia» y «rancia», también
  ].join('|')})$|^[cgnstx]ion[ae]|^rr|^ñ(?!andú|ame|oñ|oqui|us?$)`,
)
/** «Espiritual-mente», «plena-mente»; no «cuerpo-mente». */
const ADJETIVO = /..(?:al|[bp]le|[aio]sa|iva|ica|era|ena|[ai]da|nte)$/
const ACABAN_EN_EME = new Set('islam imam harem ítem item álbum album quórum quorum film módem tándem tótem réquiem requiem currículum referéndum ultimátum memorándum'.split(' '))
