import './ui/estilos.css'
import { pedirPersistencia } from './datos/proteccion'
import { AJUSTE, Repositorio } from './datos/repositorio'
import { escucharInstalacion } from './pwa/instalacion'
import { registrarServiceWorker } from './pwa/registro'
import { montarApp } from './ui/app'
import { avisar } from './ui/avisos'
import { h } from './ui/h'

window.addEventListener('error', (ev) => {
  avisar(`Error inesperado: ${ev.message}`, 'error')
})
window.addEventListener('unhandledrejection', (ev) => {
  const motivo = ev.reason instanceof Error ? ev.reason.message : String(ev.reason)
  avisar(`Error inesperado: ${motivo}`, 'error')
})

// El navegador puede ofrecer la instalación muy pronto: se escucha antes de nada.
escucharInstalacion()

/**
 * Tras el primer guardado de datos (en cada sesión), pide al navegador que no los borre por su cuenta.
 * Si ya lo aceptó, no se vuelve a pedir. Ajustes muestra lo que contestó.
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

async function iniciar(): Promise<void> {
  const raiz = document.getElementById('app')
  if (!raiz) return
  try {
    const repo = await Repositorio.abrir()
    const app = montarApp(raiz, repo)
    pedirProteccionTrasGuardar(repo)
    if (import.meta.env.PROD) {
      alTerminarDeCargar(() => {
        void registrarServiceWorker({
          formularioAMedias: app.formularioAMedias,
          antesDeRecargar: () => repo.esperarEscrituras(),
        })
      })
    }
  } catch (err) {
    raiz.replaceChildren(
      h(
        'main',
        { id: 'contenido', class: 'error-inicio', tabindex: '-1' },
        h('h1', null, 'No se pudo abrir el glosario'),
        h(
          'p',
          null,
          'Este navegador no deja guardar datos aquí (por ejemplo, en una ventana privada o de incógnito), o el almacenamiento falló.',
        ),
        h('p', { class: 'ayuda' }, err instanceof Error ? err.message : String(err)),
        h('button', { type: 'button', class: 'boton primario', onclick: () => location.reload() }, 'Recargar'),
      ),
    )
  }
}

void iniciar()
