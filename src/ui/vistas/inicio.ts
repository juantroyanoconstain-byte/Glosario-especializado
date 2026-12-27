import { buscadorDelGlosario } from '../componentes/buscador'
import { cuentaPendientes, indice } from '../consultas'
import { h, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

/** Texto provisional: la pantalla definitiva de «Primeros pasos» llega con la de consulta de la versión 2. */
function primerosPasos(): HTMLElement {
  return h(
    'div',
    { class: 'vacio primeros-pasos' },
    h('h2', null, 'Primeros pasos'),
    h('p', null, 'Aún no hay términos con definiciones documentadas.'),
    h('p', null, 'Empieza con «Añadir definición». Lo que guardes incompleto quedará en «Borradores».'),
    h(
      'p',
      null,
      '¿Tienes una copia de tu glosario? Tráela desde ',
      h('a', { href: enlace({ vista: 'copias' }) }, 'Copias'),
      ', con el botón «Elegir archivo de copia…».',
    ),
  )
}

/** Inicio: el buscador y, si aún no hay ningún término que enseñar, los primeros pasos. */
export function vistaInicio(ctx: Contexto): Vista {
  const { repo } = ctx
  const zonaPasos = h('div')
  const botonBorradores = h('a', { class: 'boton', href: enlace({ vista: 'borradores' }) })
  const buscador = buscadorDelGlosario(ctx, { en: 'inicio', alBuscar: (buscando) => (zonaPasos.hidden = buscando) })

  const pintarDatos = () => {
    const ind = indice(repo)
    botonBorradores.textContent = `Borradores (${cuentaPendientes(ind)})`
    vaciarYPoner(zonaPasos, ind.terminosIndice.length === 0 ? primerosPasos() : '')
    buscador.refrescar()
  }
  pintarDatos()

  const indicador = indicadorSinConexion()
  return {
    titulo: 'Inicio',
    alCambiarDatos: pintarDatos,
    estado: buscador.estado,
    destruir: () => {
      buscador.destruir()
      indicador.destruir()
    },
    el: h(
      'section',
      { class: 'vista-inicio' },
      h('h1', { tabindex: '-1' }, 'Inicio'),
      indicador.el,
      buscador.el,
      h('div', { class: 'acciones' }, h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, 'Añadir definición'), botonBorradores),
      buscador.resultados,
      zonaPasos,
    ),
  }
}
