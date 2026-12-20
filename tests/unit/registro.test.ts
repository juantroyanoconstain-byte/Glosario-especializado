/**
 * Registro del service worker (src/pwa/registro.ts), con y sin el interruptor de emergencia
 * (DESACTIVAR_SIN_CONEXION en vite.config.ts). Sin navegador: se simulan la página, `navigator.serviceWorker` y sus
 * registros. Lo que pasa de verdad con dos builds reales lo comprueba tests/e2e/actualizacion.spec.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cambiarEstadoPwa, estadoPwa, sinConexion, TEXTO_SIN_CONEXION } from '../../src/pwa/estado'
import { registrarServiceWorker, type OpcionesRegistro } from '../../src/pwa/registro'

/** En GitHub Pages, todos los sitios de una misma cuenta comparten este origen (la cuenta es ficticia). */
const ORIGEN = 'https://cuenta-ficticia.github.io'
const BASE = '/Glosario-especializado/'
const NUESTRO_ALCANCE = `${ORIGEN}${BASE}`
const NUESTRO_SW = `${ORIGEN}${BASE}sw.js`

interface Trabajador {
  scriptURL: string
}

/** Un registro de service worker simulado (con su script donde se diga): cuenta las veces que se quita. */
function registro(scope: string, script: string | null, donde: 'installing' | 'waiting' | 'active' = 'active') {
  const reg = {
    scope,
    installing: null as Trabajador | null,
    waiting: null as Trabajador | null,
    active: null as Trabajador | null,
    unregister: vi.fn(async () => true),
    addEventListener: vi.fn(),
    update: vi.fn(async () => undefined),
  }
  if (script) reg[donde] = { scriptURL: script }
  return reg
}

type Registro = ReturnType<typeof registro>

/**
 * Simula el navegador con la app abierta en su dirección y esos registros. Las cachés, IndexedDB y localStorage
 * quedan vigilados: `usos` dice qué se tocó de ellos.
 */
function simularNavegador(registros: Registro[], opciones: { controlador?: string; sinServiceWorker?: boolean } = {}) {
  const usos: string[] = []
  const vigilado = (nombre: string) =>
    new Proxy(
      {},
      {
        get: (_obj, prop) => {
          usos.push(`${nombre}.${String(prop)}`)
          return () => undefined
        },
      },
    )
  const nuevo = registro(NUESTRO_ALCANCE, null)
  const contenedor = {
    controller: opciones.controlador ? { scriptURL: opciones.controlador } : null,
    register: vi.fn(async (_url: string, _op?: RegistrationOptions) => nuevo),
    getRegistrations: vi.fn(async () => registros),
    addEventListener: vi.fn(),
  }
  vi.stubGlobal('navigator', opciones.sinServiceWorker ? { onLine: true } : { serviceWorker: contenedor, onLine: true })
  vi.stubGlobal('window', {
    location: { href: `${NUESTRO_ALCANCE}#/` },
    setInterval: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() })
  vi.stubGlobal('caches', vigilado('caches'))
  vi.stubGlobal('indexedDB', vigilado('indexedDB'))
  vi.stubGlobal('localStorage', vigilado('localStorage'))
  return { contenedor, usos }
}

const opciones = (sinConexionDesactivada?: boolean): OpcionesRegistro => ({
  formularioAMedias: () => false,
  antesDeRecargar: async () => undefined,
  ...(sinConexionDesactivada === undefined ? {} : { sinConexionDesactivada }),
})

const DESACTIVADO = 'Uso sin conexión desactivado temporalmente: por ahora necesita internet'
const textoDelIndicador = () => TEXTO_SIN_CONEXION[sinConexion(estadoPwa())]

