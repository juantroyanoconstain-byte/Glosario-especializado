/**
 * Lo que dejaría en sus datos un aparato (o varios que se pasan copias), hecho con el núcleo de la app y ya en una copia, para traerlo a la
 * pantalla sin hacerlo todo a mano. Todo es ficticio.
 */
import { crearCopia, textoCopia } from '../../src/datos/formato2'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Listas } from '../../src/dominio/tipos'
import { Aparato, crearBasicos, definicionVacia, obraFicticia } from '../unit/ayudas'

const DIA = 24 * 60 * 60 * 1000

/** El archivo que daría «Hacer una copia» en ese aparato. */
export const copiaDe = async (a: Aparato, listas: Listas | null = null): Promise<string> => textoCopia(await crearCopia(a.crudo, listas, new Date(a.hora), 'pruebas'))

/** Lo de los dos: como si uno hubiera traído la copia del otro. */
export const juntos = (a: Aparato, b: Aparato): Aparato => new Aparato(fusionarCrudo(a.crudo, b.crudo).crudo, Math.max(a.hora, b.hora) + 1000)

export const PAPELERA = {
  /** Se borró, y con él sus dos definiciones. */
  conSusDefiniciones: 'isla de mentira',
  /** Sigue en el glosario: se borró una definición suya. */
  conUnaMenos: 'monte ficticio',
  /** Un documento, y con él su edición. */
  documento: 'Carta Imaginaria',
  edicion: 'Edición Segunda, Editorial Inventada, 1999',
  /** En uso: se vació en otro aparato, y aquí se le puso después una definición. */
  enUso: 'valle de prueba',
  /** En uso: un documento que se borró en otro aparato, y aquí lo usa otra definición. */
  documentoEnUso: 'Libro que se usa',
} as const

/** Una papelera con seis cosas que se irían al vaciarla, y otras dos que siguen en uso. */
export function papeleraConDeTodo(): Aparato {
  const a = new Aparato(undefined, Date.now() - 20 * DIA)
  const { autor, obra } = crearBasicos(a, 'lago inventado')
  const termino = (nombre: string) => a.guardar('terminos', null, { nombre, variantes: [] })
  const consultada = { localizacion: 'cap. 2', url: 'https://fuentes.invalid/papelera', fechaConsulta: '2026-01-01' }
  const definicion = (terminoId: string, cita: string, obraId = obra.id) => a.guardar('definiciones', null, { ...definicionVacia(terminoId), obraId, cita, ...consultada })
  const [isla, monte, valle, arroyo] = [termino(PAPELERA.conSusDefiniciones), termino(PAPELERA.conUnaMenos), termino(PAPELERA.enUso), termino('arroyo de cartón')]
  definicion(isla.id, 'Una cita inventada de la isla.')
  definicion(isla.id, 'Otra cita inventada de la isla.')
  const delMonte = definicion(monte.id, 'Una cita inventada del monte.')
  const carta = a.guardar('obras', null, obraFicticia(autor.id, { titulo: PAPELERA.documento }))
  a.guardar('ediciones', null, { obraId: carta.id, titulo: 'Edición Segunda', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '1999', detalles: '', url: '' })
  const libro = a.guardar('obras', null, obraFicticia(autor.id, { titulo: PAPELERA.documentoEnUso }))
  a.avanzar(DIA)

  const otro = a.otro()
  otro.hacer(mandarAPapelera('terminos', valle.id))
  otro.hacer(vaciarPapelera())
  otro.hacer(mandarAPapelera('obras', libro.id))

  a.avanzar(9 * DIA)
  a.hacer(mandarAPapelera('terminos', isla.id))
  a.avanzar(DIA)
  a.hacer(mandarAPapelera('obras', carta.id))
  a.avanzar(DIA)
  a.hacer(mandarAPapelera('definiciones', delMonte.id))
  definicion(valle.id, 'Una cita inventada del valle.')
  definicion(arroyo.id, 'Una cita inventada del arroyo.', libro.id)
  return juntos(a, otro)
}
