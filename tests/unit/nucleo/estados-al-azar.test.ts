/**
 * La vista frente a las reglas del diseño dichas otra vez (banco/segun-las-reglas.ts), en miles de estados al azar muy pequeños y muy
 * enredados: pocas fichas, pocas fechas, y casi todo unido, quitado o venido de la versión 1. Las historias del banco casi nunca llegan a
 * ellos: aquí es donde se nota que dos uniones, un enlace quitado y uno de la versión 1 se encuentran en el mismo término.
 */
import { describe, expect, it } from 'vitest'
import type { Tabla } from '../../../src/dominio/tipos'
import { crudoVacio } from '../../../src/datos/nucleo/crudo'
import type { Apunte, Crudo, Registro, TablaDeApuntes } from '../../../src/datos/nucleo/tipos'
import { vista } from '../../../src/datos/nucleo/vista'
import { autor, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './ayudas'
import { crearAzar } from './banco/azar'
import { loQueNoSigueLasReglas } from './banco/segun-las-reglas'

const CUANTOS = 12_000
/** Son pocos segundos, pero con la máquina muy cargada pasaban de los 20 que da vitest.config.ts por si algo se queda colgado. */
const LIMITE = 60_000

/** Solo lo que un aparato puede tener guardado: lo que está en la papelera se borró cuando dice su existencia, y nada vivo está unido. */
function alAzar(semilla: number): Crudo {
  const az = crearAzar(semilla)
  const crudo = crudoVacio()
  const fecha = (): number => 1 + az.entero(9)
  const algunos = (...ids: string[]): string[] => ids.slice(0, 1 + az.entero(ids.length))
  const terminos = ['a', 'b', 'c', 'e', 'f'].slice(0, 3 + az.entero(3))
  const definiciones = algunos('d1', 'd2')

  /** Pone una ficha viva, en la papelera, tapada (con su marca, y a veces sin haberse borrado), vaciada (solo la marca), o ninguna. */
  const poner = <F extends Registro>(tabla: Tabla, ficha: F, suyas: readonly string[] = []): void => {
    const como = az.prob(tabla === 'terminos' ? 0.4 : 0.75) ? 'viva' : az.elige(['papelera', 'papelera', 'tapada', 'vaciada', 'ausente'])
    const unida = () => (tabla === 'terminos' && az.prob(0.8) ? { unidoA: az.elige(terminos.filter((t) => t !== ficha.id)) } : {})
    const existeEn = fecha()
    if (como !== 'vaciada' && como !== 'ausente') {
      const borrada = como === 'papelera' || (como === 'tapada' && az.prob(0.6))
      const suya = { ...ficha, creadoEn: 1 + az.entero(4), actualizadoEn: fecha(), existeEn, borradoEn: borrada ? existeEn : null, ...(borrada && unida()) }
      ;(crudo[tabla] as Map<string, Registro>).set(ficha.id, Object.freeze(suya))
    }
    if (como === 'tapada' || como === 'vaciada') {
      const con = az.prob(0.4) ? { con: Object.fromEntries(suyas.filter(() => az.prob(0.6)).map((id) => [id, fecha()])) } : {}
      crudo.marcas.set(ficha.id, Object.freeze(marca(tabla, ficha.id, como === 'tapada' ? existeEn + az.entero(3) : fecha(), { ...con, ...unida() })))
    }
  }
  const quitadoONo = (): { actualizadoEn: number; borradoEn: number | null } => {
    const actualizadoEn = fecha()
    return { actualizadoEn, borradoEn: az.prob(0.4) ? actualizadoEn : null }
  }
  const guardar = (tabla: TablaDeApuntes, a: Apunte): void => void (crudo[tabla] as Map<string, Apunte>).set(a.id, Object.freeze(a))

  for (const t of terminos) poner('terminos', termino(t), definiciones)
  for (const u of algunos('u1', 'u2')) poner('autores', autor(u))
  for (const o of algunos('o1', 'o2')) poner('obras', obra(o, { autorId: az.elige([null, 'u1', 'u2']) }), ['x1', 'x2'])
  for (const x of algunos('x1', 'x2')) poner('ediciones', edicion(x, az.elige(['o1', 'o2'])))
  for (const d of definiciones) {
    poner('definiciones', definicion(d, { acepcion: az.elige(['', '', 'una']), obraId: az.elige([null, 'o1', 'o2']), edicionId: az.elige([null, null, 'x1', 'x2']) }))
    for (const t of terminos.filter(() => az.prob(0.75))) {
      // De la versión 1 y sin tocar desde entonces (lleva la fecha de su definición), o puesto o quitado después.
      const intacto = az.prob(0.35) && crudo.definiciones.has(d)
      const existe = intacto ? { actualizadoEn: crudo.definiciones.get(d)!.creadoEn, borradoEn: null } : quitadoONo()
      const deLaV1 = intacto || az.prob(0.2) ? { segunV1: fecha() } : {}
      const preferida = { preferida: az.prob(0.4), preferidaEn: intacto && az.prob(0.6) ? 0 : fecha() }
      guardar('enlaces', enlace(d, t, { ...existe, ...deLaV1, ...preferida, nombre: az.prob(0.9) ? `recuerdo ficticio ${t}` : '' }))
    }
  }
  for (const t of terminos) {
    for (const otraForma of [false, true]) if (az.prob(0.3)) guardar('versiculos', versiculo(t, '1', { ...quitadoONo(), otraForma }))
    for (const otro of terminos) {
      if (t < otro && az.prob(0.3)) guardar('familias', familia(t, otro, quitadoONo()))
      if (t !== otro && az.prob(0.15)) guardar('expresiones', expresion(t, otro, quitadoONo()))
    }
  }
  return crudo
}

describe('En estados al azar, muy pequeños y muy enredados', () => {
  it('se ve lo que dicen las reglas', () => {
    const vistos = { circulos: 0, encadenados: 0, enUso: 0, devueltos: 0 }
    const malos: string[] = []
    for (let semilla = 1; semilla <= CUANTOS; semilla++) {
      const crudo = alAzar(semilla)
      const calculo = vista(crudo)
      const { avisos, destino, porNecesidad, devueltos } = calculo.derivado
      vistos.circulos += avisos.filter((a) => a.clase === 'circulo').length
      vistos.encadenados += [...destino.values()].filter((t) => destino.has(t)).length + [...destino.keys()].filter((t) => destino.has(crudo.terminos.get(t)?.unidoA ?? '')).length
      vistos.enUso += porNecesidad.size
      vistos.devueltos += devueltos.size
      const mal = loQueNoSigueLasReglas({ crudo, calculo })
      if (mal.length > 0 && malos.length < 5) malos.push(`semilla ${semilla}: ${mal.join('; ')}`)
    }
    expect(malos).toEqual([])
    // Que de verdad pasan por todo eso.
    expect(Math.min(...Object.values(vistos))).toBeGreaterThan(500)
  }, LIMITE)
})