beforeEach(() => {
  vi.stubEnv('BASE_URL', BASE)
  cambiarEstadoPwa({ desactivada: false, soportado: true, controlada: false, precargaLista: false })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('interruptor de emergencia encendido', () => {
  it('no registra nada, quita el registro de ESTA app y deja en paz los de otros sitios de la misma cuenta', async () => {
    const nuestro = registro(NUESTRO_ALCANCE, NUESTRO_SW)
    // Otro alcance, pero con nuestro sw.js (p. ej., a medio instalar): también es de esta app.
    const conNuestroScript = registro(`${NUESTRO_ALCANCE}otra-parte/`, NUESTRO_SW, 'installing')
    // Otros sitios publicados en la misma cuenta: el de otro proyecto y el sitio principal de la cuenta.
    const otroProyecto = registro(`${ORIGEN}/otro-proyecto/`, `${ORIGEN}/otro-proyecto/sw.js`)
    const sitioDeLaCuenta = registro(`${ORIGEN}/`, `${ORIGEN}/sw.js`, 'waiting')
    const { contenedor, usos } = simularNavegador([nuestro, conNuestroScript, otroProyecto, sitioDeLaCuenta], {
      controlador: NUESTRO_SW,
    })

    await registrarServiceWorker(opciones(true))

    expect(contenedor.register).not.toHaveBeenCalled()
    expect(nuestro.unregister).toHaveBeenCalledTimes(1)
    expect(conNuestroScript.unregister).toHaveBeenCalledTimes(1)
    expect(otroProyecto.unregister).not.toHaveBeenCalled()
    expect(sitioDeLaCuenta.unregister).not.toHaveBeenCalled()
    // Ni las cachés, ni los datos (IndexedDB), ni lo escrito a medias (localStorage).
    expect(usos).toEqual([])
    // Aunque al abrirla la controlara nuestro service worker, dice que por ahora necesita internet.
    expect(sinConexion(estadoPwa())).toBe('desactivada')
    expect(textoDelIndicador()).toBe(DESACTIVADO)
  })

  it('quien la abre por primera vez (sin registros): no registra nada y lo dice desde el principio', async () => {
    const { contenedor, usos } = simularNavegador([])
    const registrando = registrarServiceWorker(opciones(true))
    // Antes de esperar a nada.
    expect(textoDelIndicador()).toBe(DESACTIVADO)
    await registrando
    expect(contenedor.register).not.toHaveBeenCalled()
    expect(contenedor.getRegistrations).toHaveBeenCalledTimes(1)
    expect(usos).toEqual([])
    expect(textoDelIndicador()).toBe(DESACTIVADO)
  })

  it('en un navegador sin service worker dice lo mismo (no «Este navegador no deja prepararla…»)', async () => {
    simularNavegador([], { sinServiceWorker: true })
    await registrarServiceWorker(opciones(true))
    expect(textoDelIndicador()).toBe(DESACTIVADO)
  })

  it('si no se pueden consultar o quitar los registros, no falla, sigue con los demás y lo dice igual', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const noSeDeja = registro(NUESTRO_ALCANCE, NUESTRO_SW)
    noSeDeja.unregister.mockRejectedValueOnce(new Error('fallo simulado'))
    const otro = registro(`${NUESTRO_ALCANCE}otra-parte/`, NUESTRO_SW, 'waiting')
    simularNavegador([noSeDeja, otro])
    await expect(registrarServiceWorker(opciones(true))).resolves.toBeUndefined()
    expect(otro.unregister).toHaveBeenCalledTimes(1)
    expect(textoDelIndicador()).toBe(DESACTIVADO)

    const { contenedor } = simularNavegador([])
    contenedor.getRegistrations.mockRejectedValueOnce(new Error('fallo simulado'))
    await expect(registrarServiceWorker(opciones(true))).resolves.toBeUndefined()
    expect(contenedor.register).not.toHaveBeenCalled()
    expect(textoDelIndicador()).toBe(DESACTIVADO)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})

describe('interruptor de emergencia apagado: todo sigue como antes', () => {
  for (const [nombre, valor] of [
    ['sin decir nada', undefined],
    ['con false', false],
  ] as const) {
    it(`${nombre}: registra nuestro sw.js con su alcance y no quita ningún registro`, async () => {
      const nuestro = registro(NUESTRO_ALCANCE, NUESTRO_SW)
      const otroProyecto = registro(`${ORIGEN}/otro-proyecto/`, `${ORIGEN}/otro-proyecto/sw.js`)
      const { contenedor, usos } = simularNavegador([nuestro, otroProyecto])
      await registrarServiceWorker(opciones(valor))
      expect(contenedor.register).toHaveBeenCalledTimes(1)
      expect(contenedor.register).toHaveBeenCalledWith(NUESTRO_SW, { scope: BASE })
      expect(contenedor.getRegistrations).not.toHaveBeenCalled()
      expect(nuestro.unregister).not.toHaveBeenCalled()
      expect(otroProyecto.unregister).not.toHaveBeenCalled()
      expect(usos).toEqual([])
      expect(estadoPwa().desactivada).toBe(false)
      expect(textoDelIndicador()).toBe('Ábrela una vez con internet para prepararla')
    })
  }

  it('si nuestro service worker ya la controlaba al abrir: «Lista para usar sin conexión»', async () => {
    const { contenedor } = simularNavegador([registro(NUESTRO_ALCANCE, NUESTRO_SW)], { controlador: NUESTRO_SW })
    await registrarServiceWorker(opciones(false))
    expect(contenedor.register).toHaveBeenCalledTimes(1)
    expect(textoDelIndicador()).toBe('Lista para usar sin conexión')
  })
})
