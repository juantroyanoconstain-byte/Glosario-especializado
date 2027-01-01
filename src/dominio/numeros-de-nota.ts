/**
 * Los números de una cita pegada que pueden ser de una nota al pie: los que van pegados a una palabra («lago12») o a sus signos («lago.»12»), los que
 * van entre corchetes y los volados. Solo se señalan: puede ser el número de un versículo, o el dueño puede quererlos.
 */
import { partir, type Trozo } from './palabras'

export interface NumeroDeNota {
  inicio: number
  fin: number
  frase: string
}

/** Detrás de estas y un punto, un número pegado es el suyo: «cap.3». También tras una sola letra y tras las de dos, como las de los libros. */
const ABREVIATURA = /^(?:\p{L}|\p{Lu}\p{Ll}|pp|págs?|pags?|n[nr]o?|núms?|nums?|caps?|cc|vols?|tt|tom|arts?|aa|qq|cfr?|vv|vers|ib[ií]d|op|cit|eds?|ff|fol|ss|secc?|párr|lib)$/u
const UNIDAD = /^[kcdhm]?m$/
const VOLADO = /[⁰¹²³⁴-⁹]/
const CIERRAN = '.,;:!?…»”"’\')]'

export function numerosDeNota(texto: string): NumeroDeNota[] {
  const trozos = partir(texto)
  /** El trozo `i`, si va pegado al siguiente. */
  const pegado = (i: number): Trozo | undefined => (trozos[i]?.fin === trozos[i + 1]?.inicio ? trozos[i] : undefined)
  /** Con las tildes en su letra: en un texto copiado de un PDF pueden venir sueltas. */
  const letras = (trozo: Trozo | undefined): string => (trozo?.clase === 'palabra' ? trozo.texto.normalize('NFC') : '')

  return trozos.flatMap((numero, i): NumeroDeNota[] => {
    if (numero.clase !== 'numero' || numero.texto.length > 3) return []
    const alrededor = `${pegado(i - 1)?.texto ?? ''}${pegado(i) ? trozos[i + 1]!.texto : ''}`
    const [desde, hasta] = alrededor === '[]' || alrededor === '()' ? [i - 1, i + 1] : [i, i]
    let primero = desde // el primer signo de los que cierran, si los hay entre la palabra y el número
    while (pegado(primero - 1) && CIERRAN.includes(trozos[primero - 1]!.texto)) primero--
    const delante = letras(pegado(primero - 1))
    const detras = pegado(hasta) ? trozos[hasta + 1] : undefined

    const sigueElNumero = detras !== undefined && (detras.clase !== 'signo' || (/^[.,:/–-]$/.test(detras.texto) && pegado(hasta + 1) !== undefined && trozos[hasta + 2]!.clase === 'numero'))
    const trasUnaPalabra = primero === desde ? /\p{L}\p{Ll}$/u.test(delante) && !UNIDAD.test(delante) : delante !== '' && !(trozos[primero]!.texto === '.' && ABREVIATURA.test(delante))
    const antesDeUna = !/^\p{L}/u.test(pegado(i - 1)?.texto ?? '') && /^(?:\p{Lu}\p{Ll}|\p{Ll}{4})/u.test(letras(detras))
    const esPotencia = /^[²³]$/.test(numero.texto) && ((primero === i && UNIDAD.test(delante)) || pegado(i - 1)?.clase === 'numero')
    const puedeSer = alrededor === '[]' || (VOLADO.test(numero.texto) ? !esPotencia : (trasUnaPalabra && !sigueElNumero) || antesDeUna)
    if (!puedeSer) return []

    const [inicio, fin] = [trozos[desde]!.inicio, trozos[hasta]!.fin]
    const junto = delante || letras(detras)
    return [{ inicio, fin, frase: `«${texto.slice(inicio, fin)}»${junto && `, junto a «${junto}»,`} puede ser el número de una nota. No se ha quitado.` }]
  })
}
