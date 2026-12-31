/**
 * El mismo formulario abierto en varias pestañas (src/ui/componentes/borrador-local.ts y src/datos/formularios.ts): cada una tiene lo suyo, y
 * ninguna pisa ni borra lo que otra tiene sin acabar, se cierren en el orden que se cierren. Aquí cada pestaña es una copia aparte de la app,
 * con su página y su conexión; el navegador (localStorage y la base de datos) es el mismo para todas. Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BaseDatos, FormularioAnotado } from '../../src/datos/bd'
import type { Formularios } from '../../src/datos/formularios'
import type { BorradorLocal } from '../../src/ui/componentes/borrador-local'
import { anotarAbierto, DIA, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'
import { crearAzar } from './nucleo/banco/azar'

const PREFIJO = 'glosario-espiritual:formulario:'
const T = Date.UTC(2027, 0, 4, 9)

/** El localStorage de un navegador inventado. */
function almacenEnMemoria(inicial: Iterable<[string, string]> = []): Storage {
  const m = new Map<string, string>(inicial)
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

const loQueHayEn = (almacen: Storage): [string, string][] =>
  Array.from({ length: almacen.length }, (_, i) => almacen.key(i)!).map((clave) => [clave, almacen.getItem(clave)!])

let nombre: string
beforeEach(() => {
  nombre = nombreNuevo('pestanas')
  vi.stubGlobal('localStorage', almacenEnMemoria())
  // El tiempo lo pone la prueba; el de la base de datos falsa (setImmediate), no.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'], now: T })
})
afterEach(async () => {
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
  await Dexie.delete(nombre)
})

let formulariosAbiertos = 0

/** Un formulario abierto, como lo lleva la app: recupera lo anotado y le da otros identificadores (ver formularioRecuperado, en estado.ts). */
class Pantalla {
  readonly recuperado: string | null
  cita: string
  readonly borrador: BorradorLocal
  readonly #ids = `ids-${++formulariosAbiertos}`
  readonly #pestana: Pestana
  constructor(pestana: Pestana, clave: string) {
    this.#pestana = pestana
    pestana.usar()
    const leido = pestana.app.leerBorradorLocal(clave) as { cita: string } | null
    this.recuperado = leido?.cita ?? null
    this.cita = leido?.cita ?? ''
    this.borrador = pestana.app.llevarBorradorLocal(clave, () => ({ v: 1, ids: this.#ids, cita: this.cita }), leido !== null)
  }
  /** Escribe algo; se anota al poco. */
  escribir(cita: string): void {
    this.#pestana.usar()
    this.cita = cita
    this.borrador.cambio()
  }
  /** «Guardar», y va bien. */
  guardar(): void {
    this.#pestana.usar()
    this.borrador.anotarYa()
    this.cancelar()
  }
  cancelar(): void {
    this.#pestana.usar()
    this.borrador.borrar()
    this.salir()
  }
  /** Se va a otra pantalla de la app. */
  salir(): void {
    this.#pestana.usar()
    this.borrador.destruir()
  }
}

/** Una página abierta: lo justo de `window` y `document`. */
const pagina = () => ({
  window: Object.assign(new EventTarget(), { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) }),
  document: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
})

class Pestana {
  #pagina = pagina()
  readonly bd: BaseDatos
  readonly formularios: Formularios
  readonly app: typeof import('../../src/ui/componentes/borrador-local')
  constructor(bd: BaseDatos, formularios: Formularios, app: typeof import('../../src/ui/componentes/borrador-local')) {
    this.bd = bd
    this.formularios = formularios
    this.app = app
  }
  static async abrir(): Promise<Pestana> {
    vi.resetModules()
    const { crearBaseDatos } = await import('../../src/datos/bd')
    const { formularios } = await import('../../src/datos/formularios')
    const app = await import('../../src/ui/componentes/borrador-local')
    const bd = crearBaseDatos(nombre)
    anotarAbierto({ cerrar: () => bd.close() })
    await bd.open()
    await formularios.conectar(bd)
    return new Pestana(bd, formularios, app)
  }
  /** Lo que pase desde ahora, pasa en esta. */
  usar(): void {
    for (const [que, valor] of Object.entries(this.#pagina)) vi.stubGlobal(que, valor)
  }
  entrar(clave = 'nueva'): Pantalla {
    return new Pantalla(this, clave)
  }
  /** Se va a otra pestaña o a otra aplicación; con `visible`, se vuelve. */
  ocultar(visible = false): void {
    this.usar()
    this.#pagina.document.visibilityState = visible ? 'visible' : 'hidden'
    this.#pagina.document.dispatchEvent(new Event('visibilitychange'))
  }
  /** Se cierra o se recarga: de la página de antes no queda nada. */
  cerrar(): void {
    this.usar()
    this.#pagina.window.dispatchEvent(new Event('pagehide'))
    this.#pagina = pagina()
  }
}

/** Da tiempo a que se anote lo último, en los dos almacenes. */
async function unRato(ms = 400): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r))
}
const enLaBase = async (p: Pestana, clave = 'nueva'): Promise<FormularioAnotado | undefined> => p.bd.formularios.get(clave)
const citaDe = (texto: string | null | undefined): string | null => (texto ? (JSON.parse(texto) as { cita: string }).cita : null)
/** Lo que se recuperaría ahora, según cada almacén: el de siempre y, si el navegador se cierra de golpe, la base. */
const queda = async (p: Pestana, clave = 'nueva') => ({ local: citaDe(localStorage.getItem(PREFIJO + clave)), base: citaDe((await enLaBase(p, clave))?.texto) })
const enLosDos = (cita: string | null) => ({ local: cita, base: cita })

describe('la que no se ha tocado no pisa lo que se escribió en la otra', () => {
  it.each([
    ['se cierra la última', (p: Pestana) => p.cerrar()],
    ['solo pasa a segundo plano', (p: Pestana) => p.ocultar()],
  ])('se sigue en otra pestaña, y la vieja %s', async (_que, irse) => {
    const [vieja, nueva] = [await Pestana.abrir(), await Pestana.abrir()]
    vieja.entrar().escribir('Primera frase inventada')
    await unRato()
    vieja.ocultar()
    const sigue = nueva.entrar()
    expect(sigue.recuperado).toBe('Primera frase inventada')
    sigue.escribir('Primera frase inventada, y media hora más de trabajo')
    await unRato()
    nueva.cerrar()
    irse(vieja)
    await unRato()
    expect(await queda(vieja)).toEqual(enLosDos('Primera frase inventada, y media hora más de trabajo'))
    // Y es lo único que queda a medias.
    expect(vieja.formularios.aMedias()).toHaveLength(1)
  })

  it('en la vieja había otra cosa: vale lo último que se escribió, y lo de la vieja espera su turno', async () => {
    const [vieja, nueva] = [await Pestana.abrir(), await Pestana.abrir()]
    const [a, b] = [vieja.entrar(), nueva.entrar()]
    a.escribir('Una cita inventada')
    await unRato()
    b.escribir('Otra cita inventada')
    await unRato()
    nueva.cerrar()
    vieja.cerrar()
    await unRato()
    expect(await queda(vieja)).toEqual(enLosDos('Otra cita inventada'))
    // Se vuelve a abrir la app: primero lo último y, al guardarlo, lo que faltaba.
    const otroDia = await Pestana.abrir()
    const primero = otroDia.entrar()
    expect(primero.recuperado).toBe('Otra cita inventada')
    primero.guardar()
    const segundo = otroDia.entrar()
    expect(segundo.recuperado).toBe('Una cita inventada')
    segundo.guardar()
    await unRato()
    expect(otroDia.entrar().recuperado).toBeNull()
    expect(await queda(otroDia)).toEqual(enLosDos(null))
  })

  it('se abre lo que hay a medias y se sale sin tocar nada: ni cambia el texto, ni sus identificadores, ni la fecha', async () => {
    const p = await Pestana.abrir()
    const a = p.entrar()
    a.escribir('Cita inventada a medias')
    await unRato()
    a.salir()
    await unRato()
    // También lo que dejó la 1.0.0, que no anotaba la fecha: sigue sin saberse.
    localStorage.setItem(`${PREFIJO}terminos:t-1`, '{"v":1,"cita":"De antes, inventada"}')
    const foto = async () => ({ local: new Map(loQueHayEn(localStorage)), base: await p.bd.formularios.toArray() })
    const antes = await foto()
    for (const irse of ['ocultar', 'cerrar'] as const) {
      await unRato(DIA)
      const [b, deLaV1] = [p.entrar(), p.entrar('terminos:t-1')]
      expect([b.recuperado, deLaV1.recuperado]).toEqual(['Cita inventada a medias', 'De antes, inventada'])
      p[irse]()
      p.ocultar(true)
      for (const pantalla of [b, deLaV1]) pantalla.salir()
      await unRato()
      expect(await foto(), irse).toEqual(antes)
    }
  })

  it('si la base no pudo guardar lo último, al salir se vuelve a intentar, aunque no se escriba más', async () => {
    const p = await Pestana.abrir()
    const falla = vi.spyOn(p.bd, 'transaction').mockRejectedValue(new Error('Sin conexión'))
    p.entrar().escribir('Cita inventada')
    await unRato()
    expect(await queda(p)).toEqual({ local: 'Cita inventada', base: null })
    falla.mockRestore()
    p.ocultar()
    await unRato()
    expect(await queda(p)).toEqual(enLosDos('Cita inventada'))
  })
})

describe('guardar o cancelar en una no borra lo que otra tiene a medias', () => {
  it('en la otra se guarda una definición distinta, y el sistema cierra la primera, que estaba de fondo', async () => {
    const [a, b] = [await Pestana.abrir(), await Pestana.abrir()]
    const [deA, deB] = [a.entrar(), b.entrar()]
    deB.escribir('Media hora de trabajo inventado')
    await unRato()
    b.ocultar()
    deA.escribir('Otra cosa inventada')
    deA.guardar()
    await unRato()
    // De la que cierra el sistema no llega ningún aviso.
    expect(await queda(a)).toEqual(enLosDos('Media hora de trabajo inventado'))
    expect(a.entrar().recuperado).toBe('Media hora de trabajo inventado')
  })

  it.each(['terminos:t-1', 'nueva'])('se cancela en la que solo se abrió («%s»): no había nada suyo que quitar', async (clave) => {
    const [a, b] = [await Pestana.abrir(), await Pestana.abrir()]
    const [deA, deB] = [a.entrar(clave), b.entrar(clave)]
    deB.escribir('Media hora de trabajo inventado')
    await unRato()
    b.ocultar()
    expect(deA.borrador.modificado()).toBe(false)
    deA.cancelar()
    await unRato()
    expect(await queda(a, clave)).toEqual(enLosDos('Media hora de trabajo inventado'))
  })

  it('lo que la pantalla no ha enseñado no es suyo: ni lo pisa ni lo quita', async () => {
    const [a, b] = [await Pestana.abrir(), await Pestana.abrir()]
    const [deA, deB] = [a.entrar(), b.entrar()]
    deB.escribir('Media hora de trabajo inventado')
    await unRato()
    deA.escribir('Lo que ya estaba guardado, inventado')
    await unRato()
    a.cerrar()
    b.ocultar()
    // Como hace el formulario si lo que recupera ya está guardado: lo quita y empieza de cero.
    a.usar()
    a.app.borrarBorradorLocal('nueva')
    let cita = 'Otra, que se empieza ahora, inventada'
    const borrador = a.app.llevarBorradorLocal('nueva', () => ({ v: 1, cita }))
    borrador.cambio()
    await unRato()
    cita += ', y se guarda'
    borrador.anotarYa()
    borrador.borrar()
    await unRato()
    expect(await queda(a)).toEqual(enLosDos('Media hora de trabajo inventado'))
  })

  it('se descarta lo recuperado, y en la otra ya se había seguido con ello: lo de la otra queda', async () => {
    const [a, b] = [await Pestana.abrir(), await Pestana.abrir()]
    a.entrar().escribir('El principio inventado')
    await unRato()
    a.cerrar()
    const [seDescarta, seSigue] = [a.entrar(), b.entrar()]
    seSigue.escribir('El principio inventado y lo demás')
    await unRato()
    seDescarta.cancelar()
    await unRato()
    expect(await queda(a)).toEqual(enLosDos('El principio inventado y lo demás'))
  })
})

describe('lo que ya se guardó o se descartó no vuelve', () => {
  it('cada una guarda lo suyo, en cualquier orden: al final no queda nada a medias', async () => {
    for (const primeraEnAcabar of [0, 1]) {
      const pestanas = [await Pestana.abrir(), await Pestana.abrir()]
      const pantallas = pestanas.map((p) => p.entrar())
      pantallas[0]!.escribir('Lo de una, inventado')
      await unRato()
      pantallas[1]!.escribir('Lo de otra, inventado')
      await unRato()
      const segunda = 1 - primeraEnAcabar
      pantallas[primeraEnAcabar]!.guardar()
      await unRato()
      expect(await queda(pestanas[0]!)).toEqual(enLosDos(['Lo de una, inventado', 'Lo de otra, inventado'][segunda]!))
      pantallas[segunda]!.guardar()
      for (const p of pestanas) p.cerrar()
      await unRato()
      expect(await queda(pestanas[0]!)).toEqual(enLosDos(null))
      expect(pestanas[0]!.formularios.aMedias()).toEqual([])
    }
  })

  it('en otra pestaña se recuperó y se guardó: la primera, que sigue abierta sin tocar, no lo trae de vuelta', async () => {
    const [a, b] = [await Pestana.abrir(), await Pestana.abrir()]
    a.entrar().escribir('Cita inventada')
    await unRato()
    a.ocultar()
    b.entrar().guardar()
    await unRato()
    a.cerrar()
    await unRato()
    expect(await queda(a)).toEqual(enLosDos(null))
    // Si en la primera se vuelve a escribir, sí: es otra cosa sin guardar.
    a.entrar().escribir('Otra cita inventada')
    await unRato()
    expect(await queda(a)).toEqual(enLosDos('Otra cita inventada'))
  })

  it('en una sola pestaña no queda nada, tampoco si se recuperó y se siguió', async () => {
    const p = await Pestana.abrir()
    p.entrar().escribir('Uno inventado')
    await unRato()
    p.cerrar()
    const b = p.entrar()
    b.escribir('Uno inventado y más')
    await unRato()
    b.escribir('Uno inventado y más, y el final')
    b.guardar()
    p.cerrar()
    await unRato()
    expect(await queda(p)).toEqual(enLosDos(null))
    expect(p.formularios.aMedias()).toEqual([])
  })
})

describe('con tres pestañas, o con la misma pisada dos veces, queda lo último de cada una', () => {
  it('acaban las dos que escribieron después: lo de la primera, que se cierra sin más, no se pierde', async () => {
    const [a, b, c] = [await Pestana.abrir(), await Pestana.abrir(), await Pestana.abrir()]
    const [deA, deB, deC] = [a.entrar(), b.entrar(), c.entrar()]
    for (const [pantalla, cita] of [[deB, 'Lo de B, inventado'], [deC, 'Lo de C, inventado'], [deA, 'Lo de A, inventado']] as const) {
      pantalla.escribir(cita)
      await unRato()
    }
    deC.guardar()
    await unRato()
    expect(await queda(a)).toEqual(enLosDos('Lo de A, inventado'))
    deA.guardar()
    b.cerrar()
    await unRato()
    expect(await queda(a)).toEqual(enLosDos('Lo de B, inventado'))
    expect(a.formularios.aMedias()).toHaveLength(1)
  })

  it('la misma, pisada dos veces: vuelve su última versión, y no la primera', async () => {
    const [a, b] = [await Pestana.abrir(), await Pestana.abrir()]
    const [deA, deB] = [a.entrar(), b.entrar()]
    for (const vez of [1, 2, 3]) {
      deB.escribir(`Lo de B, versión ${vez}`)
      await unRato()
      deA.escribir(`Lo de A, versión ${vez}`)
      await unRato()
    }
    deA.guardar()
    await unRato()
    expect(await queda(a)).toEqual(enLosDos('Lo de B, versión 3'))
    expect(a.formularios.aMedias()).toHaveLength(1)
  })

  it('al azar: queda a medias lo último de cada formulario sin acabar, y nada más, también si el navegador se cierra de golpe', { timeout: 60_000 }, async () => {
    for (let semilla = 1; semilla <= 25; semilla++) {
      const azar = crearAzar(semilla)
      const pestanas = [await Pestana.abrir(), await Pestana.abrir(), await Pestana.abrir()]
      const abierto: (Pantalla | null)[] = [null, null, null]
      /** Lo que tiene sin acabar cada formulario, abierto o ya cerrado. Lo recuperado es del que lo escribió y del que lo recupera, hasta que uno siga o acabe. */
      const suyo = new Map<Pantalla, string>()
      const yaNo = (cita: string | undefined) => {
        for (const [pantalla, otra] of [...suyo]) if (otra === cita) suyo.delete(pantalla)
      }
      const hecho: string[] = []
      for (let paso = 1; paso <= 40; paso++) {
        const i = azar.entero(3)
        const [p, pantalla] = [pestanas[i]!, abierto[i]]
        const que = pantalla ? azar.elige(['escribir', 'escribir', 'escribir', 'guardar', 'cancelar', 'salir', 'ocultar', 'cerrar'] as const) : 'entrar'
        hecho.push(`${i}: ${que}`)
        const contexto = `semilla ${semilla}: ${hecho.join(', ')}`
        if (!pantalla) {
          const nueva = (abierto[i] = p.entrar())
          if (nueva.recuperado !== null) suyo.set(nueva, nueva.recuperado)
        } else if (que === 'escribir') {
          const cita = `Texto inventado ${paso}`
          pantalla.escribir(cita)
          yaNo(suyo.get(pantalla))
          suyo.set(pantalla, cita)
          // Unas veces da tiempo a que se anote solo, y otras no.
          if (azar.prob(0.5)) await unRato()
          else p.ocultar()
        } else if (que === 'guardar' || que === 'cancelar') {
          pantalla[que]()
          yaNo(suyo.get(pantalla))
        } else if (que === 'ocultar') p.ocultar()
        else if (que === 'cerrar') p.cerrar()
        else pantalla.salir()
        if (['guardar', 'cancelar', 'salir', 'cerrar'].includes(que)) abierto[i] = null
        p.ocultar(true)
        await unRato(1)
        const sinAcabar = [...new Set(suyo.values())].sort()
        expect(p.formularios.aMedias(), contexto).toHaveLength(sinAcabar.length)

        if (paso % 10 !== 0) continue
        // Se cierra todo de golpe, y al volver se va acabando lo que sale hasta que no queda nada: con lo de los dos almacenes, y solo con la base.
        const deAntes = localStorage
        const filas = await p.bd.formularios.toArray()
        for (const almacen of [almacenEnMemoria(loQueHayEn(deAntes)), almacenEnMemoria()]) {
          vi.stubGlobal('localStorage', almacen)
          const otroDia = await Pestana.abrir()
          const salen: string[] = []
          for (let una = otroDia.entrar(); una.recuperado !== null && salen.length < 10; una = otroDia.entrar()) {
            salen.push(una.recuperado)
            una.cancelar()
          }
          expect(salen.sort(), contexto).toEqual(sinAcabar)
          await unRato()
          await p.bd.formularios.bulkPut(filas)
        }
        vi.stubGlobal('localStorage', deAntes)
      }
      localStorage.clear()
      await pestanas[0]!.bd.formularios.clear()
    }
  })
})
