/**
 * Datos ficticios para las pruebas del núcleo, escritos a mano con las fechas que hacen falta en cada caso. Si no se dice
 * otra cosa, todo está vivo y es del momento 10.
 */
import type { Id, Tabla } from '../../../src/dominio/tipos'
import { clonar, crudoVacio, idCapitulo, idEnlace, idExpresion, idFamilia, idVersiculo, TABLAS_DEL_CRUDO } from '../../../src/datos/nucleo/crudo'
import type {
  ApuntePorTabla,
  Autor,
  CapituloTerminado,
  Crudo,
  DefinicionGuardada,
  Edicion,
  Enlace,
  EnlaceExpresion,
  EnlaceFamilia,
  GuardadaPorTabla,
  Marca,
  Obra,
  Registro,
  Termino,
  VersiculoDeTermino,
} from '../../../src/datos/nucleo/tipos'

const registro = (id: Id): Registro => ({ id, creadoEn: 10, actualizadoEn: 10, existeEn: 10, borradoEn: null })

export const termino = (id: Id, cambios: Partial<Termino> = {}): Termino => ({
  ...registro(id),
  nombre: `palabra ficticia ${id}`,
  variantes: [],
  ...cambios,
})

export const autor = (id: Id, cambios: Partial<Autor> = {}): Autor => ({
  ...registro(id),
  nombre: `Autor Ficticio ${id}`,
  clase: 'persona',
  tipos: [],
  notaFechas: '',
  ...cambios,
})

export const obra = (id: Id, cambios: Partial<Obra> = {}): Obra => ({
  ...registro(id),
  titulo: `Obra Ficticia ${id}`,
  autorId: null,
  promulgadoPorId: null,
  tipoDocumento: '',
  fecha: null,
  notaFecha: '',
  idiomaOriginal: '',
  url: '',
  ...cambios,
})

export const edicion = (id: Id, obraId: Id, cambios: Partial<Edicion> = {}): Edicion => ({
  ...registro(id),
  obraId,
  titulo: `Edición Ficticia ${id}`,
  traductor: '',
  editorial: '',
  lugar: '',
  anio: '',
  detalles: '',
  url: '',
  ...cambios,
})

export const definicion = (id: Id, cambios: Partial<DefinicionGuardada> = {}): DefinicionGuardada => ({
  ...registro(id),
  acepcion: '',
  obraId: null,
  edicionId: null,
  cita: `Cita ficticia ${id}.`,
  textoOriginal: '',
  localizacion: '',
  pagina: '',
  fecha: null,
  clase: 'sin',
  url: '',
  fechaConsulta: '',
  tomadaDe: '',
  estado: 'sin-verificar',
  fechaVerificacion: '',
  cotejadaCon: '',
  notaVerificacion: '',
  miNota: '',
  ...cambios,
})

/** Un enlace puesto a mano en la versión 2. Con `segunV1`, uno que viene de la 1 y que nadie ha vuelto a tocar. */
export const enlace = (definicionId: Id, terminoId: Id, cambios: Partial<Enlace> = {}): Enlace => ({
  id: idEnlace(definicionId, terminoId),
  definicionId,
  terminoId,
  nombre: `palabra ficticia ${terminoId}`,
  actualizadoEn: 10,
  borradoEn: null,
  preferida: false,
  preferidaEn: cambios.segunV1 === undefined ? 10 : 0,
  ...cambios,
})

/** Un versículo del capítulo 1 de Lucas. */
export const versiculo = (terminoId: Id, numero: string, cambios: Partial<VersiculoDeTermino> = {}): VersiculoDeTermino => {
  const v = { terminoId, libro: 'lucas', capitulo: 1, versiculo: numero, otraForma: false, actualizadoEn: 10, borradoEn: null, ...cambios }
  return { ...v, id: idVersiculo(terminoId, v, v.otraForma) }
}

export const familia = (x: Id, y: Id, cambios: Partial<EnlaceFamilia> = {}): EnlaceFamilia => ({
  id: idFamilia(x, y),
  a: x < y ? x : y,
  b: x < y ? y : x,
  actualizadoEn: 10,
  borradoEn: null,
  ...cambios,
})

export const expresion = (expresionId: Id, palabraId: Id, cambios: Partial<EnlaceExpresion> = {}): EnlaceExpresion => ({
  id: idExpresion(expresionId, palabraId),
  expresionId,
  palabraId,
  actualizadoEn: 10,
  borradoEn: null,
  ...cambios,
})

export const capitulo = (numero: number, cambios: Partial<CapituloTerminado> = {}): CapituloTerminado => ({
  id: idCapitulo('lucas', numero),
  libro: 'lucas',
  capitulo: numero,
  actualizadoEn: 10,
  borradoEn: null,
  ...cambios,
})

export const marca = (tabla: Tabla, id: Id, en: number, cambios: Partial<Marca> = {}): Marca => ({
  id,
  tabla,
  borradoEn: en,
  actualizadoEn: en,
  ...cambios,
})

/** Lo mismo, mandado a la papelera en ese momento. Con `unidoA`, por haberlo unido a otro término. */
export const borrada = <F extends Registro>(ficha: F, en: number, unidoA?: Id): F => ({
  ...ficha,
  existeEn: en,
  borradoEn: en,
  ...(unidoA === undefined ? {} : { unidoA }),
})

type Cosas = { [T in keyof GuardadaPorTabla]?: GuardadaPorTabla[T][] } & { [T in keyof ApuntePorTabla]?: ApuntePorTabla[T][] } & { marcas?: Marca[] }

export function crudoCon(cosas: Cosas): Crudo {
  const c = crudoVacio()
  for (const t of TABLAS_DEL_CRUDO) {
    const tabla = c[t] as Map<string, { id: string }>
    for (const r of cosas[t] ?? []) tabla.set(r.id, Object.freeze(r)) // nadie puede cambiar un registro guardado
  }
  return c
}

/** Lo mismo, con todas las tablas en el orden contrario. */
export function alReves(crudo: Crudo): Crudo {
  const c = clonar(crudo)
  for (const t of TABLAS_DEL_CRUDO) {
    const tabla = c[t] as Map<string, unknown>
    const filas = [...tabla].reverse()
    tabla.clear()
    for (const [id, r] of filas) tabla.set(id, r)
  }
  return c
}
