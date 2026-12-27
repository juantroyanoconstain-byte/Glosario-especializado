import { hayCambiosSinCopiar, leerPospuesto, tocaRecordarCopia } from '../../datos/recordatorio'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { buscadorDelGlosario } from '../componentes/buscador'
import { filaEnlace } from '../componentes/fila-enlace'
import { cuentaPendientes, indice } from '../consultas'
import { h, vaciarYPoner, type Hijo } from '../h'
import { enlace } from '../rutas'
import { icono } from '../svg'
import { haceCuanto } from '../texto'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

const anadirDefinicion = () => h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, icono('suma', true), 'Añadir definición')

/** Sin nada todavía: qué es esto, por dónde se empieza y cómo recuperar lo que ya se tuviera. */
function primerosPasos(): Hijo[] {
  const paso = (n: number, titulo: string, texto: string, ...botones: HTMLElement[]) =>
    h(
      'li',
      { class: n === 1 ? 'ahora' : null },
      h('span', { class: 'paso-n', 'aria-hidden': 'true' }, n),
      h('h2', null, titulo),
      h('p', null, texto),
      botones.length ? h('div', { class: 'fila-botones' }, botones) : '',
    )
  return [
    h('p', { class: 'lema' }, 'Tu glosario de palabras de la Biblia, definidas con citas literales de documentos de la Santa Sede.'),
    h(
      'ol',
      { class: 'lista primeros-pasos' },
      paso(1, 'Añade tu primera definición', 'Escribe el término, la cita tal cual y de dónde sale.', anadirDefinicion()),
      paso(2, 'Deja para luego lo que no sepas', 'Lo que guardes sin terminar queda en Borradores, que te dice qué le falta.'),
      paso(3, 'Guarda copias', 'Tu glosario está solo en este aparato. Una copia es un archivo para no perderlo y para llevarlo a otro.'),
    ),
    h(
      'section',
      { class: 'caja recuperar' },
      h('h2', null, '¿Ya tenías un glosario?'),
      h('p', null, 'Trae tus términos y definiciones desde una copia.'),
      h('a', { class: 'boton', href: enlace({ vista: 'copias' }) }, icono('copia', true), 'Recuperar mis datos desde una copia'),
    ),
  ]
}

/** Lo que falta por hacer en el glosario: cada lista con su cuenta. Las vacías no salen. */
function pendientes(repo: Repositorio): HTMLElement {
  const borradores = cuentaPendientes(indice(repo))
  return h(
    'section',
    { class: 'tramo pendientes' },
    h('h2', null, 'Pendientes'),
    borradores
      ? h('ul', { class: 'lista' }, filaEnlace({ ruta: { vista: 'borradores' }, texto: 'Borradores', cuenta: borradores }))
      : h('p', { class: 'caja todo-al-dia' }, icono('hecho'), 'Todo al día'),
  )
}

/** Si hay cambios que no están en ninguna copia. Pasados siete días, de eso se encarga el aviso de arriba: no se dice dos veces. */
function avisoCopia(repo: Repositorio): Hijo {
  const ultimaCopia = repo.ajuste<number>(AJUSTE.ultimaCopia) ?? null
  const cuando = {
    ultimaCopia,
    ultimoCambio: repo.ajuste<number>(AJUSTE.ultimoCambio) ?? null,
    ultimoCambioCopiado: repo.ajuste<number>(AJUSTE.ultimoCambioCopiado) ?? null,
    primerCambio: repo.ajuste<number>(AJUSTE.primerCambio) ?? null,
    pospuestoHasta: leerPospuesto(),
    ahora: Date.now(),
  }
  if (!hayCambiosSinCopiar(cuando) || tocaRecordarCopia(cuando)) return ''
  return h(
    'section',
    { class: 'tramo avisos-inicio' },
    h('h2', null, 'Avisos'),
    h(
      'ul',
      { class: 'lista lista-avisos' },
      filaEnlace({
        ruta: { vista: 'copias' },
        icono: 'copia',
        texto: ultimaCopia === null ? 'Aún no has hecho ninguna copia' : `Última copia: ${haceCuanto(ultimaCopia)}`,
        detalle: ultimaCopia === null ? 'Tócalo para hacer la primera' : 'Has cambiado cosas después: tócalo para hacer otra',
      }),
    ),
  )
}

/** Inicio: el buscador, lo que queda pendiente y los avisos; o, si aún no hay nada, los primeros pasos. */
export function vistaInicio(ctx: Contexto): Vista {
  const { repo } = ctx
  const titulo = h('h1', { tabindex: '-1' })
  const zona = h('div', { class: 'zona-inicio' })
  const buscador = buscadorDelGlosario(ctx, { en: 'inicio', alBuscar: (buscando) => (zona.hidden = buscando) })
  const indicador = indicadorSinConexion()
  const el = h('section', { class: 'vista-inicio' }, titulo, buscador.el, buscador.resultados, zona, indicador.el)

  const pintarDatos = () => {
    // Con que haya un solo término, ya hay algo que buscar y que seguir.
    const vacio = indice(repo).porSlug.size === 0
    titulo.textContent = vacio ? 'Primeros pasos' : 'Inicio'
    el.classList.toggle('estrecha', vacio)
    el.classList.toggle('ancha', !vacio)
    buscador.el.hidden = buscador.resultados.hidden = vacio
    vaciarYPoner(
      zona,
      vacio
        ? primerosPasos()
        : [
            // «Seguir donde lo dejé» (el capítulo de la Biblia por el que se iba) irá aquí, delante de lo demás: aún no hay capítulos.
            h('div', { class: 'fila-botones' }, anadirDefinicion()),
            h('div', { class: 'inicio-columnas' }, pendientes(repo), avisoCopia(repo)),
          ],
    )
    if (vacio) zona.hidden = false
    else buscador.refrescar()
  }
  pintarDatos()

  return {
    titulo: 'Inicio',
    el,
    alCambiarDatos: pintarDatos,
    estado: buscador.estado,
    destruir: () => {
      buscador.destruir()
      indicador.destruir()
    },
  }
}
