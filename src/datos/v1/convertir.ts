/**
 * Lo de la versión 1 de la app, convertido a los datos de hoy. Por aquí pasan las copias de formato 1 (formato2.ts) y la
 * base de datos de entonces (bd.ts). Es la misma función a propósito: así, un aparato que se actualiza y una copia suya que
 * llega a otro dicen lo mismo, y al juntarlos no cambia nada.
 */
import { desdeV1 } from '../nucleo/desde-v1'
import type { Crudo } from '../nucleo/tipos'
import { estadoV1DesdeDatos, type DatosV1, type RegistroV1 } from './tipos'

export function convertirV1(datos: DatosV1): Crudo {
  return desdeV1(
    estadoV1DesdeDatos({
      terminos: datos.terminos.map(conFechasQueCaben),
      autores: datos.autores.map(conFechasQueCaben),
      obras: datos.obras.map(conFechasQueCaben),
      ediciones: datos.ediciones.map(conFechasQueCaben),
      definiciones: datos.definiciones.map(conFechasQueCaben),
      marcas: datos.marcas.map((m) => ({ ...m, borradoEn: queCabe(m.borradoEn), actualizadoEn: queCabe(m.actualizadoEn) })),
    }),
  )
}

/**
 * Hoy una fecha interna son milisegundos enteros, hasta el 31-12-9999 (nucleo/limites.ts). La 1.0.0 leía otras en una copia
 * tocada a mano, y se quedaba con ellas. Se ajustan, no se rechazan: a la base de datos no se le puede decir que no, y la
 * copia puede ser la única del dueño. Sin ajustarlas se guardaría algo que después no se podría exportar y volver a leer.
 */
function conFechasQueCaben<R extends RegistroV1>(ficha: R): R {
  return {
    ...ficha,
    creadoEn: queCabe(ficha.creadoEn),
    actualizadoEn: queCabe(ficha.actualizadoEn),
    borradoEn: ficha.borradoEn === null ? null : queCabe(ficha.borradoEn),
  }
}

/** Un año antes del límite, no en él: lo que hace el dueño lleva una fecha mayor que todo lo guardado, y tiene que caber. */
const LA_MAS_ALTA = Date.UTC(9999, 0, 1)

const queCabe = (fecha: number): number => Math.min(Math.trunc(fecha), LA_MAS_ALTA)
