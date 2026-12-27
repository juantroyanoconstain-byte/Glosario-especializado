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
} from '../../dominio/tipos'
import { autorDe, fechaEfectiva, obraDe } from '../../dominio/validacion'
import type { Repositorio } from '../../datos/repositorio'
import { indice, ordenarDefiniciones, slugDe, terminoDeSlug } from '../consultas'
import { barra } from '../componentes/barra'
import { tarjetaDefinicion } from '../componentes/tarjeta'
import { h, idUnico, vaciarYPoner } from '../h'
import { cambiarDireccion } from '../navegacion'
import { enlace } from '../rutas'
import { plural } from '../texto'
import type { Contexto, Vista } from './tipos'

export function vistaNoEncontrada(texto = 'No se encontró lo que buscabas.', nota = ''): Vista {
  return {
    titulo: 'No encontrado',
    el: h(
      'section',
      null,
      h('h1', { tabindex: '-1' }, 'No encontrado'),
      h('p', null, texto),
      nota ? h('p', null, nota) : '',
      h('p', null, h('a', { href: enlace({ vista: 'inicio' }) }, 'Volver al inicio')),
    ),
  }
}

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
interface EstadoFicha {
  terminoId: Id
  filtros: Filtros
  inverso: boolean
}

/** Los filtros y el orden se recuerdan mientras sigas en el mismo término (también al elegir otro autor). */
let recordado: EstadoFicha | null = null

/** Lo que dio `estado()` al salir de la ficha, si se vuelve a ella (lo que se recibe se comprueba siempre: ver Contexto). */
function fichaGuardada(guardado: unknown): EstadoFicha | null {
  const g = guardado as Partial<EstadoFicha> | null | undefined
  return typeof g?.terminoId === 'string' && typeof g.filtros === 'object' && typeof g.inverso === 'boolean' ? (g as EstadoFicha) : null
}

function conocida(f: Fecha | null): f is Fecha {
  return f !== null && valorOrden(f) !== Number.POSITIVE_INFINITY
}

/**
 * Etiqueta del selector «Ver definición de:»: el nombre tal como está registrado y la fecha de su definición
 * («San Benito de Nursia · s. VI»); con varias, el intervalo y el número («Autor · 1992–1996 (2)»).
 * Las fechas se muestran tal como se introdujeron: nunca se inventa un año.
 */
