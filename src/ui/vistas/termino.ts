import { indice, terminoDeSlug } from '../consultas'
import { tarjetaDefinicion } from '../componentes/tarjeta'
import { h } from '../h'
import { enlace } from '../rutas'
import type { Contexto, Vista } from './tipos'

export function vistaNoEncontrada(texto = 'No se encontró lo que buscabas.'): Vista {
  return {
    titulo: 'No encontrado',
    el: h(
      'section',
      null,
      h('h1', { tabindex: '-1' }, 'No encontrado'),
      h('p', null, texto),
      h('p', null, h('a', { href: enlace({ vista: 'inicio' }) }, 'Volver al inicio')),
    ),
  }
}

export function vistaTermino(ctx: Contexto, slugParam: string): Vista {
  const { repo } = ctx
  const t = terminoDeSlug(slugParam, repo)
  if (!t) return vistaNoEncontrada('Ese término no existe (o está en la papelera).')
  const ind = indice(repo)
  const documentadas = ind.documentadasPor.get(t.id) ?? []
  const nBorradores = ind.borradores.filter((b) => b.definicion.terminoId === t.id).length

  return {
    titulo: t.nombre,
    el: h(
      'section',
      { class: 'vista-termino' },
      h('h1', { tabindex: '-1' }, t.nombre),
      t.variantes.length ? h('p', { class: 'variantes' }, 'También: ', t.variantes.join(', ')) : '',
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton primario', href: enlace({ vista: 'nueva', terminoId: t.id }) }, 'Añadir definición'),
        h('a', { class: 'boton', href: enlace({ vista: 'editar', tabla: 'terminos', id: t.id }) }, 'Editar término'),
      ),
      documentadas.length === 0
        ? h('p', { class: 'vacio' }, 'Este término aún no tiene definiciones documentadas.')
        : h(
            'div',
            { class: 'lista-definiciones' },
            documentadas.map((d) => tarjetaDefinicion(d, repo)),
          ),
      nBorradores
        ? h(
            'p',
            { class: 'nota' },
            `Hay ${nBorradores} ${nBorradores === 1 ? 'borrador' : 'borradores'} de este término sin completar: `,
            h('a', { href: enlace({ vista: 'borradores' }) }, 'ver Borradores'),
            '.',
          )
        : '',
    ),
  }
}
