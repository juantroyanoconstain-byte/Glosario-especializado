import './ui/estilos/indice.css'
import { limpiarRestosFase0 } from './datos/limpieza-fase0'
import { pedirPersistencia } from './datos/proteccion'
import { AJUSTE, Repositorio } from './datos/repositorio'
import { textoErrorApertura, TEXTO_ACTUALIZACION_BLOQUEADA, TITULO_ACTUALIZACION_BLOQUEADA, TITULO_ERROR_INICIO } from './ui/error-inicio'
import { escucharInstalacion } from './pwa/instalacion'
import { registrarServiceWorker } from './pwa/registro'
import { prepararApariencia } from './ui/apariencia'
import { montarApp } from './ui/app'
import { avisar } from './ui/avisos'
import { estadoCarga } from './ui/componentes/estados'
import { h } from './ui/h'

// Antes de que haya nada que ver, los colores y la letra que se eligieron en este aparato.
prepararApariencia()

// Un error que la app no esperaba puede llegar en cualquier momento (quizá mientras se escribe): no se lleva el foco.
window.addEventListener('error', (ev) => {
  avisar(`Error inesperado: ${ev.message}`, 'error', { enfocar: false })
})
window.addEventListener('unhandledrejection', (ev) => {
  const motivo = ev.reason instanceof Error ? ev.reason.message : String(ev.reason)
  avisar(`Error inesperado: ${motivo}`, 'error', { enfocar: false })
})

// El navegador puede ofrecer la instalación muy pronto: se escucha antes de nada.
escucharInstalacion()

/**
 * Tras el primer guardado de datos (en cada sesión), pide al navegador que no los borre por su cuenta.
 * Si ya lo aceptó, no se vuelve a pedir. Copias muestra lo que contestó.
 */
function pedirProteccionTrasGuardar(repo: Repositorio): void {
  const inicial = repo.ajuste<number>(AJUSTE.ultimoCambio)
  const dejar = repo.suscribir((origen) => {
    if (origen !== 'aqui' || repo.ajuste<number>(AJUSTE.ultimoCambio) === inicial) return
    dejar()
    void pedirPersistencia()
  })
}

/** Registra el service worker cuando la página terminó de cargar (para no retrasar la primera pantalla). */
function alTerminarDeCargar(fn: () => void): void {
  if (document.readyState === 'complete') fn()
  else window.addEventListener('load', fn, { once: true })
}

/** Con la pantalla ya pintada: después del siguiente dibujo del navegador (con la página oculta, cuando se vea). */
function despuesDePintar(fn: () => void): void {
  window.requestAnimationFrame(() => window.setTimeout(fn, 0))
}

/** Una pantalla sencilla (sin la app) con un título, unos párrafos y «Recargar». */
function pantallaInicio(raiz: HTMLElement, titulo: string, ...parrafos: (HTMLElement | null)[]): void {
  raiz.replaceChildren(
    h(
      'main',
      { id: 'contenido', class: 'error-inicio', tabindex: '-1' },
      h('h1', null, titulo),
      ...parrafos,
      h('button', { type: 'button', class: 'boton primario', onclick: () => location.reload() }, 'Recargar'),
    ),
  )
}

async function iniciar(): Promise<void> {
  const raiz = document.getElementById('app')
  if (!raiz) return
  // En un aparato lento, o con el glosario muy lleno, abrirlo puede llevar un rato. Si es un momento, no llega a verse.
  raiz.replaceChildren(estadoCarga('Abriendo tu glosario…'))
  let terminado = false
  // Si la actualización de la estructura espera a otra pestaña o ventana y no sigue enseguida, se explica qué hacer.
  const alBloquear = () => {
    window.setTimeout(() => {
      if (!terminado) pantallaInicio(raiz, TITULO_ACTUALIZACION_BLOQUEADA, h('p', null, TEXTO_ACTUALIZACION_BLOQUEADA))
    }, 1000)
  }
  try {
    const repo = await Repositorio.abrir(undefined, { alBloquear })
    terminado = true
    const app = montarApp(raiz, repo)
    pedirProteccionTrasGuardar(repo)
    if (import.meta.env.PROD) {
      const registrar = () => {
        void registrarServiceWorker({
          formularioAMedias: app.formularioAMedias,
          antesDeRecargar: () => repo.esperarEscrituras(),
          sinConexionDesactivada: __SIN_CONEXION_DESACTIVADA__,
        })
      }
      // Con el interruptor de emergencia no se descarga nada: se hace ya, y así el indicador lo dice desde el principio.
      if (__SIN_CONEXION_DESACTIVADA__) registrar()
      else alTerminarDeCargar(registrar)
    }
  } catch (err) {
    terminado = true
    const { explicacion, detalle } = textoErrorApertura(err)
    pantallaInicio(raiz, TITULO_ERROR_INICIO, h('p', null, explicacion), detalle ? h('p', { class: 'ayuda' }, detalle) : null)
  }
  // Lo que dejara en este aparato la página de prueba de la fase 0: se borra en silencio y sin que nadie lo espere.
  // También si el glosario no se pudo abrir: si es por falta de espacio, quizá lo ocupe justo eso.
  despuesDePintar(() => void limpiarRestosFase0())
}

void iniciar()
