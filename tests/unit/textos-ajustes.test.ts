/**
 * Textos de Copias: lo que se enseña de una copia antes de importarla, el informe de una importación y lo que se dice
 * al pedir confirmación para «Unir» y al terminar. Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { informeDeUnion } from '../../src/datos/nucleo/informe-union'
import { unirAutores } from '../../src/datos/nucleo/unir'
import { apuntados, lineasImportacion, textoAyudaUnion, textoCopiaElegida, textoTipos, textoUnion, type CuentasDeImportar } from '../../src/ui/textos-ajustes'
import { Aparato, obraFicticia } from './ayudas'

describe('copia elegida para importar: su fecha', () => {
  it('con una fecha válida, la fecha y la hora de este dispositivo y, si la hay, la versión de la app', () => {
    // El 19-12-2026 a las 10:00 en la hora de quien pase la prueba, sea cual sea su zona horaria.
    const exportedAt = new Date(2026, 11, 19, 10, 0).toISOString()
    expect(textoCopiaElegida(exportedAt, '1.0.0')).toBe('Copia del 19-12-2026 a las 10:00 (versión 1.0.0 de la app).')
    expect(textoCopiaElegida(exportedAt, '')).toBe('Copia del 19-12-2026 a las 10:00.')
  })

  it('si falta o no es una fecha válida (un archivo editado a mano), «Copia de fecha desconocida», sin «NaN»', () => {
    expect(textoCopiaElegida('no es una fecha', '1.0.0')).toBe('Copia de fecha desconocida (versión 1.0.0 de la app).')
    expect(textoCopiaElegida('2026-13-45T10:00:00.000Z', '')).toBe('Copia de fecha desconocida.')
    expect(textoCopiaElegida('', '1.0.0')).toBe('Copia de fecha desconocida (versión 1.0.0 de la app).')
    expect(textoCopiaElegida('', '')).toBe('Copia de fecha desconocida.')
  })

  it('tampoco se inventa una fecha que no está en el archivo: un día que no existe, un número suelto o un día sin hora', () => {
    // Date.parse sola pasaría el 30-02 al 02-03, leería «1» como el 01-01-2001 y pondría una hora (o hasta otro día).
    expect(textoCopiaElegida('2026-02-30T10:00:00.000Z', '1.0.0')).toBe('Copia de fecha desconocida (versión 1.0.0 de la app).')
    expect(textoCopiaElegida('2026-04-31T10:00:00.000Z', '')).toBe('Copia de fecha desconocida.')
    expect(textoCopiaElegida('1', '')).toBe('Copia de fecha desconocida.')
    expect(textoCopiaElegida('December 2026', '')).toBe('Copia de fecha desconocida.')
    expect(textoCopiaElegida('2026-12-19', '')).toBe('Copia de fecha desconocida.')
    // En cambio, una fecha y hora en ISO 8601 que existe sí se enseña, aunque no lleve milésimas.
    const sinMilesimas = new Date(2026, 11, 19, 10, 0).toISOString().replace('.000Z', 'Z')
    expect(textoCopiaElegida(sinMilesimas, '')).toBe('Copia del 19-12-2026 a las 10:00.')
  })
})

describe('informe de una importación: concuerda con los números', () => {
  const informe = (cambios: Partial<CuentasDeImportar>): CuentasDeImportar => ({
    anadidos: 0,
    actualizados: 0,
    borrados: 0,
    restaurados: 0,
    otros: 0,
    conservados: 0,
    avisos: [],
    modo: 'fusionar',
    duplicados: 0,
    cambios: true,
    ...cambios,
  })

  it('«Reemplazar»: «1 elemento que no tenías» y «1 que ya no está»; lo que no hay no se cuenta', () => {
    expect(lineasImportacion(informe({ modo: 'reemplazar', anadidos: 1, actualizados: 1, borrados: 1 }))[1]).toBe(
      '1 elemento que no tenías, 1 con otro contenido y 1 que ya no está.',
    )
    expect(lineasImportacion(informe({ modo: 'reemplazar', anadidos: 2, actualizados: 0, borrados: 3 }))[1]).toBe(
      '2 elementos que no tenías y 3 que ya no están.',
    )
  })

  it('«Fusionar»: «1 nuevo, 1 actualizado…» y «1 elemento se quedó como estaba»', () => {
    const [primera, segunda] = lineasImportacion(informe({ anadidos: 1, actualizados: 1, restaurados: 1, borrados: 1, conservados: 1 }))
    expect(primera).toBe('Fusión terminada: 1 nuevo, 1 actualizado, 1 restaurado y 1 borrado (porque el borrado era más reciente).')
    expect(segunda).toBe('1 elemento se quedó como estaba porque tu versión era igual o más reciente.')
    const [varios, conservados] = lineasImportacion(informe({ anadidos: 2, actualizados: 0, restaurados: 3, borrados: 4, conservados: 5 }))
    expect(varios).toBe('Fusión terminada: 2 nuevos, 3 restaurados y 4 borrados (porque el borrado era más reciente).')
    expect(conservados).toBe('5 elementos se quedaron como estaban porque tu versión era igual o más reciente.')
  })

  it('con todos los números a cero, «lo que ves sigue igual» solo si se sabe que es así: un capítulo terminado no sale en ellos', () => {
    const igual = 'Lo que ves sigue igual: solo cambia lo que hay en la papelera o en las listas de tipos.'
    expect(lineasImportacion(informe({}), true)).toEqual([`Fusión terminada. ${igual}`])
    expect(lineasImportacion(informe({}), false)).toEqual(['Fusión terminada.'])
    expect(lineasImportacion(informe({ modo: 'reemplazar' }), true)).toEqual(['Datos reemplazados por los de la copia.', igual])
    expect(lineasImportacion(informe({ modo: 'reemplazar' }), false)).toEqual(['Datos reemplazados por los de la copia.'])
    // Si no se ha podido hacer la lista de lo que cambió, no se sabe: no se dice.
    expect(lineasImportacion(informe({}))).toEqual(['Fusión terminada.'])
  })
})

describe('lo que hay apuntado en una copia o en una instantánea', () => {
  it('cada cosa con su número; lo que no hay no se dice, y lo que no se sabe, tampoco', () => {
    expect(apuntados({ versiculos: 1, familias: 2, expresiones: 1, capitulos: 3 })).toEqual([
      '1 versículo',
      '2 familias de palabras',
      '1 expresión enlazada',
      '3 capítulos terminados',
    ])
    expect(apuntados({ versiculos: 2, familias: 1, expresiones: 2, capitulos: 1 })).toEqual([
      '2 versículos',
      '1 familia de palabras',
      '2 expresiones enlazadas',
      '1 capítulo terminado',
    ])
    expect(apuntados({ versiculos: 0, familias: 0, expresiones: 0, capitulos: 1 })).toEqual(['1 capítulo terminado'])
    // Las instantáneas que guardó la versión 1 no lo llevan contado.
    expect(apuntados({})).toEqual([])
  })
})

describe('«Unir»: lo que se puede restaurar concuerda con lo que se une', () => {
  it('un término recupera lo suyo al restaurarlo: al unirlos no se copia nada', () => {
    expect(textoAyudaUnion('terminos', 1)).toBe('El otro se puede restaurar desde la papelera, y entonces recupera lo suyo.')
    expect(textoAyudaUnion('terminos', 2)).toBe('Los otros se pueden restaurar desde la papelera, y entonces cada uno recupera lo suyo.')
  })

  it('con autores y documentos, no: «el otro… a él», «los otros… a ellos»', () => {
    expect(textoAyudaUnion('autores', 1)).toBe('El otro se puede restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a él.')
    expect(textoAyudaUnion('autores', 2)).toBe('Los otros se pueden restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a ellos.')
    expect(textoAyudaUnion('obras', 1)).toBe('El otro se puede restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a él.')
    expect(textoAyudaUnion('obras', 3)).toBe('Los otros se pueden restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a ellos.')
  })
})

describe('«Unir» autores: los tipos que recibe el que se queda no se añaden en silencio', () => {
  function dosAutores(tiposA: string[], tiposB: string[]) {
    const aparato = new Aparato()
    const autora = (nombre: string, tipos: string[]) => aparato.guardar('autores', null, { nombre, clase: 'persona', tipos, notaFechas: '' }).id
    const [a, b] = [autora('Autora Ficticia', tiposA), autora('autora ficticia', tiposB)]
    aparato.guardar('obras', null, obraFicticia(b, { titulo: 'Obra Inventada' }))
    const antes = aparato.foto
    aparato.avanzar()
    aparato.hacer(unirAutores(a, [b]))
    return informeDeUnion('autores', a, [b], antes, aparato.foto)
  }

  it('el diálogo y el resultado dicen qué tipos recibe', () => {
    const informe = dosAutores(['Santo/a'], ['Papa', 'santo/a', 'Doctor/a de la Iglesia'])
    expect(textoTipos(informe.tipos, 'recibe')).toBe('También recibe los tipos: Papa y Doctor/a de la Iglesia.')
    expect(textoUnion('autores', 'Autora Ficticia', informe, 0)).toBe(
      'Unidos: «Autora Ficticia» recibió 1 documento; 1 autor fue a la papelera. También recibió los tipos: Papa y Doctor/a de la Iglesia.',
    )
  })

  it('con un solo tipo, en singular; si no recibe ninguno, no se dice nada', () => {
    expect(textoTipos(dosAutores([], ['Papa']).tipos, 'recibe')).toBe('También recibe el tipo: Papa.')
    const sinNuevos = dosAutores(['Papa'], ['papa'])
    expect(sinNuevos.tipos).toEqual([])
    expect(textoTipos(sinNuevos.tipos, 'recibe')).toBe('')
    expect(textoUnion('autores', 'Autora Ficticia', sinNuevos, 0)).toBe('Unidos: «Autora Ficticia» recibió 1 documento; 1 autor fue a la papelera.')
  })

  it('al terminar, se dice cuántas definiciones han pasado a Borradores, si ha pasado alguna', () => {
    const informe = dosAutores([], [])
    expect(textoUnion('autores', 'Autora Ficticia', informe, 1)).toMatch(/Ojo: 1 definición ha pasado a Borradores: ya no sale en la ficha\.$/)
    expect(textoUnion('autores', 'Autora Ficticia', informe, 2)).toMatch(/Ojo: 2 definiciones han pasado a Borradores: ya no salen en la ficha\.$/)
    expect(textoUnion('autores', 'Autora Ficticia', informe, 0)).not.toContain('Borradores')
  })
})
