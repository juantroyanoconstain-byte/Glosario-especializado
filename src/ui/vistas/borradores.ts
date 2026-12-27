import { entrecomillar } from '../../dominio/cita'
import { indice, slugDe } from '../consultas'
import { barraDeMas } from '../componentes/barra'
import { borrarDefinicion } from '../componentes/tarjeta'
import { h } from '../h'
import { enlace } from '../rutas'
import type { Contexto, Vista } from './tipos'

export function vistaBorradores(ctx: Contexto): Vista {
  const { repo } = ctx
  const ind = indice(repo)
  const e = repo.estado
  return {
    titulo: 'Borradores',
    el: h(
      'section',
      { class: 'vista-borradores' },
      barraDeMas(),
      h('h1', { tabindex: '-1' }, 'Borradores'),
      h(
        'p',
        { class: 'ayuda' },
        'Definiciones guardadas a las que les falta algún dato para estar documentadas. No salen en la ficha del término hasta completarlas.',
      ),
      ind.borradores.length === 0
        ? h('p', { class: 'vacio' }, 'No hay definiciones en borrador.')
        : h(
            'ul',
            { class: 'lista-borradores' },
            ind.borradores.map(({ definicion: d, faltan }) => {
              const t = e.terminos.get(d.terminoId)
              return h(
                'li',
                { class: 'item-borrador', 'data-definicion': d.id },
                h(
                  'p',
                  { class: 'borrador-termino' },
                  h('span', { class: 'etiqueta pendiente' }, 'Borrador'),
                  ' ',
                  t?.nombre ?? '',
                  t && !ind.documentadasPor.has(t.id) ? [' ', h('span', { class: 'etiqueta sin-documentar' }, 'sin definiciones documentadas')] : '',
                ),
                h('p', { class: 'cita-breve' }, d.cita ? entrecomillar(d.cita) : '(sin cita)'),
                t && !ind.documentadasPor.has(t.id)
                  ? h('p', { class: 'ayuda' }, `«${t.nombre}» no sale en el índice A–Z hasta que tenga al menos una definición documentada.`)
                  : '',
                h('p', { class: 'falta' }, 'Para estar documentada:'),
                h('ul', { class: 'faltan' }, faltan.map((p) => h('li', null, p.mensaje))),
                h(
                  'div',
                  { class: 'acciones' },
                  h('a', { class: 'boton primario', href: enlace({ vista: 'definicion', id: d.id }) }, 'Completar'),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'boton',
                      onclick: () => {
                        void borrarDefinicion(d, repo)
                      },
                    },
                    'Borrar',
                  ),
                ),
              )
            }),
          ),
      ind.terminosSinDefiniciones.length
        ? h(
            'section',
            { class: 'sin-definiciones' },
            h('h2', null, 'Términos sin definiciones documentadas'),
            h('p', { class: 'ayuda' }, 'Aún no tienen ninguna definición, ni siquiera en borrador. No aparecen en el índice A–Z hasta tener al menos una definición documentada.'),
            h(
              'ul',
              { class: 'lista-sin-definiciones' },
              ind.terminosSinDefiniciones.map((t) =>
                h(
                  'li',
                  null,
                  h(
                    'span',
                    { class: 'termino-pendiente' },
                    h('a', { href: enlace({ vista: 'termino', slug: slugDe(t, repo) }) }, t.nombre),
                    ' ',
                    h('span', { class: 'etiqueta sin-documentar' }, 'sin definiciones documentadas'),
                  ),
                  h('a', { class: 'boton', href: enlace({ vista: 'nueva', terminoId: t.id }) }, 'Añadir definición'),
                ),
              ),
            ),
          )
        : '',
    ),
  }
}
