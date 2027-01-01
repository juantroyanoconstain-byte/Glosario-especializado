/**
 * Pantallas «Editar…»: lo escrito que se recupera (tras recargar o volver) se junta con lo que hay guardado ahora,
 * campo a campo, sin deshacer lo que cambió mientras tanto; y, si ya no se puede editar lo que se editaba, qué se
 * dice de lo escrito (y si se conserva). Todos los datos son ficticios.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Estado } from '../../src/datos/estado'
import { crudoVacio } from '../../src/datos/nucleo/crudo'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { vista } from '../../src/datos/nucleo/vista'
import { combinar, llevarBorradorLocal, notaDeLoAnotado, recuperarEdicion } from '../../src/ui/componentes/borrador-local'
import { Aparato, conBasicos } from './ayudas'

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

  /** Una tecla cada 100 ms, durante cinco segundos: cuántas faltaban por anotar después de cada una. */
  function teclearSinParar(b: { cambio(): void }, tecla: (i: number) => void, anotadas: () => number): number[] {
    return Array.from({ length: 50 }, (_, i) => {
      tecla(i)
      b.cambio()
      vi.advanceTimersByTime(100)
      return i + 1 - anotadas()
    })
  }

  it.each([
    ['no se espera a que se pare', () => {}],
    // El aparato se pone en hora solo, o cambia de huso.
    ['tampoco si entretanto se atrasa el reloj', () => vi.setSystemTime(Date.now() - 60 * 60 * 1000)],
    ['ni si se adelanta', () => vi.setSystemTime(Date.now() + 60 * 60 * 1000)],
  ])('si se escribe sin parar, %s: nunca queda por anotar más de un segundo', (_que, cambiarLaHora) => {
    let teclas = 0
    const b = llevarBorradorLocal(CLAVE, () => ({ teclas }))
    const sinAnotar = teclearSinParar(
      b,
      (i) => {
        teclas++
        if (i === 3) cambiarLaHora()
      },
      () => (JSON.parse(anotado() ?? '{"teclas":0}') as { teclas: number }).teclas,
    )
    expect(Math.max(...sinAnotar)).toBeLessThan(10)
    // Y no se anota a cada tecla.
    expect(sinAnotar.filter((n) => n === 0).length).toBeLessThanOrEqual(5)
  })

  const irseDeLaApp = () => {
    Object.assign(document, { visibilityState: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  }

  it('al pasar a segundo plano se anota en el acto: el teléfono puede cerrar la app sin avisar de nada más', () => {
    const b = llevarBorradorLocal(CLAVE, () => ({ escrito: 'a medias ficticio' }))
    b.cambio()
    // Volver a la app no es irse.
    document.dispatchEvent(new Event('visibilitychange'))
    expect(anotado()).toBeNull()
    irseDeLaApp()
    expect(anotado()).toBe(JSON.stringify({ escrito: 'a medias ficticio' }))
  })

  it('si aquí no se ha escrito nada, al salir no se anota nada', () => {
    const b = llevarBorradorLocal(CLAVE, () => ({ escrito: 'como estaba guardado' }))
    irseDeLaApp()
    window.dispatchEvent(new Event('pagehide'))
    b.destruir()
    vi.advanceTimersByTime(2000)
    expect(b.modificado()).toBe(false)
    expect(localStorage).toHaveLength(0)
  })

  it('lo que se guarda, se cancela o se descarta deja de estar a medias, aunque se acabara de escribir algo más', () => {
    const b = llevarBorradorLocal(CLAVE, () => ({ escrito: 'ya guardado ficticio' }))
    b.cambio()
    expect(b.modificado()).toBe(true)
    vi.advanceTimersByTime(300)
    b.cambio()
    b.borrar()
    expect(b.modificado()).toBe(false)
    // Ni lo que estaba esperando a anotarse, ni al salir.
    vi.advanceTimersByTime(2000)
    irseDeLaApp()
    window.dispatchEvent(new Event('pagehide'))
    b.destruir()
    expect(anotado()).toBeNull()
  })

  it('si después se sigue escribiendo, se anota al parar, como siempre', () => {
    const b = llevarBorradorLocal(CLAVE, () => ({ escrito: 'otra vez ficticio' }))
    b.cambio()
    vi.advanceTimersByTime(200)
    b.borrar()
    vi.advanceTimersByTime(700)
    b.cambio()
    vi.advanceTimersByTime(299)
    expect(anotado()).toBeNull()
    vi.advanceTimersByTime(1)
    expect(anotado()).toBe(JSON.stringify({ escrito: 'otra vez ficticio' }))
  })
})

