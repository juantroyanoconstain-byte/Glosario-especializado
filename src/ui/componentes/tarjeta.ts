import { describirEdicion, entrecomillar, referenciaBreve } from '../../dominio/cita'
import { fechaLarga, isoADma } from '../../dominio/fechas'
import { urlSegura } from '../../dominio/normalizar'
import { NOMBRE_CLASE, NOMBRE_ESTADO, type Definicion } from '../../dominio/tipos'
import { autorDe, edicionDe, fechaEfectiva, obraDe, urlEfectiva } from '../../dominio/validacion'
import type { Repositorio } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import { indice, slugDe } from '../consultas'
import { h, type Hijo } from '../h'
import { enlace } from '../rutas'
import { abrirCompartir } from './compartir'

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
  return h(
    'dl',
    { class: 'fuente' },
    fila(
      'Autor',
      autor ? h('a', { href: enlace({ vista: 'autor', id: autor.id }) }, autor.nombre) : '',
      autor && autor.tipos.length ? ` (${autor.tipos.join(', ')})` : '',
    ),
    fila('Obra', obra ? h('cite', null, obra.titulo) : '', obra?.tipoDocumento ? ` — ${obra.tipoDocumento}` : ''),
    fila(
      'Promulgado por',
      promulgador && promulgador.borradoEn === null
        ? h('a', { href: enlace({ vista: 'autor', id: promulgador.id }) }, promulgador.nombre)
        : '',
    ),
    fila('Fecha', fechaLarga(fecha), d.fecha ? ' (propia de esta cita)' : obra?.notaFecha ? ` — ${obra.notaFecha}` : ''),
    fila('Localización', d.localizacion),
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
      d.estado === 'verificada' && d.fechaVerificacion ? ` el ${isoADma(d.fechaVerificacion)}` : '',
      d.cotejadaCon ? `, cotejada con: ${d.cotejadaCon}` : '',
      d.notaVerificacion ? `. ${d.notaVerificacion}` : '',
    ),
    fila('Clase', NOMBRE_CLASE[d.clase]),
    fila('Mi nota (no se copia con la cita)', d.miNota ? h('span', { class: 'mi-nota' }, d.miNota) : ''),
  )
}

export function etiquetaEstado(d: Definicion): HTMLElement {
  return h('span', { class: `etiqueta estado-${d.estado}` }, NOMBRE_ESTADO[d.estado])
}

/** Manda una definición a la papelera, avisando si es la última documentada de su término. */
export async function borrarDefinicion(d: Definicion, repo: Repositorio): Promise<boolean> {
  const documentadas = indice(repo).documentadasPor.get(d.terminoId) ?? []
  const esUltima = documentadas.length === 1 && documentadas[0]?.id === d.id
  const termino = repo.estado.terminos.get(d.terminoId)
  const ok = await confirmar({
    titulo: '¿Mandar esta definición a la papelera?',
    texto: esUltima
      ? `Es la última definición documentada de «${termino?.nombre ?? ''}»: el término dejará de aparecer en el índice y pasará a Borradores. Podrás restaurarla desde la papelera.`
      : 'Podrás restaurarla desde la papelera (en Ajustes).',
    aceptar: 'Mandar a la papelera',
    peligro: true,
  })
  if (!ok) return false
  try {
    await repo.mandarAPapelera('definiciones', d.id)
    avisar(esUltima ? `Definición en la papelera. «${termino?.nombre ?? ''}» ya no tiene definiciones documentadas.` : 'Definición en la papelera.', 'exito')
    return true
  } catch (err) {
    avisar(err instanceof Error ? err.message : String(err), 'error')
    return false
  }
}

export interface OpcionesTarjeta {
  /** Muestra el término encima de la cita (en listas de varios términos). */
  conTermino?: boolean
  /** Muestra la fuente completa desplegada (al elegir un autor). */
  abierta?: boolean
  acciones?: Hijo[]
}

/** Tarjeta de una definición: cita destacada, referencia breve, clase, estado y fuente completa. */
export function tarjetaDefinicion(d: Definicion, repo: Repositorio, op: OpcionesTarjeta = {}): HTMLElement {
  const f = repo.fuentes
  const termino = f.termino(d.terminoId)
  return h(
    'article',
    { class: `tarjeta${d.preferida ? ' preferida' : ''}`, 'data-definicion': d.id },
    op.conTermino && termino
      ? h('p', { class: 'tarjeta-termino' }, h('a', { href: enlace({ vista: 'termino', slug: slugDe(termino, repo) }) }, termino.nombre))
      : '',
    h(
      'div',
      { class: 'etiquetas' },
      d.preferida ? h('span', { class: 'etiqueta preferida' }, '★ Preferida') : '',
      d.acepcion ? h('span', { class: 'etiqueta' }, d.acepcion) : '',
      h('span', { class: 'etiqueta' }, NOMBRE_CLASE[d.clase]),
      etiquetaEstado(d),
    ),
    h('blockquote', { class: 'cita' }, entrecomillar(d.cita)),
    h('p', { class: 'referencia' }, '— ', referenciaBreve(d, f)),
    h('details', { class: 'detalles-fuente', open: op.abierta ?? false }, h('summary', null, 'Ver fuente completa'), fuenteCompleta(d, repo)),
    h(
      'div',
      { class: 'acciones' },
      op.acciones ?? '',
      h('button', { type: 'button', class: 'boton compartir', onclick: () => abrirCompartir(d, repo) }, 'Copiar o compartir'),
      h('a', { class: 'boton', href: enlace({ vista: 'definicion', id: d.id }) }, 'Editar'),
      h(
        'button',
        {
          type: 'button',
          class: 'boton',
          onclick: () => {
            void borrarDefinicion(d, repo)
          },
        },
        'Borrar',
      ),
    ),
  )
}
