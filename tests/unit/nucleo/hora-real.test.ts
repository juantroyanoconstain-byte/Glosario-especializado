/**
 * P19 del apartado 12 de DATOS-v2.md: gana lo último en hora real, aunque un aparato tenga la hora mal.
 *
 * Las historias están en banco/hora-real.ts: dos aparatos con la hora bien y uno con la hora mal trabajan unos días y se pasan copias;
 * al final se mira, ficha a ficha, si quedó como la dejó el dueño la última vez. Aquí van unas pocas de cada caso, siempre las
 * mismas. Los topes salen de la medida larga: con la regla del reloj de antes, en historias como estas no quedaba como la dejó el
 * dueño una de cada veinte fichas que el aparato adelantado ni había tocado; con la de ahora, ninguna.
 */
import { describe, expect, it } from 'vitest'
import { DIA, EMPIEZA, HORA, variasEnHoraReal, type Caso, type Cuenta, type Toca, type Versiones } from './banco/hora-real'

const HISTORIAS = 16
const RELOJES: readonly (readonly [string, number])[] = [
  ['en 1970', -EMPIEZA + HORA],
  ['tres días atrasada', -3 * DIA],
  ['doce horas atrasada', -12 * HORA],
  ['doce horas adelantada', 12 * HORA],
  ['tres días adelantada', 3 * DIA],
  ['un año adelantada', 365 * DIA],
  ['en 2099', Date.UTC(2099, 0, 1) - EMPIEZA],
]
const hechas = (caso: Caso, todosConLaV1 = false) => variasEnHoraReal(caso, 1, HISTORIAS, todosConLaV1)
const malEnTotal = (cuentas: readonly Cuenta[]): number => cuentas.reduce((suma, c) => suma + c.mal, 0)

describe('P19. Gana lo último en hora real', () => {
  describe.each(RELOJES)('con un aparato con la hora %s', (_, desfase) => {
    // Con ese tope, tampoco puede quedar peor que con la 1.0.0.
    it('que toca otras cosas, todo queda como lo dejó el dueño la última vez', () => {
      const { cuenta, ejemplo } = hechas({ desfase, toca: 'otras', versiones: 'v2' })
      expect(ejemplo).toBe('')
      expect(cuenta).toMatchObject({ historias: HISTORIAS, sinJuntar: 0, mal: 0 })
      // Si no se hubiera mirado casi nada, tampoco habría salido nada mal.
      expect(cuenta.miradas).toBeGreaterThan(8 * HISTORIAS)
      expect(cuenta.sinTocar).toBeGreaterThan(4 * HISTORIAS)
    })

    it.each<Toca>(['lo mismo', 'mitad'])('que toca %s que los demás, lo que él ni creó ni tocó queda como lo dejó el dueño', (toca) => {
      const { cuenta } = hechas({ desfase, toca, versiones: 'v2' })
      expect(cuenta).toMatchObject({ sinJuntar: 0, malSinTocar: 0 })
      expect(cuenta.sinTocar).toBeGreaterThan(2 * HISTORIAS)
    })
  })

  it('y aunque toque lo mismo que los demás, en total no queda peor que con la 1.0.0', () => {
    const casos = [-12 * HORA, 3 * DIA].flatMap((desfase) => (['lo mismo', 'mitad'] as const).map((toca): Caso => ({ desfase, toca, versiones: 'v2' })))
    const conLaV1 = malEnTotal(casos.map((caso) => hechas(caso, true).cuenta))
    expect(malEnTotal(casos.map((caso) => hechas(caso).cuenta))).toBeLessThanOrEqual(conLaV1)
    // Ahí la hora mal estropea de verdad: si no, no se habría comparado nada.
    expect(conLaV1).toBeGreaterThan(HISTORIAS)
  })

  it.each<Versiones>(['con-v1', 'migracion'])('con aparatos que siguen en la 1.0.0 (%s), el de la hora adelantada que toca otras cosas no estropea nada más', (versiones) => {
    const conLaHora = (desfase: number) => hechas({ desfase, toca: 'otras', versiones }).cuenta
    const bien = conLaHora(0)
    expect(conLaHora(3 * DIA)).toEqual(bien)
    expect(bien.sinJuntar).toBe(0)
  })

  it.each<Toca>(['lo mismo', 'mitad'])('y con todos los relojes bien, toque lo que toque (%s), queda todo como lo dejó', (toca) => {
    const { cuenta, ejemplo } = hechas({ desfase: 0, toca, versiones: 'v2' })
    expect(ejemplo).toBe('')
    expect(cuenta.miradas).toBeGreaterThan(6 * HISTORIAS)
  })
})
