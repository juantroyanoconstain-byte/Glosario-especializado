/**
 * De los datos de la versión 1 a los de la 2. Es la misma función para la base de datos y para las copias, y recibe lo
 * que ya leyó y comprobó el lector de la versión 1: aquí no se comprueba nada otra vez.
 *
 * Todas las fechas salen de los datos, ninguna de la hora: dos aparatos que se actualizan en días distintos, o una copia
 * antigua que llega tarde, dan los mismos registros, y al juntarlos no se duplica ni se pierde nada.
 */
import type { Id, Registro as RegistroV1 } from '../../dominio/tipos'
import type { Estado as EstadoV1 } from '../estado'
import { idEnlace, sinMarcasViejas } from './crudo'
import type { Crudo, DefinicionGuardada, Edicion, Enlace } from './tipos'

export function desdeV1(v1: EstadoV1): Crudo {
  const enlaces = new Map<string, Enlace>()
  const definiciones = new Map<Id, DefinicionGuardada>()
  for (const d of v1.definiciones.values()) {
    const termino = v1.terminos.get(d.terminoId)
    // El término y la preferida pasan a un enlace, también en las de la papelera. `preferidaEn: 0` y `segunV1` dicen que
    // viene de aquí: así lo que se decida a mano en la versión 2 le gana siempre, y entre copias de la 1 manda la última.
    const id = idEnlace(d.id, d.terminoId)
    enlaces.set(id, {
      id,
      definicionId: d.id,
      terminoId: d.terminoId,
      nombre: termino?.nombre ?? '',
      actualizadoEn: d.creadoEn,
      borradoEn: null,
      preferida: d.preferida,
      preferidaEn: 0,
      segunV1: d.actualizadoEn,
    })
    definiciones.set(d.id, conLoSuyo(d, termino))
  }
  const ediciones = new Map<Id, Edicion>()
  for (const e of v1.ediciones.values()) ediciones.set(e.id, conLoSuyo(e, v1.obras.get(e.obraId)))

  return sinMarcasViejas({
    clase: 'crudo',
    terminos: conFechas(v1.terminos),
    autores: conFechas(v1.autores),
    obras: conFechas(v1.obras),
    ediciones,
    definiciones,
    enlaces,
    versiculos: new Map(),
    familias: new Map(),
    expresiones: new Map(),
    capitulos: new Map(),
    marcas: new Map(v1.marcas),
  })
}

/** La versión 1 tenía una sola fecha por ficha: vale para el contenido y para la existencia. */
const existente = <F extends RegistroV1>(ficha: F): F & { existeEn: number } => ({ ...ficha, existeEn: ficha.actualizadoEn })

function conFechas<F extends RegistroV1>(tabla: ReadonlyMap<Id, F>): Map<Id, F & { existeEn: number }> {
  return new Map([...tabla].map(([id, ficha]) => [id, existente(ficha)]))
}

/**
 * Al mandar a la papelera un término, la versión 1 borraba también sus definiciones, con la misma fecha; y con un
 * documento, sus ediciones. En la 2 eso no se escribe: se calcula. Por eso las que se fueron así vuelven a estar vivas en
 * lo guardado, y se verán en la papelera con su término hasta que se restaure.
 *
 * Su existencia lleva la fecha de aquel borrado, no la del último cambio: a una definición de la papelera se le puede
 * haber cambiado después el documento (al unir dos), y con esa fecha parecería que alguien la quiso recuperar.
 */
function conLoSuyo<F extends RegistroV1>(ficha: F, duenno: RegistroV1 | undefined): F & { existeEn: number } {
  if (ficha.borradoEn === null || duenno?.borradoEn !== ficha.borradoEn) return existente(ficha)
  return { ...ficha, borradoEn: null, existeEn: ficha.borradoEn }
}