export function etiquetaAutor(autor: Autor, defs: Definicion[], repo: Repositorio): string {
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
function opcionesDe(defs: Definicion[], repo: Repositorio): Opciones {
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

export function vistaTermino(ctx: Contexto, slugParam: string, autorParam?: string): Vista {
  const { repo } = ctx
  const guardada = fichaGuardada(ctx.guardado)
  const elDeAntes = guardada ? repo.estado.terminos.get(guardada.terminoId) : undefined
  const deLaDireccion = terminoDeSlug(slugParam, repo)
  const t = elDeAntes?.borradoEn === null ? elDeAntes : deLaDireccion
  if (!t) return vistaNoEncontrada('Ese término no existe (o está en la papelera).')
  const f = repo.fuentes
  const ind = indice(repo)
  const slug = slugDe(t, repo)
  // Se le cambió el nombre mientras se veía, o antes de volver a él: la dirección, la de ahora.
  if (t !== deLaDireccion) cambiarDireccion(autorParam ? { vista: 'termino', slug, autor: autorParam } : { vista: 'termino', slug })
  const documentadas = ind.documentadasPor.get(t.id) ?? []
  const nBorradores = ind.borradores.filter((b) => b.definicion.terminoId === t.id).length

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
  const seleccion = autorParam && porAutor.has(autorParam) ? porAutor.get(autorParam) : undefined

  const opciones = opcionesDe(documentadas, repo)
  const previo = guardada?.terminoId === t.id ? guardada : recordado?.terminoId === t.id ? recordado : null
  const filtros: Filtros = { ...SIN_FILTROS, ...(previo?.filtros ?? {}) }
  // Un filtro recordado que ya no tiene sentido (porque cambiaron los datos) se quita.
  for (const clave of Object.keys(filtros) as (keyof Filtros)[]) {
    if (filtros[clave] && !opciones[clave].some(([v]) => v === filtros[clave])) filtros[clave] = ''
  }
  let inverso = previo?.inverso ?? false

  const zonaLista = h('div', { class: 'lista-definiciones' })
  const estadoLista = h('p', { class: 'estado-lista', role: 'status' })
  const resumenFiltros = h('summary', null)
  const selects: HTMLSelectElement[] = []
  const activos = () => (Object.keys(filtros) as (keyof Filtros)[]).filter((k) => filtros[k] !== '').length
  const estado = (): EstadoFicha => ({ terminoId: t.id, filtros: { ...filtros }, inverso })

  const quitarFiltros = () => {
    Object.assign(filtros, SIN_FILTROS)
    for (const s of selects) s.value = ''
    pintarLista()
  }

  const pintarLista = () => {
    const base = seleccion ? seleccion.defs : documentadas
    const visibles = ordenarDefiniciones(
      base.filter((d) => cumpleFiltros(d, filtros, repo)),
      repo,
      inverso,
    )
    const n = activos()
    resumenFiltros.textContent = n ? `Filtros (${n} ${n === 1 ? 'activo' : 'activos'})` : 'Filtros'
    estadoLista.textContent = n ? `Se muestran ${visibles.length} de ${plural(base.length, 'definición', 'definiciones')}.` : ''
    vaciarYPoner(
      zonaLista,
      visibles.length
        ? visibles.map((d) => tarjetaDefinicion(d, repo, { abierta: seleccion !== undefined }))
        : h(
            'div',
            { class: 'vacio' },
            h('p', null, 'Ninguna definición cumple estos filtros.'),
            h('button', { type: 'button', class: 'boton', onclick: quitarFiltros }, 'Quitar filtros'),
          ),
    )
    recordado = estado()
  }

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
    h('option', { value: 'cronologico', selected: !inverso }, 'De la más antigua a la más reciente'),
    h('option', { value: 'inverso', selected: inverso }, 'De la más reciente a la más antigua'),
  )
  const hayPreferida = documentadas.some((d) => d.preferida)

  const idSelector = idUnico('ver-de')
  const chip = (texto: string, autorId: string | undefined, actual: boolean) =>
    h(
      'li',
      null,
      h(
        'a',
        {
          class: 'chip',
          href: enlace(autorId ? { vista: 'termino', slug, autor: autorId } : { vista: 'termino', slug }),
          'aria-current': actual ? 'true' : null,
          'data-autor': autorId ?? null,
          // Sigue siendo esta ficha: ni llena el historial ni mueve la página (ver navegacion.ts).
          'data-filtra': '',
        },
        texto,
      ),
    )

  const consulta =
    documentadas.length === 0
      ? h('p', { class: 'vacio' }, 'Este término aún no tiene definiciones documentadas.')
      : [
          h(
            'nav',
            { class: 'selector-autor', 'aria-labelledby': idSelector },
            h('p', { id: idSelector, class: 'selector-titulo' }, 'Ver definición de:'),
            h(
              'ul',
              { class: 'chips' },
              chip(`Todas (${documentadas.length})`, undefined, seleccion === undefined),
              autores.map((g) => chip(etiquetaAutor(g.autor, g.defs, repo), g.autor.id, seleccion?.autor.id === g.autor.id)),
            ),
          ),
          autorParam && !seleccion
            ? h(
                'p',
                { class: 'nota' },
                `${repo.estado.autores.get(autorParam)?.nombre ?? 'Ese autor u organización'} no tiene definiciones documentadas de «${t.nombre}». Se muestran todas.`,
              )
            : '',
          seleccion
            ? h(
                'p',
                { class: 'nota seleccion-autor' },
                `Definiciones de ${seleccion.autor.nombre}, con su fuente completa. `,
                h('a', { href: enlace({ vista: 'autor', id: seleccion.autor.id }) }, `Ver la página de ${seleccion.autor.nombre}`),
                '.',
              )
            : '',
          h(
            'div',
            { class: 'controles-lista' },
            h('div', { class: 'campo-filtro' }, h('label', { for: idOrden }, 'Orden'), selectOrden),
            h(
              'details',
              { class: 'filtros', open: activos() > 0 },
              resumenFiltros,
              h(
                'div',
                { class: 'campos-filtro' },
                selector('Tipo de autor', 'tipoAutor', 'Todos'),
                selector('Tipo de documento', 'tipoDocumento', 'Todos'),
                selector('Siglo', 'siglo', 'Todos'),
                selector('Clase', 'clase', 'Todas'),
                selector('Estado', 'estado', 'Todos'),
              ),
              h('button', { type: 'button', class: 'boton', onclick: quitarFiltros }, 'Quitar filtros'),
            ),
          ),
          hayPreferida ? h('p', { class: 'ayuda' }, 'La definición preferida va siempre primero.') : '',
          estadoLista,
          zonaLista,
        ]

  if (documentadas.length) pintarLista()

  return {
    titulo: t.nombre,
    estado,
    el: h(
      'section',
      { class: 'vista-termino' },
      barra({ volver: { texto: 'Glosario', ruta: { vista: 'glosario' } }, soloTelefono: true }),
      h('h1', { tabindex: '-1' }, t.nombre),
      t.variantes.length ? h('p', { class: 'variantes' }, 'También: ', t.variantes.join(', ')) : '',
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton primario', href: enlace({ vista: 'nueva', terminoId: t.id }) }, 'Añadir definición'),
        h('a', { class: 'boton', href: enlace({ vista: 'editar', tabla: 'terminos', id: t.id }) }, 'Editar término'),
      ),
      consulta,
      nBorradores
        ? h(
            'p',
            { class: 'nota' },
            `Hay ${nBorradores} ${nBorradores === 1 ? 'borrador' : 'borradores'} de este término sin completar: `,
            h('a', { href: enlace({ vista: 'borradores' }) }, 'ver Borradores'),
            '.',
          )
        : '',
    ),
  }
}
