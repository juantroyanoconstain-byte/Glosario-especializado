/**
 * Lo que dejaría en sus datos un aparato (o varios que se pasan copias), hecho con el núcleo de la app y ya en una copia, para traerlo a la
 * pantalla sin hacerlo todo a mano. Todo es ficticio.
 */
import { crearCopia, leerCopia, textoCopia } from '../../src/datos/formato2'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import { mandarAPapelera, ponerExpresion, ponerVersiculo, quitarVersiculo, reabrirCapitulo, terminarCapitulo, unirFamilia, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import type { Listas } from '../../src/dominio/tipos'
import { Aparato, crearBasicos, definicionVacia, obraFicticia } from '../unit/ayudas'
import { copiaConTerminos } from './sinteticos'

const DIA = 24 * 60 * 60 * 1000

/** El archivo que daría «Hacer una copia» en ese aparato. */
export const copiaDe = async (a: Aparato, listas: Listas | null = null): Promise<string> => textoCopia(await crearCopia(a.crudo, listas, new Date(a.hora), 'pruebas'))

/** El aparato que tendría esos datos, para hacer algo más en él: vale una copia de las de sinteticos.ts. */
export async function aparatoDe(texto: string): Promise<Aparato> {
  const copia = await leerCopia(texto)
  if (!copia.ok) throw new Error(copia.error)
  return new Aparato(copia.crudo, Date.now() - DIA)
}

/** Tres términos, con una definición documentada cada uno, todas del mismo documento: de aquí parten los dos aparatos de dos-aparatos.spec.ts. */
export function deLosDosAparatos(): Aparato {
  const a = new Aparato(undefined, Date.now() - 20 * DIA)
  const { obra } = crearBasicos(a, 'lago inventado')
  for (const nombre of ['isla de mentira', 'monte ficticio']) {
    const { id } = a.guardar('terminos', null, { nombre, variantes: [] })
    a.guardar('definiciones', null, { ...definicionVacia(id), obraId: obra.id, cita: `Cita inventada: ${nombre}.`, localizacion: 'cap. 2', fechaConsulta: '2026-01-01' })
  }
  a.avanzar(DIA)
  return a
}

/** El identificador de un término, por su nombre. */
export const terminoDe = (a: Aparato, nombre: string): string => [...a.e.terminos.values()].find((t) => t.nombre === nombre)!.id

/** Un apunte de cada clase: en `uno`, dos versículos; con `otro`, una familia y una expresión; y, aparte, un capítulo terminado. */
export function apuntar(a: Aparato, uno: string, otro: string): void {
  const [suyo, delOtro] = [terminoDe(a, uno), terminoDe(a, otro)]
  a.hacer(ponerVersiculo(suyo, { libro: 'lucas', capitulo: 1, versiculo: '2' }, false))
  a.hacer(ponerVersiculo(suyo, { libro: 'lucas', capitulo: 1, versiculo: '5' }, true))
  a.hacer(unirFamilia(suyo, delOtro))
  a.hacer(ponerExpresion(delOtro, suyo))
  a.hacer(terminarCapitulo('lucas', 3))
}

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

/** Lo de este aparato y, en el otro, `borrados` de sus términos en la papelera y otro con el nombre cambiado: para un informe largo. */
export async function conMuchosCambios(borrados = 25): Promise<{ aqui: Aparato; otro: Aparato }> {
  const aqui = await aparatoDe(copiaConTerminos(Array.from({ length: borrados + 5 }, (_, i) => `palabra de cartón ${i + 1}`)))
  const otro = aqui.otro()
  otro.avanzar()
  for (let i = 1; i <= borrados; i++) otro.hacer(mandarAPapelera('terminos', terminoDe(otro, `palabra de cartón ${i}`)))
  otro.guardar('terminos', terminoDe(otro, `palabra de cartón ${borrados + 5}`), { nombre: 'palabra de lata', variantes: [] })
  return { aqui, otro }
}

/** La cita que `queSeCruzan` cambia: cómo era en este aparato y cómo queda. */
export const CITA_CAMBIADA = {
  antes: 'Cita inventada de la isla, tal como se copió la primera vez.\nTiene dos renglones, para que se vea que se conservan.',
  ahora: 'Cita inventada de la isla, corregida en el otro aparato.',
} as const

/**
 * Lo de este aparato y lo que hizo mientras tanto el otro, con algo de cada clase para el informe de juntarlos: un término vaciado y otro
 * borrado, cada uno con su definición; una definición a la que le falta algo y otra que ya no dice lo que se escribió aquí; dos términos unidos;
 * un versículo quitado, un capítulo que ya no está terminado y, de nuevo, un término y otro capítulo terminado.
 */
export function queSeCruzan(): { aqui: Aparato; otro: Aparato } {
  const aqui = deLosDosAparatos()
  const obra = [...aqui.e.obras.values()][0]!.id
  const conCita = (terminoId: string, cita: string, localizacion = 'cap. 3') => ({ ...definicionVacia(terminoId), obraId: obra, cita, localizacion, fechaConsulta: '2026-01-01' })
  const [lago, isla, monte] = ['lago inventado', 'isla de mentira', 'monte ficticio'].map((nombre) => terminoDe(aqui, nombre)) as [string, string, string]
  const [colina, nube] = ['colina de juguete', 'nube de algodón'].map((nombre) => aqui.guardar('terminos', null, { nombre, variantes: [] }).id) as [string, string]
  aqui.guardar('definiciones', null, conCita(colina, 'Cita inventada de la colina.'))
  aqui.guardar('definiciones', null, conCita(nube, 'Cita inventada de la nube.'))
  const sitio = { libro: 'lucas', capitulo: 1, versiculo: '5' } as const
  aqui.hacer(ponerVersiculo(isla, sitio, false))
  aqui.hacer(terminarCapitulo('lucas', 2))
  aqui.avanzar(DIA)

  const otro = aqui.otro()
  const laDe = (termino: string) => [...aqui.e.definiciones.values()].find((d) => aqui.terminosDe(d.id).some((t) => t.id === termino))!
  const [deLaIsla, delMonte] = [laDe(isla).id, laDe(monte)]
  aqui.guardar('definiciones', deLaIsla, conCita(isla, CITA_CAMBIADA.antes))
  otro.avanzar(DIA)
  otro.guardar('definiciones', deLaIsla, conCita(isla, CITA_CAMBIADA.ahora))
  otro.guardar('definiciones', delMonte.id, conCita(monte, delMonte.cita, ''))
  otro.hacer(mandarAPapelera('terminos', nube))
  otro.hacer(vaciarPapelera())
  otro.hacer(mandarAPapelera('terminos', lago))
  otro.hacer(unirTerminos(monte, [colina]))
  otro.hacer(quitarVersiculo(isla, sitio))
  otro.hacer(reabrirCapitulo('lucas', 2))
  otro.guardar('terminos', null, { nombre: 'cueva de papel', variantes: [] })
  otro.hacer(terminarCapitulo('lucas', 3))
  return { aqui, otro }
}
