import { describirEdicion } from '../../dominio/cita'
import { enumerar } from '../../dominio/enumerar'
import { fechaCorta, fechaLarga, isoADma } from '../../dominio/fechas'
import { urlSegura } from '../../dominio/normalizar'
import { NOMBRE_CLASE, NOMBRE_ESTADO, type Definicion, type EstadoVerificacion, type Id, type Termino } from '../../dominio/tipos'
import { autorDe, edicionDe, fechaEfectiva, obraDe, urlEfectiva } from '../../dominio/validacion'
import { fijarPreferida } from '../../datos/nucleo/gestos'
import type { Repositorio } from '../../datos/repositorio'
import { mandarALaPapelera } from '../a-la-papelera'
import { avisar } from '../avisos'
import { avisosDe, paraEditar, preferidasDe, slugDe, terminosDeDefinicion } from '../consultas'
import { h, type Hijo } from '../h'
import { loNoPedido } from '../lo-no-pedido'
import { ir } from '../navegacion'
import { enlace } from '../rutas'
import { icono, type Icono } from '../svg'
import { mensajeDe } from '../texto'
import { citaVisible, conSuNumero } from './cita'
import { abrirCompartir } from './compartir'
import { lineaEnUso } from './en-la-papelera'
import { marca, type TonoMarca } from './marca'
import { abrirMenu, type OpcionMenu } from './menu'

/** Un dato de una ficha, en `<dl class="fuente">`: su nombre y lo que dice. Vacío, no sale. */
export function fila(nombre: string, ...valor: Hijo[]): HTMLElement[] {
  const vacio = valor.every((v) => v === '' || v === null || v === undefined || v === false)
  if (vacio) return []
  return [h('dt', null, nombre), h('dd', null, ...valor)]
}

export function enlaceExterno(url: string): HTMLElement | string {
  if (!url || !urlSegura(url)) return ''
  return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'enlace-externo' }, url)
}

/** Ficha completa de la fuente de una definición. */
export function fuenteCompleta(d: Definicion, repo: Repositorio): HTMLElement {
  const f = repo.fuentes
  const obra = obraDe(d, f)
  const autor = autorDe(d, f)
  const edicion = edicionDe(d, f)
  const promulgador = obra?.promulgadoPorId ? f.autor(obra.promulgadoPorId) : undefined
  const url = urlEfectiva(d, f)
  const fecha = fechaEfectiva(d, f)
  const verificada = d.estado === 'verificada'
  return h(
    'dl',
    { class: 'fuente' },
    fila(
      'Autor',
      autor ? h('a', { href: enlace({ vista: 'autor', id: autor.id }) }, autor.nombre) : '',
      autor && autor.tipos.length ? ` (${autor.tipos.join(', ')})` : '',
      lineaEnUso(repo, 'autores', autor?.id),
    ),
    fila('Documento', obra ? h('cite', null, obra.titulo) : '', obra?.tipoDocumento ? ` — ${obra.tipoDocumento}` : '', lineaEnUso(repo, 'obras', obra?.id)),
    fila(
      'Promulgado por',
      promulgador && promulgador.borradoEn === null
        ? h('a', { href: enlace({ vista: 'autor', id: promulgador.id }) }, promulgador.nombre)
        : '',
      lineaEnUso(repo, 'autores', promulgador?.id),
    ),
    fila('Fecha', fechaLarga(fecha), d.fecha ? ' (propia de esta cita)' : obra?.notaFecha ? ` — ${obra.notaFecha}` : ''),
    fila('Localización', d.localizacion ? conSuNumero(d.localizacion) : ''),
    fila('Página', d.pagina),
    fila('Acepción', d.acepcion),
    fila('Edición o traducción', edicion ? describirEdicion(edicion) : '', lineaEnUso(repo, 'ediciones', edicion?.id)),
    fila('Enlace', enlaceExterno(url), url && d.fechaConsulta ? ` (consultado el ${isoADma(d.fechaConsulta)})` : ''),
    fila('Idioma original', obra?.idiomaOriginal ?? ''),
    fila('Texto original', d.textoOriginal ? h('span', { class: 'texto-original' }, d.textoOriginal) : ''),
    fila('Tomada de', d.tomadaDe ? `${d.tomadaDe} (fuente de segunda mano)` : ''),
    fila(
      'Verificación',
      NOMBRE_ESTADO[d.estado],
      verificada && d.fechaVerificacion ? ` el ${isoADma(d.fechaVerificacion)}` : '',
      // Con qué se cotejó solo vale para la verificada: si dejó de estarlo, ya no dice nada de la cita de ahora.
      verificada && d.cotejadaCon ? `, cotejada con: ${d.cotejadaCon}` : '',
      d.notaVerificacion ? `. ${d.notaVerificacion}` : '',
    ),
    fila('Clase', NOMBRE_CLASE[d.clase]),
  )
}

