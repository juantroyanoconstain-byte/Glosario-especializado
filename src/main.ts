import './ui/estilos.css'
import { Repositorio } from './datos/repositorio'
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

async function iniciar(): Promise<void> {
  const raiz = document.getElementById('app')
  if (!raiz) return
  try {
    const repo = await Repositorio.abrir()
    montarApp(raiz, repo)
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
