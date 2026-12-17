import { letraIndice } from '../../dominio/normalizar'
import type { Termino } from '../../dominio/tipos'
import { cuentaPendientes, indice, slugDe } from '../consultas'
import { h } from '../h'
import { enlace } from '../rutas'
import type { Contexto, Vista } from './tipos'

export function vistaInicio(ctx: Contexto): Vista {
  const { repo } = ctx
  const ind = indice(repo)
  const grupos = new Map<string, Termino[]>()
  for (const t of ind.terminosIndice) {
    const letra = letraIndice(t.nombre)
    const g = grupos.get(letra)
    if (g) g.push(t)
    else grupos.set(letra, [t])
  }
  const letras = [...grupos.keys()].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : 0))

  const idLetra = (l: string) => `letra-${l === '#' ? 'otros' : l}`
  const nBorradores = cuentaPendientes(ind)

  const contenido =
    ind.terminosIndice.length === 0
      ? h(
          'div',
          { class: 'vacio' },
          h('p', null, 'Aún no hay términos con definiciones documentadas.'),
          h('p', null, 'Empieza con «Añadir definición». Lo que guardes incompleto quedará en «Borradores».'),
        )
      : [
          h(
            'nav',
            { class: 'letras', 'aria-label': 'Ir a la letra' },
            letras.map((l) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'letra',
                  'aria-label': l === '#' ? 'Otros' : `Letra ${l}`,
                  onclick: () => {
                    const destino = document.getElementById(idLetra(l))
                    destino?.scrollIntoView({ block: 'start' })
                    destino?.focus({ preventScroll: true })
                  },
                },
                l,
              ),
            ),
          ),
          h(
            'div',
            { class: 'indice-az' },
            letras.map((l) =>
              h(
                'section',
                { class: 'grupo-letra' },
                h('h2', { id: idLetra(l), tabindex: '-1' }, l === '#' ? 'Otros' : l),
                h(
                  'ul',
                  { class: 'lista-terminos' },
                  (grupos.get(l) ?? []).map((t) => {
                    const n = ind.documentadasPor.get(t.id)?.length ?? 0
                    return h(
                      'li',
                      null,
                      h('a', { href: enlace({ vista: 'termino', slug: slugDe(t, repo) }) }, t.nombre),
                      h('span', { class: 'cuenta' }, ` ${n} ${n === 1 ? 'definición' : 'definiciones'}`),
                    )
                  }),
                ),
              ),
            ),
          ),
        ]

  return {
    titulo: 'Inicio',
    el: h(
      'section',
      { class: 'vista-inicio' },
      h('h1', { tabindex: '-1' }, 'Índice de términos'),
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, 'Añadir definición'),
        h('a', { class: 'boton', href: enlace({ vista: 'borradores' }) }, `Borradores (${nBorradores})`),
      ),
      contenido,
    ),
  }
}
