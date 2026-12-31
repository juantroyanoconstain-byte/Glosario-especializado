import type { Termino } from '../../dominio/tipos'
import { obraDe } from '../../dominio/validacion'
import { indice, slugDe, type Indice } from '../consultas'
import { barraDeMas } from '../componentes/barra'
import { citaVisible, conSuNumero } from '../componentes/cita'
import { estadoVacio } from '../componentes/estados'
import { abrirMenu, type OpcionMenu } from '../componentes/menu'
import { pintadosDe, porTramos } from '../componentes/por-tramos'
import { borrarDefinicion } from '../componentes/tarjeta'
import { h } from '../h'
import { loQueFalta } from '../lo-que-falta'
import { ir } from '../navegacion'
import { enlace } from '../rutas'
import { icono } from '../svg'
import type { Contexto, Vista } from './tipos'

type Borrador = Indice['borradores'][number]

/** Lo que está a medias: definiciones a las que les falta algo y términos que aún no tienen ninguna. */
export function vistaBorradores(ctx: Contexto): Vista {
  const { repo } = ctx
  const ind = indice(repo)

  const filaBorrador = ({ definicion: d, faltan }: Borrador): HTMLElement => {
    const t = repo.estado.terminos.get(d.terminoId)
    const nombre = t?.nombre ?? ''
    const deDonde = [obraDe(d, repo.fuentes)?.titulo, d.localizacion].filter(Boolean).join(', ')
    // Lo que se viene a hacer es completarla. Lo demás, como en la tarjeta de una definición: con «···».
    const opciones: OpcionMenu[] = [{ icono: 'papelera', texto: 'Mandar a la papelera', peligro: true, hacer: () => void borrarDefinicion(d, repo) }]
    if (t) opciones.unshift({ icono: 'glosario', texto: 'Ver la ficha del término', hacer: () => ir({ vista: 'termino', slug: slugDe(t, repo) }) })
    return h(
      'li',
      { class: 'registro item-borrador', 'data-definicion': d.id, tabindex: '-1' },
      h(
        'div',
        null,
        h('p', { class: 'termino-nombre' }, nombre),
        d.cita ? h('p', { class: 'cita-breve' }, citaVisible(d.cita)) : '',
        deDonde ? h('p', { class: 'ayuda' }, conSuNumero(deDonde)) : '',
        h('p', { class: 'falta marca ojo' }, icono('aviso', true), h('span', null, h('b', null, 'Le falta: '), loQueFalta(faltan), '.')),
        t && !ind.documentadasPor.has(t.id)
          ? h(
              'p',
              { class: 'marca' },
              icono('info', true),
              h('span', null, 'Su término sigue ', h('span', { class: 'sin-documentar' }, 'sin definiciones documentadas'), '.'),
            )
          : '',
      ),
      // Hay uno igual en cada fila: su nombre dice de cuál es, para quien lo oye en vez de verlo.
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton suave', href: enlace({ vista: 'definicion', id: d.id }), 'aria-label': `Completar la definición de «${nombre}»` }, 'Completar'),
        h(
          'button',
          {
            type: 'button',
            class: 'solo-icono',
            'aria-haspopup': 'dialog',
            'aria-label': `Más acciones de la definición de «${nombre}»`,
            onclick: (ev: Event) => abrirMenu(ev.currentTarget as HTMLElement, `Definición a medias de «${nombre}»`, opciones),
          },
          icono('mas'),
        ),
      ),
    )
  }

  const filaSinDefinir = (t: Termino): HTMLElement =>
    h(
      'li',
      { class: 'registro' },
      h('p', null, h('a', { class: 'termino-nombre', href: enlace({ vista: 'termino', slug: slugDe(t, repo) }) }, t.nombre)),
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton suave', href: enlace({ vista: 'nueva', terminoId: t.id }), 'aria-label': `Añadir definición de «${t.nombre}»` }, 'Añadir definición'),
      ),
    )

  // Las dos listas se pintan como una sola: así, al volver, basta con saber cuántas filas había.
  const borradores = h('ul', { class: 'lista' })
  const sinDefinir = h('ul', { class: 'lista' })
  const seccionSinDefinir = h(
    'section',
    { class: 'tramo sin-definiciones' },
    h('h2', null, 'Términos sin definiciones documentadas'),
    h('p', { class: 'nota-tramo' }, 'Aún no tienen ninguna definición, ni siquiera a medias.'),
    sinDefinir,
  )
  const listas = h('div', null)
  const filas = porTramos<Borrador | Termino>({
    datos: [...ind.borradores, ...ind.terminosSinDefiniciones],
    lista: listas,
    hasta: (pintadosDe(ctx.guardado) ?? 0) - 1,
    pintar: (x) => {
      const [lista, bloque, fila] = 'definicion' in x ? [borradores, borradores, filaBorrador(x)] : [sinDefinir, seccionSinDefinir, filaSinDefinir(x)]
      lista.append(fila)
      if (!bloque.parentNode) listas.append(bloque)
      return fila
    },
  })

  return {
    titulo: 'Borradores',
    estado: () => ({ pintados: filas.pintados }),
    destruir: filas.destruir,
    el: h(
      'section',
      { class: 'vista-borradores' },
      barraDeMas(),
      h('h1', { tabindex: '-1' }, 'Borradores'),
      ind.borradores.length
        ? h('p', { class: 'ayuda' }, 'Definiciones a medias. No salen en la ficha de su término hasta que tengan todo lo necesario.')
        : ind.terminosSinDefiniciones.length
          ? ''
          : estadoVacio({
              icono: 'lapiz',
              titulo: 'No hay definiciones a medias',
              texto: 'Si guardas una como borrador porque aún le falta algo, quedará aquí hasta que la completes.',
            }),
      filas.el,
    ),
  }
}
