import { fechaLarga, valorOrden } from '../../dominio/fechas'
import { comparar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type Definicion, type Id, type Obra, type Termino } from '../../dominio/tipos'
import { autorDe, fechaEfectiva } from '../../dominio/validacion'
import { indice, slugDe, terminosDeDefinicion } from '../consultas'
import { barra } from '../componentes/barra'
import { letreroEnUso } from '../componentes/en-la-papelera'
import { pintadosDe, porTramos } from '../componentes/por-tramos'
import { tarjetaDefinicion } from '../componentes/tarjeta'
import { plegarTira, type TiraPlegada } from '../componentes/tira'
import { h, idUnico } from '../h'
import { enlace } from '../rutas'
import { icono } from '../svg'
import { plural } from '../texto'
import { vistaYaNoEsta } from './no-encontrada'
import type { Contexto, Vista } from './tipos'

/** De qué documentos se habían pedido todos los términos, si se vuelve a la pantalla (ver Contexto.guardado). */
function conTodosDe(guardado: unknown): readonly unknown[] {
  const { conTodos } = (guardado ?? {}) as { conTodos?: unknown }
  return Array.isArray(conTodos) ? conTodos : []
}

/** Página de un autor u organización: sus definiciones y, aparte, los documentos que promulgó. */
export function vistaAutor(ctx: Contexto, id: string): Vista {
  const { repo } = ctx
  const a = repo.estado.autores.get(id)
  if (!a || a.borradoEn !== null) return vistaYaNoEsta('Ese autor u organización')
  const f = repo.fuentes
  const e = repo.estado
  const ind = indice(repo)

  // Sus definiciones documentadas: por término (orden alfabético) y, dentro de cada uno, por fecha. La que está en varios sale una
  // sola vez, con el primero. De paso, qué términos tienen alguna definición tomada de cada documento.
  const suyas: Definicion[] = []
  const terminosDe = new Map<Id, Set<Termino>>()
  for (const d of ind.documentadas.values()) {
    if (autorDe(d, f)?.id === a.id) suyas.push(d)
    if (!d.obraId) continue
    const terminos = terminosDe.get(d.obraId) ?? new Set()
    for (const t of terminosDeDefinicion(d.id, repo)) terminos.add(t)
    terminosDe.set(d.obraId, terminos)
  }
  const primerTermino = new Map(suyas.map((d) => [d.id, terminosDeDefinicion(d.id, repo)[0]?.nombre ?? '']))
  suyas.sort(
    (x, y) =>
      comparar(primerTermino.get(x.id)!, primerTermino.get(y.id)!) ||
      valorOrden(fechaEfectiva(x, f)) - valorOrden(fechaEfectiva(y, f)) ||
      x.creadoEn - y.creadoEn,
  )
  const borradores = ind.borradores.filter((b) => autorDe(b.definicion, f)?.id === a.id).length

  // Documentos que promulgó (p. ej., el Catecismo, promulgado por san Juan Pablo II).
  const promulgados: Obra[] = [...e.obras.values()]
    .filter((o) => o.borradoEn === null && o.promulgadoPorId === a.id)
    .sort((x, y) => valorOrden(x.fecha) - valorOrden(y.fecha) || comparar(x.titulo, y.titulo))

  const plegadas = new Map<Id, TiraPlegada>()
  /** Los términos con alguna definición tomada de ese documento: del Catecismo pueden ser muchos, y se pliegan. */
  const suyosDe = (o: Obra, terminos: Termino[], autor: Id | undefined) => {
    const rotulo = h('p', { class: 'ayuda', id: idUnico('tomadas') }, 'Definiciones tomadas de este documento:')
    const tira = h(
      'ul',
      { class: 'tira', 'aria-labelledby': rotulo.id },
      terminos.map((t) => h('li', null, h('a', { class: 'chip', href: enlace({ vista: 'termino', slug: slugDe(t, repo), ...(autor ? { autor } : {}) }) }, t.nombre))),
    )
    plegadas.set(o.id, plegarTira(tira, rotulo, conTodosDe(ctx.guardado).includes(o.id)))
    return [rotulo, tira]
  }

  const documento = (o: Obra) => {
    const autorObra = o.autorId ? e.autores.get(o.autorId) : undefined
    const suAutor = autorObra?.borradoEn === null ? autorObra : undefined
    const terminos = [...(terminosDe.get(o.id) ?? [])].sort((x, y) => comparar(x.nombre, y.nombre))
    const fecha = fechaLarga(o.fecha)
    const detalle = [o.tipoDocumento, fecha].filter(Boolean).join(', ')
    return h(
      'li',
      { class: 'documento-promulgado', 'data-obra': o.id },
      h('cite', null, o.titulo),
      detalle ? ` — ${detalle}.` : '',
      suAutor ? h('span', { class: 'ayuda' }, ' Autor: ', h('a', { href: enlace({ vista: 'autor', id: suAutor.id }) }, suAutor.nombre), '.') : '',
      terminos.length ? suyosDe(o, terminos, suAutor?.id) : '',
    )
  }

  const tramos = porTramos({
    datos: suyas,
    lista: h('ol', { class: 'lista-definiciones' }),
    // Una tarjeta pesa como varios renglones de una lista.
    tramo: 30,
    hasta: (pintadosDe(ctx.guardado) ?? 0) - 1,
    pintar: (d) => h('li', null, tarjetaDefinicion(d, repo, { sinAutor: true })),
  })

  return {
    titulo: a.nombre,
    estado: () => ({ pintados: tramos.pintados, conTodos: [...plegadas].filter(([, tira]) => tira.entera).map(([obra]) => obra) }),
    destruir: tramos.destruir,
    el: h(
      'section',
      { class: 'vista-autor' },
      barra({
        volver: { texto: 'Glosario', ruta: { vista: 'glosario' }, soloTelefono: true },
        acciones: [h('a', { class: 'boton llano', href: enlace({ vista: 'editar', tabla: 'autores', id: a.id }) }, icono('lapiz', true), 'Editar autor')],
      }),
      h('h1', { tabindex: '-1' }, a.nombre),
      letreroEnUso(repo, 'autores', a.id),
      // Qué es. Si es persona u organización, solo cuando no hay nada más que decir: un papa ya se sabe que es una persona.
      h('div', { class: 'etiquetas' }, (a.tipos.length ? a.tipos : [NOMBRE_CLASE_AUTOR[a.clase]]).map((t) => h('span', { class: 'etiqueta' }, t))),
      a.notaFechas ? h('p', { class: 'nota-fechas' }, a.notaFechas) : '',
      h(
        'section',
        { class: 'tramo flujo definiciones-autor' },
        h('h2', null, `Sus definiciones (${suyas.length})`),
        suyas.length ? tramos.el : h('p', { class: 'caja vacio' }, 'No tiene definiciones documentadas.'),
        borradores
          ? h(
              'p',
              { class: 'nota' },
              `Además, ${plural(borradores, 'definición suya está', 'definiciones suyas están')} en `,
              h('a', { href: enlace({ vista: 'borradores' }) }, 'Borradores'),
              '.',
            )
          : '',
      ),
      promulgados.length
        ? h(
            'section',
            { class: 'bloque documentos-promulgados' },
            h('h2', null, `Documentos que promulgó (${promulgados.length})`),
            h('p', { class: 'ayuda' }, 'Su autor es otro (p. ej., una organización); aquí solo se listan, no cuentan como definiciones suyas.'),
            h('ul', { class: 'lista-documentos' }, promulgados.map(documento)),
          )
        : '',
    ),
  }
}
