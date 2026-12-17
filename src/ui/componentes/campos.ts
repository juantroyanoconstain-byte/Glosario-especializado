import { fechaLarga, NOMBRE_PRECISION, nombreMes, validarFecha } from '../../dominio/fechas'
import type { Fecha, Precision } from '../../dominio/tipos'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'

/** Un campo de formulario con su etiqueta, su ayuda y su mensaje de error. */
export interface Campo<E extends HTMLElement = HTMLElement> {
  envoltorio: HTMLElement
  control: E
  mostrarError(mensaje: string | null): void
}

function conError<E extends HTMLElement>(envoltorio: HTMLElement, control: E, idAyuda: string | null): Campo<E> {
  const error = h('p', { class: 'error-campo', id: idUnico('error'), hidden: true })
  envoltorio.appendChild(error)
  const describir = (conErr: boolean) => {
    const ids = [conErr ? error.id : null, idAyuda].filter(Boolean).join(' ')
    if (ids) control.setAttribute('aria-describedby', ids)
    else control.removeAttribute('aria-describedby')
  }
  describir(false)
  return {
    envoltorio,
    control,
    mostrarError(mensaje) {
      if (mensaje) {
        error.textContent = mensaje
        error.hidden = false
        control.setAttribute('aria-invalid', 'true')
        envoltorio.classList.add('con-error')
      } else {
        error.textContent = ''
        error.hidden = true
        control.removeAttribute('aria-invalid')
        envoltorio.classList.remove('con-error')
      }
      describir(Boolean(mensaje))
    },
  }
}

export interface OpcionesTexto {
  etiqueta: string
  valor: string
  alCambiar: (valor: string) => void
  ayuda?: string
  tipo?: 'text' | 'url' | 'date'
  multilinea?: boolean
  filas?: number
  /** Identificador de un <datalist> con sugerencias. */
  lista?: string
  obligatorio?: boolean
  modoEntrada?: 'text' | 'numeric' | 'url' | 'search'
  nombre?: string
  clase?: string
}

/** Un paréntesis final de la etiqueta («(opcional)», «(si difiere)»…) se muestra en gris, como «(obligatorio)». */
function partesEtiqueta(texto: string): Hijo[] {
  const m = /^(.*\S) (\([^()]+\))$/.exec(texto)
  return m ? [m[1] ?? texto, h('span', { class: 'obligatorio' }, ` ${m[2] ?? ''}`)] : [texto]
}

export function campoTexto(op: OpcionesTexto): Campo<HTMLInputElement | HTMLTextAreaElement> {
  const id = idUnico('campo')
  const idAyuda = op.ayuda ? `${id}-ayuda` : null
  const control: HTMLInputElement | HTMLTextAreaElement = op.multilinea
    ? h('textarea', { id, rows: op.filas ?? 3, spellcheck: 'true' })
    : h('input', {
        id,
        type: op.tipo ?? 'text',
        list: op.lista,
        inputmode: op.modoEntrada,
        autocomplete: 'off',
        autocapitalize: op.tipo === 'url' ? 'off' : undefined,
        spellcheck: op.tipo === 'url' ? 'false' : undefined,
      })
  control.value = op.valor
  // Solo se avisa si el valor cambió de verdad: al salir del campo («change») no se repite el aviso,
  // así no se vuelve a pintar nada mientras el foco pasa al campo siguiente.
  let ultimo = op.valor
  const avisarCambio = () => {
    if (control.value === ultimo) return
    ultimo = control.value
    op.alCambiar(control.value)
  }
  control.addEventListener('input', avisarCambio)
  control.addEventListener('change', avisarCambio)
  const envoltorio = h(
    'div',
    { class: `campo${op.clase ? ` ${op.clase}` : ''}`, 'data-campo': op.nombre },
    h('label', { for: id }, ...partesEtiqueta(op.etiqueta), op.obligatorio ? h('span', { class: 'obligatorio' }, ' (obligatorio)') : ''),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    control,
  )
  return conError(envoltorio, control, idAyuda)
}

export function casilla(op: { etiqueta: string; valor: boolean; alCambiar: (v: boolean) => void; ayuda?: string; nombre?: string }): Campo<HTMLInputElement> {
  const id = idUnico('casilla')
  const idAyuda = op.ayuda ? `${id}-ayuda` : null
  const control = h('input', { id, type: 'checkbox', checked: op.valor })
  control.addEventListener('change', () => op.alCambiar(control.checked))
  const envoltorio = h(
    'div',
    { class: 'campo casilla', 'data-campo': op.nombre },
    h('label', { for: id }, control, ' ', op.etiqueta),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
  )
  return conError(envoltorio, control, idAyuda)
}

