/** El versículo donde iba, guardado en el navegador: se recuerda si se puede y nunca estorba. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAVE_POSICION, guardarPosicion, leerPosicion } from '../../src/datos/posicion-biblia'
import { LIBROS, type Ref } from '../../src/dominio/biblia/libros'
import { FICTICIOS } from './ayudas-biblia'

const TODOS = [...LIBROS, ...FICTICIOS]
const LUCAS_1_3: Ref = { libro: 'lucas', capitulo: 1, versiculo: '3' }

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function almacenEnMemoria(dentro: Record<string, string> = {}): Almacen & { datos: Map<string, string> } {
  const datos = new Map(Object.entries(dentro))
  return {
    datos,
    getItem: (clave) => datos.get(clave) ?? null,
    setItem: (clave, valor) => void datos.set(clave, valor),
    removeItem: (clave) => void datos.delete(clave),
  }
}

const falla = (motivo: string) => () => {
  throw new Error(motivo)
}

beforeEach(() => {
  vi.stubGlobal('localStorage', almacenEnMemoria())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('posición en la Biblia', () => {
  it('se guarda en el navegador, con su clave exacta, y se vuelve a leer', () => {
    expect(leerPosicion()).toBeNull()
    guardarPosicion(LUCAS_1_3)
    expect(localStorage.getItem('glosario-espiritual:biblia:posicion')).toBe('{"libro":"lucas","capitulo":1,"versiculo":"3"}')
    expect(leerPosicion()).toEqual(LUCAS_1_3)
    guardarPosicion({ libro: 'lucas', capitulo: 24, versiculo: '53' })
    expect(leerPosicion()).toEqual({ libro: 'lucas', capitulo: 24, versiculo: '53' })
  })

  it('no toca nada más del navegador', () => {
    const almacen = almacenEnMemoria({ 'otra-cosa': 'sigue aquí' })
    guardarPosicion(LUCAS_1_3, almacen)
    expect([...almacen.datos.keys()]).toEqual(['otra-cosa', CLAVE_POSICION])
    guardarPosicion(null, almacen)
    expect([...almacen.datos]).toEqual([['otra-cosa', 'sigue aquí']])
  })

  it('guardar «ninguna» la olvida', () => {
    guardarPosicion(LUCAS_1_3)
    guardarPosicion(null)
    expect(leerPosicion()).toBeNull()
    expect(localStorage.getItem(CLAVE_POSICION)).toBeNull()
  })

  it('vale para cualquier libro de la tabla, con letras', () => {
    const almacen = almacenEnMemoria()
    const ref: Ref = { libro: 'ficticio-a', capitulo: 1, versiculo: '3b' }
    guardarPosicion(ref, almacen, TODOS)
    expect(leerPosicion(almacen, TODOS)).toEqual(ref)
    // Con una tabla que no tiene ese libro (otra versión de la app), no hay posición.
    expect(leerPosicion(almacen)).toBeNull()
  })

  it('una referencia que no existe no se guarda: queda la que había', () => {
    guardarPosicion(LUCAS_1_3)
    for (const ref of [{ ...LUCAS_1_3, versiculo: '81' }, { ...LUCAS_1_3, capitulo: 25 }, { ...LUCAS_1_3, libro: 'ficticio-a' }]) guardarPosicion(ref)
    expect(leerPosicion()).toEqual(LUCAS_1_3)
  })

  it('solo se guardan y se leen el libro, el capítulo y el versículo', () => {
    const almacen = almacenEnMemoria()
    guardarPosicion({ ...LUCAS_1_3, palabra: 'no debe quedar' } as Ref, almacen)
    expect(almacen.datos.get(CLAVE_POSICION)).toBe('{"libro":"lucas","capitulo":1,"versiculo":"3"}')
    almacen.datos.set(CLAVE_POSICION, '{"libro":"lucas","capitulo":1,"versiculo":"3","mas":[1]}')
    expect(leerPosicion(almacen)).toEqual(LUCAS_1_3)
  })
})

describe('si lo guardado está roto, no hay posición', () => {
  it.each([
    '', ' ', '{', 'lucas', 'undefined', 'null', 'true', '3', '"lucas"', '[]', '["lucas",1,"3"]', '{}',
    '{"libro":"lucas"}', '{"libro":"lucas","capitulo":1}', '{"capitulo":1,"versiculo":"3"}',
    '{"libro":"lucas","capitulo":"1","versiculo":"3"}', '{"libro":"lucas","capitulo":1,"versiculo":3}', '{"libro":["lucas"],"capitulo":1,"versiculo":"3"}',
    '{"libro":"lucas","capitulo":null,"versiculo":"3"}', '{"libro":"lucas","capitulo":1.5,"versiculo":"3"}', '{"libro":"lucas","capitulo":0,"versiculo":"3"}',
    '{"libro":"lucas","capitulo":-1,"versiculo":"3"}', '{"libro":"lucas","capitulo":25,"versiculo":"3"}', '{"libro":"lucas","capitulo":1e999,"versiculo":"3"}',
    '{"libro":"lucas","capitulo":1,"versiculo":"81"}', '{"libro":"lucas","capitulo":1,"versiculo":"3a"}', '{"libro":"lucas","capitulo":1,"versiculo":" 3"}',
    '{"libro":"Lucas","capitulo":1,"versiculo":"3"}', '{"libro":"ficticio-a","capitulo":1,"versiculo":"3"}', '{"libro":"__proto__","capitulo":1,"versiculo":"3"}',
  ])('%s', (roto) => {
    expect(leerPosicion(almacenEnMemoria({ [CLAVE_POSICION]: roto }))).toBeNull()
  })
})

describe('si el navegador no deja guardar, no pasa nada', () => {
  it('sin almacén', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(() => guardarPosicion(LUCAS_1_3)).not.toThrow()
    expect(() => guardarPosicion(null)).not.toThrow()
    expect(leerPosicion()).toBeNull()
    guardarPosicion(LUCAS_1_3, null)
    expect(leerPosicion(null)).toBeNull()
  })

  it('con el almacén bloqueado: hasta nombrarlo falla', () => {
    vi.unstubAllGlobals()
    const antes = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: falla('SecurityError') })
    try {
      expect(() => localStorage).toThrow('SecurityError')
      expect(() => guardarPosicion(LUCAS_1_3)).not.toThrow()
      expect(() => guardarPosicion(null)).not.toThrow()
      expect(leerPosicion()).toBeNull()
    } finally {
      if (antes) Object.defineProperty(globalThis, 'localStorage', antes)
      else Reflect.deleteProperty(globalThis, 'localStorage')
    }
  })

  it('con el almacén lleno, queda la que había', () => {
    const almacen = almacenEnMemoria()
    guardarPosicion(LUCAS_1_3, almacen)
    const lleno = { ...almacen, setItem: falla('QuotaExceededError') }
    expect(() => guardarPosicion({ ...LUCAS_1_3, versiculo: '4' }, lleno)).not.toThrow()
    expect(leerPosicion(lleno)).toEqual(LUCAS_1_3)
  })

  it('si leer o borrar falla, tampoco lanza', () => {
    expect(leerPosicion({ getItem: falla('SecurityError') })).toBeNull()
    expect(() => guardarPosicion(null, { setItem: falla('no'), removeItem: falla('SecurityError') })).not.toThrow()
  })
})
