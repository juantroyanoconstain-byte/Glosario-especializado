import { recuentos } from '../../datos/estado'
import { indice } from '../consultas'
import { h, vaciarYPoner } from '../h'
import { plural } from '../texto'
import type { Contexto } from '../vistas/tipos'
import type { Seccion } from './tipos'

/** Cuánto hay guardado y dónde. */
export function seccionTusDatos({ repo }: Contexto): Seccion {
  const zonaDatos = h('div')

  const pintarDatos = () => {
    const r = recuentos(repo.estado)
    const ind = indice(repo)
    const nDocumentadas = [...ind.documentadasPor.values()].reduce((n, l) => n + l.length, 0)
    vaciarYPoner(
      zonaDatos,
      h(
        'ul',
        { class: 'recuentos' },
        h('li', null, plural(r.terminos, 'término', 'términos')),
        h('li', null, `${plural(nDocumentadas, 'definición documentada', 'definiciones documentadas')} y ${ind.borradores.length} en borrador`),
        h('li', null, plural(r.autores, 'autor u organización', 'autores y organizaciones')),
        h('li', null, `${plural(r.obras, 'obra', 'obras')} y ${plural(r.ediciones, 'edición', 'ediciones')}`),
      ),
    )
  }

  return {
    el: h(
      'section',
      { class: 'bloque' },
      h('h2', null, 'Tus datos'),
      zonaDatos,
      h('p', { class: 'ayuda' }, 'Tus datos se guardan solo en este dispositivo, en este navegador. No hay cuentas ni nube.'),
    ),
    refrescar: pintarDatos,
  }
}
