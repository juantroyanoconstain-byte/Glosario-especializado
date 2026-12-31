/**
 * P22 del apartado 12 de DATOS-v2.md. Lo que cuestan los vaciados cuando hay varios aparatos: al importar, algo que aquí se veía (vivo, «en
 * uso» o en la papelera) deja de verse del todo, porque otro lo vació. No pasa a escondidas, y tiene vuelta:
 *
 * - sale por su nombre en lo que la importación dice que cambia, que es de donde el dueño lo lee;
 * - «Recuperar» lo devuelve vivo, con lo que se vació con ello, y no cambia nada que su ensayo no diga;
 * - y sigue vivo en todos los aparatos cuando se juntan: recuperarlo es lo último que se ha hecho con ello.
 *
 * Con un solo aparato no pasa nunca. Y dos cosas no se pueden recuperar solas, y solo existen con copias dañadas: un término del que no queda
 * más que el nombre que recuerda un enlace, que vuelve al recuperar una definición suya; y una edición de un documento que no existe.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { efectoDe } from '../../../../src/datos/nucleo/efecto'
import { ensayar, type Ensayo } from '../../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../../src/datos/nucleo/fusion'
import type { Calculo, Crudo } from '../../../../src/datos/nucleo/tipos'
import { vista } from '../../../../src/datos/nucleo/vista'
import { comoEsta, fechaMayor, partirClave } from './guardado'
import { esNegativa, gestoDe } from './pedidos'
import { loQueLeFalta, loQueNoLeToca, loQueNoQuedo, loQueSeNiegaMal } from './reglas'
import { retrato, situacion } from './retrato'
import { loQueElEfectoDiceMal, type Momento } from './sorpresas'

type Ficha = readonly [Tabla, Id]

/** Las fichas que se veían, de la manera que fuera, y ya no se ven de ninguna. */
export function lasQueDejanDeVerse(antes: Calculo, despues: Calculo): Ficha[] {
  const [a, d] = [retrato(antes), retrato(despues)]
  return [...a.keys()].filter((k) => TABLAS.some((tabla) => k.startsWith(`${tabla}:`)) && !d.has(k)).map(partirClave)
}

/** Lo que se leía de ella: su nombre, su título (o lo que tenga una edición) o su cita. */
function loQueSeLeia({ visto }: Calculo, [tabla, id]: Ficha): string {
  const edicion = visto.ediciones.get(id)
  const suyo: Record<Tabla, string | undefined> = {
    terminos: visto.terminos.get(id)?.nombre,
    autores: visto.autores.get(id)?.nombre,
    obras: visto.obras.get(id)?.titulo,
    ediciones: edicion?.titulo || edicion?.traductor || edicion?.editorial,
    definiciones: visto.definiciones.get(id)?.cita,
  }
  return suyo[tabla] ?? ''
}

/** Lo que deja de verse y la importación no dice, o no dice con el nombre que tenía. De una cita larga, basta el principio. */
export function loQueNoSeNombra(antes: Calculo, despues: Calculo): string[] {
  const { fichas } = efectoDe(antes, despues)
  return lasQueDejanDeVerse(antes, despues).flatMap((ficha) => {
    const [clave, leida] = [ficha.join(':'), loQueSeLeia(antes, ficha)]
    const dicha = fichas.find((f) => f.tabla === ficha[0] && f.id === ficha[1] && f.despues === 'no se ve')
    if (!dicha) return [`${clave} deja de verse, y no se dice`]
    const principio = dicha.nombre.replace(/…$/, '')
    const bien = leida === '' ? dicha.nombre !== '' : dicha.nombre === leida || (dicha.nombre !== principio && principio.length > 40 && leida.startsWith(principio))
    return bien ? [] : [`${clave} era «${leida}», y se dice «${dicha.nombre}»`]
  })
}

/**
 * Lo que está mal al recuperarla en ese momento: que no se deje, que no quede como tiene que quedar, que cambie o escriba algo que no se
 * dice, o que no siga viva en los demás aparatos cuando reciban esto, con lo que tenga cada uno o con lo de todos.
 */
export function loQueNoSeRecupera(m: Momento, [tabla, id]: Ficha, otros: readonly Crudo[]): string[] {
  const pedido = { op: 'recuperar', tabla, id } as const
  // Después de todo lo que se ha hecho en cualquiera: con el reloj bien puesto en todos, es lo que pasa.
  const T = Math.max(...[m.crudo, ...otros].map(fechaMayor)) + 1
  let ensayo: Ensayo
  try {
    ensayo = ensayar(m.crudo, m.calculo, gestoDe(pedido), T, () => {
      throw new Error('Recuperar no crea nada.')
    })
  } catch (error) {
    if (!esNegativa(error)) throw error
    return loQueSeNiegaMal(pedido, error.message, m)
  }
  const paso = { n: 0, suceso: { que: 'gesto', aparato: 0, hora: T, pedido }, aparato: 0, que: 'gesto', pedido, T, antes: { version: 2, ...m }, ensayo } as const
  const malos = [...loQueNoQuedo(paso), ...loQueNoLeToca(paso), ...loQueLeFalta(paso), ...loQueElEfectoDiceMal(m, ensayo, ensayo.efecto)]
  const juntos = otros.map((otro) => fusionarCrudo(ensayo.crudo, otro).crudo)
  const deTodos = otros.reduce((c, otro) => fusionarCrudo(c, otro).crudo, ensayo.crudo)
  for (const [i, crudo] of [...juntos, deTodos].entries()) {
    const se = situacion(retrato(vista(crudo)), `${tabla}:${id}`)
    // Otro aparato pudo cambiar la edición a un documento que no llegó: sin él, se queda en la papelera.
    const sinDocumento = tabla === 'ediciones' && comoEsta(crudo, 'obras', crudo.ediciones.get(id)!.obraId) === 'ausente'
    if (se !== 'viva' && !sinDocumento) malos.push(`al juntarlo con ${i < juntos.length ? 'otro aparato' : 'todos'} se queda ${se}`)
  }
  return malos.map((x) => `al recuperar ${tabla}:${id}, ${x}`)
}
