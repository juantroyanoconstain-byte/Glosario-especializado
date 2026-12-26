/** Los dos datos que enseña siempre cada término, con sus palabras exactas. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { datosDeTermino, textoDefiniciones, textoLugares } from '../../src/dominio/datos-termino'

/** Las cuentas de un término: documentadas, borradores y documentadas en el resto de su familia. */
const cuenta = (documentadas: number, borradores = 0, enSuFamilia = 0) => ({ documentadas, borradores, enSuFamilia })

describe('sus definiciones', () => {
  it('sin ninguna: «sin definir»', () => {
    expect(textoDefiniciones(cuenta(0))).toBe('sin definir')
  })

  it('con borradores y ninguna documentada: «solo borradores», sean uno o muchos', () => {
    expect(textoDefiniciones(cuenta(0, 1))).toBe('solo borradores')
    expect(textoDefiniciones(cuenta(0, 12))).toBe('solo borradores')
  })

  it('con documentadas, cuántas: «1 definición» en singular y «N definiciones» en plural', () => {
    expect([1, 2, 21, 320].map((n) => textoDefiniciones(cuenta(n)))).toEqual(['1 definición', '2 definiciones', '21 definiciones', '320 definiciones'])
  })

  it('si tiene alguna documentada, no se habla de sus borradores ni de su familia', () => {
    expect(textoDefiniciones(cuenta(1, 3, 5))).toBe('1 definición')
    expect(textoDefiniciones(cuenta(2, 1, 1))).toBe('2 definiciones')
  })

  it('si no tiene ninguna documentada y su familia sí, también lo dice', () => {
    expect(textoDefiniciones(cuenta(0, 0, 2))).toBe('sin definir · 2 en su familia')
    expect(textoDefiniciones(cuenta(0, 0, 1))).toBe('sin definir · 1 en su familia')
    expect(textoDefiniciones(cuenta(0, 4, 2))).toBe('solo borradores · 2 en su familia')
  })
})

describe('sus lugares', () => {
  it('en la fase 1, siempre «biblioteca sin cargar»', () => {
    expect(textoLugares()).toBe('biblioteca sin cargar')
  })
})

describe('los dos juntos', () => {
  it('salen siempre los dos', () => {
    expect(datosDeTermino(cuenta(0))).toEqual({ definiciones: 'sin definir', lugares: 'biblioteca sin cargar' })
    expect(datosDeTermino(cuenta(3, 1, 7))).toEqual({ definiciones: '3 definiciones', lugares: 'biblioteca sin cargar' })
    expect(datosDeTermino(cuenta(0, 0, 2))).toEqual({ definiciones: 'sin definir · 2 en su familia', lugares: 'biblioteca sin cargar' })
  })

  it('las palabras son las del encargo, letra por letra', () => {
    const encargo = readFileSync(new URL('../../docs/prompt-v2-glosario-biblico.md', import.meta.url), 'utf8')
    const textos = [textoDefiniciones(cuenta(0)), textoDefiniciones(cuenta(0, 1)), textoDefiniciones(cuenta(2)).replace('2', 'N'), textoLugares()]
    expect(textos.filter((texto) => !encargo.includes(`«${texto}»`))).toEqual([])
  })
})
