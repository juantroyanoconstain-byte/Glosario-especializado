/** Textos cortos que salen en varias pantallas (src/ui/texto.ts). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { cuando, haceCuanto } from '../../src/ui/texto'

describe('Cuánto hace de algo', () => {
  // En una zona que cambia la hora dos veces al año: en UTC (la de la integración continua) no se notaría un fallo.
  beforeAll(() => {
    vi.stubEnv('TZ', 'Europe/Madrid')
  })
  afterAll(() => {
    vi.unstubAllEnvs()
  })

  const ms = (...f: [number, number, number, number, number]) => new Date(...f).getTime()
  const desde = (...f: [number, number, number, number, number]) => haceCuanto(ms(...f), ms(2026, 2, 30, 9, 15))

  it('cuenta días del calendario, no horas: lo de anoche es de ayer aunque hayan pasado diez', () => {
    expect(desde(2026, 2, 30, 0, 1)).toBe('hoy')
    expect(desde(2026, 2, 30, 9, 15)).toBe('hoy')
    expect(desde(2026, 2, 29, 23, 59)).toBe('ayer')
    expect(desde(2026, 2, 29, 0, 1)).toBe('ayer')
    expect(desde(2026, 2, 28, 23, 59)).toBe('hace 2 días')
    expect(desde(2026, 2, 21, 9, 15)).toBe('hace 9 días')
  })

  it('cuenta bien aunque en medio cambie la hora, el mes o el año', () => {
    // El 29 de marzo de 2026 tiene allí 23 horas, y el 25 de octubre, 25.
    expect(new Date(2026, 2, 29).getTimezoneOffset() - new Date(2026, 2, 30).getTimezoneOffset()).toBe(60)
    expect(haceCuanto(ms(2026, 2, 28, 0, 0), ms(2026, 2, 30, 0, 0))).toBe('hace 2 días')
    expect(haceCuanto(ms(2026, 9, 25, 0, 0), ms(2026, 9, 26, 0, 0))).toBe('ayer')
    expect(haceCuanto(ms(2025, 11, 31, 12, 0), ms(2026, 0, 1, 12, 0))).toBe('ayer')
    expect(haceCuanto(ms(2024, 1, 28, 12, 0), ms(2024, 2, 1, 12, 0))).toBe('hace 2 días')
  })

  it('si sale en el futuro (el reloj iba adelantado), dice la fecha', () => {
    // El mismo día, más tarde, sigue siendo hoy.
    expect(desde(2026, 2, 30, 23, 59)).toBe('hoy')
    expect(desde(2026, 2, 31, 0, 1)).toBe('31-03-2026')
  })

  it('cuándo se hizo: los días mientras son pocos; si hace más de un mes, la fecha', () => {
    const fue = (...f: [number, number, number, number, number]) => cuando(ms(...f), ms(2026, 2, 30, 9, 15))
    expect(fue(2026, 2, 30, 0, 1)).toBe('hoy')
    expect(fue(2026, 2, 21, 9, 15)).toBe('hace 9 días')
    expect(fue(2026, 1, 28, 23, 59)).toBe('hace 30 días')
    expect(fue(2026, 1, 27, 23, 59)).toBe('el 27-02-2026')
    expect(fue(2025, 1, 14, 9, 15)).toBe('el 14-02-2025')
    expect(fue(2026, 2, 31, 0, 1)).toBe('el 31-03-2026')
  })
})
