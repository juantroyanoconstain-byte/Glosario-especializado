/**
 * Pantallas «Editar…»: lo escrito que se recupera (tras recargar o volver) se junta con lo que hay guardado ahora,
 * campo a campo, sin deshacer lo que cambió mientras tanto. Todos los datos son ficticios.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { combinar, llevarBorradorLocal, recuperarEdicion } from '../../src/ui/componentes/borrador-local'

/** El almacenamiento del navegador (Node no lo tiene): lo justo, en memoria. */
function almacenEnMemoria(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
  }
}

const CLAVE = 'terminos:prueba-termino'
const PREFIJO = 'glosario-espiritual:formulario:'
const anotar = (valor: unknown) => localStorage.setItem(PREFIJO + CLAVE, JSON.stringify(valor))
const anotado = () => localStorage.getItem(PREFIJO + CLAVE)

beforeEach(() => {
  vi.stubGlobal('localStorage', almacenEnMemoria())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const GUARDADO = { nombre: 'término ficticio', variantes: 'variante ficticia', tipos: ['Tipo A ficticio'] }

describe('combinar: lo cambiado en el formulario, como se escribió; lo demás, como está guardado ahora', () => {
  it('cada campo por separado', () => {
    const base = { ...GUARDADO }
    const escrito = { ...GUARDADO, variantes: 'variante escrita aquí' }
    const ahora = { ...GUARDADO, nombre: 'nombre cambiado en otra pestaña' }
    expect(combinar(base, escrito, ahora)).toEqual({ nombre: 'nombre cambiado en otra pestaña', variantes: 'variante escrita aquí', tipos: ['Tipo A ficticio'] })
  })

  it('si se cambió lo mismo en los dos sitios, gana lo escrito aquí; las listas cuentan enteras', () => {
    const base = { ...GUARDADO }
    const escrito = { ...GUARDADO, nombre: 'nombre escrito aquí', tipos: ['Tipo A ficticio', 'Tipo B ficticio'] }
    const ahora = { ...GUARDADO, nombre: 'nombre de otra pestaña', tipos: [] }
    expect(combinar(base, escrito, ahora)).toEqual({ nombre: 'nombre escrito aquí', variantes: 'variante ficticia', tipos: ['Tipo A ficticio', 'Tipo B ficticio'] })
  })

  it('lo que se cambió y luego se dejó como estaba no cuenta como cambiado', () => {
    const base = { ...GUARDADO }
    const ahora = { ...GUARDADO, variantes: 'variante de otra pestaña' }
    expect(combinar(base, { ...GUARDADO }, ahora)).toEqual(ahora)
  })
})

describe('recuperarEdicion', () => {
  it('sin nada anotado: lo guardado, sin aviso', () => {
    const r = recuperarEdicion(CLAVE, GUARDADO)
    expect(r.recuperado).toBeNull()
    expect(r.escrito).toEqual(GUARDADO)
    // Una copia: lo que se escriba en el formulario no toca lo guardado.
    expect(r.escrito.tipos).not.toBe(GUARDADO.tipos)
  })

  it('lo anotado vuelve, con aviso; si lo guardado no cambió, sin «Ojo»', () => {
    anotar({ v: 1, base: GUARDADO, escrito: { ...GUARDADO, variantes: 'variante a medias' } })
    const r = recuperarEdicion(CLAVE, GUARDADO)
    expect(r.escrito).toEqual({ ...GUARDADO, variantes: 'variante a medias' })
    expect(r.base).toEqual(GUARDADO)
    expect(r.recuperado).toEqual({ cambiadoDespues: false })
  })

  it('si lo guardado cambió después (otra pestaña, importar, unir), se junta y se avisa', () => {
    anotar({ v: 1, base: GUARDADO, escrito: { ...GUARDADO, variantes: 'variante a medias' } })
    const ahora = { ...GUARDADO, nombre: 'nombre cambiado en otra pestaña', tipos: ['Tipo B ficticio'] }
    const r = recuperarEdicion(CLAVE, ahora)
    expect(r.escrito).toEqual({ nombre: 'nombre cambiado en otra pestaña', variantes: 'variante a medias', tipos: ['Tipo B ficticio'] })
    // A partir de aquí se compara con lo guardado ahora.
    expect(r.base).toEqual(ahora)
    expect(r.recuperado).toEqual({ cambiadoDespues: true })
    expect(anotado()).not.toBeNull()
  })

  it('si con lo anotado no cambiaría nada (ya estaba guardado), se borra y no se avisa', () => {
    anotar({ v: 1, base: GUARDADO, escrito: { ...GUARDADO, variantes: 'variante ya guardada' } })
    const ahora = { ...GUARDADO, variantes: 'variante ya guardada' }
    const r = recuperarEdicion(CLAVE, ahora)
    expect(r.recuperado).toBeNull()
    expect(r.escrito).toEqual(ahora)
    expect(anotado()).toBeNull()
  })

  it('lo anotado con otra forma no se usa: solo los campos conocidos y con su tipo de valor', () => {
    anotar({ v: 2, base: GUARDADO, escrito: { ...GUARDADO, nombre: 'de otra versión' } })
    expect(recuperarEdicion(CLAVE, GUARDADO).recuperado).toBeNull()
    anotar({ v: 1, base: GUARDADO, escrito: { nombre: 7, variantes: 'variante a medias', tipos: ['Tipo A ficticio', 3, null], extra: 'no' } })
    const r = recuperarEdicion(CLAVE, GUARDADO)
    expect(r.escrito).toEqual({ nombre: 'término ficticio', variantes: 'variante a medias', tipos: ['Tipo A ficticio'] })
    localStorage.setItem(PREFIJO + CLAVE, '{roto')
    expect(recuperarEdicion(CLAVE, GUARDADO).recuperado).toBeNull()
  })

  it('las fechas (objetos) se comparan y se juntan enteras', () => {
    const fecha = { precision: 'anio', anio: '1900', ac: false }
    const guardado = { titulo: 'Tratado ficticio', fecha }
    anotar({ v: 1, base: guardado, escrito: { titulo: 'Tratado ficticio', fecha: { ...fecha, anio: '1901' } } })
    const r = recuperarEdicion(CLAVE, { titulo: 'Tratado ficticio, 2.ª ed.', fecha })
    expect(r.escrito).toEqual({ titulo: 'Tratado ficticio, 2.ª ed.', fecha: { ...fecha, anio: '1901' } })
    expect(r.recuperado).toEqual({ cambiadoDespues: true })
  })
})

describe('llevarBorradorLocal: al salir de la pantalla, lo escrito se anota y ya no se vuelve a anotar', () => {
  // Lo justo de la página (Node no la tiene): sus eventos y sus temporizadores, estos simulados.
  beforeEach(() => {
    vi.useFakeTimers()
    const pagina = Object.assign(new EventTarget(), {
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (t: number) => clearTimeout(t),
    })
    vi.stubGlobal('window', pagina)
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('lo que llegue después de salir (p. ej., el «change» del campo que tenía el foco) no lo vuelve a anotar', () => {
    const b = llevarBorradorLocal(CLAVE, () => ({ escrito: 'algo escrito ficticio' }))
    b.cambio()
    b.destruir()
    expect(anotado()).toBe(JSON.stringify({ escrito: 'algo escrito ficticio' }))
    // Luego se descarta lo anotado (p. ej., lo que se editaba se borró definitivamente): no debe volver.
    localStorage.removeItem(PREFIJO + CLAVE)
    b.cambio()
    vi.advanceTimersByTime(1000)
    window.dispatchEvent(new Event('pagehide'))
    expect(anotado()).toBeNull()
  })

  it('mientras sigue la pantalla, sí se anota: al poco de cambiar algo y, en el acto, al cerrar la app', () => {
    let escrito = 'primero ficticio'
    const b = llevarBorradorLocal(CLAVE, () => ({ escrito }))
    b.cambio()
    expect(anotado()).toBeNull()
    vi.advanceTimersByTime(300)
    expect(anotado()).toBe(JSON.stringify({ escrito: 'primero ficticio' }))
    escrito = 'después ficticio'
    b.cambio()
    window.dispatchEvent(new Event('pagehide'))
    expect(anotado()).toBe(JSON.stringify({ escrito: 'después ficticio' }))
  })
})
