import { barraDeMas } from '../componentes/barra'
import { h } from '../h'
import { seccionCopia } from '../secciones/copia'
import { seccionDuplicados } from '../secciones/duplicados'
import { seccionImportar } from '../secciones/importar'
import { seccionInstantaneas } from '../secciones/instantaneas'
import { seccionTusDatos } from '../secciones/tus-datos'
import type { Contexto, Vista } from './tipos'

/**
 * Al salir de Copias se veía el informe de una importación: se siguió uno de sus enlaces y, al volver, lo que cambió tiene que seguir ahí. El
 * informe recién hecho ya no está, pero se puede volver a hacer: sale abierto en «Qué cambió al importarla».
 */
const seVeiaElInforme = (guardado: unknown): boolean =>
  typeof guardado === 'object' && guardado !== null && 'conInforme' in guardado && guardado.conInforme === 1

/**
 * Copias: cómo están los datos y cómo no perderlos. Lo primero, cuándo fue la última copia y el botón para hacer otra;
 * después, traer una; y lo que casi nunca hace falta, plegado. Es una sola pantalla porque lo suyo va unido: al importar
 * una copia se guarda antes una instantánea, y lo que se junta puede traer duplicados. Lo que hace cada sección está en su
 * archivo, en ../secciones/.
 */
export function vistaCopias(ctx: Contexto): Vista {
  const copia = seccionCopia(ctx)
  let conInforme = false
  // Lo que se cuenta de una importación deja de ser verdad al deshacerla, y al revés: se avisan una a otra.
  const instantaneas = seccionInstantaneas(ctx, { alVolverAtras: () => importar.olvidarInforme(), conQueCambio: seVeiaElInforme(ctx.guardado) })
  const importar = seccionImportar(ctx, {
    deshacer: instantaneas.deshacer,
    alVerInforme: (seVe) => {
      conInforme = seVe
      instantaneas.informeArriba(seVe)
    },
  })
  const duplicados = seccionDuplicados(ctx)
  const datos = seccionTusDatos(ctx)
  const secciones = [copia, importar, instantaneas, duplicados, datos]
  const refrescar = () => {
    for (const s of secciones) s.refrescar?.()
  }
  refrescar()

  return {
    titulo: 'Copias',
    alCambiarDatos: refrescar,
    estado: () => ({ conInforme: conInforme ? 1 : 0 }),
    destruir: () => {
      for (const s of secciones) s.destruir?.()
    },
    el: h(
      'section',
      { class: 'dos vista-copias' },
      h(
        'div',
        { class: 'principal-col' },
        h(
          'div',
          { class: 'hoja' },
          barraDeMas(),
          h('div', { class: 'cabeza' }, h('h1', { tabindex: '-1' }, 'Copias'), copia.el),
          importar.el,
          h('ul', { class: 'lista' }, h('li', null, instantaneas.el), h('li', null, duplicados.el)),
        ),
      ),
      h(
        'div',
        { class: 'lado' },
        h(
          'div',
          { class: 'hoja' },
          datos.el,
          h(
            'section',
            { class: 'tramo' },
            h('h2', null, 'Conviene saber'),
            h(
              'ul',
              { class: 'caja conviene' },
              h('li', null, 'Lo que guardas está solo en este aparato, en este navegador. No hay cuentas ni nube.'),
              h('li', null, 'Una copia es un archivo con todo lo tuyo. No va cifrada: guárdala en un lugar de confianza, fuera de este aparato.'),
              h('li', null, 'Para pasar tus datos a otro aparato, haz aquí una copia y tráela en el otro.'),
            ),
          ),
        ),
      ),
    ),
  }
}
