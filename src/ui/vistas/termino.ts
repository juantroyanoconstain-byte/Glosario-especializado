/**
 * La ficha de un término: su nombre, sus dos datos y sus definiciones. La pone la pantalla del Glosario (glosario.ts), que
 * en un computador la enseña al lado de la lista.
 */
import { datosDeTermino } from '../../dominio/datos-termino'
import { fechaCorta, nombreSiglo, sigloDe, valorOrden } from '../../dominio/fechas'
import { comparar } from '../../dominio/normalizar'
import {
  NOMBRE_CLASE,
  NOMBRE_ESTADO,
  type Autor,
  type ClaseDefinicion,
  type Definicion,
  type EstadoVerificacion,
  type Fecha,
  type Id,
  type Termino,
} from '../../dominio/tipos'
import { autorDe, fechaEfectiva, obraDe } from '../../dominio/validacion'
import { fijarPreferida } from '../../datos/nucleo/gestos'
import { partirClave } from '../../datos/nucleo/crudo'
import type { Aviso, ClaveDeFicha } from '../../datos/nucleo/tipos'
import type { Repositorio } from '../../datos/repositorio'
import { avisar } from '../avisos'
import { avisosDe, cuentaDe, indice, ordenarDefiniciones, paraEditar, preferidasDe, slugDe } from '../consultas'
import { barra } from '../componentes/barra'
import { letreroEnUso } from '../componentes/en-la-papelera'
import { estadoVacio } from '../componentes/estados'
import { figuraDefiniciones } from '../componentes/lista-terminos'
import { pintadosDe, porTramos, type ListaPorTramos } from '../componentes/por-tramos'
import { tarjetaDefinicion } from '../componentes/tarjeta'
import { asomarElegida, enFila, plegarTira, type TiraPlegada } from '../componentes/tira'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { loNoPedido } from '../lo-no-pedido'
import { loQueFalta } from '../lo-que-falta'
import { enlace, type Ruta } from '../rutas'
import { figura, icono } from '../svg'
import { mensajeDe, plural } from '../texto'

export interface Filtros {
  tipoAutor: string
  tipoDocumento: string
  siglo: string
  clase: string
  estado: string
}

const SIN_FILTROS: Filtros = { tipoAutor: '', tipoDocumento: '', siglo: '', clase: '', estado: '' }
const CLASES: ClaseDefinicion[] = ['formal', 'ensenanza', 'sin']
const ESTADOS: EstadoVerificacion[] = ['verificada', 'por-cotejar', 'sin-verificar']

/** Cómo se dejó una ficha: de qué término es (por si entretanto cambia de nombre, y con él su dirección), sus filtros y el orden. */
export interface EstadoFicha {
  terminoId: Id
  filtros: Filtros
  inverso: boolean
  /** Si los filtros estaban desplegados. */
  abiertos: boolean
  /** Si se habían pedido las etiquetas de todos los autores (cuando son muchos: ver plegarTira). */
  todosLosAutores: boolean
  /** Cuántas definiciones había pintadas, si son muchas. */
  pintados: number
}

/** Los filtros y el orden se recuerdan mientras sigas en el mismo término (también al elegir otro autor). */
let recordado: EstadoFicha | null = null

/** Lo que dio `estado()` al salir de la ficha, si se vuelve a ella (lo que se recibe se comprueba siempre: ver Contexto). */
export function fichaGuardada(guardado: unknown): EstadoFicha | null {
  const g = guardado as Partial<EstadoFicha> | null | undefined
  return typeof g?.terminoId === 'string' && typeof g.filtros === 'object' && typeof g.inverso === 'boolean' ? (g as EstadoFicha) : null
}

function conocida(f: Fecha | null): f is Fecha {
  return f !== null && valorOrden(f) !== Number.POSITIVE_INFINITY
}

/**
 * Etiqueta del selector «Ver definiciones de:»: el nombre tal como está registrado y la fecha de su definición
 * («San Benito de Nursia · s. VI»); con varias, el intervalo y el número («Autor · 1992–1996 (2)»).
 * Las fechas se muestran tal como se introdujeron: nunca se inventa un año.
 */
