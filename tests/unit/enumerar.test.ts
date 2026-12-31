/** Enumerar nombres entre comillas, con la «y» y la «o» que tocan. */
import { describe, expect, it } from 'vitest'
import { enumerar } from '../../src/dominio/enumerar'

describe('enumerar', () => {
  it('uno, dos, tres… y ninguno', () => {
    expect(enumerar([])).toBe('')
    expect(enumerar(['lago'])).toBe('«lago»')
    expect(enumerar(['lago', 'lagos'])).toBe('«lago» y «lagos»')
    expect(enumerar(['testigo', 'testigos', 'testiga'])).toBe('«testigo», «testigos» y «testiga»')
    expect(enumerar(['uno', 'dos', 'tres', 'cuatro'], 'o')).toBe('«uno», «dos», «tres» o «cuatro»')
  })

  it('«y» pasa a «e» delante de lo que suena a i, y solo entonces', () => {
    for (const nombre of ['isla', 'Isla', 'íntimo', 'ídolos', 'hijo', 'HIJO', 'hígado', 'himno', '¿isla?', '(isla)']) {
      expect(enumerar(['lago', nombre]), nombre).toBe(`«lago» e «${nombre}»`)
    }
    for (const nombre of ['hielo', 'hierba', 'hiato', 'yermo', 'yo', 'lago', 'año', 'uva', 'huerto', '1']) {
      expect(enumerar(['isla', nombre]), nombre).toBe(`«isla» y «${nombre}»`)
    }
  })

  it('«o» pasa a «u» delante de lo que suena a o, también si es un número', () => {
    for (const nombre of ['ola', 'Ola', 'óleo', 'hoja', 'hombre', '8', '80 ranas', '11 ranas']) {
      expect(enumerar(['lago', nombre], 'o'), nombre).toBe(`«lago» u «${nombre}»`)
    }
    for (const nombre of ['uva', 'huerto', 'lago', '1', '110 ranas', '18']) expect(enumerar(['ola', nombre], 'o'), nombre).toBe(`«ola» o «${nombre}»`)
  })

  it('solo mira la que va detrás de la conjunción', () => {
    expect(enumerar(['isla', 'islas', 'lago'])).toBe('«isla», «islas» y «lago»')
    expect(enumerar(['lago', 'lagos', 'isla'])).toBe('«lago», «lagos» e «isla»')
  })
})
