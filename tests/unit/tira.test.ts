/**
 * La fila de pastillas que se desliza (src/ui/componentes/tira.ts): qué pastilla se pone a la vista y cuándo. Aquí no hay
 * navegador: las medidas son de mentira y solo se mira cuánto se desliza la fila.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enFila } from '../../src/ui/componentes/tira'

/** Lo que mira el tamaño de la fila: avisa cuando se le dice, si sigue mirando. */
class Observador {
  static creado: Observador
  private mira = false
  constructor(private readonly aviso: () => void) {
    Observador.creado = this
  }
  observe(): void {
    this.mira = true
  }
  disconnect(): void {
    this.mira = false
  }
  /** La fila ya tiene sitio en la página (o le ha cambiado). */
  avisar(): void {
    if (this.mira) this.aviso()
  }
}

/** Una fila de 400 px de ancho, y pastillas a cierta distancia de su principio. */
function fila() {
  const escuchas: ((e: { target: unknown }) => void)[] = []
  const clases = new Set(['tira'])
  const tira = {
    classList: clases,
    scrollLeft: 0,
    elegida: null as unknown,
    getBoundingClientRect: () => ({ left: 0, right: 400 }),
    querySelector: () => tira.elegida,
    addEventListener: (tipo: string, f: (e: { target: unknown }) => void) => tipo === 'focusin' && escuchas.push(f),
  }
  const pastilla = (izquierda: number, ancho: number, conTeclado = true) => {
    const p = {
      getBoundingClientRect: () => ({ left: izquierda - tira.scrollLeft, right: izquierda + ancho - tira.scrollLeft }),
      matches: (s: string) => s === ':focus-visible' && conTeclado,
      closest: () => p,
    }
    return p
  }
  return { tira, clases, pastilla, enfocar: (target: unknown) => escuchas.forEach((f) => f({ target })) }
}

beforeEach(() => vi.stubGlobal('ResizeObserver', Observador))
afterEach(() => vi.unstubAllGlobals())

describe('la fila de pastillas que se desliza', () => {
  it('es la misma tira, con la clase que la desliza', () => {
    const { tira, clases } = fila()
    expect(enFila(tira as never)).toBe(tira)
    expect([...clases]).toEqual(['tira', 'en-fila'])
  })

  it('al ponerla en la página, la elegida queda en el centro; después ya no se mueve sola', () => {
    const { tira, pastilla } = fila()
    tira.elegida = pastilla(900, 100)
    enFila(tira as never)
    expect(tira.scrollLeft).toBe(0) // todavía no está en la página
    Observador.creado.avisar()
    expect(tira.scrollLeft).toBe(750)

    tira.scrollLeft = 20 // la desliza la persona, y luego gira el teléfono
    Observador.creado.avisar()
    expect(tira.scrollLeft).toBe(20)
  })

  it('sin ninguna elegida, empieza por el principio', () => {
    const { tira } = fila()
    enFila(tira as never)
    Observador.creado.avisar()
    expect(tira.scrollLeft).toBe(0)
  })

  it('la que recibe el foco con el teclado se ve entera; si es al pulsarla, la fila no se mueve debajo del dedo', () => {
    const { tira, pastilla, enfocar } = fila()
    enFila(tira as never)
    enfocar(pastilla(350, 200, false))
    expect(tira.scrollLeft).toBe(0)
    enfocar(pastilla(350, 200))
    expect(tira.scrollLeft).toBe(250)
  })
})
