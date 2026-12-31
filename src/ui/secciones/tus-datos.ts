import { recuentos } from '../../datos/estado'
import { indice } from '../consultas'
import { h, vaciarYPoner, type Hijo } from '../h'
import type { Contexto } from '../vistas/tipos'
import { seccionProteccion } from './proteccion'
import type { Seccion } from './tipos'

/** «**2** términos»: la cifra, para verla de un vistazo. */
const cuantos = (n: number, uno: string, varios: string): Hijo => [h('b', null, n), ` ${n === 1 ? uno : varios}`]

/** Cuánto hay guardado en este aparato, y si el navegador se compromete a conservarlo. */
export function seccionTusDatos({ repo }: Contexto): Seccion {
  const lista = h('ul', { class: 'recuentos' })
  const proteccion = seccionProteccion()

  const pintarDatos = () => {
    const r = recuentos(repo.estado)
    const ind = indice(repo)
    const nDocumentadas = [...ind.documentadasPor.values()].reduce((n, l) => n + l.length, 0)
    vaciarYPoner(
      lista,
      h('li', null, cuantos(r.terminos, 'término', 'términos')),
      h('li', null, cuantos(nDocumentadas, 'definición documentada', 'definiciones documentadas'), ' y ', h('b', null, ind.borradores.length), ' en borrador'),
      h('li', null, cuantos(r.autores, 'autor u organización', 'autores y organizaciones')),
      h('li', null, cuantos(r.obras, 'documento', 'documentos'), ' y ', cuantos(r.ediciones, 'edición', 'ediciones')),
    )
  }

  return {
    el: h('section', { class: 'tramo' }, h('h2', null, 'En este aparato'), h('div', { class: 'caja' }, lista, proteccion.el)),
    refrescar: () => {
      pintarDatos()
      proteccion.refrescar?.()
    },
    destruir: proteccion.destruir,
  }
}
