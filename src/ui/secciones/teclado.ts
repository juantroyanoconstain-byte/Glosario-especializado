import { atajoBuscar } from '../atajos'
import { avisar } from '../avisos'
import { casilla } from '../componentes/campos'
import { h } from '../h'
import { NO_SE_RECORDARA } from './comun'
import type { Seccion } from './tipos'

/** El atajo de teclado, que se puede apagar (ver atajos.ts). */
export function seccionTeclado(): Seccion {
  const encendido = () => atajoBuscar.valor() === 'encendido'
  const interruptor = casilla({
    etiqueta: 'Ir al buscador con la tecla «/»',
    valor: encendido(),
    alCambiar: (v) => {
      if (!atajoBuscar.elegir(v ? 'encendido' : 'apagado')) avisar(NO_SE_RECORDARA, 'info')
    },
    ayuda: 'Desde cualquier pantalla, mientras no estés escribiendo. Solo en este aparato.',
  })
  return {
    el: h('section', { class: 'bloque' }, h('h2', null, 'Teclado'), interruptor.envoltorio),
    // Si se cambia en otra pestaña, aquí también.
    destruir: atajoBuscar.suscribir(() => (interruptor.control.checked = encendido())),
  }
}
