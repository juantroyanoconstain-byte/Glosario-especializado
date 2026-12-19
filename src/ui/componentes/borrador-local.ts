/**
 * Borrador local de un formulario. Mientras se escribe, lo escrito se anota solo en este dispositivo (en el
 * almacenamiento del navegador, aparte de los datos): así no se pierde si la app se recarga (p. ej., con «Recargar»
 * cuando se pierde la conexión con el almacenamiento o la app se actualiza en otra pestaña), si se cierra o si pasa a
 * segundo plano (iPhone y iPad pueden cerrarla sin avisar). Al volver a la misma pantalla se recupera, con un aviso;
 * se borra al guardar bien, al cancelar o al descartarlo.
 */
import { confirmar } from '../avisos'
import { h, type Hijo } from '../h'

/** Una clave por formulario: «nueva» o el identificador de la definición que se edita. */
const PREFIJO = 'glosario-espiritual:formulario:'

/** Lo anotado con esa clave (sin comprobar su forma), o null si no hay nada o no se puede leer. */
export function leerBorradorLocal(clave: string): unknown {
  try {
    const t = localStorage.getItem(PREFIJO + clave)
    return t ? (JSON.parse(t) as unknown) : null
  } catch {
    return null
  }
}

function guardarBorradorLocal(clave: string, valor: unknown): void {
  try {
    localStorage.setItem(PREFIJO + clave, JSON.stringify(valor))
  } catch {
    // Sin espacio o sin almacenamiento: el formulario sigue funcionando.
  }
}

export function borrarBorradorLocal(clave: string): void {
  try {
    localStorage.removeItem(PREFIJO + clave)
  } catch {
    // nada
  }
}

export interface BorradorLocal {
  /** true si hay algo escrito que aún no está guardado en los datos (ni se descartó). */
  modificado(): boolean
  /** Algo cambió: se anota enseguida, sin esperar a cada tecla. */
  cambio(): void
  /** Se anota ya: antes de guardar en los datos, por si la conexión se pierde justo después. */
  anotarYa(): void
  /** Ya no hace falta (se guardó bien, se canceló o se descartó): se borra, y nada lo vuelve a anotar. */
  borrar(): void
  /** Al salir de la pantalla: deja de escuchar y, si hay algo sin guardar, lo anota. */
  destruir(): void
}

/**
 * Lleva el borrador local del formulario con esa clave: `contenido()` da lo que hay que anotar en cada momento.
 * `modificado`: si al empezar ya hay algo sin guardar (p. ej., lo recuperado).
 */
export function llevarBorradorLocal(clave: string, contenido: () => unknown, modificado = false): BorradorLocal {
  let pendiente = modificado
  let temporizador = 0
  const anotarYa = () => {
    window.clearTimeout(temporizador)
    guardarBorradorLocal(clave, contenido())
  }
  // Al recargar, cerrar o pasar a segundo plano (iPhone y iPad pueden cerrar la app sin avisar), en el acto.
  const alSalir = () => {
    if (pendiente) anotarYa()
  }
  const alOcultar = () => {
    if (document.visibilityState === 'hidden') alSalir()
  }
  window.addEventListener('pagehide', alSalir)
  document.addEventListener('visibilitychange', alOcultar)
  return {
    modificado: () => pendiente,
    cambio: () => {
      pendiente = true
      window.clearTimeout(temporizador)
      temporizador = window.setTimeout(anotarYa, 300)
    },
    anotarYa,
    borrar: () => {
      window.clearTimeout(temporizador)
      pendiente = false
      borrarBorradorLocal(clave)
    },
    destruir: () => {
      window.removeEventListener('pagehide', alSalir)
      document.removeEventListener('visibilitychange', alOcultar)
      alSalir()
    },
  }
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
          window.dispatchEvent(new HashChangeEvent('hashchange'))
        },
      },
      'Descartar lo recuperado',
    ),
  )
}
