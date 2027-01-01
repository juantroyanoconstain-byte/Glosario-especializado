/**
 * «Editar» algo que está en la papelera, o que se vació de ella, y se sigue viendo porque otra cosa lo usa. El dueño lo borró: no se cambia
 * sin restaurarlo antes. Se ve por qué sigue ahí, qué volvería con ello y lo que tiene. Al restaurarlo, esta misma pantalla pasa a ser el
 * formulario.
 */
import { describirEdicion } from '../../dominio/cita'
import { fechaLarga } from '../../dominio/fechas'
import { NOMBRE_CLASE_AUTOR, type Id } from '../../dominio/tipos'
import { vivos, type Estado } from '../../datos/estado'
import { nombreDe } from '../../datos/nucleo/avisos'
import { restaurar as sacarDeLaPapelera } from '../../datos/nucleo/gestos'
import type { Repositorio } from '../../datos/repositorio'
import { mandarALaPapelera } from '../a-la-papelera'
import { leerBorradorLocal } from '../componentes/borrador-local'
import { ESTA, letreroEnUso } from '../componentes/en-la-papelera'
import { parrafos } from '../componentes/parrafos'
import { enlaceExterno, fila } from '../componentes/tarjeta'
import { sigueExistiendo, slugDe } from '../consultas'
import { h, type Hijo } from '../h'
import { volverDonde, volverO } from '../navegacion'
import { enlace, type Ruta, type TablaEditable } from '../rutas'
import { loQueVuelve } from '../textos-papelera'
import type { Vista } from './tipos'

/** Dónde se ve lo que se edita: adonde se sale de estas pantallas, si no hay ninguna anterior de la app a la que volver. */
export function dondeSeVe(repo: Repositorio, tabla: TablaEditable, id: Id): Ruta {
  if (tabla === 'autores') return { vista: 'autor', id }
  const t = tabla === 'terminos' ? repo.estado.terminos.get(id) : undefined
  // Los documentos y las ediciones no tienen pantalla propia.
  return t ? { vista: 'termino', slug: slugDe(t, repo) } : { vista: 'inicio' }
}

/** Las ediciones de un documento, cada una con su enlace para editarla. Null, si no tiene ninguna. */
export function edicionesDe(e: Estado, obraId: Id): HTMLElement[] | null {
  const suyas = vivos(e, 'ediciones').filter((x) => x.obraId === obraId)
  if (suyas.length === 0) return null
  return suyas.map((x) =>
    h(
      'li',
      null,
      h('a', { class: 'enlace-fila', href: enlace({ vista: 'editar', tabla: 'ediciones', id: x.id }) }, h('span', null, describirEdicion(x)), ' ', h('span', { class: 'nr' }, 'Editar')),
    ),
  )
}

/** Lo que tiene: los mismos datos que su formulario, sin los que estén vacíos. */
function susDatos(e: Estado, tabla: TablaEditable, id: Id): Hijo {
  switch (tabla) {
    case 'terminos': {
      const t = e.terminos.get(id)
      return [fila('Término', t?.nombre), fila('Variantes', t?.variantes.join(', '))]
    }
    case 'autores': {
      const a = e.autores.get(id)
      return [
        fila('Nombre', a?.nombre),
        fila('¿Persona u organización?', a && NOMBRE_CLASE_AUTOR[a.clase]),
        fila('Tipos', a?.tipos.join(', ')),
        fila('Fechas de vida o pontificado', a?.notaFechas),
      ]
    }
    case 'obras': {
      const o = e.obras.get(id)
      const autor = (suId: Id | null | undefined) => (suId ? nombreDe(e, 'autores', suId) : '')
      return [
        fila('Título', o?.titulo),
        fila('Autor', autor(o?.autorId)),
        fila('Promulgado por', autor(o?.promulgadoPorId)),
        fila('Tipo de documento', o?.tipoDocumento),
        fila('Fecha del texto', o ? fechaLarga(o.fecha) : ''),
        fila('¿De dónde sale esa fecha?', o?.notaFecha),
        fila('Idioma original', o?.idiomaOriginal),
        fila('Enlace general', enlaceExterno(o?.url ?? '')),
      ]
    }
    case 'ediciones': {
      const x = e.ediciones.get(id)
      return [
        fila('Documento', x ? nombreDe(e, 'obras', x.obraId) : ''),
        fila('Título de la edición', x?.titulo),
        fila('Traductor', x?.traductor),
        fila('Editorial', x?.editorial),
        fila('Lugar', x?.lugar),
        fila('Año de la edición', x?.anio),
        fila('Otros datos', x?.detalles),
        fila('Enlace', enlaceExterno(x?.url ?? '')),
      ]
    }
  }
}

export function vistaEnUso(repo: Repositorio, tabla: TablaEditable, id: Id): Vista {
  const e = repo.estado
  const con = tabla === 'ediciones' ? 'ella' : 'él'
  const vuelve = loQueVuelve(repo.preparar(sacarDeLaPapelera(tabla, id)), id)
  const ediciones = tabla === 'obras' ? edicionesDe(e, id) : null
  const mandar = async () => {
    const aqui = location.hash
    // Se vuelve a donde se estaba antes de su ficha, que ya no tiene nada que enseñar; si no se ha ido ya a otra pantalla.
    if ((await mandarALaPapelera(repo, tabla, id)) && location.hash === aqui) volverDonde((r) => sigueExistiendo(r, repo), { vista: 'glosario' })
  }
  const titulo = `${ESTA[tabla].esta} no se puede editar`
  return {
    titulo,
    el: h(
      'section',
      { class: 'vista-editar' },
      h('h1', { tabindex: '-1' }, titulo),
      // Un término se puede volver a mandar allí, y se va con lo que lo usaba. Lo demás, mientras algo lo use, no.
      letreroEnUso(
        repo,
        tabla,
        id,
        ...(tabla === 'terminos' ? [h('button', { type: 'button', class: 'boton llano peligro', onclick: () => void mandar() }, 'Mandar a la papelera')] : []),
      ),
      leerBorradorLocal(`${tabla}:${id}`) === null
        ? ''
        : h('p', { class: 'nota' }, `Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este aparato. Lo recuperarás al ${tabla === 'ediciones' ? 'restaurarla' : 'restaurarlo'}.`),
      h(
        'section',
        { class: 'tramo' },
        h('h2', null, tabla === 'ediciones' ? 'Al restaurarla' : 'Al restaurarlo'),
        vuelve.length > 0 ? parrafos(vuelve) : h('p', null, `No vuelve nada más con ${con}.`),
      ),
      h('section', { class: 'tramo' }, h('h2', null, 'Lo que tiene'), h('dl', { class: 'fuente' }, susDatos(e, tabla, id))),
      ediciones ? h('section', { class: 'tramo' }, h('h2', null, 'Ediciones de este documento'), h('ul', { class: 'lista' }, ediciones)) : '',
      // Como «Cancelar» en su formulario: aquí no hay nada que cancelar.
      h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: () => volverO(dondeSeVe(repo, tabla, id)) }, 'Volver')),
    ),
  }
}