export function grupoRadios<V extends string>(op: {
  leyenda: string
  opciones: { valor: V; etiqueta: string; ayuda?: string }[]
  valor: V
  alCambiar: (v: V) => void
  nombre?: string
  ayuda?: string
}): Campo<HTMLFieldSetElement> {
  const nombreGrupo = idUnico('radio')
  const idAyuda = op.ayuda ? `${nombreGrupo}-ayuda` : null
  const fieldset = h(
    'fieldset',
    { class: 'campo radios', 'data-campo': op.nombre },
    h('legend', null, op.leyenda),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    op.opciones.map((o) => {
      const id = idUnico('op')
      const radio = h('input', { type: 'radio', id, name: nombreGrupo, value: o.valor, checked: o.valor === op.valor })
      radio.addEventListener('change', () => {
        if (radio.checked) op.alCambiar(o.valor)
      })
      return h('div', { class: 'opcion' }, h('label', { for: id }, radio, ' ', o.etiqueta), o.ayuda ? h('p', { class: 'ayuda' }, o.ayuda) : '')
    }),
  )
  return conError(fieldset, fieldset, idAyuda)
}

export function seleccion(op: {
  etiqueta: string
  opciones: { valor: string; etiqueta: string }[]
  valor: string
  alCambiar: (v: string) => void
  ayuda?: string
  nombre?: string
}): Campo<HTMLSelectElement> {
  const id = idUnico('sel')
  const idAyuda = op.ayuda ? `${id}-ayuda` : null
  const control = h(
    'select',
    { id },
    op.opciones.map((o) => h('option', { value: o.valor, selected: o.valor === op.valor }, o.etiqueta)),
  )
  control.addEventListener('change', () => op.alCambiar(control.value))
  const envoltorio = h(
    'div',
    { class: 'campo', 'data-campo': op.nombre },
    h('label', { for: id }, op.etiqueta),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    control,
  )
  return conError(envoltorio, control, idAyuda)
}

// ---------------------------------------------------------------------------
// Fechas con precisión
// ---------------------------------------------------------------------------

/** Estado de un campo de fecha tal como se escribe (texto), para poder guardarlo a medias. */
export interface EstadoFecha {
  precision: '' | Precision
  anio: string
  ac: boolean
  mes: string
  dia: string
  anioFin: string
  acFin: boolean
  aprox: boolean
  siglo: string
  sigloAc: boolean
}

export function estadoFechaVacio(): EstadoFecha {
  return { precision: '', anio: '', ac: false, mes: '', dia: '', anioFin: '', acFin: false, aprox: false, siglo: '', sigloAc: false }
}

export function estadoFechaDe(f: Fecha | null): EstadoFecha {
  const s = estadoFechaVacio()
  if (!f) return s
  s.precision = f.precision
  if (typeof f.anio === 'number') {
    s.anio = String(Math.abs(f.anio))
    s.ac = f.anio < 0
  }
  if (typeof f.anioFin === 'number') {
    s.anioFin = String(Math.abs(f.anioFin))
    s.acFin = f.anioFin < 0
  }
  if (typeof f.mes === 'number') s.mes = String(f.mes)
  if (typeof f.dia === 'number') s.dia = String(f.dia)
  if (typeof f.siglo === 'number') {
    s.siglo = String(Math.abs(f.siglo))
    s.sigloAc = f.siglo < 0
  }
  s.aprox = f.aprox === true
  return s
}

function entero(texto: string): number | undefined {
  const t = texto.trim()
  if (!/^\d{1,4}$/.test(t)) return undefined
  return Number(t)
}

/** Convierte lo escrito en una fecha; si no es válida, devuelve el motivo. */
export function fechaDeEstado(s: EstadoFecha): { fecha: Fecha | null; error: string | null } {
  if (!s.precision) return { fecha: null, error: null }
  const anio = entero(s.anio)
  const anioFin = entero(s.anioFin)
  const siglo = entero(s.siglo)
  const conSigno = (n: number | undefined, ac: boolean) => (n === undefined ? undefined : ac ? -n : n)
  const f: Fecha = { precision: s.precision }
  switch (s.precision) {
    case 'dia':
      f.dia = entero(s.dia)
      f.mes = entero(s.mes)
      f.anio = conSigno(anio, s.ac)
      break
    case 'mes':
      f.mes = entero(s.mes)
      f.anio = conSigno(anio, s.ac)
      break
    case 'anio':
      f.anio = conSigno(anio, s.ac)
      if (s.aprox) f.aprox = true
      break
    case 'intervalo':
      f.anio = conSigno(anio, s.ac)
      f.anioFin = conSigno(anioFin, s.acFin)
      if (s.aprox) f.aprox = true
      break
    case 'antes':
    case 'despues':
      f.anio = conSigno(anio, s.ac)
      break
    case 'siglo':
      f.siglo = conSigno(siglo, s.sigloAc)
      break
    case 'desconocida':
      break
  }
  const error = validarFecha(f)
  return error ? { fecha: null, error } : { fecha: f, error: null }
}

