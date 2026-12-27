import { fechaLarga, valorOrden } from '../../dominio/fechas'
import { comparar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type Definicion, type Id, type Obra } from '../../dominio/tipos'
import { autorDe, fechaEfectiva } from '../../dominio/validacion'
import { indice, slugDe } from '../consultas'
import { barra } from '../componentes/barra'
import { pintadosDe, porTramos } from '../componentes/por-tramos'
import { tarjetaDefinicion } from '../componentes/tarjeta'
import { h } from '../h'
import { enlace } from '../rutas'
import { icono } from '../svg'
import { plural } from '../texto'
import { vistaNoEncontrada } from './termino'
import type { Contexto, Vista } from './tipos'

/** Página de un autor u organización: sus definiciones y, aparte, los documentos que promulgó. */
export function vistaAutor(ctx: Contexto, id: string): Vista {
  const { repo } = ctx
  const a = repo.estado.autores.get(id)
  if (!a || a.borradoEn !== null) return vistaNoEncontrada('Ese autor u organización no existe (o está en la papelera).')
  const f = repo.fuentes
  const e = repo.estado
  const ind = indice(repo)

  // Sus definiciones documentadas: por término (orden alfabético) y, dentro de cada uno, por fecha. De paso, qué términos
  // tienen alguna definición tomada de cada documento.
  const suyas: Definicion[] = []
  const terminosDe = new Map<Id, Set<Id>>()
  for (const lista of ind.documentadasPor.values()) {
    for (const d of lista) {
      if (autorDe(d, f)?.id === a.id) suyas.push(d)
      if (!d.obraId) continue
      const terminos = terminosDe.get(d.obraId)
      if (terminos) terminos.add(d.terminoId)
      else terminosDe.set(d.obraId, new Set([d.terminoId]))
    }
  }
  const nombreTermino = (d: Definicion) => e.terminos.get(d.terminoId)?.nombre ?? ''
  suyas.sort(
    (x, y) =>
      comparar(nombreTermino(x), nombreTermino(y)) ||
      valorOrden(fechaEfectiva(x, f)) - valorOrden(fechaEfectiva(y, f)) ||
      x.creadoEn - y.creadoEn,
  )
  const borradores = ind.borradores.filter((b) => autorDe(b.definicion, f)?.id === a.id).length

  // Documentos que promulgó (p. ej., el Catecismo, promulgado por san Juan Pablo II).
  const promulgados: Obra[] = [...e.obras.values()]
    .filter((o) => o.borradoEn === null && o.promulgadoPorId === a.id)
    .sort((x, y) => valorOrden(x.fecha) - valorOrden(y.fecha) || comparar(x.titulo, y.titulo))

  const documento = (o: Obra) => {
    const autorObra = o.autorId ? e.autores.get(o.autorId) : undefined
    const suAutor = autorObra?.borradoEn === null ? autorObra : undefined
    const terminos = [...(terminosDe.get(o.id) ?? [])]
      .flatMap((t) => e.terminos.get(t) ?? [])
      .sort((x, y) => comparar(x.nombre, y.nombre))
    const fecha = fechaLarga(o.fecha)
    const detalle = [o.tipoDocumento, fecha].filter(Boolean).join(', ')
    return h(
      'li',
      { class: 'documento-promulgado', 'data-obra': o.id },
      h('cite', null, o.titulo),
      detalle ? ` — ${detalle}.` : '',
      suAutor ? h('span', { class: 'ayuda' }, ' Autor: ', h('a', { href: enlace({ vista: 'autor', id: suAutor.id }) }, suAutor.nombre), '.') : '',
      terminos.length
        ? h(
            'p',
            { class: 'ayuda' },
            'Definiciones tomadas de este documento: ',
            terminos.map((t, i) => [
              i ? ', ' : '',
              h('a', { href: enlace({ vista: 'termino', slug: slugDe(t, repo), ...(suAutor ? { autor: suAutor.id } : {}) }) }, t.nombre),
            ]),
            '.',
          )
        : '',
    )
  }

  const tramos = porTramos({
    datos: suyas,
    lista: h('ol', { class: 'lista-definiciones' }),
    // Una tarjeta pesa como varios renglones de una lista.
    tramo: 30,
    hasta: (pintadosDe(ctx.guardado) ?? 0) - 1,
    pintar: (d) => h('li', null, tarjetaDefinicion(d, repo, { conTermino: true })),
  })

  return {
    titulo: a.nombre,
    estado: () => ({ pintados: tramos.pintados }),
    destruir: tramos.destruir,
    el: h(
      'section',
      { class: 'vista-autor' },
      barra({
        volver: { texto: 'Glosario', ruta: { vista: 'glosario' }, soloTelefono: true },
        acciones: [h('a', { class: 'boton llano', href: enlace({ vista: 'editar', tabla: 'autores', id: a.id }) }, icono('lapiz', true), 'Editar autor')],
      }),
      h('h1', { tabindex: '-1' }, a.nombre),
      h(
        'div',
        { class: 'etiquetas' },
        h('span', { class: 'etiqueta' }, NOMBRE_CLASE_AUTOR[a.clase]),
        a.tipos.map((t) => h('span', { class: 'etiqueta' }, t)),
      ),
      a.notaFechas ? h('p', { class: 'nota-fechas' }, a.notaFechas) : '',
      h(
        'section',
        { class: 'definiciones-autor' },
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
