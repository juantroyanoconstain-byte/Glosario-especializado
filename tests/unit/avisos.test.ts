import { describe, expect, it } from 'vitest'
import { MENSAJE_CONEXION_PERDIDA, MENSAJE_DATOS_DESAPARECIDOS, MENSAJE_VERSION_NUEVA } from '../../src/datos/errores'
import { duracionAviso, errorDentroDelAviso } from '../../src/ui/avisos'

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

describe('Un error dentro del aviso de arriba (el que pide recargar)', () => {
  it('si es lo que ese aviso ya explica, solo dice lo que pasó con lo que se intentaba', () => {
    expect(errorDentroDelAviso('version-nueva', MENSAJE_VERSION_NUEVA)).toBe('No se guardó.')
    expect(errorDentroDelAviso('datos-desaparecidos', MENSAJE_DATOS_DESAPARECIDOS)).toBe('No se guardó.')
    // Si se perdió la conexión, no se sabe si llegó a guardarse.
    expect(errorDentroDelAviso('conexion-perdida', MENSAJE_CONEXION_PERDIDA)).toBe('No se sabe si se llegó a guardar.')
  })

  it('si es otro (también el de otro problema), tal cual', () => {
    const otro = 'No se pudo enviar la copia. Prueba con «Descargar copia».'
    expect(errorDentroDelAviso('datos-desaparecidos', otro)).toBe(otro)
    expect(errorDentroDelAviso('datos-desaparecidos', MENSAJE_VERSION_NUEVA)).toBe(MENSAJE_VERSION_NUEVA)
  })

  it('el de la conexión perdida, en cualquier aviso, solo dice que no se sabe si se llegó a guardar', () => {
    // Puede que sí se guardara (p. ej., si se cortó justo después y otra pestaña abrió una versión nueva): «No se
    // guardó.» sería falso. Lo demás que dice (recargar) ya lo pide el aviso.
    expect(errorDentroDelAviso('version-nueva', MENSAJE_CONEXION_PERDIDA)).toBe('No se sabe si se llegó a guardar.')
    expect(errorDentroDelAviso('datos-desaparecidos', MENSAJE_CONEXION_PERDIDA)).toBe('No se sabe si se llegó a guardar.')
  })
})
