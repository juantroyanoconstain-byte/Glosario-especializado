/**
 * Control del aviso «Hay una versión nueva — Actualizar».
 *
 * Regla: la app NUNCA se recarga con un formulario a medias. Si se pide actualizar mientras
 * hay un formulario con cambios sin guardar, se espera a que la persona lo guarde o lo cancele.
 * Antes de recargar se espera a que terminen de guardarse los datos y, justo después (en el
 * mismo paso que la recarga), se vuelve a mirar: mientras tanto la app seguía en uso y pudo
 * abrir un formulario y escribir.
 *
 * No toca el navegador: recibe funciones para activar la versión nueva y para recargar,
 * así se puede probar sin service worker.
 */

export type EstadoActualizacion =
  /** No hay versión nueva. */
  | 'al-dia'
  /** Hay una versión nueva esperando: se muestra «Actualizar». */
  | 'disponible'
  /** Se pidió actualizar, pero hay un formulario a medias: se espera a que salga de él. */
  | 'esperando-formulario'
  /** Se está activando la versión nueva; la página se recargará en cuanto tome el control. */
  | 'aplicando'

export interface OpcionesActualizacion {
  /** true si la pantalla actual es un formulario con cambios sin guardar. */
  formularioAMedias: () => boolean
  /** Pide al service worker que espera que se active (mensaje SKIP_WAITING). */
  activar: () => void
  /** Se espera a esto antes de recargar (p. ej., a que terminen de guardarse los datos). */
  antesDeRecargar: () => Promise<void>
  /** Recarga la página. Solo se llama cuando no hay un formulario a medias. */
  recargar: () => void
  /** Se llama cada vez que cambia el estado (para pintar el aviso). */
  alCambiar?: (estado: EstadoActualizacion) => void
}

export interface ControlActualizacion {
  readonly estado: EstadoActualizacion
  /** Una versión nueva terminó de instalarse y espera (en esta pestaña o en otra). */
  versionNuevaEsperando(): void
  /** La persona pulsó «Actualizar». Devuelve el estado resultante. */
  actualizar(): EstadoActualizacion
  /** La versión nueva ya controla esta página (la activó esta pestaña u otra). */
  versionNuevaControla(): void
  /** Se llama después de cada cambio de pantalla (al guardar o cancelar un formulario, p. ej.). */
  alCambiarPantalla(): void
}

export function crearControlActualizacion(op: OpcionesActualizacion): ControlActualizacion {
  let estado: EstadoActualizacion = 'al-dia'
  /** La persona pidió actualizar. */
  let pedida = false
  /** La versión nueva ya controla la página: solo falta recargar. */
  let nuevaControla = false
  /** Ya se pidió al service worker que se active (no se repite). */
  let activada = false
  /** Se está esperando a que terminen de guardarse los datos antes de recargar (no se repite). */
  let esperando = false
  /** Ya se llamó a recargar (no se repite). */
  let recargando = false

  const poner = (nuevo: EstadoActualizacion) => {
    if (nuevo === estado) return
    estado = nuevo
    op.alCambiar?.(estado)
  }

  const recargarCuandoSePueda = async () => {
    esperando = true
    try {
      await op.antesDeRecargar()
    } catch {
      // Si la espera falla, se recarga igual: lo que ya estaba guardado no se pierde.
    }
    esperando = false
    // Mientras se esperaba, la app seguía en uso: se vuelve a mirar justo antes de recargar.
    if (op.formularioAMedias()) {
      poner('esperando-formulario')
      return
    }
    recargando = true
    op.recargar()
  }

  const intentar = (): EstadoActualizacion => {
    if (recargando || esperando) return estado
    if (op.formularioAMedias()) {
      poner('esperando-formulario')
      return estado
    }
    poner('aplicando')
    if (nuevaControla) {
      void recargarCuandoSePueda()
    } else if (!activada) {
      activada = true
      op.activar()
    }
    return estado
  }

  return {
    get estado() {
      return estado
    },
    versionNuevaEsperando() {
      if (estado === 'al-dia') poner('disponible')
    },
    actualizar() {
      pedida = true
      return intentar()
    },
    versionNuevaControla() {
      nuevaControla = true
      if (pedida) intentar()
      // La activó otra pestaña: esta sigue con la versión anterior hasta que la persona pulse «Actualizar».
      else if (estado === 'al-dia') poner('disponible')
    },
    alCambiarPantalla() {
      if (estado === 'esperando-formulario') intentar()
    },
  }
}
