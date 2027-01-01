import './ui/estilos/indice.css'
import { copiaSinAbrir } from './datos/copia-sin-abrir'
import { LO_ESCRITO_SE_CONSERVA } from './datos/errores'
import { limpiarRestosFase0 } from './datos/limpieza-fase0'
import { pedirPersistencia } from './datos/proteccion'
import { AJUSTE, Repositorio } from './datos/repositorio'
import { textoErrorApertura, TEXTO_ACTUALIZACION_BLOQUEADA, TEXTO_GUARDAR_COPIA, TITULO_ACTUALIZACION_BLOQUEADA, TITULO_ERROR_INICIO, TITULO_GUARDAR_COPIA } from './ui/error-inicio'
import { escucharInstalacion } from './pwa/instalacion'
import { registrarServiceWorker } from './pwa/registro'
import { prepararApariencia } from './ui/apariencia'
import { montarApp } from './ui/app'
import { avisar, montarAvisos } from './ui/avisos'
import { estadoCarga } from './ui/componentes/estados'
import { botonesDeLoLeido } from './ui/componentes/exportar'
import { despuesDePintar, h } from './ui/h'

// Antes de que haya nada que ver, los colores y la letra que se eligieron en este aparato.
prepararApariencia()

/**
 * Un error que la app no esperaba puede llegar en cualquier momento (quizá mientras se escribe): no se lleva el foco. Se
 * dice qué hacer y, al final, lo que dice el navegador: a quien usa la app no le sirve, pero a quien lo arregle, sí.
 */
const avisarDeLoInesperado = (motivo: string) =>
  avisar(`Algo ha fallado. Si la app deja de ir bien, ciérrala y vuelve a abrirla: ${LO_ESCRITO_SE_CONSERVA}. (Error inesperado: ${motivo})`, 'error', {
    enfocar: false,
  })
window.addEventListener('error', (ev) => {
  // Esto no es un fallo: el navegador dice que deja alguna medida (de la lista, de una tira…) para el siguiente dibujo.
  if (!ev.message.startsWith('ResizeObserver loop')) avisarDeLoInesperado(ev.message)
})
window.addEventListener('unhandledrejection', (ev) => avisarDeLoInesperado(ev.reason instanceof Error ? ev.reason.message : String(ev.reason)))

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

/** Una pantalla sencilla (sin la app) con un título, unos párrafos y «Recargar». */
function pantallaInicio(raiz: HTMLElement, titulo: string, ...parrafos: (HTMLElement | null)[]): HTMLElement {
  const pantalla = h(
    'main',
    { id: 'contenido', class: 'error-inicio', tabindex: '-1' },
    h('h1', null, titulo),
    ...parrafos,
    h('button', { type: 'button', class: 'boton primario', onclick: () => location.reload() }, 'Recargar'),
  )
  raiz.replaceChildren(pantalla)
  montarAvisos(raiz)
  return pantalla
}

/**
 * Si lo guardado se puede leer aunque el glosario no se abra, en esa pantalla se ofrece una copia. Leerlo puede llevar un rato: se
 * pone debajo de todo, para que al llegar no se mueva «Recargar», y se anuncia.
 */
async function ofrecerCopia(pantalla: HTMLElement): Promise<void> {
  const aviso = h('div', { class: 'tramo', role: 'status' })
  pantalla.append(aviso)
  const texto = await copiaSinAbrir(new Date())
  if (texto === null) return
  aviso.append(h('h2', null, TITULO_GUARDAR_COPIA), h('p', null, TEXTO_GUARDAR_COPIA))
  pantalla.append(botonesDeLoLeido(texto))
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
    const pantalla = pantallaInicio(raiz, TITULO_ERROR_INICIO, h('p', null, explicacion), detalle ? h('p', { class: 'ayuda' }, 'Lo que dice el navegador: ', detalle) : null)
    void ofrecerCopia(pantalla)
  }
  // Lo que dejara en este aparato la página de prueba de la fase 0: se borra en silencio y sin que nadie lo espere.
  // También si el glosario no se pudo abrir: si es por falta de espacio, quizá lo ocupe justo eso.
  despuesDePintar(() => void limpiarRestosFase0())
}

void iniciar()
