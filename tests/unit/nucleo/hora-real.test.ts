/**
 * P19 del apartado 12 de DATOS-v2.md: gana lo último en hora real, aunque un aparato tenga la hora mal.
 *
 * Las historias están en banco/hora-real.ts: dos aparatos con la hora bien y uno con la hora mal trabajan unos días sobre un glosario
 * que ya existía y se pasan copias; al final se mira, ficha a ficha, si quedó como la dejó el dueño la última vez. Aquí van unas pocas
 * de cada caso, siempre las mismas. Los topes salen de la medida larga (1 000 historias de cada caso, 31-12-2026):
 *
 * - Si el de la hora mal toca otras fichas, todo queda como lo dejó el dueño, tenga el reloj como lo tenga: 0 de 9 516 fichas. Con la
 *   regla de antes (subir siempre por encima de todo lo guardado), con el reloj tres días adelantado quedaban mal 444.
 * - Si toca las mismas que los demás, lo que él toca se decide por su hora (apartado 14) y ahí sí queda algo mal; pero nada de lo que
 *   él ni creó ni tocó (0 de 2 561; antes, 128), y en total menos que con la 1.0.0 (con tres días de adelanto, 1 150 frente a 1 359;
 *   con tres de atraso, 899 frente a 956).
 * - Con un aparato que sigue en la 1.0.0, o actualizándose por el camino, el de la hora mal que toca otras fichas no añade nada a lo
 *   que ya pasa con los relojes bien.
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
/** Cada caso se hace una sola vez, aunque lo miren dos pruebas. */
const yaHechas = new Map<string, ReturnType<typeof variasEnHoraReal>>()
function hechas(caso: Caso, todosConLaV1 = false): ReturnType<typeof variasEnHoraReal> {
  const clave = JSON.stringify([caso, todosConLaV1])
  const suyas = yaHechas.get(clave) ?? variasEnHoraReal(caso, 1, HISTORIAS, todosConLaV1)
  yaHechas.set(clave, suyas)
  return suyas
}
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

  // El atrasado escribe con su hora, no por encima de lo último que conoce: es el caso que la regla nueva deja algo peor que la de antes.
  it.each([RELOJES[1]!, RELOJES[2]!, RELOJES[4]!])('con la hora %s, aunque toque lo mismo que los demás, en total no queda peor que con la 1.0.0', (_, desfase) => {
    const casos = (['lo mismo', 'mitad'] as const).map((toca): Caso => ({ desfase, toca, versiones: 'v2' }))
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
