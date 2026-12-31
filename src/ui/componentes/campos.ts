import { fechaLarga, NOMBRE_PRECISION, nombreMes, validarFecha } from '../../dominio/fechas'
import type { Fecha, Precision } from '../../dominio/tipos'
import { enfocarAviso } from '../avisos'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'

/** Un campo de formulario con su etiqueta, su ayuda y su mensaje de error. */
export interface Campo<E extends HTMLElement = HTMLElement> {
  envoltorio: HTMLElement
  control: E
  mostrarError(mensaje: string | null): void
}

/**
 * Lleva a un campo: despliega lo que lo esconda, le da el foco y lo deja en medio de la pantalla, con su etiqueta, su ayuda
 * y su error a la vista (solo con el foco, el navegador se conforma con que se vea el cuadro).
 */
export function irAlCampo({ envoltorio }: Campo): void {
  for (let d = envoltorio.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true
  const donde = envoltorio.querySelector<HTMLElement>('input[type="radio"]:checked') ?? envoltorio.querySelector<HTMLElement>('input, select, textarea')
  donde?.focus({ preventScroll: true })
  envoltorio.scrollIntoView({ block: 'center' })
  // Si no cabe entero (los datos de una edición nueva, en un teléfono), lo que tiene que verse es dónde se escribe.
  donde?.closest('.campo')?.scrollIntoView({ block: 'nearest' })
}

/**
 * Un enlace a un campo de este mismo formulario; cuál es se pregunta al pulsarlo, porque puede depender de lo escrito. Su
 * dirección es la de la pantalla (se puede abrir en otra pestaña): la que llevaría a un trozo de la página («#campo-3») es
 * aquí la de otra pantalla.
 */
export const enlaceACampo = (texto: string, campo: () => Campo | undefined): HTMLElement =>
  h(
    'a',
    {
      href: location.hash,
      onclick: (ev) => {
        ev.preventDefault()
        const suyo = campo()
        if (suyo) irAlCampo(suyo)
      },
    },
    texto,
  )

export interface ResumenErrores {
  el: HTMLElement
  /** Qué impide guardar, con un enlace al campo de cada cosa, y el foco en él: así se lee y se ve. */
  mostrar(titulo: string, errores: { mensaje: string; campo?: Campo }[], consejo?: string): void
  quitar(): void
}

/** Lo que impide guardar, todo junto y encima de los campos. Cada error va además junto al suyo (mostrarError). */
export function resumenErrores(): ResumenErrores {
  const el = h('div', { class: 'resumen-errores', role: 'alert', tabindex: '-1', hidden: true })
  return {
    el,
    mostrar(titulo, errores, consejo) {
      vaciarYPoner(
        el,
        h('h2', null, titulo),
        h('ul', null, errores.map(({ mensaje, campo }) => h('li', null, campo ? enlaceACampo(mensaje, () => campo) : mensaje))),
        consejo ? h('p', null, consejo) : '',
      )
      el.hidden = false
      // Con muchos errores no cabe en un teléfono pequeño: se abre por el principio, donde dice que no se guardó.
      enfocarAviso(el)
    },
    quitar() {
      el.hidden = true
      el.replaceChildren()
    },
  }
}

/** Lo que se marca como no válido cuando hay un error, con su propia ayuda (si la tiene). */
interface Marcable {
  el: HTMLElement
  idAyuda: string | null
}

/**
 * Pone el mensaje de error al final del campo. Con un error, se marca (`aria-invalid`) y se une al mensaje lo que recibe
 * el foco: el propio control o, en un grupo, los suyos. Un grupo (`fieldset`) no puede estar «no válido»: ahí no se lee.
 */
function conError<E extends HTMLElement>(envoltorio: HTMLElement, control: E, marcables: Marcable[]): Campo<E> {
  const error = h('p', { class: 'error-campo', id: idUnico('error'), hidden: true })
  envoltorio.appendChild(error)
  const describir = (conErr: boolean) => {
    for (const { el, idAyuda } of marcables) {
      const ids = [conErr ? error.id : null, idAyuda].filter(Boolean).join(' ')
      if (ids) el.setAttribute('aria-describedby', ids)
      else el.removeAttribute('aria-describedby')
      if (conErr) el.setAttribute('aria-invalid', 'true')
      else el.removeAttribute('aria-invalid')
    }
  }
  describir(false)
  return {
    envoltorio,
    control,
    mostrarError(mensaje) {
      error.textContent = mensaje ?? ''
      error.hidden = !mensaje
      envoltorio.classList.toggle('con-error', Boolean(mensaje))
      describir(Boolean(mensaje))
    },
  }
}

export interface OpcionesTexto {
  etiqueta: string
  valor: string
  alCambiar: (valor: string) => void
  /** Si lleva ejemplos, con \u00a0 entre cada abreviatura y lo suyo («p. ej.», «n. 144»): así no se quedan en dos renglones. */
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

/** El nombre de un grupo de campos: se escribe como la etiqueta de uno solo. */
export const leyenda = (texto: string): HTMLElement => h('legend', null, ...partesEtiqueta(texto))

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
  if (op.multilinea) {
    // Al llegar con el tabulador, Chrome solo asegura que se vea el renglón donde se va a escribir: el resto del recuadro
    // podría quedar debajo de la barra de guardar. (Al pulsar en él, no: la página se movería debajo del dedo.)
    control.addEventListener('keyup', (e) => {
      if ((e as KeyboardEvent).key === 'Tab') control.scrollIntoView({ block: 'nearest' })
    })
  }
  const envoltorio = h(
    'div',
    { class: `campo${op.clase ? ` ${op.clase}` : ''}`, 'data-campo': op.nombre },
    h('label', { for: id }, ...partesEtiqueta(op.etiqueta), op.obligatorio ? h('span', { class: 'obligatorio' }, ' (obligatorio)') : ''),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    control,
  )
  return conError(envoltorio, control, [{ el: control, idAyuda }])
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
  return conError(envoltorio, control, [{ el: control, idAyuda }])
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
  const radios: Marcable[] = []
  const fieldset = h(
    'fieldset',
    { class: 'campo radios', 'data-campo': op.nombre, 'aria-describedby': idAyuda },
    leyenda(op.leyenda),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    h(
      'div',
      { class: 'opciones' },
      op.opciones.map((o) => {
        const id = idUnico('op')
        const idSuAyuda = o.ayuda ? `${id}-ayuda` : null
        const radio = h('input', { type: 'radio', id, name: nombreGrupo, value: o.valor, checked: o.valor === op.valor })
        radio.addEventListener('change', () => {
          if (radio.checked) op.alCambiar(o.valor)
        })
        radios.push({ el: radio, idAyuda: idSuAyuda })
        return h(
          'div',
          { class: 'opcion' },
          h('label', { for: id }, radio, ' ', o.etiqueta),
          idSuAyuda ? h('p', { class: 'ayuda', id: idSuAyuda }, o.ayuda) : '',
        )
      }),
    ),
  )
  return conError(fieldset, fieldset, radios)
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
  return conError(envoltorio, control, [{ el: control, idAyuda }])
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

/** Cuánto hay que dejar de escribir una fecha para que se diga en voz alta cómo queda. */
const PAUSA_AL_ESCRIBIR = 700

/** Cuánto se deja puesto lo que se dijo (si se quita enseguida, algún lector de pantalla no llega a decirlo). */
const TRAS_DECIRLO = 5000

export function campoFecha(op: {
  leyenda: string
  valor: EstadoFecha
  alCambiar: (v: EstadoFecha) => void
  ayuda?: string
  permitirVacia?: boolean
  /** Lo que se verá si no se pone ninguna, donde no se dice en otro sitio. */
  siVacia?: string
  nombre?: string
}): Campo<HTMLFieldSetElement> {
  const s: EstadoFecha = { ...op.valor }
  const cambiar = () => {
    op.alCambiar({ ...s })
    mostrarVista()
    anunciarAlParar()
  }
  const idAyuda = op.ayuda ? idUnico('ayuda') : null
  const vista = h('p', { class: 'ayuda vista-previa' })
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

  // Un año (o un siglo) y su «a. C.» van en la misma caja: en un teléfono no caben en un renglón con lo demás, y un «a. C.»
  // que baja solo al siguiente parece de otro dato. Y un lector de pantalla dice de qué año es cada uno.
  const conEra = (etiqueta: string, clave: 'anio' | 'anioFin' | 'siglo', claveEra: 'ac' | 'acFin' | 'sigloAc') => {
    const campo = numero(etiqueta, clave)
    const era = marca('a. C.', claveEra)
    const rotulo = campo.querySelector('label')!
    rotulo.id = idUnico('rotulo')
    era.querySelector('input')!.setAttribute('aria-describedby', rotulo.id)
    return h('div', { class: 'con-era' }, campo, era)
  }

  const pintarDetalles = () => {
    switch (s.precision) {
      case 'dia':
        vaciarYPoner(detalles, numero('Día', 'dia'), mes(), conEra('Año', 'anio', 'ac'))
        break
      case 'mes':
        vaciarYPoner(detalles, mes(), conEra('Año', 'anio', 'ac'))
        break
      case 'anio':
        vaciarYPoner(detalles, conEra('Año', 'anio', 'ac'), marca('Fecha aproximada', 'aprox'))
        break
      case 'intervalo':
        vaciarYPoner(
          detalles,
          conEra('Desde el año', 'anio', 'ac'),
          conEra('hasta el año', 'anioFin', 'acFin'),
          marca('Fecha aproximada', 'aprox'),
        )
        break
      case 'antes':
      case 'despues':
        vaciarYPoner(detalles, conEra('Año', 'anio', 'ac'))
        break
      case 'siglo':
        vaciarYPoner(detalles, conEra('Siglo (en números: 6 = s. VI)', 'siglo', 'sigloAc'))
        break
      default:
        vaciarYPoner(detalles)
    }
  }

  const mostrarVista = () => {
    if (!s.precision) {
      vista.textContent = op.siVacia ?? ''
      return
    }
    const { fecha, error } = fechaDeEstado(s)
    vista.textContent = fecha ? `Se mostrará: «${fechaLarga(fecha)}».` : error ? `Aún no es válida: ${error}` : ''
  }

  // Lo que se ve cambia a cada tecla; en voz alta se dice aparte, al dejar de escribir y solo si es distinto de lo último
  // que se dijo: si no, se oiría «1», «19», «190» y «1900» encima de lo que se escribe.
  const anuncio = h('p', { class: 'visualmente-oculto', 'aria-live': 'polite' })
  const loQueSeDice = (): string => {
    const { fecha, error } = fechaDeEstado(s)
    if (error) return `${op.leyenda}: aún no es válida. ${error}`
    return fecha ? `${op.leyenda}: ${fechaLarga(fecha)}` : ''
  }
  let dicho = loQueSeDice()
  let pausa: number | undefined
  let quitarlo: number | undefined
  const anunciarAlParar = () => {
    window.clearTimeout(pausa)
    pausa = window.setTimeout(() => {
      const texto = loQueSeDice()
      if (texto === dicho) return
      dicho = texto
      anuncio.textContent = texto
      // Ya dicho, se quita: quien repase el formulario con el lector de pantalla no lo encuentra repetido.
      window.clearTimeout(quitarlo)
      quitarlo = window.setTimeout(() => anuncio.replaceChildren(), TRAS_DECIRLO)
    }, PAUSA_AL_ESCRIBIR)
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
    { class: 'campo fecha', 'data-campo': op.nombre, 'aria-describedby': idAyuda },
    leyenda(op.leyenda),
    idAyuda ? h('p', { class: 'ayuda', id: idAyuda }, op.ayuda) : '',
    h('div', { class: 'campo en-linea' }, h('label', { for: idSel }, 'Precisión'), selPrecision),
    detalles,
    vista,
    anuncio,
  )
  pintarDetalles()
  mostrarVista()
  // El error es de la fecha entera: se une a lo primero que se elige en ella, que siempre está.
  return conError(fieldset, fieldset, [{ el: selPrecision, idAyuda: null }])
}
