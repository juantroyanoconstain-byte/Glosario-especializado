/**
 * Limpiar una cita pegada. Todos los textos son inventados, con la forma que dejan los PDF, las páginas web, los procesadores de texto y los
 * teléfonos. Lo primero es que no cambie ninguna palabra, tilde, número ni signo: se comprueba con cada texto a mano y con 20 000 al azar, sin usar
 * para ello el código que se prueba.
 */
import { describe, expect, it } from 'vitest'
import { deshacerLimpieza, limpiarTexto, resolverDuda, resumenDeLimpieza, type CambioDeTexto, type Limpieza } from '../../src/dominio/limpiar-texto'
import { compararTextos, partir } from '../../src/dominio/palabras'
import { crearAzar } from './nucleo/banco/azar'

// ---------------------------------------------------------------------------
// Lo que nunca puede pasar
// ---------------------------------------------------------------------------

const INVISIBLES = /[\u0002\u001e\u001f\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe0f\ufeff\u{e0000}-\u{e0fff}]/gu
const separarLetras = (texto: string) => texto.replace(/[\ufb00-\ufb06]/g, (letras) => letras.normalize('NFKC'))
/** El texto como se lee: sin lo que no se ve y con un espacio donde haya cualquier cosa en blanco. */
const comoSeLee = (texto: string) => separarLetras(texto.replace(INVISIBLES, '')).replace(/[\s\u0085]+/g, ' ').trim()

/** El texto pegado con solo los guiones resueltos, que es lo único que puede juntar dos palabras o poner un signo que no se veía. */
function soloConLosCortes(texto: string, cambios: readonly CambioDeTexto[]): string {
  const esDeUnGuion = ({ clase, antes }: CambioDeTexto) => clase === 'corte' || clase === 'guion' || antes.includes('\ufffe')
  return [...cambios].reverse().reduce((t, cambio) => (esDeUnGuion(cambio) ? t.slice(0, cambio.inicio) + cambio.despues + t.slice(cambio.inicio + cambio.antes.length) : t), texto)
}

/** Los guiones que no se ven, y dónde sobran: pegados a dos letras o a un signo, o donde el final de un renglón parte una palabra. */
const ESCONDIDOS = /[\u0002\u001e\u001f\u00ad]+/g
const SOBRA_AHI = /^(?:[^\s\p{N}]-(?:[^\s\p{N}]|\s*$)|\p{N}-(?:[^\s\p{L}\p{N}]|[ºª]|\s*$)|(?:[^\s\p{L}\p{N}]|[ºª])-\p{N}|[\p{L}\p{M}]-[^\S\n]*\n[^\S\n]*\p{L})/u