const MARCA_ESTADO: Record<EstadoVerificacion, [dibujo: Icono, texto: string, tono: TonoMarca]> = {
  verificada: ['hecho', 'verificada por mí', 'bien'],
  'por-cotejar': ['reloj', 'por cotejar', 'ojo'],
  'sin-verificar': ['abierto', 'sin verificar', ''],
}

/** De dónde es, en corto («Catecismo Inventado, n. 144»): para decir de cuál es cada botón, y el título de su menú. */
function deDonde(d: Definicion, repo: Repositorio): string {
  return [obraDe(d, repo.fuentes)?.titulo, d.localizacion].filter(Boolean).join(', ')
}

/** Lo que hay que decir de una definición (que se quedó sin su palabra, que apunta a una edición que ya no existe…): se arregla al editarla. */
export const avisosDeLaDefinicion = (d: Definicion, repo: Repositorio): HTMLElement[] =>
  avisosDe('definiciones', d.id, repo).map((a) => h('p', { class: 'nota' }, a.frase))

/** La marca como la preferida de un término (y de su acepción), o deja de serlo. La que lo era se desmarca sola; en sus otros términos, nada cambia. */
async function cambiarPreferida(d: Definicion, repo: Repositorio, terminoId: Id, preferida: boolean, en: string): Promise<void> {
  try {
    const hecho = await repo.hacer(fijarPreferida(d.id, terminoId, preferida))
    const dicho = preferida ? `Es la preferida${en}: sale la primera.` : `Ya no es la preferida${en}.`
    avisar([dicho, ...loNoPedido(hecho, { definicionId: d.id, terminos: [terminoId] })].join(' '), 'exito')
  } catch (err) {
    avisar(mensajeDe(err), 'error')
  }
}

export interface OpcionesTarjeta {
  /** El término en cuya ficha está. Sin él (en una lista de varios), encima de la cita van todos los suyos. */
  terminoId?: Id
  /** Calla de quién es: en la página de su autor ya lo dice el título. (En la fuente completa sigue estando.) */
  sinAutor?: boolean
  /** Muestra la fuente completa desplegada (al elegir un autor). */
  abierta?: boolean
  /** Es la que se vino a ver, desde un resultado del buscador: se señala. */
  elegida?: boolean
}

/**
 * La tarjeta de una definición. Manda la cita: es lo primero que se ve. Debajo, de dónde es y cómo está; plegada, la fuente
 * completa; y al pie, lo que se puede hacer con ella.
 *
 * En una ficha hay varias iguales: cada botón dice también de cuál es, para quien los oye en vez de verlos. Y lleva
 * `data-accion`, que no cambia aunque cambie lo que dice: así, al volver de editarla, el foco da con él (ver senas.ts).
 */
