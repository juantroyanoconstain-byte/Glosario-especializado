/** Los números que pueden ser de una nota al pie se señalan. De los que no lo son, nada: un aviso falso en cada cita acaba en que no se lee ninguno. */
import { describe, expect, it } from 'vitest'
import { numerosDeNota } from '../../src/dominio/numeros-de-nota'

const señalados = (texto: string) => numerosDeNota(texto).map(({ inicio, fin }) => texto.slice(inicio, fin))

describe('pueden ser de una nota', () => {
  it.each([
    ['pegado a una palabra', 'La rana12 salta y el lago123 calla', ['12', '123']],
    ['o a la última de una frase', 'Vive en el lago12. 5 peces la miran12.Otro no', ['12', '12']],
    ['con las tildes sueltas', 'El lago canto\u030112 y e\u0301l3 calla', ['12', '3']],
    ['entre paréntesis', 'La rana(12) salta.(13) Calla', ['(12)', '(13)']],
    ['entre corchetes, aunque vaya suelto', 'La rana[12] salta [13] y calla', ['[12]', '[13]']],
    ['volado, aunque vaya suelto', 'La rana¹² salta ³ a 5 km¹ del lago', ['¹²', '³', '¹']],
    ['tras una letra entre comillas, que no es una abreviatura', 'La letra «a»12 es corta', ['12']],
    ['pegado a la primera de una nota o de un versículo', '12Cuentan que salta. 13cuentan que no. 14E\u0301l calla', ['12', '13', '14']],
    ['también si falta el espacio de delante', 'La rana salta.12Cuentan que sí. Y vive en el lago(13)Cuentan que no', ['12', '(13)']],
    ['y entre paréntesis', '(12)Cuentan que la rana salta', ['(12)']],
  ])('%s', (_, texto, cuales) => expect(señalados(texto)).toEqual(cuales))

  it.each([...'.,;:!?…»”"’\')]'])('pegado a la palabra que hay delante de «%s»', (signo) => expect(señalados(`La rana${signo}12 salta`)).toEqual(['12']))

  it('se dice con la palabra de al lado, si la tiene', () => {
    const frases = numerosDeNota('[1] La rana2 salta. 3Cuentan que calla.4Otro, que no').map(({ frase }) => frase)
    expect(frases).toEqual([
      '«[1]» puede ser el número de una nota. No se ha quitado.',
      '«2», junto a «rana», puede ser el número de una nota. No se ha quitado.',
      '«3», junto a «Cuentan», puede ser el número de una nota. No se ha quitado.',
      '«4», junto a «calla», puede ser el número de una nota. No se ha quitado.',
    ])
  })
})

describe('no lo son', () => {
  it.each([
    ['un año', 'el lago1998 y el cuaderno de 1998'],
    ['un número suelto o entre paréntesis', 'Los 12 peces (12) del lago'],
    ['un número con algo detrás', 'lago12.5 lago12,5 lago12:5 lago12/5 lago12–5 lago12-5 rana12salta'],
    ['un nombre con número', 'la sala A4, la a4, el 3D, el F16 y la CIA3'],
    ['un ordinal o un número con una palabra corta', '2ª 1de 12que 3os'],
    ['una medida', '3 km2, 4 m2, 5 cm2, 6 dm3, 7 hm2, 8 mm3, 3 km², 4 m³ y 10²'],
  ])('%s', (_, texto) => expect(señalados(texto)).toEqual([]))

  const ABREVIATURAS = `
    a. A. p. pp. pág. págs. pag. pags. n. N. nn. nr. nro. nno. núm. núms. num. nums. cap. caps. c. cc. vol. vols. t. tt. tom. art. arts. aa. q. qq. cf. cfr.
    v. vv. vers. ibíd. ibid. op. cit. ed. eds. f. ff. fol. s. ss. sec. secc. párr. lib. Lc. Fi. pa\u0301g. nu\u0301m.
  `.trim().split(/\s+/)
  it.each(ABREVIATURAS)('el de «%s»', (abreviatura) => expect(señalados(`Lo cuenta ${abreviatura}3 del cuaderno`)).toEqual([]))
})