describe('notaDeLoAnotado: donde ya no se puede editar, qué pasa con lo escrito sin guardar', () => {
  const ID = 'prueba-termino'
  const T = Date.UTC(2026, 0, 1)
  const nota = (e: Estado, hayImportacion = false) => notaDeLoAnotado(e, 'terminos', ID, CLAVE, hayImportacion)
  const sinNada = (): Estado => vista(crudoVacio()).visto
  /** Unos datos en los que el término está en la papelera. */
  function enLaPapelera(): Estado {
    const termino = { id: ID, nombre: 'término ficticio', variantes: [], creadoEn: T, actualizadoEn: T, existeEn: T + 1, borradoEn: T + 1 }
    return vista({ ...crudoVacio(), terminos: new Map([[ID, termino]]) }).visto
  }
  /** Unos datos en los que el término se vació de la papelera en un aparato con la 1.0.0: solo queda su marca. */
  function conSuMarca(tabla: 'terminos' | 'obras' = 'terminos'): Estado {
    return vista({ ...crudoVacio(), marcas: new Map([[ID, { id: ID, tabla, borradoEn: T + 1, actualizadoEn: T + 1 }]]) }).visto
  }

  it('sin nada anotado, no hay nada que decir', () => {
    expect(nota(enLaPapelera())).toBe('')
    expect(nota(conSuMarca())).toBe('')
  })

  it('si está en la papelera, se conserva: vuelve al restaurarlo', () => {
    anotar({ nombre: 'escrito ficticio' })
    expect(nota(enLaPapelera(), true)).toBe(
      'Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este aparato. Si lo restauras desde la papelera, lo recuperarás al volver a «Editar».',
    )
    expect(anotado()).not.toBeNull()
  })

  it('si se vació de la papelera, se dice, y lo escrito se conserva', () => {
    anotar({ nombre: 'escrito ficticio' })
    expect(nota(conSuMarca())).toBe(
      'Se vació de la papelera. Lo que estabas escribiendo aquí sigue anotado en este aparato: si vuelve a estar entre tus datos, lo recuperarás al volver a «Editar».',
    )
    expect(anotado()).toBe(JSON.stringify({ nombre: 'escrito ficticio' }))
  })

  it('si se vació y hay una importación que deshacer, se dice también que es una manera de que vuelva', () => {
    anotar({ nombre: 'escrito ficticio' })
    expect(nota(conSuMarca(), true)).toBe(
      'Se vació de la papelera. Lo que estabas escribiendo aquí sigue anotado en este aparato: si vuelve a estar entre tus datos (por ejemplo, al deshacer la última importación), lo recuperarás al volver a «Editar».',
    )
    expect(anotado()).toBe(JSON.stringify({ nombre: 'escrito ficticio' }))
  })

  it('una definición que se vació con su término: lo mismo, y al volver a estar se recupera lo escrito', () => {
    const { a, b } = conBasicos()
    const antes = a.crudo
    const clave = b.definicion.id
    const notaDe = () => notaDeLoAnotado(a.e, 'definiciones', clave, clave, false)
    localStorage.setItem(PREFIJO + clave, JSON.stringify({ v: 1, base: GUARDADO, escrito: { ...GUARDADO, variantes: 'a medias' } }))
    a.avanzar()
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    expect(notaDe()).toContain('Si lo restauras desde la papelera')
    a.avanzar()
    a.hacer(vaciarPapelera())
    expect(a.e.definiciones.has(clave)).toBe(false)
    expect(notaDe()).toMatch(/^Se vació de la papelera\. /)
    // Se deshace, o se restaura una instantánea de antes.
    expect(new Aparato(antes).e.definiciones.has(clave)).toBe(true)
    expect(recuperarEdicion(clave, GUARDADO).escrito.variantes).toBe('a medias')
  })

  it('si no está entre los datos por otra cosa (la marca es de otra tabla o no hay), se conserva por si vuelve', () => {
    const porSiVuelve =
      'Lo que estabas escribiendo aquí sigue anotado en este aparato: si vuelve a estar entre tus datos (por ejemplo, al deshacer la última importación o al importar una copia que lo tenga), lo recuperarás al volver a «Editar».'
    anotar({ nombre: 'escrito ficticio' })
    expect(nota(sinNada())).toBe(porSiVuelve)
    expect(nota(conSuMarca('obras'))).toBe(porSiVuelve)
    expect(anotado()).not.toBeNull()
  })
})