export function campoFecha(op: {
  leyenda: string
  valor: EstadoFecha
  alCambiar: (v: EstadoFecha) => void
  ayuda?: string
  permitirVacia?: boolean
  nombre?: string
}): Campo<HTMLFieldSetElement> {
  const s: EstadoFecha = { ...op.valor }
  const cambiar = () => {
    op.alCambiar({ ...s })
    mostrarVista()
  }
  const idAyuda = op.ayuda ? idUnico('ayuda') : null
  const vista = h('p', { class: 'ayuda vista-previa', 'aria-live': 'polite' })
  const detalles = h('div', { class: 'fecha-detalles' })

  const numero = (etiqueta: string, clave: 'anio' | 'anioFin' | 'dia' | 'siglo', ayuda?: string) => {
    const id = idUnico('num')
    const input = h('input', { id, type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 4, class: 'corto' })
    input.value = s[clave]
    input.addEventListener('input', () => {
      s[clave] = input.value
      cambiar()
    })
    return h('div', { class: 'campo en-linea' }, h('label', { for: id }, etiqueta), ayuda ? h('span', { class: 'ayuda' }, ayuda) : '', input)
  }
  const marca = (etiqueta: string, clave: 'ac' | 'acFin' | 'aprox' | 'sigloAc') => {
    const id = idUnico('chk')
    const input = h('input', { id, type: 'checkbox', checked: s[clave] })
    input.addEventListener('change', () => {
      s[clave] = input.checked
      cambiar()
    })
    return h('div', { class: 'campo casilla en-linea' }, h('label', { for: id }, input, ' ', etiqueta))
  }
  const mes = () => {
    const id = idUnico('mes')
    const sel = h(
      'select',
      { id },
      h('option', { value: '' }, '—'),
      Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1), selected: s.mes === String(i + 1) }, nombreMes(i + 1))),
    )
    sel.addEventListener('change', () => {
      s.mes = sel.value
      cambiar()
    })
    return h('div', { class: 'campo en-linea' }, h('label', { for: id }, 'Mes'), sel)
  }

  const pintarDetalles = () => {
    switch (s.precision) {
      case 'dia':
        vaciarYPoner(detalles, numero('Día', 'dia'), mes(), numero('Año', 'anio'), marca('a. C.', 'ac'))
        break
      case 'mes':
        vaciarYPoner(detalles, mes(), numero('Año', 'anio'), marca('a. C.', 'ac'))
        break
      case 'anio':
        vaciarYPoner(detalles, numero('Año', 'anio'), marca('a. C.', 'ac'), marca('Aproximada (c.)', 'aprox'))
        break
      case 'intervalo':
        vaciarYPoner(
          detalles,
          numero('Desde el año', 'anio'),
          marca('a. C.', 'ac'),
          numero('hasta el año', 'anioFin'),
          marca('a. C.', 'acFin'),
          marca('Aproximado (c.)', 'aprox'),
        )
        break
      case 'antes':
      case 'despues':
        vaciarYPoner(detalles, numero('Año', 'anio'), marca('a. C.', 'ac'))
        break
      case 'siglo':
        vaciarYPoner(detalles, numero('Siglo (en números: 6 = s. VI)', 'siglo'), marca('a. C.', 'sigloAc'))
        break
      default:
        vaciarYPoner(detalles)
    }
  }

  const mostrarVista = () => {
    if (!s.precision) {
      vista.textContent = op.permitirVacia ? 'Sin fecha propia.' : ''
      return
    }
    const { fecha, error } = fechaDeEstado(s)
    vista.textContent = fecha ? `Se mostrará: «${fechaLarga(fecha)}».` : error ? `Aún no es válida: ${error}` : ''
  }

  const idSel = idUnico('precision')
  const precisiones: ('' | Precision)[] = [
    ...(op.permitirVacia ? ([''] as const) : []),
    'dia',
    'mes',
    'anio',
    'intervalo',
    'antes',
    'despues',
    'siglo',
    'desconocida',
  ]
  const selPrecision = h(
    'select',
    { id: idSel },
    precisiones.map((p) =>
      h('option', { value: p, selected: s.precision === p }, p === '' ? '(sin fecha)' : NOMBRE_PRECISION[p]),
    ),
  )
  selPrecision.addEventListener('change', () => {
    s.precision = selPrecision.value as EstadoFecha['precision']
    pintarDetalles()
    cambiar()
  })

  const fieldset = h(
    'fieldset',
    { class: 'campo fecha', 'data-campo': op.nombre },
    h('legend', null, op.leyenda),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    h('div', { class: 'campo en-linea' }, h('label', { for: idSel }, 'Precisión'), selPrecision),
    detalles,
    vista,
  )
  pintarDetalles()
  mostrarVista()
  return conError(fieldset, fieldset, idAyuda)
}