export function etiquetaAutor(autor: Autor, defs: readonly Definicion[], repo: Repositorio): string {
  const f = repo.fuentes
  const fechas = defs
    .map((d) => fechaEfectiva(d, f))
    .filter(conocida)
    .sort((a, b) => valorOrden(a) - valorOrden(b))
  const primera = fechas[0]
  const ultima = fechas[fechas.length - 1]
  if (defs.length === 1) return `${autor.nombre} · ${primera ? fechaCorta(primera) : 'fecha desconocida'}`
  if (!primera || !ultima) return `${autor.nombre} · fecha desconocida (${defs.length})`
  const a = fechaCorta(primera)
  const b = fechaCorta(ultima)
  if (a === b) return `${autor.nombre} · ${a} (${defs.length})`
  const separador = /[\s–]/u.test(a + b) ? ' – ' : '–'
  return `${autor.nombre} · ${a}${separador}${b} (${defs.length})`
}

export function cumpleFiltros(d: Definicion, fl: Filtros, repo: Repositorio): boolean {
  const f = repo.fuentes
  if (fl.tipoAutor && !(autorDe(d, f)?.tipos ?? []).includes(fl.tipoAutor)) return false
  if (fl.tipoDocumento && obraDe(d, f)?.tipoDocumento !== fl.tipoDocumento) return false
  if (fl.siglo && String(sigloDe(fechaEfectiva(d, f))) !== fl.siglo) return false
  if (fl.clase && d.clase !== fl.clase) return false
  if (fl.estado && d.estado !== fl.estado) return false
  return true
}

type Opciones = Record<keyof Filtros, [valor: string, texto: string][]>

/** Opciones de cada filtro: solo los valores que tienen las definiciones de este término. */
function opcionesDe(defs: readonly Definicion[], repo: Repositorio): Opciones {
  const f = repo.fuentes
  const tiposAutor = new Set<string>()
  const tiposDocumento = new Set<string>()
  const siglos = new Set<number>()
  for (const d of defs) {
    for (const t of autorDe(d, f)?.tipos ?? []) tiposAutor.add(t)
    const tipo = obraDe(d, f)?.tipoDocumento
    if (tipo) tiposDocumento.add(tipo)
    const s = sigloDe(fechaEfectiva(d, f))
    if (s !== null) siglos.add(s)
  }
  const alfabetico = (xs: Set<string>): [string, string][] => [...xs].sort(comparar).map((x) => [x, x])
  return {
    tipoAutor: alfabetico(tiposAutor),
    tipoDocumento: alfabetico(tiposDocumento),
    siglo: [...siglos].sort((a, b) => a - b).map((s) => [String(s), nombreSiglo(s)]),
    clase: CLASES.filter((c) => defs.some((d) => d.clase === c)).map((c) => [c, NOMBRE_CLASE[c]]),
    estado: ESTADOS.filter((e) => defs.some((d) => d.estado === e)).map((e) => [e, NOMBRE_ESTADO[e]]),
  }
}

/** El primer renglón de la cita, y dos más: lo que tiene que quedar a la vista al elegir una etiqueta (en puntos). */
const TRES_RENGLONES = 100

/** Dos preferidas en la misma acepción, cada una marcada en un aparato: solo se enseña una. Se queda la que se marque, también la que ya se ve. */
function dosPreferidas(repo: Repositorio, { id: terminoId, con: [laQueSeVe], frase }: Aviso): HTMLElement {
  const definicionId = partirClave(laQueSeVe as ClaveDeFicha).id
  const dejar = async () => {
    try {
      const hecho = await repo.hacer(fijarPreferida(definicionId, terminoId, true))
      avisar(['Queda solo esa como preferida.', ...loNoPedido(hecho, { definicionId, terminos: [terminoId] })].join(' '), 'exito')
    } catch (err) {
      avisar(mensajeDe(err), 'error')
    }
  }
  return h(
    'div',
    { class: 'recado' },
    icono('estrella'),
    h('p', null, frase, ' Si prefieres otra, márcala en su menú «···».'),
    h('button', { type: 'button', class: 'boton', onclick: () => void dejar() }, 'Dejar solo la que se ve'),
  )
}

export interface OpcionesFicha {
  /** De quién se ven las definiciones. */
  autor: Id | undefined
  /** Cuál se vino a ver. */
  definicion: Id | undefined
  /** Cómo se dejó, si se vuelve a ella. */
  guardada: EstadoFicha | null
}

