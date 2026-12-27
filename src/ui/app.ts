import type { Repositorio } from '../datos/repositorio'
import { avisarCambioDePantalla } from '../pwa/registro'
import { avisar, cerrarAvisos, montarAvisos } from './avisos'
import { montarAvisosFijos } from './componentes/avisos-fijos'
import { cuentaPendientes, indice } from './consultas'
import { h, vaciarYPoner } from './h'
import { enlace, leerRuta, type Ruta } from './rutas'
import { vistaAjustes } from './vistas/ajustes'
import { vistaAutor } from './vistas/autor'
import { vistaBiblia } from './vistas/biblia'
import { vistaBorradores } from './vistas/borradores'
import { vistaCopias } from './vistas/copias'
import { vistaEditar } from './vistas/editar'
import { vistaFormulario } from './vistas/formulario'
import { vistaGlosario } from './vistas/glosario'
import { vistaInicio } from './vistas/inicio'
import { vistaInstalar } from './vistas/instalar'
import { vistaLocalizar } from './vistas/localizar'
import { vistaMas } from './vistas/mas'
import { vistaPapelera } from './vistas/papelera'
import { vistaNoEncontrada, vistaTermino } from './vistas/termino'
import type { Contexto, Vista } from './vistas/tipos'

function crearVista(ruta: Ruta, ctx: Contexto): Vista {
  switch (ruta.vista) {
    case 'inicio':
      return vistaInicio(ctx)
    case 'biblia':
      return vistaBiblia(ctx)
    case 'glosario':
      return vistaGlosario(ctx)
    case 'localizar':
      return vistaLocalizar(ctx)
    case 'mas':
      return vistaMas(ctx)
    case 'termino':
      return vistaTermino(ctx, ruta.slug, ruta.autor)
    case 'nueva':
      return vistaFormulario(ctx, null, ruta.terminoId)
    case 'definicion':
      return vistaFormulario(ctx, ruta.id)
    case 'borradores':
      return vistaBorradores(ctx)
    case 'copias':
      return vistaCopias(ctx)
    case 'ajustes':
      return vistaAjustes(ctx)
    case 'papelera':
      return vistaPapelera(ctx)
    case 'editar':
      return vistaEditar(ctx, ruta.tabla, ruta.id)
    case 'autor':
      return vistaAutor(ctx, ruta.id)
    case 'instalar':
      return vistaInstalar(ctx)
    case 'no-encontrada':
      return vistaNoEncontrada()
  }
}

export interface App {
  /** true si la pantalla actual es un formulario con cambios sin guardar. */
  formularioAMedias(): boolean
}

/** Monta la app: cabecera, avisos, navegación y la pantalla que indique la ruta (#/…). */
export function montarApp(raiz: HTMLElement, repo: Repositorio): App {
  const ctx: Contexto = { repo }
  const contenido = h('main', { id: 'contenido', tabindex: '-1' })
  const cuentaBorradores = h('span', { class: 'cuenta-nav' })
  const enlaces: [Ruta['vista'], HTMLAnchorElement][] = [
    ['inicio', h('a', { href: enlace({ vista: 'inicio' }) }, 'Inicio')],
    ['nueva', h('a', { href: enlace({ vista: 'nueva' }) }, 'Añadir')],
    ['borradores', h('a', { href: enlace({ vista: 'borradores' }) }, 'Borradores', cuentaBorradores)],
    ['ajustes', h('a', { href: enlace({ vista: 'ajustes' }) }, 'Ajustes')],
  ]
  const cabecera = h(
    'header',
    { class: 'cabecera' },
    h('a', { class: 'marca', href: enlace({ vista: 'inicio' }) }, 'Glosario espiritual'),
    h('nav', { class: 'nav-principal', 'aria-label': 'Principal' }, enlaces.map(([, a]) => a)),
  )
  const avisosFijos = h('div', { class: 'avisos-fijos' })
  raiz.replaceChildren(cabecera, avisosFijos, contenido)
  montarAvisos(document.body)
  const avisos = montarAvisosFijos(avisosFijos, repo)

  // El enlace «Saltar al contenido» no debe cambiar la ruta.
  document.querySelector('a.saltar')?.addEventListener('click', (ev) => {
    ev.preventDefault()
    contenido.focus()
  })

  const actualizarCuentas = () => {
    const ind = indice(repo)
    const n = cuentaPendientes(ind)
    cuentaBorradores.textContent = n ? `(${n})` : ''
  }

  let vista: Vista | null = null
  const pintar = (enfocar: boolean) => {
    vista?.destruir?.()
    const ruta = leerRuta(location.hash)
    vista = crearVista(ruta, ctx)
    document.title = `${vista.titulo} · Glosario espiritual`
    vaciarYPoner(contenido, vista.el)
    // Los avisos de la pantalla anterior no deben tapar los botones del formulario.
    if (vista.esFormulario) cerrarAvisos()
    for (const [nombre, a] of enlaces) {
      const activa = nombre === ruta.vista || (nombre === 'nueva' && ruta.vista === 'definicion')
      if (activa) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    }
    actualizarCuentas()
    avisos.refrescar()
    if (enfocar) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      contenido.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
    }
    // Si se pidió actualizar mientras había un formulario a medias, ahora quizá ya se pueda.
    avisarCambioDePantalla()
  }

  window.addEventListener('hashchange', () => pintar(true))
  repo.suscribir((origen) => {
    actualizarCuentas()
    if (!vista) return
    if (vista.alCambiarDatos) vista.alCambiarDatos()
    else if (!vista.esFormulario) {
      const y = window.scrollY
      const foco = document.activeElement
      const enfocadoDentro = foco instanceof HTMLElement && contenido.contains(foco)
      pintar(false)
      window.scrollTo({ top: y, left: 0, behavior: 'instant' })
      if (enfocadoDentro) contenido.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
    } else if (origen === 'otra-pestana') {
      avisar('Los datos cambiaron en otra pestaña o ventana. Al guardar se tendrán en cuenta.', 'info')
    }
  })
  pintar(false)

  return {
    formularioAMedias: () => Boolean(vista?.esFormulario && (vista.tieneCambios?.() ?? true)),
  }
}
