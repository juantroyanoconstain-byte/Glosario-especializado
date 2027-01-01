/**
 * Borrador local de un formulario. Mientras se escribe, lo escrito se anota solo en este dispositivo (aparte de los
 * datos: ver formularios.ts, en src/datos): así no se pierde si la app se recarga (p. ej., con «Recargar» cuando se
 * pierde la conexión con el almacenamiento o la app se actualiza en otra pestaña), si se cierra, aunque sea de golpe, o
 * si pasa a segundo plano (iPhone y iPad pueden cerrarla sin avisar). Al volver a la misma pantalla se recupera, con un
 * aviso; se borra al guardar bien, al cancelar o al descartarlo.
 */
import type { Id, Tabla } from '../../dominio/tipos'
import { mapa, type Estado } from '../../datos/estado'
import { formularios } from '../../datos/formularios'
import { iguales } from '../../datos/nucleo/crudo'
import { confirmar } from '../avisos'
import { h, type Hijo } from '../h'
import { abrirDeNuevo } from '../navegacion'

/** Lo anotado con esa clave (sin comprobar su forma), o null si no hay nada o no se puede leer. */
export function leerBorradorLocal(clave: string): unknown {
  try {
    const t = formularios.leer(clave)
    return t ? (JSON.parse(t) as unknown) : null
  } catch {
    return null
  }
}

export function borrarBorradorLocal(clave: string): void {
  void formularios.anotar(clave, null)
}

/** Al parar de escribir, se anota enseguida; si no se para, al menos cada segundo. */
const ESPERA = 300
const ESPERA_SIN_PARAR = 1000

export interface BorradorLocal {
  /** true si hay algo escrito que aún no está guardado en los datos (ni se descartó). */
  modificado(): boolean
  /** Algo cambió: se anota enseguida, sin esperar a cada tecla. */
  cambio(): void
  /** Se anota ya: antes de guardar en los datos, por si la conexión se pierde justo después. */
  anotarYa(): void
  /** Ya no hace falta (se guardó bien, se canceló o se descartó): se borra, y nada lo vuelve a anotar. */
  borrar(): void
  /** Al salir de la pantalla: deja de escuchar y, si hay algo sin guardar, lo anota. Después ya no anota nada. */
  destruir(): void
}

/**
 * Lleva el borrador local del formulario con esa clave: `contenido()` da lo que hay que anotar en cada momento.
 * `modificado`: si al empezar ya hay algo sin guardar (p. ej., lo recuperado). El mismo formulario puede estar abierto en
 * otra pestaña: aquí solo se cambia y se borra lo de esta pantalla.
 */
