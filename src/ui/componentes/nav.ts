/**
 * La navegación: los cinco destinos y, solo en el computador, lo que en el teléfono está dentro de «Más» y cuándo se hizo
 * la última copia. En el teléfono va abajo; en el computador, a un lado (src/ui/estilos/armazon.css).
 *
 * «Fuentes» y «Ayuda» no salen hasta que existan.
 */
import { NOMBRE_APP } from '../../configuracion'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { cuentaPendientes, indice } from '../consultas'
import { h } from '../h'
import { destinoDe, enlace, type Destino, type Ruta } from '../rutas'
import { icono } from '../svg'
import { haceCuanto } from '../texto'

const DESTINOS: { destino: Destino; texto: string }[] = [
  { destino: 'inicio', texto: 'Inicio' },
  { destino: 'biblia', texto: 'Biblia' },
  { destino: 'glosario', texto: 'Glosario' },
  { destino: 'localizar', texto: 'Localizar' },
  { destino: 'mas', texto: 'Más' },
]

export interface Nav {
  el: HTMLElement
  /** Señala dónde se está. */
  marcar(ruta: Ruta): void
  /** Pone al día los borradores y la última copia. */
  refrescar(): void
}

function textoUltimaCopia(repo: Repositorio): string {
  const { terminos, definiciones, obras, autores, ediciones } = repo.estado
  // Sin nada guardado, no hay nada que copiar: no se dice nada.
  if (![terminos, definiciones, obras, autores, ediciones].some((tabla) => tabla.size > 0)) return ''
  const ultima = repo.ajuste<number>(AJUSTE.ultimaCopia)
  return ultima ? `Última copia: ${haceCuanto(ultima)}` : 'Aún no has hecho ninguna copia'
}

export function montarNav(repo: Repositorio): Nav {
  const cuentaBorradores = h('span')
  const pie = h('p', { class: 'nav-pie' })
  const destinos = DESTINOS.map(({ destino, texto }) => ({
    destino,
    // Si ya se está ahí, solo sube arriba, se vea como se vea: no se viene a quitar un filtro (ver navegacion.ts).
    a: h('a', { href: enlace({ vista: destino }), 'data-destino': '' }, h('span', { class: 'hueco' }, icono(destino)), texto),
  }))
  const deMas = [
    { vista: 'copias', a: h('a', { href: enlace({ vista: 'copias' }) }, 'Copias') },
    { vista: 'borradores', a: h('a', { href: enlace({ vista: 'borradores' }) }, 'Borradores ', cuentaBorradores) },
    { vista: 'papelera', a: h('a', { href: enlace({ vista: 'papelera' }) }, 'Papelera') },
    { vista: 'ajustes', a: h('a', { href: enlace({ vista: 'ajustes' }) }, 'Ajustes') },
  ] satisfies { vista: Ruta['vista']; a: HTMLAnchorElement }[]

  /** «page» si el enlace lleva justo a esa pantalla; «true» si se está más adentro. */
  const senalar = (a: HTMLAnchorElement, ruta: Ruta, dentro: boolean) => {
    // «No encontrado» no es ninguno de estos sitios, aunque para salir de ahí su dirección sea la de Inicio (ver enlace).
    if (ruta.vista !== 'no-encontrada' && a.getAttribute('href') === enlace(ruta)) a.setAttribute('aria-current', 'page')
    else if (dentro) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }

  const refrescar = () => {
    // Un 0 no se enseña: no hay nada que mirar.
    cuentaBorradores.textContent = String(cuentaPendientes(indice(repo)) || '')
    pie.textContent = textoUltimaCopia(repo)
  }
  // «Hace 9 días» deja de ser verdad con la app abierta de un día para otro: se mira al volver a ella.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refrescar()
  })

  return {
    el: h(
      'nav',
      { class: 'nav', 'aria-label': 'Principal' },
      h('p', { class: 'nav-marca' }, NOMBRE_APP),
      h('ul', { class: 'nav-lista' }, destinos.map(({ a }) => h('li', null, a))),
      h('ul', { class: 'nav-mas', 'aria-label': 'Más' }, deMas.map(({ a }) => h('li', null, a))),
      pie,
    ),
    marcar: (ruta) => {
      for (const { destino, a } of destinos) senalar(a, ruta, destinoDe(ruta) === destino)
      // A «Cómo instalar» se llega desde Ajustes.
      for (const { vista, a } of deMas) senalar(a, ruta, vista === 'ajustes' && ruta.vista === 'instalar')
    },
    refrescar,
  }
}
