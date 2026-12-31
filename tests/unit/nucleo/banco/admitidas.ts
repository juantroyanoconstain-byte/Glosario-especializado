/**
 * Lo que el banco admite aunque no sea lo prometido: la lista, cerrada, y en cuántas historias puede salir cada cosa.
 *
 * El porqué de cada una lo comprueba quien la encuentra y va en su nombre; aquí se decide que vale. Si sale una que no está, o una que ya
 * estaba se dispara, la prueba falla: o el núcleo ha cambiado, o alguien ha escrito una excusa nueva.
 */
import { TABLAS } from '../../../../src/dominio/tipos'
import type { Fallo } from './inspector'

/**
 * El tope, en tanto por ciento: en la P13, de las historias que sabe hacer la 1.0.0; en las demás, de todas. Es entre un tercio y la mitad más
 * de lo que salió en 18 000 historias, o un 1 % en lo que apenas sale.
 */
const ADMITIDAS: Readonly<Record<string, number>> = {
  // Donde la 1 devolvía a la vista algo que el dueño había quitado, o la dejaba en un término del que la había quitado.
  'P13 volvía sola: lo último fue mandarla a la papelera': 55,
  'P13 volvía con lo suyo: se fue con él, y lo último de él fue mandarlo a la papelera': 45,
  'P13 se ve en otro término: de ese, lo último fue quitarlo': 12,
  'P13 se ve en otro término: de ese se quitó': 2,
  // Al restaurar un término que se había unido, en la 2 recupera lo suyo; en la 1 se quedaba en el otro.
  'P13 se ve en otro término: en el suyo, que se había unido a ese y se ha restaurado': 12,
  // Lo que hizo un aparato que seguía con la 1, y lo que no traía una copia dañada.
  'P13 la vació un aparato que seguía en la versión 1': 1,
  'P13 la versión 1 se la llevó con lo suyo, y lo recuperó sin ella': 1,
  'P13 la copia dañada no traía ese término, y la definición ya se ve en otro': 1,
  'P13 se fue con lo suyo, y la copia dañada no lo traía': 1,
  // Dentro de una ficha (lo-escrito.ts): vale entera la que se guardó más tarde, y una referencia que no puede ser se ve vacía.
  'P13 no pone lo último: otro aparato, sin haber visto eso, guardó la ficha después o con la misma fecha': 2,
  'P13 no pone lo último: un aparato con la versión 1, que guarda la ficha entera, la guardó después o con la misma fecha': 1,
  'P13 no pone lo último: lo guardado es lo mismo, pero esa referencia se ve vacía, con su aviso': 1,
  'P13 no pone lo último: no recibe la dirección de la obra que se le une, porque una definición suya no tiene ninguna': 1,
  // Las preferidas: unir no cambia la del que queda, ninguna vuelve sola, y una marca de la 1 no gana a la que se puso en la 2.
  'P13 no es la última preferida: al unir términos, la 2 dejó la del que queda o la del primero que la traía': 1,
  'P13 no es la última preferida: se veía otra y, al dejar de estar esa, la 2 no saca la de antes': 1,
  'P13 no es la última preferida: una de las dos se ve devuelta, con la marca que tenía ahí cuando se quitó': 1,
  'P13 no es la última preferida: lo último se dijo en un término que se ha unido a ese, y de aquel se había quitado en otro aparato': 1,
  'P13 no es la última preferida: en la 2 ya estaba guardada así, y al guardarla igual no se vuelve a escribir la marca': 1,
  'P13 no es la última preferida: se marcó con la versión 1, y en la 2 se dijo otra cosa': 1,
  'P13 no es la última preferida: se marcó con la versión 1, y otro aparato con ella guardó la ficha después': 1,
  'P13 no es la última preferida: lo último cambió de rebote, y en la 2 se ve lo último que marcó el dueño': 1,

  // Con aparatos que siguen con la 1 (apartado 14): escribe fichas enteras que el dueño no ha tocado, borra de verdad al vaciar y repara.
  'P16 resucita, porque la versión 1 escribió la ficha después': 12,
  'P16 resucita, por un empate exacto de fechas en la versión 1': 1,
  'P16 vuelve a un término del que se quitó, que se le había puesto en la versión 2': 1,
  'P17 se pierde, porque la versión 1 escribió la ficha después': 1,
  'P17 se pierde, porque la versión 1 recuperó lo suyo sin ella': 1,
  'P17 se pierde, porque la vació la versión 1': 1,
  'P17 se pierde, porque la versión 2 la había quitado de ahí y la 1 la volvió a guardar': 1,
  'P17 se pierde al unir, porque la versión 1 escribió la ficha después': 1,
  'P17 se pierde al unir, porque la vació la versión 1': 1,
  'P8 la copia de quien sigue en la 1 se ve de otra manera, por un empate exacto de fechas': 1,
  'P8 la copia de quien sigue en la 1 se ve de otra manera, porque la reescribió en la papelera al unir su obra': 1,
  'P8 la copia de quien sigue en la 1 se ve de otra manera, porque su reloj iba por detrás de lo que ya había importado': 1,
  'P8 su propia copia de la versión 1 le cambia algo, por un empate exacto de fechas': 1,
  'P8 su propia copia de la versión 1 le cambia algo, porque ella, al vaciar, lo había borrado de verdad': 1,

  // Las dos excepciones a P14 y P17 decididas el 31-12-2026 (apartado 12), con aparatos nuevos y nunca con uno solo: quien las encuentra
  // mira además que haya más de uno (inspector.ts). EL TOPE ES PROVISIONAL: lo pone aquí quien junte las tres partes, midiendo con el
  // núcleo definitivo en cuántas historias de cada cien sale cada una (es lo que cuenta `contarAdmitidas`).
  // (1) Caso A8: lo que la papelera enseñaba con algo «en uso» se vacía con su propia marca, que gana aunque en otro aparato eso siguiera vivo.
  'P14 lo que se vació solo, porque la papelera lo enseñaba con algo «en uso», deja de verse también donde eso seguía vivo': 3,
  'P17 se pierde, porque se vació sola en un aparato, que la veía en la papelera con algo «en uso», y en otro, sin saberlo, eso seguía vivo': 3,
  // (2) Caso A1: un término que se veía «en uso» solo por la fecha de una definición que tiene otra palabra en la papelera deja de verse cuando llega su vaciado.
  'P14 un término vaciado no se ve «en uso», ni en él la definición, donde solo lo pedía la fecha de ella y tiene otra palabra en la papelera': 3,
}

/** La clase, sin decir en qué tabla ha salido. */
const claseDe = ({ propiedad, clase }: Fallo): string => `${propiedad} ${clase.replace(new RegExp(` \\((${TABLAS.join('|')})\\)`), '')}`

export const seAdmite = (fallo: Fallo): boolean => fallo.admitida && claseDe(fallo) in ADMITIDAS

/** Suma una historia a las que tienen cada una de las clases que han salido en ella. */
export function contarAdmitidas(veces: Map<string, number>, fallos: readonly Fallo[]): void {
  for (const clase of new Set(fallos.filter(seAdmite).map(claseDe))) veces.set(clase, (veces.get(clase) ?? 0) + 1)
}

/** Las que han salido más de la cuenta. Con pocas historias, tres más de las que tocan no quieren decir nada. */
export const salenDeMas = (veces: ReadonlyMap<string, number>, historias: number, conLaV1: number): string[] =>
  [...veces].flatMap(([clase, n]) => {
    const de = clase.startsWith('P13') ? conLaV1 : historias
    return n > 3 + (de * ADMITIDAS[clase]!) / 100 ? [`${clase}: en ${n} de ${de} historias`] : []
  })