export function llevarBorradorLocal(clave: string, contenido: () => unknown, modificado = false): BorradorLocal {
  let pendiente = modificado
  /** Lo que hay anotado de esta pantalla: lo que recuperó al abrirse o lo último que anotó. Lo demás es de otra pestaña. */
  let suyo = modificado ? formularios.leer(clave) : null
  /** Si lo anotó ella. Lo que solo ha recuperado, si no se toca, se queda como estaba. */
  let anotado = false
  let temporizador = 0
  /** Cuándo empezó lo que aún no se ha anotado; null si está todo anotado. No es la hora: esa puede cambiarse o ir hacia atrás. */
  let desde: number | null = null
  let fuera = false
  const anotarYa = () => {
    window.clearTimeout(temporizador)
    desde = null
    const texto = JSON.stringify(contenido())
    void formularios.anotar(clave, texto, suyo)
    suyo = texto
    anotado = true
  }
  // Al recargar, cerrar o pasar a segundo plano (iPhone y iPad pueden cerrar la app sin avisar), en el acto. Si no se ha
  // escrito nada desde la última vez, no se anota otra vez encima: en otra pestaña se puede haber escrito algo después.
  const alSalir = () => {
    if (desde !== null) anotarYa()
    else if (anotado && suyo !== null) void formularios.asegurar(clave, suyo)
  }
  const alOcultar = () => {
    if (document.visibilityState === 'hidden') alSalir()
  }
  window.addEventListener('pagehide', alSalir)
  document.addEventListener('visibilitychange', alOcultar)
  return {
    modificado: () => pendiente,
    cambio: () => {
      if (fuera) return
      pendiente = true
      const ahora = performance.now()
      desde ??= ahora
      window.clearTimeout(temporizador)
      temporizador = window.setTimeout(anotarYa, Math.max(0, Math.min(ESPERA, desde + ESPERA_SIN_PARAR - ahora)))
    },
    anotarYa,
    borrar: () => {
      window.clearTimeout(temporizador)
      desde = null
      pendiente = false
      if (suyo !== null) void formularios.anotar(clave, null, suyo)
      suyo = null
    },
    destruir: () => {
      window.removeEventListener('pagehide', alSalir)
      document.removeEventListener('visibilitychange', alOcultar)
      alSalir()
      // Lo que llegue después no vuelve a anotar nada (lo escrito ya está anotado): p. ej., el «change» que el
      // navegador da al campo que tenía el foco cuando se quita la pantalla. Si no, lo anotaría otra vez al poco,
      // aunque entretanto se hubiera descartado (ver notaDeLoAnotado).
      window.clearTimeout(temporizador)
      fuera = true
    },
  }
}

/**
 * Lo que se dice de lo escrito sin guardar (anotado con la clave `clave`) donde ya no se puede editar lo que se
 * editaba (el registro `id` de `tabla`: ya no está entre los datos `e` o está en la papelera); '' si no queda nada
 * anotado. Se conserva siempre, porque todo puede volver: de la papelera, al restaurarlo; lo que se vació de ella, aquí
 * o en otro aparato, sigue guardado sin verse, y vuelve, p. ej., si llegó así al importar y se deshace esa importación
 * (`hayImportacion`: hay una que se puede deshacer); y lo que falta por otra cosa (al importar con «Reemplazar» una
 * copia que no lo tiene), al traer una que sí.
 */
export function notaDeLoAnotado(e: Estado, tabla: Tabla, id: Id, clave: string, hayImportacion: boolean): string {
  if (leerBorradorLocal(clave) === null) return ''
  if (mapa(e, tabla).has(id)) {
    return 'Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este aparato. Si lo restauras desde la papelera, lo recuperarás al volver a «Editar».'
  }
  if (e.marcas.get(id)?.tabla === tabla) {
    const como = hayImportacion ? ' (por ejemplo, al deshacer la última importación)' : ''
    return `Se vació de la papelera. Lo que estabas escribiendo aquí sigue anotado en este aparato: si vuelve a estar entre tus datos${como}, lo recuperarás al volver a «Editar».`
  }
  return 'Lo que estabas escribiendo aquí sigue anotado en este aparato: si vuelve a estar entre tus datos (por ejemplo, al deshacer la última importación o al importar una copia que lo tenga), lo recuperarás al volver a «Editar».'
}

/**
 * El aviso de que se recuperó lo escrito, con «Descartar lo recuperado»: pide confirmación (`alDescartar` dice qué
 * queda después) y vuelve a abrir la misma pantalla, ya sin el borrador. `mas`: algo más que decir.
 */
export function avisoRecuperado(borrador: BorradorLocal, alDescartar: string, ...mas: Hijo[]): HTMLElement {
  return h(
    'div',
    { class: 'nota' },
    h('p', null, 'Se recuperó lo que estabas escribiendo la última vez.'),
    mas,
    h(
      'button',
      {
        type: 'button',
        class: 'boton',
        onclick: async () => {
          const ok = await confirmar({ titulo: '¿Descartar lo recuperado?', texto: alDescartar, aceptar: 'Descartar', peligro: true })
          if (!ok) return
          borrador.borrar()
          abrirDeNuevo()
        },
      },
      'Descartar lo recuperado',
    ),
  )
}

