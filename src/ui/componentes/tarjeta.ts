import { describirEdicion } from '../../dominio/cita'
import { fechaCorta, fechaLarga, isoADma } from '../../dominio/fechas'
import { urlSegura } from '../../dominio/normalizar'
import { NOMBRE_CLASE, NOMBRE_ESTADO, type Definicion, type EstadoVerificacion } from '../../dominio/tipos'
import { autorDe, edicionDe, fechaEfectiva, obraDe, urlEfectiva } from '../../dominio/validacion'
import { fijarPreferida, mandarAPapelera } from '../../datos/nucleo/gestos'
import type { Repositorio } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import { indice, preferidasDe, slugDe, terminosDeDefinicion } from '../consultas'
import { alQuitar } from '../foco'
import { h, type Hijo } from '../h'
import { ir } from '../navegacion'
import { deshacerBorrado } from '../restaurar'
import { enlace } from '../rutas'
import { icono, type Icono } from '../svg'
import { mensajeDe } from '../texto'
import { citaVisible, conSuNumero } from './cita'
import { abrirCompartir } from './compartir'
import { marca, type TonoMarca } from './marca'
import { abrirMenu, type OpcionMenu } from './menu'

function fila(nombre: string, ...valor: Hijo[]): HTMLElement[] {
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
    ),
    fila('Documento', obra ? h('cite', null, obra.titulo) : '', obra?.tipoDocumento ? ` — ${obra.tipoDocumento}` : ''),
    fila(
      'Promulgado por',
      promulgador && promulgador.borradoEn === null
        ? h('a', { href: enlace({ vista: 'autor', id: promulgador.id }) }, promulgador.nombre)
        : '',
    ),
    fila('Fecha', fechaLarga(fecha), d.fecha ? ' (propia de esta cita)' : obra?.notaFecha ? ` — ${obra.notaFecha}` : ''),
    fila('Localización', d.localizacion ? conSuNumero(d.localizacion) : ''),
    fila('Página', d.pagina),
    fila('Acepción', d.acepcion),
    fila('Edición o traducción', edicion ? describirEdicion(edicion) : ''),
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

/** Manda una definición a la papelera, avisando si es la última documentada de su término. */
export async function borrarDefinicion(d: Definicion, repo: Repositorio): Promise<boolean> {
  const termino = terminosDeDefinicion(d.id, repo)[0]
  const documentadas = indice(repo).documentadasPor.get(termino?.id ?? '') ?? []
  const esUltima = documentadas.length === 1 && documentadas[0]?.id === d.id
  const ok = await confirmar({
    titulo: '¿Mandar esta definición a la papelera?',
    texto: esUltima
      ? `Es la última definición documentada de «${termino?.nombre ?? ''}»: el término quedará entre los que faltan por definir. Podrás restaurarla desde la papelera (en Más).`
      : 'Podrás restaurarla desde la papelera (en Más).',
    aceptar: 'Mandar a la papelera',
    peligro: true,
  })
  if (!ok) return false
  try {
    await alQuitar(d.id, () => repo.hacer(mandarAPapelera('definiciones', d.id)))
    const queda = indice(repo).borradoresPor.get(termino?.id ?? '') ? 'solo con borradores' : 'sin definir'
    avisar(['Ya está en la papelera.', esUltima && `«${termino?.nombre ?? ''}» queda ${queda}.`].filter(Boolean).join(' '), 'exito', {
      accion: deshacerBorrado(repo, 'definiciones', d.id),
    })
    return true
  } catch (err) {
    avisar(mensajeDe(err), 'error')
    return false
  }
}

/** Marca una definición como la preferida de su término (y acepción), o deja de serlo. La que lo era, se desmarca sola. */
async function cambiarPreferida(d: Definicion, repo: Repositorio, preferida: boolean): Promise<void> {
  try {
    await repo.hacer(fijarPreferida(d.id, terminosDeDefinicion(d.id, repo)[0]?.id ?? '', preferida))
    avisar(preferida ? 'Es la preferida: sale la primera.' : 'Ya no es la preferida.', 'exito')
  } catch (err) {
    avisar(mensajeDe(err), 'error')
  }
}

export interface OpcionesTarjeta {
  /** Muestra el término encima de la cita (en listas de varios términos). */
  conTermino?: boolean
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
  const termino = terminosDeDefinicion(d.id, repo)[0]
  const preferida = termino !== undefined && preferidasDe(termino.id, repo).has(d.id)
  const obra = obraDe(d, f)
  const fecha = fechaCorta(fechaEfectiva(d, f))
  const cual = op.conTermino && termino ? `${termino.nombre}: ${deDonde(d, repo)}` : deDonde(d, repo)
  const masDatos: Hijo[][] = [op.sinAutor ? [] : [autorDe(d, f)?.nombre], fecha ? conSuNumero(fecha) : [], d.clase === 'sin' ? [] : [NOMBRE_CLASE[d.clase].toLocaleLowerCase('es')]]

  const opciones = (): OpcionMenu[] => [
    { icono: 'lapiz', texto: 'Editar', hacer: () => ir({ vista: 'definicion', id: d.id }) },
    {
      icono: 'estrella',
      texto: preferida ? 'Quitar como preferida' : 'Marcar como preferida',
      hacer: () => void cambiarPreferida(d, repo, !preferida),
    },
    { icono: 'papelera', texto: 'Mandar a la papelera', peligro: true, hacer: () => void borrarDefinicion(d, repo) },
  ]

  return h(
    'article',
    { class: `tarjeta${op.elegida ? ' elegida' : ''}`, 'data-definicion': d.id, tabindex: '-1', 'aria-label': `Definición: ${cual}` },
    op.conTermino && termino
      ? h('p', { class: 'tarjeta-termino' }, h('a', { href: enlace({ vista: 'termino', slug: slugDe(termino, repo) }) }, termino.nombre, icono('der', true)))
      : '',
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
      preferida ? h('li', null, marca('estrella', 'preferida')) : '',
      d.acepcion ? h('li', null, marca('glosario', ['acepción: ', d.acepcion])) : '',
    ),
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
