/**
 * Las listas largas que se pintan por tramos (src/ui/componentes/por-tramos.ts). Aquí no hay navegador: se ponen los
 * cuatro objetos del DOM que usa, lo justo para ver qué se pinta, adónde va el foco y que no quede nadie mirando al salir
 * de la pantalla. Que se pinte al bajar de verdad se mira en el navegador.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finDeTramo, pintadosDe, porTramos, TRAMO } from '../../src/ui/componentes/por-tramos'

// --- Un DOM de mentira, con lo que hace falta ---

class Nodo {
  parentNode: Nodo | null = null
  childNodes: Nodo[] = []

  appendChild(hijo: Nodo): Nodo {
    const nuevos = hijo instanceof Fragmento ? hijo.childNodes.splice(0) : [hijo]
    for (const n of nuevos) {
      n.remove()
      n.parentNode = this
      this.childNodes.push(n)
    }
    return hijo
  }

  remove(): void {
    if (this.parentNode) this.parentNode.childNodes = this.parentNode.childNodes.filter((n) => n !== this)
    this.parentNode = null
  }

  get textContent(): string {
    return this.childNodes.map((n) => n.textContent).join('')
  }

  set textContent(texto: string) {
    for (const n of [...this.childNodes]) n.remove()
    this.appendChild(new Texto(texto))
  }
}

class Texto extends Nodo {
  constructor(private readonly texto: string) {
    super()
  }

  override get textContent(): string {
    return this.texto
  }
}

class Fragmento extends Nodo {}

class Elemento extends Nodo {
  className = ''
  tabIndex = 0
  private readonly atributos = new Map<string, string>()
  private readonly escuchas = new Map<string, (() => void)[]>()

  constructor(readonly tagName: string) {
    super()
  }

  setAttribute(nombre: string, valor: string): void {
    this.atributos.set(nombre, valor)
  }

  addEventListener(tipo: string, f: () => void): void {
    this.escuchas.set(tipo, [...(this.escuchas.get(tipo) ?? []), f])
  }

  suceder(tipo: string): void {
    for (const f of this.escuchas.get(tipo) ?? []) f()
  }

  /** Solo se pregunta por lo que se puede enfocar. */
  matches(): boolean {
    return this.tagName === 'a' || this.tagName === 'button'
  }

  querySelector(): Elemento | null {
    for (const n of this.childNodes) {
      if (!(n instanceof Elemento)) continue
      const encontrado = n.matches() ? n : n.querySelector()
      if (encontrado) return encontrado
    }
    return null
  }

  focus(): void {
    const antes = documento.activeElement
    documento.activeElement = this
    antes?.suceder('blur')
  }
}

const documento = {
  activeElement: null as Elemento | null,
  createElement: (etiqueta: string) => new Elemento(etiqueta),
  createTextNode: (texto: string) => new Texto(texto),
  createDocumentFragment: () => new Fragmento(),
}

/** El que avisa cuando se llega abajo. `cerca` es lo que diría el navegador si se le preguntara ahora. */
class Vigia {
  static todos: Vigia[] = []
  mirando = new Set<unknown>()

  constructor(private readonly avisar: (entradas: { isIntersecting: boolean }[]) => void) {
    Vigia.todos.push(this)
  }

  observe(el: unknown): void {
    this.mirando.add(el)
  }

  unobserve(el: unknown): void {
    this.mirando.delete(el)
  }

  disconnect(): void {
    this.mirando.clear()
  }

  /** La persona baja hasta el botón: solo se entera quien esté mirando algo. */
  llegar(isIntersecting = true): void {
    if (this.mirando.size > 0) this.avisar([{ isIntersecting }])
  }
}