/** Con `elegido`, también ha decidido el dueño: entonces sí se puede haber quitado un salto que la app no quitaría. */
function comprobar(texto: string, limpieza: Limpieza, elegido = false): void {
  const { limpio, cambios, dudas } = limpieza
  // Las palabras, los números y los signos son los mismos, en el mismo orden, y con un espacio o un salto donde lo había.
  const conCortes = soloConLosCortes(texto, cambios)
  if (!elegido) expect(comoSeLee(limpio)).toBe(comoSeLee(conCortes))
  expect(partir(limpio).map((t) => t.texto.replace(INVISIBLES, ''))).toEqual(partir(separarLetras(conCortes.replace(INVISIBLES, ''))).map((t) => t.texto))
  expect(compararTextos(separarLetras(conCortes), limpio)).toMatchObject({ iguales: true, soloCambia: [] })
  // La lista es verdad y se deshace entera.
  expect(deshacerLimpieza(limpieza)).toBe(texto)
  let hasta = 0
  for (const { clase, inicio, antes, despues, palabra } of cambios) {
    expect(inicio).toBeGreaterThanOrEqual(hasta)
    hasta = inicio + antes.length
    expect(texto.slice(inicio, hasta)).toBe(antes)
    expect(despues).not.toBe(antes)
    if (clase === 'corte') {
      expect(antes).toMatch(/^[-\u2010\u2011\ufffe]?[\s\u0002\u001e\u001f\u0085\u00ad\u200b-\u200f\u2060\ufeff]*$/)
      expect(['', '-', '\u2010', '\u2011']).toContain(despues)
      if (palabra !== undefined) expect(limpio.replace(HACE_FALTA, '')).toContain(palabra)
    }
    if (clase !== 'salto' || elegido) continue
    // Un párrafo no se une: ni tras una línea en blanco, ni tras un signo que cierra frase.
    expect(antes.replace(/\r\n/g, '\n').match(/[\n\r\v\f\u0085\u2028]/g)).toHaveLength(1)
    expect(antes).not.toContain('\u2029')
    expect(texto.slice(0, inicio).replaceAll('\u001e', '\u2011').replace(INVISIBLES, '').trimEnd()).not.toMatch(/[.;:!?…]["»”’)\]]*$/)
  }
  // Cada palabra que se une se dice una vez, entera: la lleva el primero de sus cortes.
  const cortes = cambios.filter((c) => c.clase === 'corte')
  const unidas = cortes.flatMap((c) => c.palabra ?? [])
  expect(unidas.length > 0).toBe(cortes.length > 0)
  if (cortes.length > 0) expect(cortes[0]!.palabra).toBeDefined()
  // Las dudas van por orden y están donde dicen.
  expect(dudas.map((d) => d.inicio)).toEqual(dudas.map((d) => d.inicio).sort((a, b) => a - b))
  const enElSitio = { guion: /^\s?[-\u2010\u2011\ufffe\u0002\u001e\u001f\u00ad]\s*$/, salto: /^(?:\r?\n){1,2}$/, nota: /^(?:\d{1,3}|\(\d{1,3}\)|\[\d{1,3}\]|[⁰¹²³⁴-⁹]+)$/ }
  for (const { inicio, fin, clase, frase, opciones } of dudas) {
    expect(limpio.slice(inicio, fin)).toMatch(enElSitio[clase])
    expect(frase).toMatch(/^\S.* No se ha (?:tocado|quitado)\.$/)
    // Y se dice con lo que se ve.
    expect(frase).not.toMatch(/[\u0002\u001e\u001f\u00ad\ufffe]|(?:entre|si) «\s/)
    for (const { boton } of opciones) expect(boton).toMatch(/^(?:Unir los dos renglones|Sobra|Es «[^\s\u0002\u001e\u001f\u00ad\ufffe](?:[^\u0002\u001e\u001f\u00ad\ufffe]*[^\s\u0002\u001e\u001f\u00ad\ufffe])?»)$/)
  }
  if (elegido) return
  // Un guion que no se ve no se quita donde puede haber sido de verdad.
  for (const { index } of texto.matchAll(ESCONDIDOS)) {
    const cambio = cambios.find((c) => c.inicio <= index && index < c.inicio + c.antes.length)
    if (!cambio || (texto[index] === '\u001e' && cambio.despues === '\u2011')) continue // o se ha puesto uno que se ve
    const [antes, detras] = [texto.slice(0, index), texto.slice(index + 1)].map((t) => t.replace(INVISIBLES, '').replaceAll('\u2029', '\n\n').replace(/\r\n|[\v\f\r\u0085\u2028]/g, '\n'))
    expect([...antes!].slice(-1).join('') + '-' + detras!).toMatch(SOBRA_AHI)
  }
  // Lo limpio está limpio: no queda nada que quitar, menos ese guion, que se pregunta; y volver a limpiarlo no propone nada. (Un salto de Windows
  // vale por uno corriente: el campo de texto ya los cambia.)
  const loDemas = dudas.reduceRight((t, d) => (d.clase === 'guion' ? `${t.slice(0, d.inicio)}-${t.slice(d.fin)}` : t), limpio)
  expect(loDemas).not.toMatch(/[\u0002\u001e\u001f\u00ad\ufffe]/)
  if (cambios.length > 0) expect(loDemas.replaceAll('\r\n', '\n').replace(HACE_FALTA, '')).not.toMatch(SUCIO)
  expect(limpiarTexto(limpio)).toMatchObject({ limpio, cambios: [] })
}

/** Cada duda se puede resolver, y las demás siguen en su sitio. Y resueltas todas, no queda nada de más. */
function comprobarOpciones(texto: string, limpieza: Limpieza): void {
  const { dudas } = limpieza
  for (const duda of dudas) {
    for (const opcion of duda.opciones) {
      const resuelta = resolverDuda(limpieza, opcion)
      expect(resuelta.dudas.filter((d) => d.clase !== 'nota')).toHaveLength(dudas.filter((d) => d.clase !== 'nota').length - 1)
      expect(resuelta.cambios).toContainEqual(expect.objectContaining(opcion.cambio))
      comprobar(texto, resuelta, true)
    }
  }
  for (const cual of [0, -1]) {
    let resuelta = limpieza
    for (let duda; (duda = resuelta.dudas.find((d) => d.opciones.length > 0)); ) resuelta = resolverDuda(resuelta, duda.opciones.at(cual)!)
    // Lo del principio y el final no se propone si es lo único: lo quita la app al guardar.
    if (resuelta.cambios.length > 0) expect(resuelta.limpio.replace(/^[\s\u0085]+|[\s\u0085]+$/g, '').replaceAll('\r\n', '\n').replace(HACE_FALTA, '')).not.toMatch(SUCIO)
  }
}
/** Lo que no se ve pero va dentro de un emoji o pegado a una palabra hebrea. */
const HACE_FALTA = /(?<=[❤\u05d0-\u05ea])[\ufe0f\u200f]|\u200f(?=[\u05d0-\u05ea])|(?<=👩)\u200d(?=🌾)/gu
const SUCIO = /[\u0002\u00ad\u200b-\u200f\u2060\ufeff\ufb00-\ufb06\t\v\f\r\u0085\u00a0\u2000-\u200a\u2028\u2029]| {2}| \n|\n |\n{3}|^\s|\s$/

// ---------------------------------------------------------------------------
// A mano
// ---------------------------------------------------------------------------

/** Lo pegado, lo que queda, las clases de lo que cambia y lo que se señala, tal como está en el texto limpio. */
type Caso = readonly [que: string, pegado: string, limpio: string, cambia: string, dudas?: readonly string[]]

const LARGO = 'La lámpara inventada alumbra la orilla del lago ficticio, y los pescadores de'
const LARGO_2 = 'mentira recogen las redes y cuentan los peces de colores que nadie ha visto en'
const LARGO_3 = 'su vida, según escribe el autor imaginario de estas líneas de prueba.'

const CASOS: readonly Caso[] = [
  // De un PDF
  ['una frase en dos renglones', 'En la fábula del lago azul, el testigo ficticio vio la\nlámpara encendida.', 'En la fábula del lago azul, el testigo ficticio vio la lámpara encendida.', 'salto'],
  ['una frase corta en dos, que puede ser de unos versos', 'El testigo ficticio vio\nla lámpara encendida.', 'El testigo ficticio vio\nla lámpara encendida.', '', ['\n']],
  ['una frase corta en dos, aunque el primero acabe en «la»', 'El testigo ficticio vio la\nlámpara encendida.', 'El testigo ficticio vio la\nlámpara encendida.', '', ['\n']],
  ['una frase corta en dos, aunque el primero acabe en «que»', 'El testigo ficticio dijo que\nla lámpara alumbra.', 'El testigo ficticio dijo que\nla lámpara alumbra.', '', ['\n']],
  ['una frase corta con una palabra partida: se une la palabra', 'El testigo vio la lám-\npara encendida\nen la orilla ficticia.', 'El testigo vio la lámpara encendida\nen la orilla ficticia.', 'corte', ['\n']],
  ['con una palabra partida, si es larga', 'En la fábula, el testigo ficticio vio la lám-\npara encendida\nen la orilla ficticia.', 'En la fábula, el testigo ficticio vio la lámpara encendida en la orilla ficticia.', 'corte salto'],
  ['un punto con su nota al final de un renglón', `${LARGO}\nmentira recogen las redes y cuentan los peces de colores que nadie ha visto.12\nel lago sigue ahí.`, `${LARGO} mentira recogen las redes y cuentan los peces de colores que nadie ha visto.12\nel lago sigue ahí.`, 'salto', ['12', '\n']],
  ['palabras partidas en renglones de 50 letras: el ancho es el que traían', 'La lámpara inventada alumbra la orilla del lago\nficticio y los pescadores de mentira recogen el cora-\nzón de las ranas imaginarias que nadie ha visto en su habi-\ntación, según escribe el autor ficticio de esas líneas\ninventadas donde nunca pasa nada, porque nadie las lee\nhasta el final.',
    'La lámpara inventada alumbra la orilla del lago ficticio y los pescadores de mentira recogen el corazón de las ranas imaginarias que nadie ha visto en su habitación, según escribe el autor ficticio de esas líneas inventadas donde nunca pasa nada, porque nadie las lee hasta el final.', 'salto corte corte salto salto'],
  ['dos renglones largos', 'Los pescadores de mentira recogen las redes y cuentan peces\nde colores que nadie ha visto.', 'Los pescadores de mentira recogen las redes y cuentan peces de colores que nadie ha visto.', 'salto'],
  ['renglones de menos de 50 letras, menos uno: una palabra partida dice que son de una página', 'Cuenta la fábula que vivía sola una lámpara vieja\njunto al agua clara de un lago azul, y una can-\nción salía de las ranas inventadas cada noche\nhasta que el sol nuevo apagaba todas las lámparas viejas\ny callaban las ranas del lago azul y sus amigos\nlos sapos.',
    'Cuenta la fábula que vivía sola una lámpara vieja junto al agua clara de un lago azul, y una canción salía de las ranas inventadas cada noche hasta que el sol nuevo apagaba todas las lámparas viejas y callaban las ranas del lago azul y sus amigos los sapos.', 'salto corte salto salto salto'],
  ['y si la palabra lleva su guion', 'Cuenta la fábula que vivía sola una lámpara vieja\njunto a un lago lunar-lacustre, y todo lo lunar-\nlacustre salía de las ranas inventadas cada noche\nhasta que el sol nuevo apagaba todas las lámparas viejas\ny callaban las ranas del lago azul y sus amigos\nlos sapos.',
    'Cuenta la fábula que vivía sola una lámpara vieja junto a un lago lunar-lacustre, y todo lo lunar-lacustre salía de las ranas inventadas cada noche hasta que el sol nuevo apagaba todas las lámparas viejas y callaban las ranas del lago azul y sus amigos los sapos.', 'salto corte salto salto salto'],
  ['o si venía en tres trozos', 'Cuenta la fábula que vivía sola una lámpara vieja\njunto a un lago azul y sin nombre, y la mise\u00ad\nricor- dia salía de las ranas inventadas y solas\nhasta que el sol nuevo apagaba todas las lámparas viejas\ny callaban las ranas del lago azul y sus amigos\nlos sapos.',
    'Cuenta la fábula que vivía sola una lámpara vieja junto a un lago azul y sin nombre, y la misericordia salía de las ranas inventadas y solas hasta que el sol nuevo apagaba todas las lámparas viejas y callaban las ranas del lago azul y sus amigos los sapos.', 'salto corte corte salto salto salto'],
  ['un renglón de 50 letras, contando las que vienen pegadas', 'La rana conﬁesa que ha visto en el lago un pez de\nmentira.', 'La rana confiesa que ha visto en el lago un pez de mentira.', 'letras salto'],
  ['y si la palabra partida está en el primero de la frase', 'Junto al agua clara de un lago azul vive una can-\nción que sale de las ranas inventadas cada noche\nhasta que el sol nuevo apaga las lámparas viejas\ny callan las ranas del lago azul y sus amigos\nlos sapos.',
    'Junto al agua clara de un lago azul vive una canción que sale de las ranas inventadas cada noche hasta que el sol nuevo apaga las lámparas viejas y callan las ranas del lago azul y sus amigos los sapos.', 'corte salto salto salto'],
  ['o en el último', 'Junto al agua clara de un lago azul y sin nombre\nviven las ranas inventadas que cantan cada noche\nuna canción de cuna muy vieja para sus lámparas\nhasta que el sol nuevo apaga las lámparas viejas\ny callan las del lago azul y sus amigos con una can-\nción de cuna.',
    'Junto al agua clara de un lago azul y sin nombre viven las ranas inventadas que cantan cada noche una canción de cuna muy vieja para sus lámparas hasta que el sol nuevo apaga las lámparas viejas y callan las del lago azul y sus amigos con una canción de cuna.', 'salto salto salto salto corte'],
  ['una frase larga con una línea en blanco en medio', `${LARGO}\n\nmentira recogen las redes.`, `${LARGO}\n\nmentira recogen las redes.`, '', ['\n\n']],
  ['una frase larga detrás de otras cortas, separadas por líneas en blanco', `Uno.\n\nDos.\n\nTres.\n\nCuatro.\n\nCinco.\n\n${LARGO} mentira\nrecogen las redes.`, `Uno.\n\nDos.\n\nTres.\n\nCuatro.\n\nCinco.\n\n${LARGO} mentira recogen las redes.`, 'salto'],
  ['un guion que no se ve no tapa el punto de una frase', `${LARGO} mentira.\ufffe\nla rana los mira.`, `${LARGO} mentira.\ufffe\nla rana los mira.`, '', ['\ufffe']],
  ['si se ha unido una palabra, el salto de detrás de un punto también puede ser solo el final de un renglón', 'Un cora-\nzón de mentira.\nLa rana lo lee.', 'Un corazón de mentira.\nLa rana lo lee.', 'corte', ['\n']],
  ['uno de 49 no llega', 'La rana confiesa que ha visto en el lago un pez a\nmanchas.', 'La rana confiesa que ha visto en el lago un pez a\nmanchas.', '', ['\n']],
  ['uno de 150, que es lo más que mide el de una página', 'La lámpara inventada alumbra la orilla del lago ficticio, y los pescadores de mentira recogen las redes y cuentan los peces de colores que nadie ve de\nmadrugada.', 'La lámpara inventada alumbra la orilla del lago ficticio, y los pescadores de mentira recogen las redes y cuentan los peces de colores que nadie ve de madrugada.', 'salto'],
  ['un número con su punto no acaba una frase', `${LARGO} mentira, según la Obra 1.5\nque nadie ha leído, recogen las redes.`, `${LARGO} mentira, según la Obra 1.5 que nadie ha leído, recogen las redes.`, 'salto'],
  ['ni una abreviatura con su número', `${LARGO} mentira, según el núm.1545\nque nadie ha leído, recogen las redes.`, `${LARGO} mentira, según el núm.1545 que nadie ha leído, recogen las redes.`, 'salto'],
  ['un inciso al empezar un renglón no es una lista', `${LARGO} mentira\n-así lo dijo Lucas- recogen las redes.`, `${LARGO} mentira -así lo dijo Lucas- recogen las redes.`, 'salto'],
  ['ni lo es «a.C.»', `${LARGO} mentira vivían antes del año treinta\na.C. con la rana.`, `${LARGO} mentira vivían antes del año treinta a.C. con la rana.`, 'salto'],
  ['un renglón que empieza por unas comillas', `${LARGO} mentira\n«recogen» las redes.`, `${LARGO} mentira «recogen» las redes.`, 'salto'],
  ['uno que acaba en una raya', `${LARGO} mentira —\nLucas y Ana— recogen las redes.`, `${LARGO} mentira — Lucas y Ana— recogen las redes.`, 'salto'],
  ['uno que acaba en un guion suelto', `${LARGO} mentira -\n«Lucas y Ana»- recogen las redes.`, `${LARGO} mentira - «Lucas y Ana»- recogen las redes.`, 'salto'],
  ['uno que acaba en un artículo con mayúscula', `${LARGO} mentira leyeron la obra La\nRana, que no existe.`, `${LARGO} mentira leyeron la obra La Rana, que no existe.`, 'salto'],
  ['uno que empieza por un número puede ser otro párrafo', `${LARGO} mentira cuentan\n12 ranas de colores en la orilla.`, `${LARGO} mentira cuentan\n12 ranas de colores en la orilla.`, '', ['\n']],
  ['la frase acaba detrás de unas comillas', `${LARGO} «mentira.»\nla rana los mira y no dice nada.`, `${LARGO} «mentira.»\nla rana los mira y no dice nada.`, ''],
  ['o de una nota entre corchetes', `${LARGO} mentira.[3]\nla rana los mira y no dice nada.`, `${LARGO} mentira.[3]\nla rana los mira y no dice nada.`, '', ['[3]']],
  ['o de una volada', `${LARGO} mentira.³\nla rana los mira y no dice nada.`, `${LARGO} mentira.³\nla rana los mira y no dice nada.`, '', ['³']],
  ['una coma al final de un renglón, y un nombre al empezar el siguiente', 'La rana escribió a su hermana,\nLucas, que vivía en la otra orilla del lago azul y no contestaba nunca a las cartas.', 'La rana escribió a su hermana, Lucas, que vivía en la otra orilla del lago azul y no contestaba nunca a las cartas.', 'salto'],
  ['renglones de más de 100 letras, los de una página muy ancha',
    'La lámpara inventada alumbra la orilla del lago ficticio, y los pescadores de mentira recogen las redes y cuentan los\npeces de colores que nadie ha visto en su vida, según escribe el autor imaginario de estas líneas de prueba, la rana\nnunca ha pescado.',
    'La lámpara inventada alumbra la orilla del lago ficticio, y los pescadores de mentira recogen las redes y cuentan los peces de colores que nadie ha visto en su vida, según escribe el autor imaginario de estas líneas de prueba, la rana nunca ha pescado.', 'salto salto'],
  ['un renglón corto entre otros largos: ese salto lo puso alguien', `${LARGO}\n${LARGO_2}\nel lago azul de la rana que canta en la orilla\ncon su lámpara encendida, y cantaba de noche con otras ranas inventadas que nadie\nhabía visto nunca.`,
    `${LARGO} ${LARGO_2} el lago azul de la rana que canta en la orilla\ncon su lámpara encendida, y cantaba de noche con otras ranas inventadas que nadie había visto nunca.`, 'salto salto salto', ['\n']],
  ['un punto y seguido en medio de uno corto no dice nada', 'La rana salta. El lago espera\ny nadie mira.', 'La rana salta. El lago espera\ny nadie mira.', '', ['\n']],
  ['un párrafo en tres', `${LARGO}\n${LARGO_2}\n${LARGO_3}`, `${LARGO} ${LARGO_2} ${LARGO_3}`, 'salto salto'],
  ['con saltos de Windows y espacios al final', `${LARGO} \r\n${LARGO_2}  \r\n${LARGO_3}\r\n`, `${LARGO} ${LARGO_2} ${LARGO_3}`, 'salto salto borde'],
  ['dos párrafos: el primero acaba en un renglón corto', `${LARGO}\n${LARGO_2}\nningún lago.\nOtro párrafo empieza aquí, en mitad de la página ficticia, y sigue después en\nel renglón de abajo.`,
    `${LARGO} ${LARGO_2} ningún lago.\nOtro párrafo empieza aquí, en mitad de la página ficticia, y sigue después en el renglón de abajo.`, 'salto salto salto'],
  ['un renglón entero que acaba en punto: no se sabe', `${LARGO}\n${LARGO_3}\nEl resto de la historia inventada no lo ha leído nadie, porque se perdió con el\ncuaderno.`,
    `${LARGO} ${LARGO_3}\nEl resto de la historia inventada no lo ha leído nadie, porque se perdió con el cuaderno.`, 'salto salto', ['\n']],
  ['renglones estrechos: pueden ser unos versos', 'La rana de prueba salta de\nuna orilla a la otra y no se\ncansa, dice la autora de la\nfábula, que no existe.', 'La rana de prueba salta de\nuna orilla a la otra y no se\ncansa, dice la autora de la\nfábula, que no existe.', '', ['\n', '\n', '\n']],
  ['renglones estrechos: si uno acaba en «de», también se pregunta por el que acaba en punto', 'La rana de prueba salta de\nuna orilla a la otra.\nNunca se ha cansado.', 'La rana de prueba salta de\nuna orilla a la otra.\nNunca se ha cansado.', '', ['\n', '\n']],
  ['un nombre propio al empezar el renglón', 'Eso escribió en su cuaderno azul la hermana pequeña de\nLucas, que vive en el lago.', 'Eso escribió en su cuaderno azul la hermana pequeña de Lucas, que vive en el lago.', 'salto'],
  ['un nombre propio que puede ser otro párrafo', 'Eso le dijo ayer\nLucas a la rana.', 'Eso le dijo ayer\nLucas a la rana.', '', ['\n']],
  ['un título, o una frase cortada', 'Del lago ficticio\nLa autora no lo ha visto nunca.', 'Del lago ficticio\nLa autora no lo ha visto nunca.', '', ['\n']],
  ['un número que puede ser otro párrafo', 'Lo cuenta en el capítulo\n12 del cuaderno.', 'Lo cuenta en el capítulo\n12 del cuaderno.', '', ['\n']],
  ['el número de la página en medio', `${LARGO}\n${LARGO_2} un\n47\nlago tan pequeño.`, `${LARGO} ${LARGO_2} un\n47\nlago tan pequeño.`, 'salto', ['\n']],
  ['la cabecera de la página en medio de una frase', `${LARGO}\n${LARGO_2} la orilla del\nLA RANA Y EL LAGO 45\nlago azul y cantaba de noche con otras ranas inventadas que nadie había visto nunca.`,
    `${LARGO} ${LARGO_2} la orilla del\nLA RANA Y EL LAGO 45\nlago azul y cantaba de noche con otras ranas inventadas que nadie había visto nunca.`, 'salto', ['\n', '\n']],
  ['la cabecera, con su número y sin mayúsculas', 'La rana vivía de noche en una lámpara vieja, junto a la orilla del\nLa rana y el lago 45\nlago azul, y cantaba de día con otras ranas que nadie había visto.',
    'La rana vivía de noche en una lámpara vieja, junto a la orilla del\nLa rana y el lago 45\nlago azul, y cantaba de día con otras ranas que nadie había visto.', '', ['\n', '\n']],
  ['la cabecera, con el número delante', 'La rana vivía de noche en una lámpara vieja, junto a la orilla del\n44 La rana y el lago\nlago azul, y cantaba de día con otras ranas que nadie había visto.',
    'La rana vivía de noche en una lámpara vieja, junto a la orilla del\n44 La rana y el lago\nlago azul, y cantaba de día con otras ranas que nadie había visto.', '', ['\n', '\n']],
  ['un número al final de un renglón cualquiera', 'La lámpara vieja se quedó sola en la orilla del lago azul hasta que\nvolvió a buscarla la rana, que se había ido de viaje el 3 de mayo de 1990\ny no había dicho nada.',
    'La lámpara vieja se quedó sola en la orilla del lago azul hasta que volvió a buscarla la rana, que se había ido de viaje el 3 de mayo de 1990 y no había dicho nada.', 'salto salto'],
  ['una línea en blanco a mitad de frase', 'La rana cruzó el lago\n\ncon la lámpara encendida.', 'La rana cruzó el lago\n\ncon la lámpara encendida.', '', ['\n\n']],
  ['una abreviatura al final del renglón', `${LARGO}\n${LARGO_2} un cuaderno, etc.\ny nadie los devuelve al agua del lago ficticio hasta que llega la primavera.`,
    `${LARGO} ${LARGO_2} un cuaderno, etc.\ny nadie los devuelve al agua del lago ficticio hasta que llega la primavera.`, 'salto', ['\n']],
  ['una palabra partida: la tilde lo dice', 'La rana de buen cora-\nzón canta la can-\nción de la lám-\npara y de la pája-\nra.', 'La rana de buen corazón canta la canción de la lámpara y de la pájara.', 'corte corte corte corte'],
  ['una palabra partida: su terminación no es una palabra', 'Las ora-\nciones de la pa-\ndrina, la bon-\ndad de la rana y su ver-\nde sombra.', 'Las oraciones de la pa-\ndrina, la bon-\ndad de la rana y su ver-\nde sombra.', 'corte', ['-\n', '-\n', '-\n']],
  ['una palabra partida que está entera en el mismo texto', 'Una linterna es una lin-\nterna, y la CAN-\nCIÓN, una canción.', 'Una linterna es una linterna, y la CANCIÓN, una canción.', 'corte corte'],
  ['las de un programa que marca donde parte', 'La cora\ufffezón y lo físico\ufffequímico, el cora\u0002\nzón y la lámpara\u0002.', 'La corazón y lo físico\ufffequímico, el corazón y la lámpara.', 'corte corte invisible', ['\ufffe']],
  ['una que se aclara con otra', 'La ora-\nción larga y la o-\nración corta.', 'La oración larga y la oración corta.', 'corte corte'],
  ['un guion que puede ser de la palabra', 'Un cuaderno físico-\nquímico de mentira.', 'Un cuaderno físico-\nquímico de mentira.', '', ['-\n']],
  ['media palabra no es una palabra del texto', 'Los ante-\nojos de la rana, an-\nte el lago.', 'Los ante-\nojos de la rana, an-\nte el lago.', '', ['-\n', '-\n']],
  ['ni la otra media', 'El contra-\npeso de la rana y el pe-\nso del sapo.', 'El contra-\npeso de la rana y el pe-\nso del sapo.', '', ['-\n', '-\n']],
  ['ni con un guion delante', 'El cuaderno auto-bio-\ngráfico y lo auto-\nbio.', 'El cuaderno auto-bio-\ngráfico y lo auto-\nbio.', '', ['-\n', '-\n']],
  ['ni lo es una con un guion suelto', 'Lo físico-\nquímico y lo físico -químico o no- y ya.', 'Lo físico-\nquímico y lo físico -químico o no- y ya.', '', ['-\n']],
  ['así no se parte ninguna palabra, aunque junta esté en el texto', 'No es ningún señor-\nes bajito, y no hay otros señores.', 'No es ningún señor-\nes bajito, y no hay otros señores.', '', ['-\n']],
  ['ni con una tilde', 'El sapo cant-\nó, y la rana cantó.', 'El sapo cant-\nó, y la rana cantó.', '', ['-\n']],
  ['un guion de los que no se parten, con una línea en blanco', 'Lo físico\u2011\n\nquímico.', 'Lo físico\u2011\n\nquímico.', '', ['\u2011\n\n']],
  ['dos letras sueltas', 'La sala A-\nB del lago.', 'La sala A-\nB del lago.', '', ['\n']],
  ['si puede haber una palabra partida, el salto de detrás de un punto también puede ser solo el final de un renglón', 'Un cuaderno físico-\nquímico de mentira.\nLa rana lo lee.', 'Un cuaderno físico-\nquímico de mentira.\nLa rana lo lee.', '', ['-\n', '\n']],
  ['detrás de un paréntesis no hay media palabra', 'La rana (del cora)-\nzón.', 'La rana (del cora)-\nzón.', '', ['\n']],
  ['un guion que es de la palabra, porque está entera más arriba', 'Lo lunar-lacustre es lunar-\nlacustre.', 'Lo lunar-lacustre es lunar-lacustre.', 'corte'],
  ['un guion de los que no se parten es de la palabra', 'Lo físico\u2011\nquímico y Ana\u2011 Lucía.', 'Lo físico\u2011químico y Ana\u2011Lucía.', 'corte corte'],
  ['y aclara el de otra igual', 'Lo lunar\u2011\nlacustre es lunar-\nlacustre.', 'Lo lunar\u2011lacustre es lunar-lacustre.', 'corte corte'],
  ['tres trozos seguidos no se sabe', 'La mise-\nri-\ncordia de la rana.', 'La mise-\nri-\ncordia de la rana.', '', ['-\n', '-\n']],
  ['las reglas del español no valen en otra lengua', 'Dans le lac, un porte-\nclés est à toi, et la fon-\ndue.', 'Dans le lac, un porte-\nclés est à toi, et la fon-\ndue.', '', ['-\n', '-\n']],
  ['ni en una palabra de otra', `${LARGO} ${LARGO_2} un déjà-\nvu.`, `${LARGO} ${LARGO_2} un déjà-\nvu.`, '', ['-\n']],
  ['ni en unas siglas', 'La IBM-\npública y la CIA-\nlacustre.', 'La IBM-\npública y la CIA-\nlacustre.', '', ['-\n', '-\n']],
  ['escrita de las dos maneras no se sabe', 'Lo autolunar, lo auto-lunar y lo auto-\nlunar.', 'Lo autolunar, lo auto-lunar y lo auto-\nlunar.', '', ['-\n']],
  ['un guion entre dos nombres o dos números', 'Ana-\nLucía vivió en 1802-\n1865.', 'Ana-\nLucía vivió en 1802-\n1865.', '', ['\n', '\n']],
  ['partida en tres trozos: «quí» no es una palabra, pero el primer guion es suyo', 'Un cuaderno físico-\nquí-\nmico.', 'Un cuaderno físico-\nquí-\nmico.', '', ['-\n', '-\n']],
  ['aunque los dos primeros puedan ser de una sola', 'Un cuaderno auto-\nquí-\nmico.', 'Un cuaderno auto-\nquí-\nmico.', '', ['-\n', '-\n']],
  ['y dentro de un inciso con guiones', 'El lago -el del cuaderno auto-\nquí-\nmico- es azul.', 'El lago -el del cuaderno auto-\nquí-\nmico- es azul.', '', ['-\n', '-\n']],
  ['el guion que deja un PDF, si en otro sitio la palabra lo lleva', 'Lo auto-lunar y lo auto\ufffe\nlunar.', 'Lo auto-lunar y lo auto\ufffe\nlunar.', '', ['\ufffe\n']],
  ['en otra lengua no valen las reglas del español', 'The team-\nbuilding of the frog and the lake was an invention.', 'The team-\nbuilding of the frog and the lake was an invention.', '', ['-\n']],
  ['ni las que no fallan', 'The frog is a no-\nble one, and that is for the lake.', 'The frog is a no-\nble one, and that is for the lake.', '', ['-\n']],
  ['partida, con una línea en blanco en medio', 'Se le encogió el cora-\n\nzón a la rana.', 'Se le encogió el cora-\n\nzón a la rana.', '', ['-\n\n']],
  ['un guion delante de un número, detrás de otro o delante de unas comillas', 'El lago-\n19, el cuaderno 12-\nlunar y el pleito rana-\n«pez» de prueba.', 'El lago-\n19, el cuaderno 12-\nlunar y el pleito rana-\n«pez» de prueba.', '', ['\n', '\n', '\n']],
  ['un guion que se queda abierto', 'En las fábulas de este lago azul, lo que se llama pre-\ny poslunar es un invento.', 'En las fábulas de este lago azul, lo que se llama pre- y poslunar es un invento.', 'salto'],
  ['un guion que se queda abierto, en renglones cortos', 'Lo pre-\ny lo poslunar son inventos.\nTambién lo pre-\ny poslacustre.', 'Lo pre-\ny lo poslunar son inventos.\nTambién lo pre-\ny poslacustre.', '', ['\n', '\n', '\n']],
  ['un guion opcional al final del renglón', 'La linter\u00ad\nna y la lámpa\u00ad\u200b \nra.', 'La linterna y la lámpara.', 'corte corte'],
  ['los saltos ya perdidos: queda el guion y un espacio', 'El cora- zón de la pa- drina, pre- y poslunar, y Ana- Lucía.', 'El corazón de la pa- drina, pre- y poslunar, y Ana- Lucía.', 'corte', ['- ']],
  ['la raya no parte palabras', 'La rana —decía\nel autor– cruzó el lago –\nque no existe— de noche.', 'La rana —decía\nel autor– cruzó el lago –\nque no existe— de noche.', '', ['\n', '\n']],
  ['un guion en vez de raya', 'El lago -dice el autor- es pequeño, y -añade- no tiene ranas; solo cora- zones.', 'El lago -dice el autor- es pequeño, y -añade- no tiene ranas; solo cora- zones.', '', ['- ']],
  ['tras un inciso con guiones, los saltos perdidos: solo se une lo que no puede ser otra cosa', 'El lago -dice el autor- es de la rana. Una linterna es una lin- terna de buen cora- zón.', 'El lago -dice el autor- es de la rana. Una linterna es una lin- terna de buen corazón.', 'corte', ['- ']],
  ['tras un inciso con guiones, los renglones', 'El lago -dice el autor- es de la rana. Una linterna es una lin-\nterna de buen cora-\nzón.', 'El lago -dice el autor- es de la rana. Una linterna es una linterna de buen corazón.', 'corte corte'],
  ['un inciso con guiones y una palabra partida dentro', 'El lago -que tiene buen cora-\nzón- es pequeño.', 'El lago -que tiene buen corazón- es pequeño.', 'corte'],
  ['un inciso con rayas, aunque lo cierre una detrás de unas comillas, no deja dudas', 'El lago –dice «Ana»–, es de la rana. Una linterna es una lin-\nterna.', 'El lago –dice «Ana»–, es de la rana. Una linterna es una linterna.', 'corte'],
  ['ni las marcas de una lista', 'Hacen falta:\n- una linterna\n- otra lin-\nterna.', 'Hacen falta:\n- una linterna\n- otra linterna.', 'corte'],
  ['un inciso que se cierra delante de un signo, al final de un renglón', 'La rana del lago inventado -dice Ana, que salta más-\nº de lo que canta. Una linterna es una lin-\nterna.', 'La rana del lago inventado -dice Ana, que salta más- º de lo que canta. Una linterna es una linterna.', 'salto corte'],
  ['letras pegadas en una', 'La conﬁanza del oﬁcio, la ﬂor y el eﬂuvio ﬁcticio, y Œdipe.', 'La confianza del oficio, la flor y el efluvio ficticio, y Œdipe.', 'letras letras letras letras letras'],
  ['las tildes sueltas se quedan como estaban', 'La la\u0301mpara  del cora-\nzo\u0301n.', 'La la\u0301mpara del corazo\u0301n.', 'espacio corte'],
  // De una página web
  ['párrafos separados por una línea', 'La rana salta.\n\nEl lago espera.', 'La rana salta.\n\nEl lago espera.', ''],
  ['párrafos sin línea en blanco', `${LARGO} ${LARGO_2} ${LARGO_3}\nLa rana, en cambio, no dice nada.\n«Es una lástima», añade el autor.`, `${LARGO} ${LARGO_2} ${LARGO_3}\nLa rana, en cambio, no dice nada.\n«Es una lástima», añade el autor.`, ''],
  ['un párrafo entero en cada renglón, y uno sin punto final', `${LARGO} ${LARGO_2} su vida\nla rana, en cambio, no dice nada.`, `${LARGO} ${LARGO_2} su vida\nla rana, en cambio, no dice nada.`, '', ['\n']],
  ['un título y su párrafo', `Lo que cuenta la rana\n${LARGO}\n${LARGO_2}\n${LARGO_3}`, `Lo que cuenta la rana\n${LARGO} ${LARGO_2} ${LARGO_3}`, 'salto salto', ['\n']],
  ['un título, una línea en blanco y su párrafo', 'La canción de la rana\n\nLa rana salta.', 'La canción de la rana\n\nLa rana salta.', ''],
  ['un enlace en su propio renglón: ahí no va un espacio', 'El lago (\nficticio\n) espera a la rana verde, que canta en la\norilla azul\n. Nadie mira.', 'El lago (\nficticio\n) espera a la rana verde, que canta en la\norilla azul\n. Nadie mira.', '', ['\n', '\n', '\n', '\n']],
  ['un enlace en su propio renglón, entre otros largos', 'El lago (\nficticio\n) espera a la rana verde, que canta de noche en la\norilla azul\n. Nadie mira.', 'El lago (\nficticio\n) espera a la rana verde, que canta de noche en la orilla azul\n. Nadie mira.', 'salto', ['\n', '\n', '\n']],
  ['ni tras una barra, unas comillas que se abren o la raya de unos años', 'La rana y/\no el pez de la\norilla «\nficticia», de 1802–\n1865.', 'La rana y/\no el pez de la\norilla «\nficticia», de 1802–\n1865.', '', ['\n', '\n', '\n', '\n']],
  ['espacios raros', 'La\u00a0rana\u2009de  prueba\t—\u202fdice\u3000—\u00a0 salta.', 'La rana de prueba — dice — salta.', 'espacio espacio espacio espacio espacio espacio espacio'],
  ['lo que no se ve', '\ufeffLa ra\u00adna de prue\u200bba\u2060, salta\u200e.', 'La rana de prueba, salta.', 'invisible invisible invisible invisible invisible'],
  ['muchas líneas en blanco', 'La rana salta.\n \n\n\nEl lago espera.', 'La rana salta.\n\nEl lago espera.', 'lineas'],
  ['una lista con sus marcas', 'Hacen falta:\n• una lámpara;\n• un lago,\n• y una rana', 'Hacen falta:\n• una lámpara;\n• un lago,\n• y una rana', ''],
  ['una lista sin marcas', 'Hacen falta:\nuna lámpara;\nun lago;\ny una rana.', 'Hacen falta:\nuna lámpara;\nun lago;\ny una rana.', ''],
  ['una lista sin marcas detrás de un punto y seguido', 'Se hace así. Primero:\nponer la lámpara\nllenar el lago\nesperar a la rana', 'Se hace así. Primero:\nponer la lámpara\nllenar el lago\nesperar a la rana', '', ['\n', '\n']],
  ['una lista con letras', 'a) una lámpara\nb) un lago\nc) una rana', 'a) una lámpara\nb) un lago\nc) una rana', ''],
  ['con números', '1. una lámpara\n2) un lago\n(3) una rana', '1. una lámpara\n2) un lago\n(3) una rana', ''],
  ['con números romanos', 'I. una lámpara\nII. un lago\niii) una rana', 'I. una lámpara\nII. un lago\niii) una rana', ''],
  ['una lista sin puntuación', 'Hacen falta\n- Una lámpara\n- Un lago\n- Una rana', 'Hacen falta\n- Una lámpara\n- Un lago\n- Una rana', '', ['\n']],
  ['párrafos numerados', '12. La rana salta.\n13. El lago espera.\n14. Nadie mira.', '12. La rana salta.\n13. El lago espera.\n14. Nadie mira.', ''],
  ['un diálogo', '—¿Quién salta?\n—La rana.\n—¡Qué lástima!', '—¿Quién salta?\n—La rana.\n—¡Qué lástima!', ''],
  ['unos versos: no se sabe, y se dejan', 'Lámpara pequeña\nque alumbras la orilla\nsin que nadie vea\ntu sombra amarilla.', 'Lámpara pequeña\nque alumbras la orilla\nsin que nadie vea\ntu sombra amarilla.', '', ['\n', '\n', '\n']],
  ['unos versos con un punto en medio de uno', 'No quiero más. Adiós, orilla mía,\nadiós, rana que cantas cada día\nsobre la piedra fría.', 'No quiero más. Adiós, orilla mía,\nadiós, rana que cantas cada día\nsobre la piedra fría.', '', ['\n', '\n']],
  ['unos versos: una palabra partida en medio de uno no dice que sean de una página', 'Lámpara vieja del buen cora- zón, que alumbras la orilla azul\nsin que nadie te vea,\nni te oiga la rana,\nescucha mi canción.',
    'Lámpara vieja del buen corazón, que alumbras la orilla azul\nsin que nadie te vea,\nni te oiga la rana,\nescucha mi canción.', 'corte', ['\n', '\n', '\n']],
  ['ni si la palabra lleva su guion', 'Lámpara lunar-lacustre, que eres también lunar- lacustre de noche\nsin que nadie te vea,\nni te oiga la rana,\nescucha mi canción.',
    'Lámpara lunar-lacustre, que eres también lunar-lacustre de noche\nsin que nadie te vea,\nni te oiga la rana,\nescucha mi canción.', 'corte', ['\n', '\n', '\n']],
  ['unos versos, uno acabado en «que»', 'Lámpara pequeña, que\nalumbras la orilla\nsin que nadie vea\ntu sombra amarilla.', 'Lámpara pequeña, que\nalumbras la orilla\nsin que nadie vea\ntu sombra amarilla.', '', ['\n', '\n', '\n']],
  ['unos versos cortos, entre otros renglones largos', `${LARGO}\n${LARGO_2} una canción:\nLámpara pequeña, que\nalumbras la orilla\ncomo una pestaña.\n${LARGO}\n${LARGO_3}`,
    `${LARGO} ${LARGO_2} una canción:\nLámpara pequeña, que\nalumbras la orilla\ncomo una pestaña.\n${LARGO} ${LARGO_3}`, 'salto salto', ['\n', '\n', '\n']],
  ['unos versos con comas y mayúsculas', 'Lámpara pequeña,\nQue alumbras la orilla,\nSin que nadie vea\nTu sombra amarilla.', 'Lámpara pequeña,\nQue alumbras la orilla,\nSin que nadie vea\nTu sombra amarilla.', '', ['\n', '\n', '\n']],
  ['unos versos largos', 'Lámpara que en la orilla del lago inventado alumbras,\nque sin que nadie te vea nos guías por la noche negra,\nque nunca te has apagado aunque soplara el viento,\nescucha la canción de la rana.',
    'Lámpara que en la orilla del lago inventado alumbras,\nque sin que nadie te vea nos guías por la noche negra,\nque nunca te has apagado aunque soplara el viento,\nescucha la canción de la rana.', '', ['\n', '\n', '\n']],
  ['unos versos larguísimos y de medidas distintas', 'Lámpara que en la orilla del lago inventado alumbras siempre\ncuando los pescadores de mentira recogen las redes y los remos vacíos\nsin que nadie te vea guías la noche más larga y negra\ny cantan a lo lejos todas las ranas inventadas de la otra orilla azul\nhasta que vuelve la barca del que nunca ha pescado nada\ny se apaga despacio la última luz del puerto ficticio.',
    'Lámpara que en la orilla del lago inventado alumbras siempre\ncuando los pescadores de mentira recogen las redes y los remos vacíos\nsin que nadie te vea guías la noche más larga y negra\ny cantan a lo lejos todas las ranas inventadas de la otra orilla azul\nhasta que vuelve la barca del que nunca ha pescado nada\ny se apaga despacio la última luz del puerto ficticio.', '', ['\n', '\n', '\n', '\n', '\n']],
  ['unos versos de medidas distintas', 'Salta la rana\npor la orilla del lago inventado\nsin mirar\ncómo se apaga la lámpara\ndel pescador', 'Salta la rana\npor la orilla del lago inventado\nsin mirar\ncómo se apaga la lámpara\ndel pescador', '', ['\n', '\n', '\n', '\n']],
  ['unos versos en medio de un párrafo', `${LARGO}\n${LARGO_2} una canción:\nLámpara pequeña\nque alumbras la orilla\ncomo una pestaña.\nY así, según cuentan los que nunca han pasado por allí, acaba la canción de los\npescadores.`,
    `${LARGO} ${LARGO_2} una canción:\nLámpara pequeña\nque alumbras la orilla\ncomo una pestaña.\nY así, según cuentan los que nunca han pasado por allí, acaba la canción de los pescadores.`, 'salto salto', ['\n', '\n', '\n']],
  ['números de nota pegados', 'La rana12 salta,3 «el lago»7 espera.45 Nadie[8] mira (ni oye)9. Fin²³.', 'La rana12 salta,3 «el lago»7 espera.45 Nadie[8] mira (ni oye)9. Fin²³.', '', ['12', '3', '7', '45', '[8]', '9', '²³']],
  ['el número con que empieza una nota o un versículo', '12Cuentan que la rana salta. 13También el lago.', '12Cuentan que la rana salta. 13También el lago.', '', ['12', '13']],
  ['números que no son de nota', 'En el cap.3, p.12 y n.º 4 de 1998 (12), a 3 km2 del lago, 1,5 m² y 10²; Lucas 1,3-4; Lucas1,3; canto12:3; arts.4 y 5; 1de ellos; siglo XX, 2ª ed., A4 y 3D.', 'En el cap.3, p.12 y n.º 4 de 1998 (12), a 3 km2 del lago, 1,5 m² y 10²; Lucas 1,3-4; Lucas1,3; canto12:3; arts.4 y 5; 1de ellos; siglo XX, 2ª ed., A4 y 3D.', ''],
  ['unos versos en una columna estrecha, tras un renglón que acaba en «de»', 'La rana de prueba salta de\nuna orilla a la otra, y su can-\nción inventada dice así:\nLámpara pequeña que alumbras\nla orilla del lago azul\nsin que nadie te haya visto.\nY después se calla.',
    'La rana de prueba salta de una orilla a la otra, y su canción inventada dice así:\nLámpara pequeña que alumbras\nla orilla del lago azul\nsin que nadie te haya visto.\nY después se calla.', 'salto corte', ['\n', '\n', '\n', '\n']],
  ['otro guion, que se ve igual', 'El cora\u2010\nzón de la rana.', 'El corazón de la rana.', 'corte'],
  // De un procesador de textos o de un teléfono
  ['ya limpio, con saltos de Windows', 'La rana salta.\r\nEl lago espera.\r\n\r\nNadie mira.', 'La rana salta.\r\nEl lago espera.\r\n\r\nNadie mira.', ''],
  ['uno que no se ve y ocupa dos sitios, y otro detrás', 'La l\u{e0041}ám\u00adpara salta.', 'La lámpara salta.', 'invisible invisible'],
  ['dos espacios tras el punto y un tabulador', 'La rana salta.  El lago espera.\n\tNadie mira.', 'La rana salta. El lago espera.\nNadie mira.', 'espacio renglon'],
  ['otros saltos de línea', 'La rana salta.\vEl lago espera.\u2028Nadie mira.\u2029Fin.', 'La rana salta.\nEl lago espera.\nNadie mira.\n\nFin.', 'renglon renglon renglon'],
  ['solo sobra algo al principio y al final: lo quita la app al guardar', '\n  La rana salta. \n', '\n  La rana salta. \n', ''],
  ['al principio y al final, si hay algo más', '\n  La rana  salta. \n', 'La rana salta.', 'borde espacio borde'],
  ['otros alfabetos', 'En esta fábula salen, escritas a mano, la palabra שָׁלוֹם y la\npalabra λύχνος.', 'En esta fábula salen, escritas a mano, la palabra שָׁלוֹם y la palabra λύχνος.', 'salto'],
  ['lo que no se ve, pero hace falta', 'La rana ❤\ufe0f  salta con 👩\u200d🌾 y \u200fשלום\u200f\u00a0al\u00adto.', 'La rana ❤\ufe0f salta con 👩\u200d🌾 y \u200fשלום\u200f alto.', 'espacio espacio invisible'],
  ['lo de un emoji, sin otra escritura en el texto', 'La rana ❤\ufe0f  salta.', 'La rana ❤\ufe0f salta.', 'espacio'],
  ['una marca que hace falta, suelta entre dos espacios', 'La palabra שלום \u200f שלום.', 'La palabra שלום \u200f שלום.', ''],
  ['una marca que hace falta, detrás de un espacio raro', 'La palabra\u00a0\u200fשלום.', 'La palabra \u200fשלום.', 'espacio'],
  ['el espacio de la escritura china no es una letra: lo que no se ve sigue sobrando', 'La\u3000rana\u200e salta.', 'La rana salta.', 'espacio invisible'],
  ['ni hace falta lo que no se ve de una lengua que no está', 'La rana\u061c salta.', 'La rana salta.', 'invisible'],
  ['nada', '', '', ''],
  ['solo espacios', ' \n ', ' \n ', ''],
]

describe('textos con la forma de lo que se pega', () => {
  it.each(CASOS.map((caso) => [caso[0], caso] as const))('%s', (_, [, pegado, limpio, cambia, dudas = []]) => {
    const limpieza = limpiarTexto(pegado)
    expect(limpieza.limpio).toBe(limpio)
    expect(limpieza.cambios.map((c) => c.clase).join(' ')).toBe(cambia)
    expect(limpieza.dudas.map((d) => limpio.slice(d.inicio, d.fin))).toEqual(dudas)
    comprobar(pegado, limpieza)
    comprobarOpciones(pegado, limpieza)
  })

  it('son más de 40', () => expect(CASOS.length).toBeGreaterThan(40))

  it.each(['y', 'e', 'o', 'u', 'ni'])('un guion que se queda abierto delante de «%s» no se toca', (suelta) => {
    const texto = `Lo pre- ${suelta} poslunar.`
    expect(limpiarTexto(texto)).toEqual({ limpio: texto, cambios: [], dudas: [] })
  })
})

// ---------------------------------------------------------------------------
// El guion que cierra un inciso
// ---------------------------------------------------------------------------

describe('el guion que cierra un inciso no une dos palabras', () => {
  const unEspacio = (texto: string) => texto.replace(/\s+/g, ' ')

  /** «|», el guion del final: con un espacio detrás o con un salto, que son dos pruebas. */
  const INCISOS = [
    // Las dos juntas están en otro sitio del texto.
    'El sapo -que no es ningún señor| es bajito, y no hay otros señores en el lago.',
    'Esto dice -por ser una vieja ley| es clara la rana: las leyes del lago cansan.',
    'El sapo -que nunca ha estado en Roma| no canta, y el romano tampoco.',
    'El sapo -que tiene una idea| les canta, y sus ideales no se oyen.',
    '-La rana de Roma| no salta, y el romano tampoco.',
    '«-La rana de Roma| no salta», dijo el romano.',
    'La rana canta. -Eso dicen en Roma| no es verdad, dijo el romano.',
    'El sapo \u2010que nunca ha estado en Roma\u2010| no canta, y el romano tampoco.',
    'El sapo \u2011que nunca ha estado en Roma\u2011| no canta, y el romano tampoco.',
    'El sapo - que nunca ha estado en Roma| no canta, y el romano tampoco.',
    // O con su guion.
    'El hombre-rana salta. El lago -dijo un hombre| rana no tiene ninguna.',
    // La primera acaba en «m».
    'El hijo de Lucas -que no era Abraham| preguntó por la rana.',
    'El autor -un tal Lacus Fictum| propone otra cosa.',
    'El autor -citado en un vademécum| propone otra cosa.',
    // Lleva una tilde que las reglas no piden.
    'La rana -de la que huí| por fin calla.',
    'El lago -que fue constituído| por la rana es pequeño.',
    'El sapo -que se llama Luís| por la tarde duerme.',
    'El sapo -que se llama Ruíz| por la tarde duerme.',
    'El sapo -que se llama Juán| por la tarde duerme.',
    // Lo abre una raya: algunos procesadores de texto cambian solo el primer guion.
    'El sapo –que nunca ha estado en Roma| no canta, y el romano tampoco.',
    'El sapo —que nunca ha estado en Roma| no canta, y el romano tampoco.',
    'El sapo –que nunca ha estado en Roma| no canta, y el romano –que sí ha estado– tampoco.',
  ].map((texto) => (texto.includes('\u2010') || texto.includes('\u2011') ? texto.replace('|', '') : texto.replace('|', '-')))

  it.each(INCISOS)('en el mismo renglón: %j', (texto) => {
    const limpieza = limpiarTexto(texto)
    expect(limpieza.limpio).toBe(texto)
    comprobar(texto, limpieza)
    comprobarOpciones(texto, limpieza)
  })

  it.each(INCISOS.map((texto) => texto.replace(/(\p{L}{3,}[-\u2010\u2011]) /u, '$1\n')))('al final de uno: %j', (texto) => {
    const limpieza = limpiarTexto(texto)
    expect(limpieza.limpio).toBe(texto)
    comprobar(texto, limpieza)
    comprobarOpciones(texto, limpieza)
    // Se pregunta, y una de las respuestas es la buena: quitar solo el salto.
    const [duda, ...mas] = limpieza.dudas
    expect(mas).toEqual([])
    expect(duda!.opciones.map((opcion) => resolverDuda(limpieza, opcion).limpio)).toContain(unEspacio(texto))
  })

  it.each([
    'que nunca ha estado en Roma- no canta, y el romano tampoco.',
    '«que nunca ha estado en Roma- no canta», y el romano tampoco.',
    'que nunca ha estado en Roma-\nno canta, y el romano tampoco.',
  ])('lo que empieza en minúscula puede venir de dentro de uno: %j', (texto) => {
    const limpieza = limpiarTexto(texto)
    expect(limpieza.limpio).toBe(texto)
    expect(limpieza.dudas.map((d) => d.clase)).toEqual(['guion'])
    comprobar(texto, limpieza)
  })
  it('y se une lo que no puede ser otra cosa', () => expect(limpiarTexto('que tiene buen cora-\nzón, y una can- ción').limpio).toBe('que tiene buen corazón, y una canción'))

  it('el que deja un PDF dentro de una palabra no lo cierra', () => {
    const texto = 'El sapo -que nunca ha visto lo físico\ufffequímico de Roma-\nno canta, y el romano tampoco.'
    expect(limpiarTexto(texto).limpio).toBe(texto)
  })

  it('si lo que sigue es un signo, al quitar el salto queda un espacio', () => {
    const texto = 'La rana -así lo dijo Lucas-\n«vuelve» al lago.'
    const limpieza = limpiarTexto(texto)
    expect(limpieza.limpio).toBe(texto)
    expect(limpieza.dudas.map((d) => resolverDuda(limpieza, d.opciones[0]!).limpio)).toEqual([unEspacio(texto)])
    expect(limpiarTexto(`${LARGO} mentira -así lo dijo Lucas-\n«vuelven» al lago.`).limpio).toBe(`${LARGO} mentira -así lo dijo Lucas- «vuelven» al lago.`)
  })
})

// ---------------------------------------------------------------------------
// Cuándo se ve que una frase viene de una página
// ---------------------------------------------------------------------------

describe('los saltos de una frase larga, según lo que mide y en qué acaba cada renglón', () => {
  /** «rana rana ras»: un renglón de tantas letras, con lo que lleve al final. */
  const de = (letras: number, final = '') => `${'rana '.repeat(40).slice(0, letras - final.length - 1)}s${final}`
  const FRASES: readonly (readonly [que: string, renglones: readonly string[], quedan: readonly number[]])[] = [
    ['todos llenos', [de(80), de(80), de(80), de(20)], []],
    ['uno de tres cuartos', [de(80), de(80), de(56), de(80), de(80), de(20)], []],
    ['uno de menos: ese salto lo puso alguien', [de(80), de(80), de(55), de(80), de(80), de(20)], [2]],
    ['uno de cada cinco, algo corto', [de(80), de(63), de(80), de(80), de(80), de(20)], []],
    ['dos de cada seis, algo cortos: pueden ser versos', [de(80), de(63), de(80), de(63), de(80), de(80), de(20)], [0, 1, 2, 3, 4, 5]],
    ['si les falta muy poco, no son cortos', [de(80), de(64), de(80), de(64), de(80), de(64), de(20)], []],
    ['dos de cada seis, con una coma', [de(80), de(80, ','), de(80), de(80, ','), de(80), de(80), de(20)], []],
    ['tres de cada seis, con una coma: pueden ser versos', [de(80, ','), de(80, ','), de(80), de(80, ','), de(80), de(80), de(20)], [0, 1, 2, 3, 4, 5]],
    ['dos de tres, con una coma', [de(80, ','), de(80, ','), de(80), de(20)], [0, 1, 2]],
    ['con muchas comas, pero uno de cada cinco acaba en «de»', [de(80, ','), de(80, ','), de(80, ','), de(80, ' de'), de(80), de(20)], []],
    ['y si es uno de cada seis, no basta', [de(80, ','), de(80, ','), de(80, ','), de(80, ' de'), de(80), de(80), de(20)], [0, 1, 2, 3, 4, 5]],
  ]
  it.each(FRASES)('%s', (_, renglones, quedan) => {
    const { limpio, dudas } = limpiarTexto(renglones.join('\n'))
    expect(limpio).toBe(renglones.map((r, i) => (i === 0 ? r : `${quedan.includes(i - 1) ? '\n' : ' '}${r}`)).join(''))
    expect(dudas).toHaveLength(quedan.length)
  })
})

// ---------------------------------------------------------------------------
// Un guion que no se ve
// ---------------------------------------------------------------------------

describe('un guion que no se ve no se quita sin preguntar donde puede ser de verdad', () => {
  /** Lo pegado; y, por cada duda, cómo queda el texto con cada una de sus respuestas. */
  const ESCONDIDO: readonly (readonly [que: string, pegado: string, ...respuestas: (readonly string[])[]])[] = [
    ['entre dos números', 'Obra Ficticia 1,1\u00ad4.', ['Obra Ficticia 1,1-4.', 'Obra Ficticia 1,14.']],
    ['entre dos años', 'Vivió de 1545\u00ad1563 en el lago.', ['Vivió de 1545-1563 en el lago.', 'Vivió de 15451563 en el lago.']],
    ['entre una letra y un número', 'La sala A\u00ad4 del lago.', ['La sala A-4 del lago.', 'La sala A4 del lago.']],
    ['el que no se parte de Word, en una referencia', 'Así en Lucas 1,3\u001e4.', ['Así en Lucas 1,3-4.', 'Así en Lucas 1,34.']],
    ['el que no se parte de Word, en una palabra', 'Lo físico\u001equímico de la rana.', ['Lo físico-químico de la rana.', 'Lo físicoquímico de la rana.']],
    ['el opcional de Word, entre dos años', 'Vivió de 1545\u001f1563.', ['Vivió de 1545-1563.', 'Vivió de 15451563.']],
    ['tras un espacio', 'El lago \u00adazul.', ['El lago -azul.', 'El lago azul.']],
    ['delante de un espacio', 'El lago\u00ad azul.', ['El lagoazul.', 'El lago-azul.', 'El lago- azul.', 'El lago azul.']],
    ['delante de un espacio, aunque la palabra no pueda ser otra', 'El cora\u00ad zón de la rana.',
      ['El corazón de la rana.', 'El cora-zón de la rana.', 'El cora- zón de la rana.', 'El cora zón de la rana.']],
    ['los de un inciso', 'La rana \u00adasí lo dijo Lucas\u00ad volvió.', ['La rana -así lo dijo Lucas\u00ad volvió.', 'La rana así lo dijo Lucas\u00ad volvió.'],
      ['La rana \u00adasí lo dijo Lucas-volvió.', 'La rana \u00adasí lo dijo Lucasvolvió.', 'La rana \u00adasí lo dijo Lucas- volvió.', 'La rana \u00adasí lo dijo Lucas volvió.']],
    ['los de un inciso, delante de una coma', 'El lago \u00addice Ana\u00ad, es azul.', ['El lago -dice Ana\u00ad, es azul.', 'El lago dice Ana\u00ad, es azul.'], ['El lago \u00addice Ana-, es azul.', 'El lago \u00addice Ana, es azul.']],
    ['entre dos espacios', 'El lago \u00ad y la rana.', ['El lago - y la rana.', 'El lago y la rana.']],
    ['dos seguidos', 'El lago \u00ad \u00ad y la rana.', ['El lago - \u00ad y la rana.', 'El lago \u00ad y la rana.'], ['El lago \u00ad - y la rana.', 'El lago \u00ad y la rana.']],
    ['delante de un salto', 'El lago \u00ad\ny la rana.', ['El lago -\ny la rana.', 'El lago\ny la rana.'], ['El lago \u00ad y la rana.']],
    ['al final, tras un espacio', 'El lago \u00ad', ['El lago -', 'El lago']],
    ['detrás de unas comillas', 'Eso «dijo Lucas»\u00ad y volvió.', ['Eso «dijo Lucas»- y volvió.', 'Eso «dijo Lucas» y volvió.']],
    ['el que se queda abierto', 'Lo pre\u00ad y lo poslunar.', ['Lo pre- y lo poslunar.', 'Lo pre y lo poslunar.']],
    ['las marcas de una lista', '\u00ad una lámpara\n\u00ad un lago', ['- una lámpara\n\u00ad un lago', 'una lámpara\n\u00ad un lago'], ['\u00ad una lámpara\n- un lago', '\u00ad una lámpara\nun lago']],
    ['al empezar', '\u00adEso dice.', ['-Eso dice.', 'Eso dice.']],
    ['por encima de una línea en blanco', 'La cora\u00ad\n\nzón de la rana.', ['La corazón de la rana.', 'La cora-zón de la rana.']],
    ['entre dos números, al final de un renglón', 'Vivió de 1802\u00ad\n1865.', ['Vivió de 1802-1865.', 'Vivió de 18021865.']],
    ['delante de un nombre, al final de un renglón', 'Lo dijo Ana\u00ad\nLucía, la de 1802\u00ad1865.', ['Lo dijo Ana-Lucía, la de 1802\u00ad1865.', 'Lo dijo AnaLucía, la de 1802\u00ad1865.'], ['Lo dijo Ana\u00ad\nLucía, la de 1802-1865.', 'Lo dijo Ana\u00ad\nLucía, la de 18021865.']],
    ['dentro de una palabra, si otro del mismo texto es de verdad', 'De 1545\u00ad1563, lo lunar\u00adlacustre.', ['De 1545-1563, lo lunar\u00adlacustre.', 'De 15451563, lo lunar\u00adlacustre.'],
      ['De 1545\u00ad1563, lo lunarlacustre.', 'De 1545\u00ad1563, lo lunar-lacustre.']],
    ['el que deja un PDF, entre dos números y tras un espacio', 'De 1545\ufffe1563, el lago \ufffeazul.', ['De 1545-1563, el lago \ufffeazul.', 'De 15451563, el lago \ufffeazul.'],
      ['De 1545\ufffe1563, el lago -azul.', 'De 1545\ufffe1563, el lago azul.']],
  ]

  it.each(ESCONDIDO.map((caso) => [caso[0], caso] as const))('%s', (_, [, pegado, ...respuestas]) => {
    const limpieza = limpiarTexto(pegado)
    expect(limpieza).toMatchObject({ limpio: pegado, cambios: [] })
    expect(limpieza.dudas.map((duda) => duda.opciones.map((opcion) => resolverDuda(limpieza, opcion).limpio))).toEqual(respuestas)
    comprobar(pegado, limpieza)
    comprobarOpciones(pegado, limpieza)
  })

  it.each([
    ['dentro de una palabra, junto a un signo o al final', 'La ra\u00adna, el lá\u001fpiz\u00ad, y la (\u00adlámpara\u00ad)\u00ad', 'La rana, el lápiz, y la (lámpara)'],
    ['al final de un renglón, entre dos palabras', 'La pa\u00ad\ndrina y el cora\u001f \nzón.', 'La padrina y el corazón.'],
    ['el que no se parte de Word, al final de un renglón, es de la palabra', 'Lo lunar\u001e\nlacustre.', 'Lo lunar\u2011lacustre.'],
    ['si otro del mismo texto es de verdad, la palabra que no puede ser otra', 'La rana -de 1802- de buen cora\u00ad\nzón y cora\u00adzón. Son 2.', 'La rana -de 1802- de buen corazón y corazón. Son 2.'],
  ])('sobra: %s', (_, pegado, limpio) => {
    const limpieza = limpiarTexto(pegado)
    expect(limpieza).toMatchObject({ limpio, dudas: [] })
    comprobar(pegado, limpieza)
  })

  it('si no hay nada más, sobra', () => expect(limpiarTexto('\u00ad')).toMatchObject({ limpio: '', dudas: [] }))

  it('si otro del mismo texto es de verdad, solo se une la palabra que no puede ser otra', () => {
    const limpieza = limpiarTexto('De 1545\u00ad1563, el cora\u00ad\nzón, la can\u00adción y la pa\u00ad\ndrina.')
    expect(limpieza.limpio).toBe('De 1545\u00ad1563, el corazón, la canción y la pa\u00ad\ndrina.')
    expect(limpieza.dudas.map((duda) => duda.opciones.map((opcion) => opcion.boton))).toEqual([['Es «1545-1563»', 'Es «15451563»'], ['Es «padrina»', 'Es «pa-drina»']])
  })

  it.each([
    ['delante de un espacio', 'El lago\u00ad azul'],
    ['detrás de un espacio', 'El \u00adlago'],
    ['entre dos números', 'De 1545\u00ad1563'],
    ['entre dos números de dos renglones', 'De 1545\u00ad\n1563'],
  ])('si hay uno %s, los demás también pueden ser de verdad', (_, otro) => {
    expect(limpiarTexto(`${otro}, la pa\u00ad\ndrina.`).limpio).toBe(`${otro}, la pa\u00ad\ndrina.`)
  })
  it.each([
    ['encima de una línea en blanco', 'La cora\u00ad\n\nzón'],
    ['al empezar', '\u00adEso'],
    ['de los que no se parten, de Word', 'En Lucas 1,3\u001e4'],
  ])('uno %s no dice nada de los demás', (_, otro) => {
    expect(limpiarTexto(`${otro}, la pa\u00ad\ndrina.`).limpio).toBe(`${otro}, la padrina.`)
  })
})

// ---------------------------------------------------------------------------
// Al azar
// ---------------------------------------------------------------------------

const PALABRAS =
  'la rana salta de una orilla a la otra y el lago que no existe espera con su lámpara Lucas Papa Ficticio cora zón ción áni mas mos ña rro corazón físico químico tiem po ora ciones ración oración miseri cordia CAN CIÓN Ana auto lunar conﬁanza ﬂor oﬁcio cami\u0301n ni\u0303o está más fé dió pre XXI λόγος'.split(' ')
const NUMEROS = ['1', '12', '3', '448', '1998', '²', '¹²', '[7]', '(12)', '(9)', '10']
const SIGNOS = ['.', ',', ';', ':', '...', '…', '[…]', '«', '»', '“', '”', '(', ')', '¿', '?', '—', '–', '-', '•', '*', '/', '%', 'º', '’']
const HUECOS: [string, number][] = [
  [' ', 40], ['\n', 14], ['', 9], ['-\n', 7], ['-', 3], ['- ', 3], ['  ', 3], ['\n\n', 3], [' \n', 2], ['\r\n', 2], ['\u00ad\n', 2], ['\u00ad', 2], ['\u200b', 2], ['\u00a0', 2],
  ['\ufeff', 1], ['\t', 1], ['\u2009', 1], ['\u2028', 1], ['\u2029', 1], ['\v', 1], ['\f', 1], ['\u0085', 1], ['\n \n\n', 1], ['-\u200b\n', 1], ['\u00ad \n', 1], ['\u2010\n', 1], ['\u200e \u00ad', 1],
  ['\ufffe', 1], ['\ufffe\n', 1], ['\u2011', 1], ['\u2011\n', 1], ['\u0002\n', 1], ['\u0002', 1],
  ['\u00ad ', 1], [' \u00ad ', 1], ['\u00ad \u00ad', 1], ['\n\u00ad', 1], ['\u00ad\n\n', 1], ['\u00ad\u00ad', 1], [' \ufffe', 1], ['\ufffe ', 1], ['\u001e', 1], ['\u001e\n', 1], ['\u001e ', 1], ['\u001f\n', 1],
]

describe('textos al azar', () => {
  it('en 20 000, ninguna palabra, tilde, número ni signo cambia; la lista se deshace entera; y lo limpio no se vuelve a limpiar', () => {
    const az = crearAzar(20270101)
    const bolsaCon = (espacios: number) => HUECOS.flatMap(([hueco, peso]) => Array<string>(hueco === ' ' ? espacios : peso).fill(hueco))
    const [normal, deRenglonesLargos] = [bolsaCon(40), bolsaCon(400)]
    const cuenta: Record<string, number> = {}
    for (let vez = 0; vez < 20_000; vez++) {
      const largos = az.prob(0.2)
      const bolsa = largos ? deRenglonesLargos : normal
      let texto = az.prob(0.1) ? az.elige(bolsa) : ''
      for (let i = 1 + az.entero(largos ? 90 : az.prob(0.2) ? 40 : 12); i > 0; i--) {
        texto += az.prob(0.8) ? az.elige(PALABRAS) : az.elige(az.prob(0.3) ? NUMEROS : SIGNOS)
        if (i > 1 || az.prob(0.2)) texto += az.elige(bolsa)
      }
      const limpieza = limpiarTexto(texto)
      try {
        comprobar(texto, limpieza)
        if (vez % 10 === 0) comprobarOpciones(texto, limpieza)
      } catch (error) {
        throw new Error(`Falla con ${JSON.stringify(texto)}`, { cause: error })
      }
      for (const { clase } of [...limpieza.cambios, ...limpieza.dudas.map((d) => ({ clase: `duda: ${d.clase}` }))]) cuenta[clase] = (cuenta[clase] ?? 0) + 1
    }
    // Y han salido de todas las clases, muchas veces.
    for (const clase of ['salto', 'corte', 'invisible', 'espacio', 'letras', 'duda: guion', 'duda: salto', 'duda: nota']) expect(cuenta[clase], clase).toBeGreaterThan(2_000)
  }, 60_000)

  it('y lo que no se ve pero hace falta, en hebreo o en un emoji, se queda', () => {
    const az = crearAzar(5)
    const palabras = ['שלום\u200f', '\u200fשלום', '❤\ufe0f', '👩\u200d🌾', 'la', 'rana', 'de', 'cora', 'zón', 'Lucas']
    const huecos = [' ', ' ', '  ', '\n', '\u00a0', '\n\n', '-\n', '\u00ad\n', ' \u200b', '. ']
    for (let vez = 0; vez < 3_000; vez++) {
      const texto = Array.from({ length: 2 + az.entero(9) }, () => az.elige(palabras) + az.elige(huecos)).join('') + 'שלום'
      const limpieza = limpiarTexto(texto)
      comprobar(texto, limpieza)
      expect(limpieza.limpio.match(/[\u200d\u200f\ufe0f]/g)).toEqual(texto.match(/[\u200d\u200f\ufe0f]/g))
    }
  })

  it('un texto ya limpio se queda como está, sin cambios ni dudas', () => {
    const az = crearAzar(7)
    const frase = () => {
      const palabras = Array.from({ length: 3 + az.entero(30) }, () => az.elige(['la', 'rana', 'salta', 'de', 'orilla', 'lunar-lacustre', '«lago»', 'que', '1998', 'Lucas', '—dice—', '(cf. n. 12)', 'cap. 3,', 'y']))
      return `La ${palabras.join(' ')} fin${az.elige(['.', '?', '.»', '…'])}`
    }
    for (let vez = 0; vez < 2_000; vez++) {
      const parrafo = () => Array.from({ length: 1 + az.entero(4) }, frase).join(' ')
      const texto = Array.from({ length: 1 + az.entero(4) }, parrafo).join(az.elige(['\n', '\n\n']))
      expect(limpiarTexto(texto)).toEqual({ limpio: texto, cambios: [], dudas: [] })
    }
  })
})

// ---------------------------------------------------------------------------
// Lo que decide el dueño
// ---------------------------------------------------------------------------

describe('resolver una duda', () => {
  const PEGADO = 'Un cuaderno  físico-\nquímico de la CIA-\nlacustre,\nsin tapas.12'

  it('hace lo elegido, deja las demás donde estaban y se sigue pudiendo deshacer todo', () => {
    const limpieza = limpiarTexto(PEGADO)
    expect(limpieza.limpio).toBe('Un cuaderno físico-\nquímico de la CIA-\nlacustre,\nsin tapas.12')
    expect(limpieza.dudas.map((d) => [d.clase, limpieza.limpio.slice(d.inicio, d.fin)])).toEqual([['guion', '-\n'], ['guion', '-\n'], ['salto', '\n'], ['nota', '12']])

    const [primera, segunda, tercera] = limpieza.dudas
    const sin = resolverDuda(limpieza, segunda!.opciones[1]!)
    expect(sin.limpio).toBe('Un cuaderno físico-\nquímico de la CIA-lacustre,\nsin tapas.12')
    expect(sin.dudas.map((d) => [d.clase, sin.limpio.slice(d.inicio, d.fin)])).toEqual([['guion', '-\n'], ['salto', '\n'], ['nota', '12']])
    expect(sin.cambios.map((c) => c.palabra ?? c.clase)).toEqual(['espacio', 'CIA-lacustre'])

    const todas = [primera!, tercera!].reduce((l, duda) => resolverDuda(l, duda.opciones[0]!), sin)
    expect(todas.limpio).toBe('Un cuaderno físicoquímico de la CIA-lacustre, sin tapas.12')
    expect(todas.dudas.map((d) => d.clase)).toEqual(['nota'])
    expect(resumenDeLimpieza(todas.cambios)).toBe(
      'Une 2 palabras partidas («físicoquímico» y «CIA-lacustre»); quita un salto de línea a mitad de frase; y deja un solo espacio donde había varios o uno raro. Ninguna palabra cambia.',
    )
    expect(deshacerLimpieza(todas)).toBe(PEGADO)
    expect(limpieza.limpio).toContain('físico-\nquímico') // la de antes no cambia
  })

  it('al resolver una, las otras hablan de lo que ha quedado', () => {
    const limpieza = limpiarTexto('La mise-\nri-\ncordia de la rana.')
    const botones = (l: Limpieza) => l.dudas.map((d) => d.opciones.map((o) => o.boton))
    expect(botones(limpieza)).toEqual([['Es «miseri»', 'Es «mise-ri»'], ['Es «ricordia»', 'Es «ri-cordia»']])

    const una = resolverDuda(limpieza, limpieza.dudas[0]!.opciones[0]!)
    expect(botones(una)).toEqual([['Es «misericordia»', 'Es «miseri-cordia»']])
    expect(una.dudas[0]!.frase).toBe('No se sabe si «miseri-cordia» lleva guion o es una palabra partida al final de un renglón. No se ha tocado.')

    const otra = resolverDuda(limpieza, limpieza.dudas[1]!.opciones[0]!)
    expect(botones(otra)).toEqual([['Es «misericordia»', 'Es «mise-ricordia»']])
    for (const [l, duda] of [[una, una.dudas[0]!], [otra, otra.dudas[0]!]] as const) {
      const { limpio, cambios } = resolverDuda(l, duda.opciones[0]!)
      expect(limpio).toBe('La misericordia de la rana.')
      expect(resumenDeLimpieza(cambios)).toBe('Une una palabra partida («misericordia»). Ninguna palabra cambia.')
    }

    // Y las de los saltos, también.
    const dos = limpiarTexto('La rana canta, lunar-\nlacustre\nde la orilla')
    const salto = (l: Limpieza) => l.dudas.find((d) => d.clase === 'salto')!.frase
    expect(salto(dos)).toMatch('entre «lacustre» y «de»')
    expect(salto(resolverDuda(dos, dos.dudas[0]!.opciones[0]!))).toMatch('entre «lunarlacustre» y «de»')
  })

  it('vale la opción tal como salió la primera vez, y se puede elegir otra cosa después', () => {
    const limpieza = limpiarTexto(PEGADO)
    const [primera, segunda] = limpieza.dudas
    const dos = resolverDuda(resolverDuda(limpieza, primera!.opciones[0]!), segunda!.opciones[1]!)
    expect(dos.limpio).toBe('Un cuaderno físicoquímico de la CIA-lacustre,\nsin tapas.12')
    expect(dos.dudas.map((d) => d.clase)).toEqual(['salto', 'nota'])

    const otra = resolverDuda(dos, primera!.opciones[1]!)
    expect(otra.limpio).toBe('Un cuaderno físico-químico de la CIA-lacustre,\nsin tapas.12')
    expect(otra.cambios).toHaveLength(dos.cambios.length)
    expect(deshacerLimpieza(otra)).toBe(PEGADO)
  })

  it.each([
    ['queda un espacio', 'Dos\nCartas\ninventadas\n… que nadie\n... lee.', 'Dos Cartas inventadas … que nadie ... lee.'],
    ['detrás de un guion, nada', 'El 12-\nV-\n1998, el lago-\n19 y el pleito rana-\n«pez».', 'El 12-V-1998, el lago-19 y el pleito rana-«pez».'],
    ['si el guion se queda abierto, sí', `${LARGO}\nlos textos pre-\ny poslunares recogen las redes y cuentan los peces de colores del cuaderno.`,
      `${LARGO} los textos pre- y poslunares recogen las redes y cuentan los peces de colores del cuaderno.`],
    ['ni junto a los signos que van pegados', 'El lago (\nficticio\n) espera y/\no mira, de 1802–\n1865, «\nsin nadie\n»\n.', 'El lago (ficticio) espera y/o mira, de 1802–1865, «sin nadie».'],
    ['ni tras un guion que va pegado', 'Vivió en 1545-\n[1563].', 'Vivió en 1545-[1563].'],
    ['con un paréntesis que se abre', `${LARGO} mentira (\nLucas y Ana) recogen las redes.`, `${LARGO} mentira (Lucas y Ana) recogen las redes.`],
  ])('al quitar un salto: %s', (_, pegado, limpio) => {
    let limpieza = limpiarTexto(pegado)
    for (let duda = limpieza.dudas[0]; duda; duda = limpieza.dudas[0]) limpieza = resolverDuda(limpieza, duda.opciones[0]!)
    expect(limpieza.limpio).toBe(limpio)
  })
})

// ---------------------------------------------------------------------------
// Lo que se le dice al dueño
// ---------------------------------------------------------------------------

describe('lo que se dice', () => {
  it('lo que cambia, contado', () => {
    const resumen = (texto: string) => resumenDeLimpieza(limpiarTexto(texto).cambios)
    expect(resumen('La rana salta.')).toBe('')
    expect(resumen('El cora-\nzón')).toBe('Une una palabra partida («corazón»). Ninguna palabra cambia.')
    expect(resumen('\ufeffLa  can-\nción del cora-\nzón de la rana inventada del lago y de la\nlámpara que se ha encendido en medio de la\nﬂor')).toBe(
      'Une 2 palabras partidas («canción» y «corazón»); quita 2 saltos de línea a mitad de frase; quita algo que no se ve en un sitio; deja un solo espacio donde había varios o uno raro; y separa dos letras que venían pegadas en una. Ninguna palabra cambia.',
    )
    expect(resumen('La\u200b  rana\u00a0de  la\u200b ﬂor\u200b ﬁna')).toBe(
      'Quita algo que no se ve en 3 sitios; deja un solo espacio en 2 sitios donde había varios o uno raro; y separa letras que venían pegadas en una en 2 sitios. Ninguna palabra cambia.',
    )
  })

  it.each([
    ['las líneas en blanco no son espacios', 'La rana salta.\n\n\n\nEl lago espera.', 'Quita líneas en blanco de más.'],
    ['ni si llevan algo que no se ve', 'La rana salta.\n\u200b\n\n\nEl lago espera.\n\n\nFin.', 'Quita líneas en blanco de más en 2 sitios.'],
    ['ni un salto de línea raro', 'La rana salta.\u000bEl lago espera.', 'Arregla un salto de línea raro o con espacios.'],
    ['ni uno con espacios', 'La rana salta. \n  El lago espera.\n \nFin.', 'Arregla 2 saltos de línea raros o con espacios.'],
    ['lo del principio y el final ya lo quita la app al guardar', ' La rana  salta.\n', 'Deja un solo espacio donde había varios o uno raro.'],
    ['una palabra en tres trozos es una', 'La mise\u00ad\nricor\u00ad\ndia de la rana.', 'Une una palabra partida («misericordia»).'],
    ['y si hay otra, dos', 'La mise\u00ad\nricor\u00ad\ndia y el cora-\nzón.', 'Une 2 palabras partidas («misericordia» y «corazón»).'],
    ['la misma dos veces se nombra una', 'Un cora-\nzón y otro cora-\nzón.', 'Une 2 palabras partidas («corazón»).'],
    ['la que lleva guion, entera', 'Lo teórico-lunar es teórico-\nlunar, y un auto-cora-\nzón.', 'Une 2 palabras partidas («teórico-lunar» y «auto-corazón»).'],
  ])('y dice siempre la verdad: %s', (_, texto, dicho) => {
    expect(resumenDeLimpieza(limpiarTexto(texto).cambios)).toBe(`${dicho} Ninguna palabra cambia.`)
  })

  it('lo que no se ha tocado, y por qué', () => {
    const dudas = (texto: string) => limpiarTexto(texto).dudas.map((d) => [d.frase, ...d.opciones.map((o) => `${o.boton} → «${o.cambio.despues}»`)])
    expect(dudas('Un cuaderno físico-\nquímico.')).toEqual([
      ['No se sabe si «físico-químico» lleva guion o es una palabra partida al final de un renglón. No se ha tocado.', 'Es «físicoquímico» → «»', 'Es «físico-químico» → «-»'],
    ])
    expect(dudas('Lámpara pequeña\nque alumbras la orilla\nde la rana')).toEqual([
      ['El salto de línea entre «pequeña» y «que» parece a mitad de frase, pero puede ser de un verso o de una lista. No se ha tocado.', 'Unir los dos renglones → « »'],
      ['El salto de línea entre «orilla» y «de» parece a mitad de frase, pero puede ser de un verso o de una lista. No se ha tocado.', 'Unir los dos renglones → « »'],
    ])
    expect(dudas('Eso le dijo ayer\n«Lucas» a la rana.')).toEqual([['El salto de línea entre «ayer» y «Lucas» puede separar dos párrafos o ser solo el final de un renglón. No se ha tocado.', 'Unir los dos renglones → « »']])
    expect(dudas('Eso le dijo (\nLucas) a la rana.')).toEqual([['El salto de línea entre «dijo» y «Lucas» parece a mitad de frase, pero puede ser de un verso o de una lista. No se ha tocado.', 'Unir los dos renglones → «»']])
    expect(dudas('Ana-\nLucía')).toEqual([['El salto de línea entre «Ana» y «Lucía» puede separar dos párrafos o ser solo el final de un renglón. No se ha tocado.', 'Unir los dos renglones → «»']])
    expect(dudas('Vive cerca del\nLA RANA Y EL LAGO').map(([frase]) => frase)).toEqual(['El salto de línea entre «del» y «LA» puede ser de un título o de lo que se repite arriba en cada página. No se ha tocado.'])
    for (const texto of ['Vive en la sala\nB.', 'Vive en la sala\n12 del lago.']) expect(dudas(texto)[0]![0]).toMatch(/puede separar dos párrafos/)
    expect(dudas('La rana vivía cerca del\nLA RANA Y EL LAGO 45\nlago azul.')).toEqual([
      ['El salto de línea entre «del» y «LA» puede ser de un título o de lo que se repite arriba en cada página. No se ha tocado.', 'Unir los dos renglones → « »'],
      ['El salto de línea entre «45» y «lago» puede ser de un título o de lo que se repite arriba en cada página. No se ha tocado.', 'Unir los dos renglones → « »'],
    ])
    expect(dudas('La rana.12 [3]')).toEqual([
      ['«12», junto a «rana», puede ser el número de una nota. No se ha quitado.'],
      ['«[3]» puede ser el número de una nota. No se ha quitado.'],
    ])
  })

  it.each([
    ['un renglón sin palabras: sus signos', 'La rana\n* * *\ncanta', '«* * *» y «canta»'],
    ['también con saltos de Windows', 'La rana\r\n* * *\r\ncanta', '«* * *» y «canta»'],
    ['y si al final hay uno raro, que quita la app al guardar', 'La rana\n~ ~ ~\u2028', '«rana» y «~ ~ ~»'],
    ['con las tildes sueltas', 'Una la\u0301mpara\nde noche', '«la\u0301mpara» y «de»'],
    ['detrás de un emoji', 'La rana ❤\ufe0f\nde noche', '«rana» y «de»'],
    ['un renglón con solo un guion que no se ve', '\u00ad\nun lago', '«-» y «un»'],
  ])('entre qué palabras está un salto: %s', (_, texto, entre) => {
    const saltos = limpiarTexto(texto).dudas.filter((d) => d.clase === 'salto')
    expect(saltos.map((d) => d.frase.split(/ (?:parece|puede) /)[0])).toEqual([`El salto de línea entre ${entre}`])
  })
  it('qué palabras une un guion: enteras, y ninguna más', () => {
    const botones = (texto: string) => limpiarTexto(texto).dudas.map((d) => d.opciones.map((o) => o.boton))
    expect(botones('Lo auto-lunar-\nlacustre-ficticio.')).toEqual([['Es «auto-lunarlacustre-ficticio»', 'Es «auto-lunar-lacustre-ficticio»']])
    expect(botones('De 1545\u00ad1563\u00ad1570.')).toEqual([['Es «1545-1563»', 'Es «15451563»'], ['Es «1563-1570»', 'Es «15631570»']])
  })

  it('un guion que no se ve', () => {
    const { limpio, dudas } = limpiarTexto('El lago \u00adazul\u00ad es de 1545\u00ad1563.')
    expect(dudas.map((d) => [limpio.slice(d.inicio, d.fin), d.frase])).toEqual([
      [' \u00ad', 'No se sabe si «lago -azul» lleva guion: en lo pegado hay uno que no se ve. No se ha tocado.'],
      ['\u00ad ', 'No se sabe si «azul-es» lleva guion: en lo pegado hay uno que no se ve. No se ha tocado.'],
      ['\u00ad', 'No se sabe si «1545-1563» lleva guion: en lo pegado hay uno que no se ve. No se ha tocado.'],
    ])
    expect(limpiarTexto('Lo físico\ufffequímico.').dudas.map((d) => [d.frase, ...d.opciones.map((o) => o.boton)])).toEqual([
      ['No se sabe si «físico-químico» lleva guion: en lo pegado hay uno que no se ve. No se ha tocado.', 'Es «físicoquímico»', 'Es «físico-químico»'],
    ])
    const resumen = (duda: number, opcion: number) => resumenDeLimpieza(resolverDuda(limpiarTexto('El lago \u00adazul\u00ad es de 1545\u00ad1563.'), dudas[duda]!.opciones[opcion]!).cambios)
    expect(resumen(0, 0)).toBe('Pone un guion que no se veía. Ninguna palabra cambia.')
    expect(resumen(0, 1)).toBe('Quita algo que no se ve en un sitio. Ninguna palabra cambia.')
    expect(resumen(1, 0)).toBe('Une una palabra partida («azul-es»). Ninguna palabra cambia.')
    expect(resumen(1, 1)).toBe('Une una palabra partida («azules»). Ninguna palabra cambia.')
    expect(resumen(1, 2)).toBe('Pone un guion que no se veía. Ninguna palabra cambia.')
    expect(resumen(2, 0)).toBe('Pone un guion que no se veía. Ninguna palabra cambia.')
    expect(resumen(2, 1)).toBe('Une una palabra partida («15451563»). Ninguna palabra cambia.')
    // Junto a un signo, con su palabra. Y si no hay nada al lado, basta «Sobra».
    const botones = (texto: string) => limpiarTexto(texto).dudas.map((d) => d.opciones.map((o) => o.boton))
    expect(botones('Eso «dijo Lucas»\u00ad y volvió.')).toEqual([['Es «Lucas»- y»', 'Es «Lucas» y»']])
    expect(botones('El lago\u00ad «azul».')).toEqual([['Es «lago- «azul»', 'Es «lago «azul»']])
    expect(botones('Son dos:\n\u00ad\n\nun lago')).toEqual([['Es «-»', 'Sobra']])
  })

  it('un guion que puede ser el que cierra un inciso', () => {
    const dudas = (texto: string) => limpiarTexto(texto).dudas.map((d) => [d.frase, ...d.opciones.map((o) => `${o.boton} → «${o.cambio.despues}»`)])
    expect(dudas('La rana -así lo dijo Lucas-\nvolvió al lago.')).toEqual([
      ['No se sabe si «Lucas-volvió» lleva guion, si es una palabra partida al final de un renglón o si el guion cierra un inciso. No se ha tocado.',
        'Es «Lucasvolvió» → «»', 'Es «Lucas-volvió» → «-»', 'Es «Lucas- volvió» → «- »'],
    ])
    expect(dudas('La rana -así lo dijo Ana-\nLucía- volvió al lago.')).toEqual([
      ['No se sabe si «Ana-Lucía» lleva guion o si el guion cierra un inciso. No se ha tocado.', 'Es «Ana-Lucía» → «-»', 'Es «Ana- Lucía» → «- »'],
    ])
    const inciso = limpiarTexto('La rana -así lo dijo Lucas-\nvolvió al lago.')
    expect(resumenDeLimpieza(resolverDuda(inciso, inciso.dudas[0]!.opciones[2]!).cambios)).toBe('Quita un salto de línea a mitad de frase. Ninguna palabra cambia.')
    // En el mismo renglón ya está como quedaría: solo se pregunta si algo dice que puede ser una palabra partida.
    expect(dudas('La rana -así lo dijo Lucas- volvió al lago.')).toEqual([])
    expect(dudas('La rana -que vive en Roma- no canta. El romano, sí.')).toEqual([
      ['No se sabe si «Roma-no» lleva guion, si es una palabra partida al final de un renglón o si el guion cierra un inciso. No se ha tocado.', 'Es «Romano» → «»', 'Es «Roma-no» → «-»'],
    ])
  })
})
