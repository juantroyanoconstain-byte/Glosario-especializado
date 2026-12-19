import { describe, expect, it } from 'vitest'
import { duracionAviso } from '../../src/ui/avisos'

describe('Mensajes breves: cuánto se ven antes de cerrarse solos', () => {
  it('un texto corto, 6 s; uno largo, más; y cuanto más largo, más', () => {
    expect(duracionAviso('Definición guardada.')).toBe(6000)
    const largo = 'Copia descargada: glosario-2026-03-10.json. Guárdala en un lugar de confianza (no va cifrada).'
    expect(duracionAviso(largo)).toBeGreaterThan(10_000)
    expect(duracionAviso(`${largo} Y otra frase ficticia más.`)).toBeGreaterThan(duracionAviso(largo))
  })

  it('nunca menos del mínimo que se pida', () => {
    expect(duracionAviso('Ejemplos cargados.', 12_000)).toBe(12_000)
  })
})
