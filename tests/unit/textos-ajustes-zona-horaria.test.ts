/**
 * La fecha de una copia elegida para importar se enseña en la hora de este dispositivo (`fechaHora`, en
 * src/ui/texto.ts), no en la hora UTC con la que se guarda. textos-ajustes.test.ts construye la hora en la zona de quien
 * pasa la prueba, y la CI corre en UTC, donde las dos horas coinciden: si `fechaHora` pasara a usar la hora UTC, allí
 * nada fallaría. Por eso aquí se fija una zona lejos de UTC y sin horario de verano, la de Bogotá (UTC−5), y al acabar
 * se deja la que había, para no cambiar la de las demás pruebas.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { textoCopiaElegida } from '../../src/ui/textos-ajustes'

const ZONA = 'America/Bogota'
const zonaActual = () => Intl.DateTimeFormat().resolvedOptions().timeZone
let zonaDeAntes = ''

beforeAll(() => {
  zonaDeAntes = zonaActual()
  vi.stubEnv('TZ', ZONA)
})

afterAll(() => {
  vi.unstubAllEnvs()
  // Vuelve la zona de antes, también si otras pruebas compartieran este proceso.
  expect(zonaActual()).toBe(zonaDeAntes)
})

describe('copia elegida para importar: su fecha, en la hora de este dispositivo aunque la prueba corra en UTC', () => {
  it('en Bogotá (UTC−5), las 10:00 UTC del 19-12-2026 son las 05:00 de ese día', () => {
    // Primero, que la zona cambió de verdad: si no, esta prueba no distinguiría la hora de aquí de la UTC.
    expect(zonaActual()).toBe(ZONA)
    expect(textoCopiaElegida('2026-12-19T10:00:00.000Z', '')).toBe('Copia del 19-12-2026 a las 05:00.')
    expect(textoCopiaElegida('2026-12-19T10:00:00.000Z', '1.0.0')).toBe('Copia del 19-12-2026 a las 05:00 (versión 1.0.0 de la app).')
  })

  it('también el día, el mes y el año: las 03:00 UTC del 01-01-2027 son las 22:00 del 31-12-2026', () => {
    expect(textoCopiaElegida('2027-01-01T03:00:00.000Z', '')).toBe('Copia del 31-12-2026 a las 22:00.')
  })
})