// ---------------------------------------------------------------------------
// Pantallas «Editar…»: lo recuperado se junta con lo que hay guardado ahora
// ---------------------------------------------------------------------------

/** Los valores de un formulario «Editar…», campo a campo. */
export type Valores = Record<string, unknown>

/**
 * Junta lo escrito con lo que hay guardado ahora, campo a campo: lo que se cambió en el formulario (respecto a
 * `base`, cómo estaba guardado al empezar a escribir) queda como se escribió; lo demás, como está guardado ahora.
 * Así no se deshace en silencio lo que cambió mientras tanto en otra pestaña o ventana (o al importar o unir).
 */
export function combinar<V extends Valores>(base: V, escrito: V, guardado: V): V {
  const salida: Valores = { ...guardado }
  for (const k of Object.keys(guardado)) if (!iguales(escrito[k], base[k])) salida[k] = escrito[k]
  return salida as V
}

const esObjeto = (x: unknown): x is Valores => typeof x === 'object' && x !== null && !Array.isArray(x)

/**
 * De lo leído, solo los campos que tiene `modelo` y con el mismo tipo de valor (las listas, solo de textos); lo que
 * falte o no encaje, como en `modelo`. Lo anotado lo escribe la app, pero el almacenamiento es del navegador.
 */
function conLaFormaDe<V extends Valores>(leido: Valores, modelo: V): V {
  const salida: Valores = { ...modelo }
  for (const [k, v] of Object.entries(modelo)) {
    const x = leido[k]
    if (Array.isArray(v)) {
      if (Array.isArray(x)) salida[k] = x.filter((t): t is string => typeof t === 'string')
    } else if (esObjeto(v)) {
      if (esObjeto(x)) salida[k] = conLaFormaDe(x, v)
    } else if (typeof x === typeof v && (x === null) === (v === null)) salida[k] = x
  }
  return salida as V
}

export interface Recuperacion<V extends Valores> {
  /** Lo que muestra el formulario: lo recuperado (junto con lo guardado ahora) o, si no hay nada, lo guardado. */
  escrito: V
  /** Cómo está guardado ahora: con esto se compara lo que se cambia a partir de aquí. */
  base: V
  /** null si no se recuperó nada; si no, si lo guardado cambió después de empezar a escribir lo recuperado. */
  recuperado: { cambiadoDespues: boolean } | null
}

/**
 * Lo que mostrar al abrir una pantalla «Editar…» cuyo registro tiene ahora los valores `guardado`. Si hay borrador,
 * se junta con lo guardado (ver combinar). Si con eso no cambia nada (p. ej., lo escrito ya se había guardado), el
 * borrador sobra: se borra y no se avisa de nada.
 */
export function recuperarEdicion<V extends Valores>(clave: string, guardado: V): Recuperacion<V> {
  const sinBorrador: Recuperacion<V> = { escrito: structuredClone(guardado), base: guardado, recuperado: null }
  const leido = leerBorradorLocal(clave)
  if (!esObjeto(leido) || leido['v'] !== 1 || !esObjeto(leido['base']) || !esObjeto(leido['escrito'])) return sinBorrador
  const base = conLaFormaDe(leido['base'], guardado)
  const escrito = combinar(base, conLaFormaDe(leido['escrito'], guardado), guardado)
  if (iguales(escrito, guardado)) {
    borrarBorradorLocal(clave)
    return sinBorrador
  }
  // Una copia: lo que se escriba después en el formulario no toca lo guardado (con lo que se compara).
  return { escrito: structuredClone(escrito), base: guardado, recuperado: { cambiadoDespues: !iguales(base, guardado) } }
}

/** Lo que se anota en el borrador de una pantalla «Editar…» (ver recuperarEdicion). */
export function borradorDeEdicion(base: Valores, escrito: Valores): unknown {
  return { v: 1, base, escrito }
}