beforeEach(() => {
  documento.activeElement = null
  Vigia.todos = []
  vi.stubGlobal('document', documento)
  vi.stubGlobal('Node', Nodo)
  vi.stubGlobal('IntersectionObserver', Vigia)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const datos = (n: number) => Array.from({ length: n }, (_, i) => `Término Inventado ${i}`)

/** Una fila con su enlace, como las del glosario. */
function fila(texto: string): HTMLElement {
  const li = new Elemento('li')
  const a = new Elemento('a')
  a.appendChild(new Texto(texto))
  li.appendChild(a)
  return li as unknown as HTMLElement
}

function montar(op: { cuantos: number; tramo?: number; hasta?: number; lista?: Elemento; pintar?: (d: string, i: number) => HTMLElement }) {
  const pintar = vi.fn(op.pintar ?? fila)
  const t = porTramos({
    datos: datos(op.cuantos),
    pintar,
    tramo: op.tramo ?? 10,
    ...(op.hasta === undefined ? {} : { hasta: op.hasta }),
    ...(op.lista ? { lista: op.lista as unknown as HTMLElement } : {}),
  })
  const el = t.el as unknown as Elemento
  const [lista, pie] = el.childNodes as [Elemento, Elemento | undefined]
  const boton = pie?.childNodes.find((n) => n instanceof Elemento && n.tagName === 'button') as Elemento | undefined
  return { t, el, lista, pie, boton, pintar, vigia: Vigia.todos[0] }
}

describe('hasta dónde se pinta', () => {
  it('un tramo más cada vez, sin pasarse del final', () => {
    expect(finDeTramo({ total: 205, pintados: 0, tramo: 80 })).toBe(80)
    expect(finDeTramo({ total: 205, pintados: 80, tramo: 80 })).toBe(160)
    expect(finDeTramo({ total: 205, pintados: 160, tramo: 80 })).toBe(205)
    expect(finDeTramo({ total: 0, pintados: 0, tramo: 80 })).toBe(0)
  })

  it('si se pide un sitio más lejano, hasta el final de su tramo; el último de un tramo no pide otro', () => {
    expect(finDeTramo({ total: 1000, pintados: 0, tramo: 80, hasta: 200 })).toBe(240)
    expect(finDeTramo({ total: 1000, pintados: 80, tramo: 80, hasta: 200 })).toBe(240)
    expect(finDeTramo({ total: 1000, pintados: 0, tramo: 80, hasta: 79 })).toBe(80)
    expect(finDeTramo({ total: 1000, pintados: 0, tramo: 80, hasta: 80 })).toBe(160)
    // Uno que ya no está (se borraron términos mientras tanto): hasta el final.
    expect(finDeTramo({ total: 100, pintados: 0, tramo: 80, hasta: 5000 })).toBe(100)
  })

  it('al volver a la pantalla, los que había: ni uno menos, ni un tramo de más', () => {
    for (const pintados of [80, 160, 205]) {
      const hasta = (pintadosDe({ consulta: 'algo', pintados }) ?? 0) - 1
      expect(finDeTramo({ total: 205, pintados: 0, tramo: 80, hasta })).toBe(pintados)
    }
    // Si no se sabe (se entra por primera vez, o lo guardado es de otra cosa), el primer tramo.
    for (const raro of [undefined, null, 'pintados', 80, [], {}, { pintados: '160' }, { pintados: 0 }, { pintados: -5 }, { pintados: 1.5 }, { pintados: Number.NaN }]) {
      expect(pintadosDe(raro), JSON.stringify(raro)).toBeUndefined()
      expect(finDeTramo({ total: 205, pintados: 0, tramo: 80, hasta: (pintadosDe(raro) ?? 0) - 1 })).toBe(80)
    }
  })
})

describe('la lista', () => {
  it('pinta el primer tramo y dice cuántos hay; si caben todos, no lleva botón ni se queda mirando', () => {
    const larga = montar({ cuantos: 25 })
    expect(larga.lista.childNodes).toHaveLength(10)
    expect(larga.pie?.childNodes.map((n) => n.textContent)).toEqual(['Se ven 10 de 25', 'Mostrar más'])
    const corta = montar({ cuantos: 10 })
    expect(corta.lista.childNodes).toHaveLength(10)
    expect(corta.pie).toBeUndefined()
    expect(Vigia.todos.at(-1)?.mirando.size).toBe(0)
    expect(TRAMO).toBeGreaterThan(50)
  })

  it('al llegar abajo pinta el siguiente, sin mover el foco, y sigue mirando hasta que no queda ninguno', () => {
    const { t, lista, el, vigia } = montar({ cuantos: 25 })
    const enfocado = new Elemento('input')
    enfocado.focus()
    vigia?.llegar(false)
    expect(t.pintados).toBe(10)
    vigia?.llegar()
    expect(t.pintados).toBe(20)
    vigia?.llegar()
    expect(t.pintados).toBe(25)
    expect(lista.textContent).toBe(datos(25).join(''))
    expect(documento.activeElement).toBe(enfocado)
    expect(el.childNodes).toHaveLength(1)
    expect(vigia?.mirando.size).toBe(0)
  })

  it('«Mostrar más» hace lo mismo sin nadie que avise, y lleva el foco al primero de los nuevos', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const { t, lista, boton } = montar({ cuantos: 25 })
    boton?.focus()
    boton?.suceder('click')
    expect(t.pintados).toBe(20)
    expect(documento.activeElement).toBe((lista.childNodes[10] as Elemento).childNodes[0])
    // El último tramo quita el botón: el foco tampoco se pierde.
    boton?.focus()
    boton?.suceder('click')
    expect(t.pintados).toBe(25)
    expect(documento.activeElement).toBe((lista.childNodes[20] as Elemento).childNodes[0])
  })

  it('con el foco en el botón no pinta nada solo (los nuevos saldrían antes de él); al soltarlo, sigue', () => {
    const { t, boton, vigia } = montar({ cuantos: 25 })
    boton?.focus()
    vigia?.llegar()
    expect(t.pintados).toBe(10)
    new Elemento('a').focus()
    vigia?.llegar()
    expect(t.pintados).toBe(20)
  })

  it('si lo que se pinta no se puede enfocar, el foco va a ello igualmente', () => {
    const { lista, boton } = montar({ cuantos: 25, pintar: () => new Elemento('li') as unknown as HTMLElement })
    boton?.suceder('click')
    expect(documento.activeElement).toBe(lista.childNodes[10])
    expect((lista.childNodes[10] as Elemento).tabIndex).toBe(-1)
  })

  it('para volver a un sitio, pinta de golpe hasta él y lo devuelve; cada uno se pinta una sola vez', () => {
    const { t, lista, pintar } = montar({ cuantos: 95, hasta: 34 })
    expect(t.pintados).toBe(40)
    expect(t.pintarHasta(12)).toBe(lista.childNodes[12])
    expect(t.pintados).toBe(40)
    expect(t.pintarHasta(77)).toBe(lista.childNodes[77])
    expect(t.pintados).toBe(80)
    // Uno que no existe (se borró mientras tanto): se pinta hasta el final y no se devuelve ninguno.
    expect(t.pintarHasta(500)).toBeNull()
    expect(t.pintados).toBe(95)
    expect(pintar).toHaveBeenCalledTimes(95)
    expect(pintar.mock.calls.map(([, i]) => i)).toEqual(datos(95).map((_, i) => i))
  })

  it('lo que `pintar` ya ha puesto en su grupo se queda en él', () => {
    const lista = new Elemento('div')
    const grupos: Elemento[] = []
    const { t } = montar({
      cuantos: 25,
      lista,
      pintar: (d, i) => {
        if (i % 7 === 0) {
          grupos.push(new Elemento('ul'))
          lista.appendChild(grupos.at(-1)!)
        }
        const li = fila(d)
        grupos.at(-1)!.appendChild(li as unknown as Elemento)
        return li
      },
    })
    t.pintarHasta(24)
    expect(lista.childNodes).toEqual(grupos)
    expect(grupos.map((g) => g.childNodes.length)).toEqual([7, 7, 7, 4])
  })

  it('si cambian los datos, se vuelven a pedir los que se veían, sin sacar la lista de su sitio', () => {
    const lista = new Elemento('ul')
    const puestos = new Map<string, HTMLElement>()
    // Coloca cada uno en su sitio, y el que ya estaba lo devuelve tal cual.
    const pintar = (d: string) => {
      const li = puestos.get(d) ?? fila(d)
      puestos.set(d, li)
      lista.appendChild(li as unknown as Elemento)
      return li
    }
    const { t, el, vigia } = montar({ cuantos: 25, lista, pintar })
    t.pintarHasta(24)
    expect(el.childNodes).toHaveLength(1)
    const primero = lista.childNodes[0]

    // Llegan más: siguen los mismos y vuelve a hacer falta el botón, que dice cuántos hay ahora.
    t.cambiarDatos(datos(45), 24)
    expect(t.pintados).toBe(30)
    expect(el.childNodes[0]).toBe(lista)
    expect(lista.childNodes[0]).toBe(primero)
    expect(el.childNodes[1]?.textContent).toContain('Se ven 30 de 45')
    vigia?.llegar()
    expect(t.pintados).toBe(40)
    expect(t.pintarHasta(500)).toBeNull()
    expect(el.childNodes).toHaveLength(1)

    // Se van casi todos.
    t.cambiarDatos(datos(3))
    expect(t.pintados).toBe(3)
    expect(vigia?.mirando.size).toBe(0)

    // Y al salir de la pantalla ya no mira nadie, aunque falten por pintar.
    t.cambiarDatos(datos(45))
    expect(vigia?.mirando.size).toBe(1)
    t.destruir()
    expect(vigia?.mirando.size).toBe(0)
  })

  it('al salir de la pantalla deja de mirar, también si el foco estaba en el botón', () => {
    const { t, vigia, boton } = montar({ cuantos: 25 })
    boton?.focus()
    expect(vigia?.mirando.size).toBe(1)
    t.destruir()
    // Al quitar de la página un botón con el foco, Chrome avisa de que lo pierde.
    boton?.suceder('blur')
    expect(vigia?.mirando.size).toBe(0)
  })
})
