import { hayCambiosSinCopiar } from '../../datos/recordatorio'
import { AJUSTE } from '../../datos/repositorio'
import { botonesCopia } from '../componentes/exportar'
import { h, vaciarYPoner } from '../h'
import { fechaHora } from '../texto'
import type { Contexto } from '../vistas/tipos'
import { importarCopia } from './importar'
import type { Seccion } from './tipos'

export interface SeccionCopia extends Seccion {
  /** Las dos partes de `refrescar`, por separado: Ajustes pinta otras secciones entre una y otra. */
  refrescarUltimaCopia(): void
  refrescarBotones(): void
}

/** Copias de seguridad: cuándo fue la última, los botones para hacer otra y, debajo, «Importar una copia». */
export function seccionCopia(ctx: Contexto): SeccionCopia {
  const { repo } = ctx
  const importacion = importarCopia(ctx)
  const copia = botonesCopia(repo)
  const zonaUltimaCopia = h('p', { class: 'ultima-copia' })

  const pintarUltimaCopia = () => {
    const ultimaCopia = repo.ajuste<number>(AJUSTE.ultimaCopia)
    const ultimoCambio = repo.ajuste<number>(AJUSTE.ultimoCambio)
    vaciarYPoner(
      zonaUltimaCopia,
      ultimaCopia
        ? `Última copia: ${fechaHora(ultimaCopia)}. ${
            hayCambiosSinCopiar({
              ultimaCopia,
              ultimoCambio: ultimoCambio ?? null,
              ultimoCambioCopiado: repo.ajuste<number>(AJUSTE.ultimoCambioCopiado) ?? null,
              ahora: Date.now(),
            })
              ? 'Hay cambios posteriores a esa copia.'
              : 'No hay cambios desde entonces.'
          }`
        : `Aún no has hecho ninguna copia${ultimoCambio ? ' de tus datos' : ''}.`,
    )
  }

  return {
    el: h(
      'section',
      { class: 'bloque' },
      h('h2', null, 'Copias de seguridad'),
      zonaUltimaCopia,
      h(
        'p',
        { class: 'ayuda' },
        'La copia es un archivo de texto sin cifrar: guárdalo en un lugar de confianza. Sirve también para pasar tus datos a otro dispositivo (impórtalo allí con «Fusionar»).',
      ),
      copia.el,
      importacion.elementos,
    ),
    refrescar: () => {
      pintarUltimaCopia()
      copia.refrescar()
    },
    refrescarUltimaCopia: pintarUltimaCopia,
    refrescarBotones: copia.refrescar,
    destruir: importacion.destruir,
  }
}
