import { letraIndice } from '../../dominio/normalizar'
import type { Termino } from '../../dominio/tipos'
import type { Repositorio } from '../../datos/repositorio'
import { buscadorDelGlosario } from '../componentes/buscador'
import { estadoVacio } from '../componentes/estados'
import { indice, slugDe } from '../consultas'
import { h, vaciarYPoner, type Hijo } from '../h'
import { enlace } from '../rutas'
import { cuentaDefiniciones } from '../texto'
import type { Contexto, Vista } from './tipos'

const botonAnadir = () => h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, 'Añadir definición')

function indiceAZ(repo: Repositorio): Hijo {
  const ind = indice(repo)
  if (ind.terminosIndice.length === 0) {
    return estadoVacio({
      icono: 'glosario',
      titulo: 'Aquí estarán tus términos, de la A a la Z',
      texto: 'Aún no hay términos con definiciones documentadas. Lo que guardes incompleto quedará en «Borradores».',
      acciones: [botonAnadir()],
    })
  }
  const grupos = new Map<string, Termino[]>()
  for (const t of ind.terminosIndice) {
    const letra = letraIndice(t.nombre)
    const g = grupos.get(letra)
    if (g) g.push(t)
    else grupos.set(letra, [t])
  }
  // Los términos ya vienen en orden alfabético español (la ñ después de la n); «#» va al final.
  const letras = [...grupos.keys()].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : 0))
  const idLetra = (l: string) => `letra-${l === '#' ? 'otros' : l}`
  return [
    h('div', { class: 'acciones' }, botonAnadir()),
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
            (grupos.get(l) ?? []).map((t) =>
              h(
                'li',
                null,
                h('a', { href: enlace({ vista: 'termino', slug: slugDe(t, repo) }) }, t.nombre),
                h('span', { class: 'cuenta' }, ` ${cuentaDefiniciones(ind.documentadasPor.get(t.id)?.length ?? 0)}`),
              ),
            ),
          ),
        ),
      ),
    ),
  ]
}

/** Glosario: el buscador y, mientras no se busca nada, los términos con definiciones documentadas de la A a la Z. */
export function vistaGlosario(ctx: Contexto): Vista {
  const zonaIndice = h('div', { class: 'zona-indice flujo' })
  const buscador = buscadorDelGlosario(ctx, { en: 'glosario', alBuscar: (buscando) => (zonaIndice.hidden = buscando) })

  const pintarDatos = () => {
    vaciarYPoner(zonaIndice, indiceAZ(ctx.repo))
    buscador.refrescar()
  }
  pintarDatos()

  return {
    titulo: 'Glosario',
    alCambiarDatos: pintarDatos,
    estado: buscador.estado,
    destruir: buscador.destruir,
    el: h('section', { class: 'vista-glosario' }, h('h1', { tabindex: '-1' }, 'Glosario'), buscador.el, buscador.resultados, zonaIndice),
  }
}
