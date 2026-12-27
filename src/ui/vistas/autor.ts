import { fechaLarga, valorOrden } from '../../dominio/fechas'
import { comparar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type Definicion, type Obra } from '../../dominio/tipos'
import { autorDe, fechaEfectiva } from '../../dominio/validacion'
import { indice, slugDe } from '../consultas'
import { barra } from '../componentes/barra'
import { tarjetaDefinicion } from '../componentes/tarjeta'
import { h } from '../h'
import { enlace } from '../rutas'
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

  // Sus definiciones documentadas: por término (orden alfabético) y, dentro de cada uno, por fecha.
  const suyas: Definicion[] = []
  for (const lista of ind.documentadasPor.values()) for (const d of lista) if (autorDe(d, f)?.id === a.id) suyas.push(d)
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
    // Términos definidos con citas de este documento (solo definiciones documentadas).
    const terminos = new Map<string, { slug: string; nombre: string }>()
    for (const lista of ind.documentadasPor.values()) {
      for (const d of lista) {
        if (d.obraId !== o.id) continue
        const t = e.terminos.get(d.terminoId)
        if (t) terminos.set(t.id, { slug: slugDe(t, repo), nombre: t.nombre })
      }
    }
    const fecha = fechaLarga(o.fecha)
    return h(
      'li',
      { class: 'documento-promulgado', 'data-obra': o.id },
      h('cite', null, o.titulo),
      [o.tipoDocumento, fecha].filter(Boolean).length ? ` — ${[o.tipoDocumento, fecha].filter(Boolean).join(', ')}.` : '',
      autorObra && autorObra.borradoEn === null
        ? h('span', { class: 'ayuda' }, ' Autor: ', h('a', { href: enlace({ vista: 'autor', id: autorObra.id }) }, autorObra.nombre), '.')
        : '',
      terminos.size
        ? h(
            'p',
            { class: 'ayuda' },
            'Definiciones tomadas de este documento: ',
            [...terminos.values()]
              .sort((x, y) => comparar(x.nombre, y.nombre))
              .map((t, i) => [
                i ? ', ' : '',
                h(
                  'a',
                  {
                    href: enlace(
                      autorObra ? { vista: 'termino', slug: t.slug, autor: autorObra.id } : { vista: 'termino', slug: t.slug },
                    ),
                  },
                  t.nombre,
                ),
              ]),
            '.',
          )
        : '',
    )
  }

  return {
    titulo: a.nombre,
    el: h(
      'section',
      { class: 'vista-autor' },
      barra({ volver: { texto: 'Glosario', ruta: { vista: 'glosario' } }, soloTelefono: true }),
      h('h1', { tabindex: '-1' }, a.nombre),
      h(
        'div',
        { class: 'etiquetas' },
        h('span', { class: 'etiqueta' }, NOMBRE_CLASE_AUTOR[a.clase]),
        a.tipos.map((t) => h('span', { class: 'etiqueta' }, t)),
      ),
      a.notaFechas ? h('p', { class: 'nota-fechas' }, a.notaFechas) : '',
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton', href: enlace({ vista: 'editar', tabla: 'autores', id: a.id }) }, 'Editar autor'),
      ),
      h(
        'section',
        { class: 'bloque definiciones-autor' },
        h('h2', null, `Sus definiciones (${suyas.length})`),
        suyas.length
          ? h(
              'div',
              { class: 'lista-definiciones' },
              suyas.map((d) => tarjetaDefinicion(d, repo, { conTermino: true })),
            )
          : h('p', { class: 'vacio' }, 'No tiene definiciones documentadas.'),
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