export interface Ficha {
  el: HTMLElement
  /** De quién se ven las definiciones: de todos, si no se dice. */
  readonly autor: Id | undefined
  estado(): EstadoFicha
  /** Enseña solo las de ese autor (o todas), sin tocar lo demás. */
  elegir(autor: Id | undefined): void
  /** Señala una de las definiciones y la devuelve, para ir a ella. Si no es de este término, null, y no señala ninguna. */
  senalar(definicion: Id | undefined): HTMLElement | null
  destruir(): void
}

/** La ficha de `t`, para poner en una columna. */
export function fichaTermino(repo: Repositorio, t: Termino, op: OpcionesFicha): Ficha {
  const f = repo.fuentes
  const documentadas = indice(repo).documentadasPor.get(t.id) ?? []
  const borradores = indice(repo).borradoresPor.get(t.id) ?? []
  const preferidas = preferidasDe(t.id, repo)
  const cuenta = cuentaDe(t, repo)
  const datos = datosDeTermino(cuenta)
  const slug = slugDe(t, repo)
  const rutaDe = (autor?: Id): Ruta => (autor ? { vista: 'termino', slug, autor } : { vista: 'termino', slug })

  // Definiciones de cada autor u organización, ordenados por la fecha de su primera definición.
  const porAutor = new Map<Id, { autor: Autor; defs: Definicion[] }>()
  for (const d of documentadas) {
    const a = autorDe(d, f)
    if (!a) continue
    const g = porAutor.get(a.id)
    if (g) g.defs.push(d)
    else porAutor.set(a.id, { autor: a, defs: [d] })
  }
  const primeraFecha = (defs: Definicion[]) => Math.min(...defs.map((d) => valorOrden(fechaEfectiva(d, f))))
  const autores = [...porAutor.values()].sort(
    (a, b) => primeraFecha(a.defs) - primeraFecha(b.defs) || comparar(a.autor.nombre, b.autor.nombre),
  )

  let autorElegido = op.autor
  let definicionElegida = documentadas.some((d) => d.id === op.definicion) ? op.definicion : undefined
  const seleccion = () => (autorElegido ? porAutor.get(autorElegido) : undefined)

  const opciones = opcionesDe(documentadas, repo)
  const guardada = op.guardada?.terminoId === t.id ? op.guardada : null
  const previo = guardada ?? (recordado?.terminoId === t.id ? recordado : null)
  const filtros: Filtros = { ...SIN_FILTROS, ...(previo?.filtros ?? {}) }
  // Un filtro recordado que ya no tiene sentido (porque cambiaron los datos) se quita.
  for (const clave of Object.keys(filtros) as (keyof Filtros)[]) {
    if (filtros[clave] && !opciones[clave].some(([v]) => v === filtros[clave])) filtros[clave] = ''
  }
  let inverso = previo?.inverso ?? false
  let abiertos = guardada?.abiertos ?? false

  // --- La lista de definiciones ---

  const zonaNota = h('div', { class: 'zona-nota' })
  const zonaLista = h('div', { class: 'definiciones' })
  const zonaAutor = h('div', { class: 'zona-nota' })
  const estadoLista = h('p', { class: 'estado-lista', role: 'status' })
  const selects: HTMLSelectElement[] = []
  let tramos: ListaPorTramos<Definicion> | null = null
  const activos = () => (Object.keys(filtros) as (keyof Filtros)[]).filter((k) => filtros[k] !== '').length
  let plegada: TiraPlegada | null = null
  const estado = (): EstadoFicha => ({
    terminoId: t.id,
    filtros: { ...filtros },
    inverso,
    abiertos,
    todosLosAutores: plegada?.entera ?? false,
    pintados: tramos?.pintados ?? 0,
  })

  const visibles = () =>
    ordenarDefiniciones(
      (seleccion()?.defs ?? documentadas).filter((d) => cumpleFiltros(d, filtros, repo)),
      t.id,
      repo,
      inverso,
    )

  const quitarFiltros = () => {
    Object.assign(filtros, SIN_FILTROS)
    for (const s of selects) s.value = ''
    pintarLista()
    botonFiltros.focus({ preventScroll: true })
  }
  const quitar = h('button', { type: 'button', class: 'boton llano', onclick: quitarFiltros }, 'Quitar filtros')

  const botonFiltros = h(
    'button',
    {
      type: 'button',
      class: 'boton llano',
      'data-accion': 'filtros',
      onclick: () => {
        abiertos = !abiertos
        pintarBotonFiltros()
        // En un teléfono pequeño no caben en lo que queda de pantalla: sin esto, parecería que no ha pasado nada.
        if (abiertos) campos.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      },
    },
    icono('filtro', true),
    h('span', null, 'Filtros'),
  )
  const idFiltros = idUnico('filtros')
  botonFiltros.setAttribute('aria-controls', idFiltros)
  /** El botón y, justo debajo, cuántas quedan: con los filtros abiertos, la lista puede no verse. */
  const pintarBotonFiltros = (lista = visibles()) => {
    const n = activos()
    const deCuantas = plural((seleccion()?.defs ?? documentadas).length, 'definición', 'definiciones')
    botonFiltros.lastElementChild!.textContent = n ? `Filtros (${n})` : 'Filtros'
    botonFiltros.setAttribute('aria-expanded', String(abiertos))
    campos.hidden = !abiertos
    // Con ellos abiertos, también se dice algo cuando no hay ninguno puesto, y «Quitar filtros» tiene ya su sitio: así, al poner
    // el primero (o al quitarlo), no se mueve lo que se está tocando, que va justo debajo.
    estadoLista.textContent = n ? `Se muestran ${lista.length} de ${deCuantas}.` : abiertos ? `Sin ningún filtro: ${deCuantas}.` : ''
    const seQuitan = n > 0 && lista.length > 0
    quitar.hidden = !seQuitan && !abiertos
    quitar.classList.toggle('guarda-sitio', !seQuitan)
  }

  const pintarLista = (hasta?: number) => {
    const lista = visibles()
    const elegido = seleccion()
    pintarBotonFiltros(lista)
    tramos?.destruir()
    tramos = lista.length
      ? porTramos({
          datos: lista,
          lista: h('ol', { class: 'lista-definiciones' }),
          // Una tarjeta pesa como varios renglones de una lista.
          tramo: 30,
          ...(hasta === undefined ? {} : { hasta }),
          pintar: (d) => h('li', null, tarjetaDefinicion(d, repo, { terminoId: t.id, abierta: elegido !== undefined, elegida: d.id === definicionElegida })),
        })
      : null
    vaciarYPoner(
      zonaLista,
      tramos?.el ??
        h(
          'div',
          { class: 'caja vacio' },
          h('p', null, 'Ninguna definición cumple estos filtros.'),
          h('button', { type: 'button', class: 'boton', onclick: quitarFiltros }, 'Quitar filtros'),
        ),
    )
    vaciarYPoner(
      zonaNota,
      autorElegido && !elegido
        ? h(
            'p',
            { class: 'nota' },
            `${repo.estado.autores.get(autorElegido)?.nombre ?? 'Ese autor u organización'} no tiene definiciones documentadas de «${t.nombre}». Se muestran todas.`,
          )
        : '',
    )
    vaciarYPoner(
      zonaAutor,
      elegido
        ? h(
            'div',
            { class: 'fila-botones' },
            h('a', { class: 'boton llano', href: enlace({ vista: 'autor', id: elegido.autor.id }) }, `Ver la página de ${elegido.autor.nombre}`, icono('der', true)),
          )
        : '',
    )
    recordado = estado()
  }

  // --- De quién se ven, y los demás filtros ---

  const selector = (etiqueta: string, clave: keyof Filtros, todos: string) => {
    const id = idUnico('filtro')
    const sel = h(
      'select',
      {
        id,
        'data-filtro': clave,
        onchange: () => {
          filtros[clave] = sel.value
          pintarLista()
        },
      },
      h('option', { value: '' }, todos),
      opciones[clave].map(([valor, texto]) => h('option', { value: valor, selected: filtros[clave] === valor }, texto)),
    )
    selects.push(sel)
    return h('div', { class: 'campo-filtro' }, h('label', { for: id }, etiqueta), sel)
  }

  const idOrden = idUnico('orden')
  const selectOrden = h(
    'select',
    {
      id: idOrden,
      'data-orden': '',
      onchange: () => {
        inverso = selectOrden.value === 'inverso'
        pintarLista()
      },
    },
    h('option', { value: 'cronologico', selected: !inverso }, 'Antiguas primero'),
    h('option', { value: 'inverso', selected: inverso }, 'Recientes primero'),
  )
  const campos = h(
    'div',
    { class: 'filtros', id: idFiltros, hidden: true },
    h(
      'div',
      { class: 'campos-filtro' },
      h('div', { class: 'campo-filtro' }, h('label', { for: idOrden }, 'Orden'), selectOrden),
      selector('Tipo de autor', 'tipoAutor', 'Todos'),
      selector('Tipo de documento', 'tipoDocumento', 'Todos'),
      selector('Siglo', 'siglo', 'Todos'),
      selector('Clase', 'clase', 'Todas'),
      selector('Estado', 'estado', 'Todos'),
    ),
    documentadas.some((d) => preferidas.has(d.id)) ? h('p', { class: 'ayuda' }, 'La definición preferida va siempre primero.') : '',
  )

  const etiquetas = new Map<Id | undefined, HTMLElement>()
  /** `texto`, con su cuenta aparte si la lleva al final («Todas (4)»): si no cabe todo, se parte el nombre, nunca el número. */
  const etiqueta = (texto: string, autor: Id | undefined) => {
    const cuantas = /^(.*) (\(\d+\))$/u.exec(texto)
    const a = h(
      'a',
      {
        class: 'chip',
        href: enlace(rutaDe(autor)),
        'data-autor': autor ?? null,
        // Sigue siendo esta ficha: ni llena el historial ni mueve la página (ver navegacion.ts).
        'data-filtra': '',
      },
      cuantas ? [`${cuantas[1]} `, h('span', { class: 'n' }, cuantas[2])] : texto,
    )
    etiquetas.set(autor, a)
    return h('li', null, a)
  }
  const pintarEtiquetas = () => {
    const elegida = seleccion()?.autor.id
    for (const [autor, a] of etiquetas) {
      if (autor === elegida) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    }
    plegada?.ajustar()
  }

  /** Sin ninguna definición que enseñar: qué hacer. Si hay algo a medias, lo primero es terminarlo. */
  const sinDefiniciones = (): HTMLElement => {
    const nueva: Ruta = { vista: 'nueva', terminoId: t.id }
    const [primero] = borradores
    if (!primero) {
      return estadoVacio({
        icono: 'libro',
        titulo: `«${t.nombre}» está sin definir`,
        texto: 'Añade su primera definición: una cita literal, con el documento del que sale.',
        acciones: [h('a', { class: 'boton primario', href: enlace(nueva) }, icono('suma', true), 'Añadir definición')],
      })
    }
    const unoSolo = borradores.length === 1
    return estadoVacio({
      icono: 'lapiz',
      titulo: `«${t.nombre}» solo tiene ${unoSolo ? 'un borrador' : 'borradores'}`,
      texto: unoSolo
        ? ['Saldrá aquí cuando lo completes. Le falta: ', loQueFalta(primero.faltan), '.']
        : `Tiene ${borradores.length} definiciones a medias. Cada una saldrá aquí cuando la completes.`,
      acciones: [
        unoSolo
          ? h('a', { class: 'boton primario', href: enlace(paraEditar(primero.definicion.id, t.id, repo)) }, icono('lapiz', true), 'Completar el borrador')
          : h('a', { class: 'boton primario', href: enlace({ vista: 'borradores' }) }, 'Ver los borradores'),
        h('a', { class: 'boton llano', href: enlace(nueva) }, icono('suma', true), 'Añadir otra definición'),
      ],
    })
  }

  const idVerDe = idUnico('ver-de')
  const definiciones = (): Hijo[] => {
    if (documentadas.length === 0) return [sinDefiniciones()]
    pintarLista((pintadosDe(op.guardada) ?? 0) - 1)
    const lista = [zonaNota, zonaLista, zonaAutor]
    // Con una sola no hay nada que elegir ni que ordenar.
    if (documentadas.length === 1) return lista
    const cabecera = h('div', { class: 'ver-de' }, h('h2', { id: idVerDe }, 'Ver definiciones de:'), botonFiltros)
    const tira = enFila(
      h(
        'ul',
        { class: 'tira selector-autor', 'aria-labelledby': idVerDe },
        etiqueta(`Todas (${documentadas.length})`, undefined),
        autores.map((g) => etiqueta(etiquetaAutor(g.autor, g.defs, repo), g.autor.id)),
      ),
    )
    pintarEtiquetas()
    plegada = plegarTira(tira, cabecera, guardada?.todosLosAutores ?? false)
    // Los filtros se abren justo debajo de su botón, antes de las etiquetas: con el teclado son lo siguiente.
    return [cabecera, h('div', { class: 'filtros-activos' }, estadoLista, quitar), campos, tira, ...lista]
  }

  const autoresDistintos = porAutor.size
  const el = h(
    'div',
    { class: 'hoja vista-termino' },
    barra({
      volver: { texto: 'Glosario', ruta: { vista: 'glosario' }, soloTelefono: true },
      acciones: [h('a', { class: 'boton llano', href: enlace({ vista: 'editar', tabla: 'terminos', id: t.id }) }, icono('lapiz', true), 'Editar término')],
    }),
    h('h1', { tabindex: '-1' }, t.nombre),
    t.variantes.length ? h('p', { class: 'variantes' }, 'También: ', t.variantes.join(', ')) : '',
    letreroEnUso(repo, 'terminos', t.id),
    avisosDe('terminos', t.id, repo).filter((a) => a.clase === 'preferidas').map((a) => dosPreferidas(repo, a)),
    h(
      'ul',
      { class: 'lista dos-datos' },
      h(
        'li',
        null,
        figura(figuraDefiniciones(cuenta)),
        h('p', null, h('b', null, datos.definiciones), documentadas.length > 1 ? h('small', null, autoresDistintos > 1 ? `de ${autoresDistintos} autores` : 'del mismo autor') : ''),
        // Sin ninguna, el botón va más abajo, con lo que explica qué hacer.
        documentadas.length
          ? h('a', { class: 'boton llano', href: enlace({ vista: 'nueva', terminoId: t.id }), 'aria-label': 'Añadir definición' }, icono('suma', true), 'Añadir')
          : '',
      ),
      // Todavía no cuenta nada (la biblioteca llega en otra versión): se dice, sin que pese como el otro dato.
      h('li', { class: 'apagado' }, figura('nada'), h('p', null, datos.lugares)),
    ),
    definiciones(),
    borradores.length && documentadas.length
      ? h(
          'p',
          { class: 'nota' },
          `Hay ${plural(borradores.length, 'borrador', 'borradores')} de este término sin completar: `,
          h('a', { href: enlace({ vista: 'borradores' }) }, 'ver Borradores'),
          '.',
        )
      : '',
  )

  /** Si la primera cita quedó tapada o fuera de la pantalla, baja lo justo para que se vea su principio. */
  const asomarLaPrimera = () => {
    const cita = zonaLista.querySelector('.cita')
    if (!cita) return
    const fondo = window.innerHeight - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0)
    const falta = cita.getBoundingClientRect().top + TRES_RENGLONES - fondo
    if (falta > 0) window.scrollBy({ top: falta, behavior: 'instant' })
  }

  return {
    el,
    get autor() {
      return autorElegido
    },
    estado,
    elegir(autor) {
      autorElegido = autor
      definicionElegida = undefined
      pintarEtiquetas()
      const tira = etiquetas.get(autor)?.closest<HTMLElement>('.tira')
      if (tira) asomarElegida(tira)
      pintarLista()
      asomarLaPrimera()
    },
    senalar(definicion) {
      definicionElegida = documentadas.some((d) => d.id === definicion) ? definicion : undefined
      zonaLista.querySelector('.tarjeta.elegida')?.classList.remove('elegida')
      if (!definicionElegida) return null
      // Si la escondía un filtro recordado, o la etiqueta de otro autor, se quitan: es la que se ha pedido ver.
      if (!visibles().some((d) => d.id === definicionElegida)) {
        autorElegido = undefined
        Object.assign(filtros, SIN_FILTROS)
        for (const s of selects) s.value = ''
        pintarEtiquetas()
        pintarLista()
      }
      const lugar = visibles().findIndex((d) => d.id === definicionElegida)
      const tarjeta = tramos?.pintarHasta(lugar)?.querySelector<HTMLElement>('.tarjeta') ?? null
      tarjeta?.classList.add('elegida')
      return tarjeta
    },
    destruir: () => tramos?.destruir(),
  }
}
