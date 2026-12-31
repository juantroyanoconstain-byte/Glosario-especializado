/** ¿Es una palabra partida, o son dos unidas por su guion? Lo que no puede pasar es unir dos palabras: dejar en duda una partida no estropea nada. */
import { describe, expect, it } from 'vitest'
import { esPalabraPartida, estaEnEspañol, unaNoEsPalabra } from '../../src/dominio/palabra-partida'

const PARTIDAS = `
  cora-zón lám-para can-ción CAN-CIÓN pája-ra ora-ciones cues-tiones cone-xiones tradi-cional na-cional ca-rreta sue-ño ni-ñez mis-mo bíbli-ca
  públi-cos teolo-gía concor-dia ofi-cio inicia-tivos ini-cial escena-rios orato-rios tiem-po com-prender cam-bio no-ble no-bles pue-blo hom-bres
  cen-tro cua-tro lo-gros ejem-plo pin-tado sepa-rados par-tidas per-dida procu-rar lle-var ha-cer mante-ner se-guir doc-tor lec-tores cató-lico
  nega-tivos funda-mentos naci-mientos escri-turas actua-lidad ver-dades vera-cidad posi-bilidad frecuen-cia presen-cias impor-tancia
  pru-dencia elo-cuencia habi-tual filo-logías peca-do ha-ce ve-ces mayo-res san-tos mane-ras fue-ron ha-cía sa-bían princi-pio here-sía perso-nal
  gene-rales inte-rior ante-riores habla-ban vie-nen si-guen liber-tad mi-sión al-guna nin-guno es-critas capí-tulo temi-ble inconce-bibles
  habi-tación reve-laciones consa-gración verdade-ramente necesa-riamente proba-blemente constan-temente espiritual-mente plena-mente simple-mente
  bo-ca bre-cha bre-chas dere-cho dere-chos bata-lla bata-llas casti-llo casti-llos vie-ne si-gue ma-dres cen-tros mar-cadas sangui-nario ora-torio
  eléc-trico didác-tico
`.trim().split(/\s+/)

/** Las dos podrían ser palabras: lo dice otra cosa, y no basta si el guion puede ser el que cierra un inciso. */
const CON_UN_INDICIO = 'com-prender cam-bio espiritual-mente plena-mente simple-mente Lám-para'.split(' ')

/** Partidas también, pero su segunda mitad es una palabra: se pregunta. */
const EN_DUDA = 'jura-dos separa-das orato-rio tole-rancia histó-rica sacerdo-tal pa-ciencia a-prender ver-dad cora-les her-mano sol-dado sabidu-ría encar-nación rec-lamente cuerpo-mente'.split(' ')

const COMPUESTAS = `
  físico-químico teórico-práctico socio-cultural greco-latino político-social judeo-cristiano hombre-rana anti-inflamatorio ex-presidente
  vice-canciller pre-conciliar inter-religioso sub-secretario coche-bomba café-teatro cuerpo-mente tic-tac ping-pong zig-zag bla-bla yo-yo
  neo-platónico micro-relato cha-cha co-co sofá-cama él-ella más-menos ciencia-ficción madre-hijo fe-razón cielo-tierra bíblico-teológico
  histórico-crítico lectura-oración así-así islam-política álbum-póster buque-escuela franco-español arte-vida causa-efecto mar-tierra autor-lector
  kilómetro-hora obispo-prior porte-clés déjà-vu garçon-ne vis-à dar-lo di-me rana-sol día-noche león-pez baúl-mundo país-isla CIA-soviética
  ONU-pública IBM-papel ONU-CIA BOE-TO el-ciencias la-rancia mi-tías no-sé qué-más pan-té rana-ñandú sopa-ñoquis
  Abraham-preguntó Miriam-baila Fictum-propone médium-vidente vademécum-ficticio huí-por huís-para fluído-que constituído-por jesuíta-que viúda-que él-cayó nó-volvió
  aéreo-naval búho-rana
`.trim().split(/\s+/)

const mitades = (con: string): [string, string] => [con.split('-')[0]!, con.split('-')[1]!]