export function tarjetaDefinicion(d: Definicion, repo: Repositorio, op: OpcionesTarjeta = {}): HTMLElement {
  const f = repo.fuentes
  const terminos = terminosDeDefinicion(d.id, repo)
  const otros = terminos.filter((t) => t.id !== op.terminoId)
  const obra = obraDe(d, f)
  const fecha = fechaCorta(fechaEfectiva(d, f))
  const cual = op.terminoId ? deDonde(d, repo) : `${terminos.map((t) => t.nombre).join(', ')}: ${deDonde(d, repo)}`
  const masDatos: Hijo[][] = [op.sinAutor ? [] : [autorDe(d, f)?.nombre], fecha ? conSuNumero(fecha) : [], d.clase === 'sin' ? [] : [NOMBRE_CLASE[d.clase].toLocaleLowerCase('es')]]

  // Se es la preferida de un término, no de todos: aquí, del de la ficha o, en una lista, del único que tenga.
  const terminoId = op.terminoId ?? (terminos.length === 1 ? terminos[0]!.id : undefined)
  const loEsDe = terminos.filter((t) => preferidasDe(t.id, repo).has(d.id))
  const loEs = loEsDe.some((t) => t.id === terminoId)
  const suTermino = terminos.find((t) => t.id === terminoId)
  const en = suTermino && terminos.length > 1 ? ` en «${suTermino.nombre}»` : ''

  const opciones = (): OpcionMenu[] => [
    { icono: 'lapiz', texto: 'Editar', hacer: () => ir(paraEditar(d.id, op.terminoId, repo)) },
    ...(terminoId
      ? [{ icono: 'estrella', texto: `${loEs ? 'Quitar' : 'Marcar'} como preferida${en}`, hacer: () => void cambiarPreferida(d, repo, terminoId, !loEs, en) } as const]
      : []),
    { icono: 'papelera', texto: 'Mandar a la papelera', peligro: true, hacer: () => void mandarALaPapelera(repo, 'definiciones', d.id) },
  ]
  const suFicha = (t: Termino) => enlace({ vista: 'termino', slug: slugDe(t, repo) })

  return h(
    'article',
    { class: `tarjeta${op.elegida ? ' elegida' : ''}`, 'data-definicion': d.id, tabindex: '-1', 'aria-label': `Definición: ${cual}` },
    op.terminoId
      ? ''
      : h('p', { class: 'tarjeta-termino' }, terminos.map((t) => [h('a', { href: suFicha(t) }, t.nombre, icono('der', true)), ' '])),
    h('blockquote', { class: 'cita' }, citaVisible(d.cita)),
    h(
      'p',
      { class: 'referencia' },
      h('b', null, obra?.titulo ?? '', d.localizacion ? ',' : ''),
      ' ',
      d.localizacion ? h('span', { class: 'num' }, conSuNumero(d.localizacion)) : '',
      ' ',
      h('span', { class: 'mas-datos' }, masDatos.filter((x) => x.some(Boolean)).map((x, i) => [i ? ' · ' : '', x])),
    ),
    h(
      'ul',
      { class: 'marcas' },
      h('li', null, marca(...MARCA_ESTADO[d.estado])),
      loEs ? h('li', null, marca('estrella', 'preferida')) : '',
      !terminoId && loEsDe.length > 0 ? h('li', null, marca('estrella', `preferida en ${enumerar(loEsDe.map((t) => t.nombre))}`)) : '',
      d.acepcion ? h('li', null, marca('glosario', ['acepción: ', d.acepcion])) : '',
    ),
    op.terminoId && otros.length > 0
      ? h('p', { class: 'tambien-en' }, 'También en: ', otros.map((t, n) => [n ? ', ' : '', h('a', { href: suFicha(t) }, t.nombre)]), '.')
      : '',
    avisosDeLaDefinicion(d, repo),
    d.miNota ? h('div', { class: 'mi-nota' }, h('b', null, 'Mi nota', h('span', { class: 'obligatorio' }, ' (no se copia con la cita)')), h('span', null, d.miNota)) : '',
    h('details', { class: 'detalles-fuente', open: op.abierta ?? false }, h('summary', { 'aria-label': `Ver fuente completa de ${cual}` }, 'Ver fuente completa'), fuenteCompleta(d, repo)),
    h(
      'footer',
      null,
      h(
        'button',
        {
          type: 'button',
          class: 'boton llano',
          'data-accion': 'copiar',
          'aria-label': `Copiar la cita de ${cual}`,
          onclick: (ev: Event) => abrirCompartir(d, repo, 'copiar', ev.currentTarget as HTMLElement),
        },
        icono('copiar', true),
        'Copiar',
      ),
      // Solo donde el navegador sabe compartir (los teléfonos, casi siempre): si no, sería un botón que no hace nada.
      typeof navigator.share === 'function'
        ? h(
            'button',
            {
              type: 'button',
              class: 'boton llano',
              'data-accion': 'compartir',
              'aria-label': `Compartir la cita de ${cual}`,
              onclick: (ev: Event) => abrirCompartir(d, repo, 'compartir', ev.currentTarget as HTMLElement),
            },
            icono('compartir', true),
            'Compartir',
          )
        : '',
      h(
        'button',
        {
          type: 'button',
          class: 'solo-icono',
          'data-accion': 'mas',
          'aria-haspopup': 'dialog',
          'aria-label': `Más acciones de ${cual}`,
          onclick: (ev: Event) => abrirMenu(ev.currentTarget as HTMLElement, cual, opciones()),
        },
        icono('mas'),
      ),
    ),
  )
}
