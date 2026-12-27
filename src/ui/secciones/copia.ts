import { hayCambiosSinCopiar } from '../../datos/recordatorio'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { botonesCopia } from '../componentes/exportar'
import { h, vaciarYPoner } from '../h'
import { icono, type Icono } from '../svg'
import { fechaHora, haceCuanto } from '../texto'
import type { Contexto } from '../vistas/tipos'
import { sinEstrenar } from './comun'
import type { Seccion } from './tipos'

interface Situacion {
  /** Verde, todo está en la copia; ámbar, hay algo que solo está aquí. Sin nada guardado, ninguno de los dos. */
  tono: 'bien' | 'ojo' | ''
  dibujo: Icono
  titulo: string
  detalle: string
}

/** Cómo están los datos: si hay una copia, de cuándo es y si le falta algo. */
function situacion(repo: Repositorio): Situacion {
  const ultimaCopia = repo.ajuste<number>(AJUSTE.ultimaCopia)
  if (!ultimaCopia) {
    const nada = sinEstrenar(repo)
    return {
      tono: nada ? '' : 'ojo',
      dibujo: nada ? 'info' : 'aviso',
      titulo: 'Aún no has hecho ninguna copia.',
      detalle: nada ? 'Tampoco has guardado nada todavía. Si ya tienes una copia, tráela aquí debajo.' : 'Lo que has guardado solo está en este aparato.',
    }
  }
  const hayCambios = hayCambiosSinCopiar({
    ultimaCopia,
    ultimoCambio: repo.ajuste<number>(AJUSTE.ultimoCambio) ?? null,
    ultimoCambioCopiado: repo.ajuste<number>(AJUSTE.ultimoCambioCopiado) ?? null,
    ahora: Date.now(),
  })
  return {
    tono: hayCambios ? 'ojo' : 'bien',
    dibujo: hayCambios ? 'aviso' : 'hecho',
    titulo: `Última copia: ${haceCuanto(ultimaCopia)}.`,
    detalle: `${fechaHora(ultimaCopia)}. ${hayCambios ? 'Hay cambios posteriores a esa copia.' : 'No hay cambios desde entonces.'}`,
  }
}

/** Lo primero de Copias: cómo están los datos y el botón para hacer otra copia. */
export function seccionCopia({ repo }: Contexto): Seccion {
  const copia = botonesCopia(repo, { textoDescargar: 'Hacer una copia', dibujo: 'copia' })
  const zonaUltimaCopia = h('p', { class: 'ultima-copia' })

  const pintarUltimaCopia = () => {
    const s = situacion(repo)
    zonaUltimaCopia.className = `ultima-copia ${s.tono}`.trim()
    vaciarYPoner(zonaUltimaCopia, icono(s.dibujo), h('span', null, h('strong', null, s.titulo), ' ', h('small', null, s.detalle)))
    // Con el glosario por estrenar, el paso siguiente no es este, sino traer una copia (ver importar.ts).
    copia.el.querySelector('.boton')?.classList.toggle('primario', !sinEstrenar(repo))
  }

  return {
    el: h('div', { class: 'estado-copias' }, zonaUltimaCopia, copia.el),
    refrescar: () => {
      copia.refrescar()
      pintarUltimaCopia()
    },
  }
}