describe('las dos mitades', () => {
  it.each(COMPUESTAS)('%s: puede ser así', (con) => expect(esPalabraPartida(...mitades(con))).toBe(false))
  it('si tampoco unidas pueden ser una palabra, son otra cosa', () => {
    for (const con of ['lám-pa', 'pú-bli', 'bíb-lio']) expect(esPalabraPartida(...mitades(con)), con).toBe(false)
  })
  it.each(PARTIDAS)('%s: es una partida', (con) => expect(esPalabraPartida(...mitades(con))).toBe(true))
  it.each(EN_DUDA)('%s: no es seguro', (con) => expect(esPalabraPartida(...mitades(con))).toBe(false))
  it.each(CON_UN_INDICIO)('%s: lo es, pero puede ser otra cosa', (con) => {
    expect(esPalabraPartida(...mitades(con))).toBe(true)
    expect(unaNoEsPalabra(...mitades(con))).toBe(false)
  })
  it('las demás partidas no pueden ser otra cosa', () => {
    expect(PARTIDAS.filter((con) => !unaNoEsPalabra(...mitades(con)))).toEqual(CON_UN_INDICIO.filter((con) => PARTIDAS.includes(con)))
    for (const con of [...COMPUESTAS, ...EN_DUDA, 'Luís-por', 'Ruíz-que', 'Juán-de']) expect(unaNoEsPalabra(...mitades(con)), con).toBe(false)
  })
})

/** Enteras, y muchas con forma de media palabra: cortas, con una tilde que las reglas no piden, o acabadas como las terminaciones. */
const ENTERAS = `
  a á acercóse al algún allá añadir aquél así aun aún ay bar bien cable cada cal can casa ciencia ciencias cien cinco cual cuál cuales cuan cuatro cubre da
  dad dar dé decid del día días dio dió don dos drama déjale e edad él el eras es ese ésa eso ésto está éste fe fé feria fin fiel flor fue fué gas gen
  gloria gran gris grito ha has he hombre hoy ir irá iré la lago lar las le les león libre lid lió lo los luz mal mar más me menos mes mi mí mía mías miento
  mil mis muy nada nido no nos noble o obra oír once oro os padre pan par país para pez pía pie pié píos por qué que quid quien quién raíz rana
  rancia real red ría ríe rey río rió roca saber sal se sé ser si sí sido sin sol son su sur tal tan té te tener tía tías tío todo tomo tras tres
  tí tu tú un una unidad uno va van vé ven ver vez vía vías vida vio vió voz y ya yo zar
`.trim().split(/\s+/)

/** También existen, pero ni forman palabras con guion ni irían detrás de las rayas de un inciso. */
const COMO_FINALES = ['do', 'ce', 'cía', 'tos', 'res', 'ras', 'ron']

describe('dos palabras enteras', () => {
  it('no se toman nunca por las dos mitades de una', () => {
    const mal = ENTERAS.flatMap((a) => ENTERAS.filter((b) => esPalabraPartida(a, b)).map((b) => `${a}-${b}`))
    expect(mal).toEqual([])
  })

  it('menos con unas pocas, que detrás de un guion solo pueden ser un final', () => {
    for (const final of COMO_FINALES) {
      expect(esPalabraPartida('lago', final), final).toBe(true)
      expect(esPalabraPartida(final, 'lago'), final).toBe(false)
    }
  })
})

describe('si el texto está en español', () => {
  const palabras = (texto: string) => texto.split(' ')
  it.each([
    'La rana inventada salta de una orilla a la otra',
    'corazón',
    'El garçon del café ficticio lleva la lámpara encendida a todas las mesas de la orilla y no se le cae nunca nada al suelo',
  ])('sí: %s', (texto) => expect(estaEnEspañol(palabras(texto))).toBe(true))
  it.each([
    'The frog jumps to the lake', // inglés
    'La grenouille est dans un lac très petit',
    'La rana salta nel lago che non è suo',
    'La rana della luna salta nel lago',
    'Rana saltat et non est in lacu',
    'A rã salta do lago em paz',
    'Der Frosch ist im See und schläft',
    'El déjà vu',
    'El de\u0301ja\u0300 vu',
    'La rana canta the end en la orilla del lago azul y se va', // con una de cada catorce ya no es seguro
  ])('no: %s', (texto) => expect(estaEnEspañol(palabras(texto))).toBe(false))
})
