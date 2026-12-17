/**
 * Registro del service worker (lo que hace que la app funcione sin conexión) y avisos de versión nueva.
 *
 * Se usa la API del navegador directamente, sin recargas automáticas: la página solo se recarga
 * cuando la persona pulsa «Actualizar» y no hay un formulario a medias (ver actualizacion.ts).
 */
import { crearControlActualizacion, type ControlActualizacion } from './actualizacion'
import { cambiarEstadoPwa, estadoPwa } from './estado'

/** Cada cuánto se pregunta si hay versión nueva mientras la app está abierta y a la vista. */
const CADA_CUANTO_BUSCAR = 60 * 60 * 1000
/** Al volver a la app (p. ej., desde otra app del teléfono), como mucho una búsqueda cada este tiempo. */
const MINIMO_ENTRE_BUSQUEDAS = 5 * 60 * 1000

let control: ControlActualizacion | null = null

/** La persona pulsó «Actualizar». */
export function pedirActualizacion(): void {
  control?.actualizar()
}

/** La app cambió de pantalla: si se esperaba a que terminara un formulario, quizá ya se pueda actualizar. */
export function avisarCambioDePantalla(): void {
  control?.alCambiarPantalla()
}

export interface OpcionesRegistro {
  /** true si la pantalla actual es un formulario con cambios sin guardar. */
  formularioAMedias: () => boolean
  /** Se espera a esto antes de recargar (p. ej., a que terminen de guardarse los datos). */
  antesDeRecargar: () => Promise<void>
}

export async function registrarServiceWorker(op: OpcionesRegistro): Promise<void> {
  const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker
  if (!sw) {
    // Sin service worker (p. ej., algunas ventanas privadas): la app no puede prepararse sin conexión.
    cambiarEstadoPwa({ soportado: false })
    return
  }
  const alcance = import.meta.env.BASE_URL
  const urlScript = new URL(`${alcance}sw.js`, window.location.href).href
  // En GitHub Pages, todos los sitios de una misma cuenta comparten dirección (origen): otro
  // service worker podría controlar la página. Solo cuenta el de esta app.
  const esNuestro = (t: ServiceWorker | null | undefined) => t?.scriptURL === urlScript

  // Si al abrir ya la controlaba nuestro service worker, este terminó su precarga en su día
  // (un service worker solo llega a activarse si guardó todo lo que necesita la app).
  let habiaControl = esNuestro(sw.controller)
  cambiarEstadoPwa({ soportado: true, controlada: habiaControl, precargaLista: habiaControl })

  let registro: ServiceWorkerRegistration | null = null
  control = crearControlActualizacion({
    formularioAMedias: op.formularioAMedias,
    // El service worker generado se activa al recibir este mensaje (y solo entonces).
    activar: () => registro?.waiting?.postMessage({ type: 'SKIP_WAITING' }),
    antesDeRecargar: op.antesDeRecargar,
    recargar: () => window.location.reload(),
    alCambiar: (actualizacion) => cambiarEstadoPwa({ actualizacion }),
  })

  sw.addEventListener('controllerchange', () => {
    if (!esNuestro(sw.controller)) {
      cambiarEstadoPwa({ controlada: false })
      return
    }
    if (habiaControl) {
      // Una versión nueva tomó el control (la activó esta pestaña u otra).
      control?.versionNuevaControla()
    } else {
      // Primera vez: el service worker recién instalado (con la precarga terminada) controla la página.
      habiaControl = true
      cambiarEstadoPwa({ controlada: true, precargaLista: true })
    }
  })

  /** Mira si hay una versión nueva instalada que espera, o si terminó la primera instalación. */
  const revisar = (reg: ServiceWorkerRegistration) => {
    if (esNuestro(sw.controller) && reg.waiting) control?.versionNuevaEsperando()
    if (!esNuestro(sw.controller) && (reg.waiting || reg.active)) cambiarEstadoPwa({ precargaLista: true })
  }

  const vigilarRegistro = (reg: ServiceWorkerRegistration) => {
    registro = reg
    const vigilar = (trabajador: ServiceWorker | null) => {
      trabajador?.addEventListener('statechange', () => revisar(reg))
    }
    vigilar(reg.installing)
    vigilar(reg.waiting)
    reg.addEventListener('updatefound', () => {
      vigilar(reg.installing)
      revisar(reg)
    })
    revisar(reg)

    // Buscar versiones nuevas de vez en cuando (el navegador también lo hace al abrir la app).
    let ultimaBusqueda = Date.now()
    const buscar = () => {
      if (!navigator.onLine) return
      ultimaBusqueda = Date.now()
      reg.update().catch(() => undefined)
    }
    window.setInterval(() => {
      if (document.visibilityState === 'visible') buscar()
    }, CADA_CUANTO_BUSCAR)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - ultimaBusqueda > MINIMO_ENTRE_BUSQUEDAS) buscar()
    })
  }

  /** Intenta registrar. Devuelve false si falló por algo pasajero (sin red, error del servidor…). */
  const intentarRegistrar = async (): Promise<boolean> => {
    try {
      vigilarRegistro(await sw.register(urlScript, { scope: alcance }))
      return true
    } catch (err) {
      console.error('No se pudo registrar el service worker', err)
      // SecurityError: el navegador no permite service workers aquí. Lo demás (sin red, un 404…) es pasajero.
      if (err instanceof DOMException && err.name === 'SecurityError') cambiarEstadoPwa({ soportado: false })
      return false
    }
  }

  if (await intentarRegistrar()) return
  if (!estadoPwa().soportado) return
  // Se reintenta al volver la conexión o al volver a la app; mientras, dice «Ábrela una vez con internet…».
  let intentando = false
  const reintentar = async () => {
    if (intentando || !navigator.onLine || document.visibilityState !== 'visible') return
    intentando = true
    const ok = await intentarRegistrar()
    intentando = false
    if (ok || !estadoPwa().soportado) {
      window.removeEventListener('online', reintentar)
      document.removeEventListener('visibilitychange', reintentar)
    }
  }
  window.addEventListener('online', reintentar)
  document.addEventListener('visibilitychange', reintentar)
}
