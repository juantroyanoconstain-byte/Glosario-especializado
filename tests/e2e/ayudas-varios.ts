/**
 * Los datos de las pruebas de lo que solo pasa con los datos nuevos: una definición en varios términos, y lo que está en la papelera (o se
 * vació de ella) pero se sigue viendo porque otra cosa lo usa. Hechos con el núcleo de la app, como los dejaría un aparato. Todo es ficticio.
 */
import { expect, type Page } from '@playwright/test'
import { idEnlace } from '../../src/datos/nucleo/crudo'
import { cambiarTerminosDe, fijarPreferida, mandarAPapelera, restaurar } from '../../src/datos/nucleo/gestos'
import type { Id } from '../../src/dominio/tipos'
import { Aparato, definicionVacia, obraFicticia } from '../unit/ayudas'
import { copiaDe, juntos } from './aparatos'
import { campo, guardar, importarFusionando, irA } from './ayudas'

const DIA = 24 * 60 * 60 * 1000
const CONSULTADA = { localizacion: 'cap. 2', fechaConsulta: '2026-01-01' }

export const EN_LOS_DOS = 'Cita inventada para las pruebas.'
export const SOLO_DEL_LAGO = 'Otra cita inventada, solo del lago.'
export const A_MEDIAS = 'Una cita inventada a medias.'

/** Junta en la app los datos de uno de estos aparatos, y dice cómo se llama por dentro cada cosa. */
export async function traer<T>(page: Page, { a, ...ids }: T & { a: Aparato }): Promise<Omit<T & { a: Aparato }, 'a'>> {
  await importarFusionando(page, await copiaDe(a))
  return ids
}

const persona = (a: Aparato, nombre: string) => a.guardar('autores', null, { nombre, clase: 'persona', tipos: [], notaFechas: '' })

/**
 * Un término con una definición documentada. Su autor y su documento llevan el nombre del término: hay pruebas que juntan estos datos con
 * otros, y lo que se llama igual sale para unirlo.
 */
function conUnaDefinicion(a: Aparato, nombre: string, cita: string) {
  const termino = a.guardar('terminos', null, { nombre, variantes: [] })
  const autor = persona(a, `Autora Ficticia de «${nombre}»`)
  const obra = a.guardar('obras', null, obraFicticia(autor.id, { titulo: `Tratado Inventado de «${nombre}»` }))
  const definicion = a.guardar('definiciones', null, { ...definicionVacia(termino.id), ...CONSULTADA, localizacion: 'cap. 1', obraId: obra.id, cita })
  return { termino, autor, obra, definicion }
}

/** «lago inventado» y «monte ficticio» comparten una definición y un borrador; el lago tiene además otra. */
export function dosTerminos() {
  const a = new Aparato(undefined, Date.now() - 20 * DIA)
  const { termino: lago, autor, obra, definicion: compartida } = conUnaDefinicion(a, 'lago inventado', EN_LOS_DOS)
  const monte = a.guardar('terminos', null, { nombre: 'monte ficticio', variantes: [] })
  a.hacer(cambiarTerminosDe(compartida.id, { poner: [monte.id], quitar: [] }))
  const sola = a.guardar('definiciones', null, { ...definicionVacia(lago.id), ...CONSULTADA, obraId: obra.id, cita: SOLO_DEL_LAGO })
  const borrador = a.guardar('definiciones', null, {
    ...definicionVacia(lago.id),
    terminos: [lago, monte].map((t) => ({ id: t.id, preferida: false })),
    cita: A_MEDIAS,
  })
  a.avanzar(DIA)
  return { a, lago: lago.id, monte: monte.id, autor: autor.id, obra: obra.id, compartida: compartida.id, sola: sola.id, borrador: borrador.id }
}

/** Los mismos, y en el lago hay dos preferidas: cada una se marcó en un aparato. Se ve la compartida, que se marcó después. */
export function dosPreferidas() {
  const { a, ...ids } = dosTerminos()
  const otro = a.otro()
  otro.hacer(fijarPreferida(ids.sola, ids.lago, true))
  a.avanzar()
  a.hacer(fijarPreferida(ids.compartida, ids.lago, true))
  return { a: juntos(a, otro), ...ids }
}

/**
 * Una definición que estaba en los dos y se ha quedado sin ninguno: un aparato le quitó uno, y otro, el otro. Se sigue viendo en uno de ellos,
 * y se avisa.
 */
export function devueltaASuTermino() {
  const { a, lago, monte, compartida } = dosTerminos()
  const otro = a.otro()
  a.hacer(cambiarTerminosDe(compartida, { poner: [], quitar: [monte] }))
  otro.avanzar()
  otro.hacer(cambiarTerminosDe(compartida, { poner: [], quitar: [lago] }))
  const juntas = juntos(a, otro)
  const [suyo] = [lago, monte].filter((t) => juntas.e.enlaces.get(idEnlace(compartida, t))?.borradoEn === null)
  return { a: juntas, lago, monte, suyo: suyo!, definicion: compartida }
}

/** «Editar definición» de una que se ha ido a la papelera con su término, desde otra pestaña, mientras se cambiaba: se intenta guardar. */
export async function guardarUnaQueSeFue(page: Page, definicion: Id, termino: Id): Promise<void> {
  await irA(page, { definicion })
  await campo(page, 'localizacion').getByRole('textbox').fill('cap. 9')
  const otra = await page.context().newPage()
  await irA(otra, { editar: 'terminos', id: termino })
  await otra.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await otra.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(otra.locator('.avisos')).toContainText('Ya está en la papelera.')
  await otra.close()
  await guardar(page)
  await expect(page.locator('.formulario .recado')).toBeFocused()
}

export const EN_USO = {
  termino: 'valle de prueba',
  autor: 'Autora Ficticia que se usa',
  promulgador: 'Concilio Ficticio que se usa',
  documento: 'Carta Inventada que se usa',
  edicion: 'Edición Inventada que se usa',
  cita: 'Una cita inventada del valle.',
  otraCita: 'Otra cita inventada del valle.',
} as const

/**
 * Todo lo que cuelga de una definición está en la papelera, pero en uso: se borró todo y después se restauró solo ella. Su término tenía otra
 * definición, que sigue en la papelera y volvería con él; y el documento, otra edición.
 */
export function todoEnUso() {
  const a = new Aparato(undefined, Date.now() - 20 * DIA)
  // Algo que no depende de lo demás, para que el glosario no se quede vacío.
  conUnaDefinicion(a, 'bosque de prueba', 'Una cita inventada del bosque.')
  const [autor, promulgador] = [persona(a, EN_USO.autor), persona(a, EN_USO.promulgador)]
  const obra = a.guardar('obras', null, obraFicticia(autor.id, { titulo: EN_USO.documento, promulgadoPorId: promulgador.id }))
  const edicionDe = (titulo: string) =>
    a.guardar('ediciones', null, { obraId: obra.id, titulo, traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '1999', detalles: '', url: '' })
  const edicion = edicionDe(EN_USO.edicion)
  const otraEdicion = edicionDe('Edición Inventada que nadie usa')
  const valle = a.guardar('terminos', null, { nombre: EN_USO.termino, variantes: ['valle ficticio'] })
  const definicion = (cita: string) => a.guardar('definiciones', null, { ...definicionVacia(valle.id), ...CONSULTADA, obraId: obra.id, edicionId: edicion.id, cita })
  const [suya, otra] = [definicion(EN_USO.cita), definicion(EN_USO.otraCita)]
  a.avanzar(DIA)
  const borrar = (tabla: Parameters<typeof mandarAPapelera>[0], id: Id) => {
    a.hacer(mandarAPapelera(tabla, id))
    a.avanzar()
  }
  borrar('terminos', valle.id)
  // Antes que su documento: si no, se iría con él, y volvería a verse sin estar «en uso».
  borrar('ediciones', edicion.id)
  borrar('obras', obra.id)
  borrar('autores', autor.id)
  borrar('autores', promulgador.id)
  a.avanzar(DIA)
  a.hacer(restaurar('definiciones', suya.id))
  a.avanzar()
  return {
    a,
    termino: valle.id,
    autor: autor.id,
    promulgador: promulgador.id,
    obra: obra.id,
    edicion: edicion.id,
    otraEdicion: otraEdicion.id,
    definicion: suya.id,
    otra: otra.id,
  }
}
