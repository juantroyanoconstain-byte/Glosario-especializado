/**
 * Juntar una copia con lo de este aparato, como lo ve el dueño: lo que queda, lo que se cuenta y lo que se avisa. (Las reglas, registro a
 * registro, en nucleo/fusion.test.ts.) Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { avisosNuevos, balanceDeFusion } from '../../src/datos/importacion'
import { informeDeImportar } from '../../src/datos/informe'
import { crudoVacio, mismoCrudo, TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import { mandarAPapelera, restaurar, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Crudo, Estado } from '../../src/datos/nucleo/tipos'
import { NOMBRE_RECUPERADO } from '../../src/datos/nucleo/vista-comun'
import type { InformeImportacion } from '../../src/datos/repositorio'
import { convertirV1 } from '../../src/datos/v1/convertir'
import type { Id } from '../../src/dominio/tipos'
import { lineasImportacion } from '../../src/ui/textos-ajustes'
import { datosDesdeEstado, type Estado as Estado100 } from '../datos/v1/codigo/datos/estado'
import { estadoVacio as estadoVacio100 } from '../datos/v1/codigo/datos/estado'
import { guardarAutorEn, guardarDefinicionEn, guardarObraEn, guardarTerminoEn } from '../datos/v1/codigo/datos/operaciones'
import { crearReloj as crearReloj100 } from '../datos/v1/codigo/datos/reloj'
import { Aparato, conBasicos, crearBasicos, definicionVacia, obraFicticia } from './ayudas'

/** Dos aparatos que parten de la misma copia. */
function dosAparatos() {
  const { a, b: basicos } = conBasicos()
  return { a, b: a.otro(), basicos }
}

/** Lo mismo que hace el repositorio al importar con «Fusionar» (sin guardar nada): en otro aparato, para mirar también cómo estaba este. */
function fusionar(aqui: Aparato, llega: Crudo): { nuevo: Aparato; informe: InformeImportacion } {
  const { crudo, gano } = fusionarCrudo(aqui.crudo, llega)
  const nuevo = new Aparato(crudo, aqui.hora)
  const fotos = { antes: aqui.foto, despues: nuevo.foto }
  return {
    nuevo,
    informe: {
      modo: 'fusionar',
      ...balanceDeFusion(fotos.antes, fotos.despues, llega),
      avisos: avisosNuevos(aqui.calculo, nuevo.calculo),
      duplicados: posiblesDuplicados(nuevo.calculo).length,
      cambios: !mismoCrudo(aqui.crudo, crudo),
      ...fotos,
      gano,
      informe: informeDeImportar(fotos.antes, fotos.despues, { gano, copia: llega }),
    },
  }
}

const viva = (e: Estado, id: Id): boolean => e.definiciones.get(id)?.borradoEn === null

describe('fusionar', () => {
  it('fusionar consigo mismo no cambia nada', () => {
    const { a } = conBasicos()
    // La misma copia, leída de un archivo: dice lo mismo, pero son otros objetos.
    const { nuevo, informe } = fusionar(a, structuredClone(a.crudo))
    expect(informe).toMatchObject({ anadidos: 0, actualizados: 0, borrados: 0, restaurados: 0, avisos: [], cambios: false })
    for (const t of TABLAS_DEL_CRUDO) expect(nuevo.crudo[t]).toBe(a.crudo[t])
  })

  it('en un dispositivo vacío reproduce exactamente los datos', () => {
    const { a } = conBasicos()
    const { nuevo } = fusionar(new Aparato(), a.crudo)
    expect(nuevo.crudo).toEqual(a.crudo)
    expect(nuevo.e).toEqual(a.e)
  })

  it('si borro en A y después edito en B, se conserva la edición', () => {
    const { a, b, basicos } = dosAparatos()
    const { id } = basicos.definicion
    a.avanzar()
    a.hacer(mandarAPapelera('definiciones', id))
    b.avanzar(2000)
    b.guardar('definiciones', id, { ...basicos.definicion, terminos: b.terminosDe(id), cita: 'Cita ficticia editada.' })
    // En los dos sentidos.
    for (const { nuevo } of [fusionar(a, b.crudo), fusionar(b, a.crudo)]) {
      expect(viva(nuevo.e, id)).toBe(true)
      expect(nuevo.e.definiciones.get(id)?.cita).toBe('Cita ficticia editada.')
    }
  })

  it('si edito en A y después borro en B, queda borrado; y la edición no se pierde: está ahí si se restaura', () => {
    const { a, b, basicos } = dosAparatos()
    const { id } = basicos.definicion
    a.avanzar()
    a.guardar('definiciones', id, { ...basicos.definicion, terminos: a.terminosDe(id), cita: 'Cita ficticia editada.' })
    b.avanzar(2000)
    b.hacer(mandarAPapelera('definiciones', id))
    for (const { nuevo } of [fusionar(a, b.crudo), fusionar(b, a.crudo)]) {
      expect(nuevo.e.definiciones.get(id)?.borradoEn).not.toBeNull()
      nuevo.avanzar(5000)
      nuevo.hacer(restaurar('definiciones', id))
      expect(nuevo.e.definiciones.get(id)).toMatchObject({ borradoEn: null, cita: 'Cita ficticia editada.' })
    }
  })

  it('en empate gana el borrado', () => {
    const { a, b, basicos } = dosAparatos()
    const { id } = basicos.definicion
    for (const x of [a, b]) x.avanzar()
    a.guardar('definiciones', id, { ...basicos.definicion, terminos: a.terminosDe(id), cita: 'Edición ficticia.' })
    b.hacer(mandarAPapelera('definiciones', id))
    const t = a.crudo.definiciones.get(id)!.existeEn
    expect(b.crudo.definiciones.get(id)).toMatchObject({ existeEn: t, borradoEn: t })
    for (const { nuevo } of [fusionar(a, b.crudo), fusionar(b, a.crudo)]) expect(nuevo.e.definiciones.get(id)?.borradoEn).toBe(t)
  })

  it('vaciar la papelera y fusionar una copia antigua no resucita nada', () => {
    const { a, b: conLaCopiaAntigua, basicos } = dosAparatos()
    a.avanzar()
    a.hacer(mandarAPapelera('terminos', basicos.termino.id))
    a.hacer(vaciarPapelera())
    const { nuevo, informe } = fusionar(a, conLaCopiaAntigua.crudo)
    expect(nuevo.e.terminos.has(basicos.termino.id)).toBe(false)
    expect(nuevo.e.definiciones.has(basicos.definicion.id)).toBe(false)
    expect(informe).toMatchObject({ anadidos: 0, restaurados: 0, cambios: false })
    // La marca viaja en las copias: un tercer dispositivo con la copia antigua también lo pierde de vista.
    const tercero = fusionar(conLaCopiaAntigua, a.crudo).nuevo
    expect(tercero.e.terminos.has(basicos.termino.id)).toBe(false)
    expect(tercero.e.definiciones.has(basicos.definicion.id)).toBe(false)
    expect(tercero.crudo.marcas.has(basicos.termino.id)).toBe(true)
  })

  it('si algo vivo apunta a algo borrado, lo borrado se sigue viendo y se avisa', () => {
    const { a, b, basicos } = dosAparatos()
    a.avanzar()
    // En A se borra la definición y luego la obra (ya sin uso).
    a.hacer(mandarAPapelera('definiciones', basicos.definicion.id))
    a.hacer(mandarAPapelera('ediciones', basicos.edicion.id))
    a.hacer(mandarAPapelera('obras', basicos.obra.id))
    b.avanzar(10_000)
    // En B, sin saberlo, se añade otra definición de esa obra.
    b.guardar('definiciones', null, { ...definicionVacia(basicos.termino.id), obraId: basicos.obra.id, cita: 'Nueva cita ficticia.', localizacion: 'cap. 9' })
    const { nuevo, informe } = fusionar(a, b.crudo)
    expect(nuevo.e.obras.get(basicos.obra.id)?.borradoEn).toBeNull()
    expect(informe.avisos).toEqual([
      'El documento «Tratado Inventado de Pruebas» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    ])
  })

  it('lo que se vació de la papelera y algo vivo necesita se sigue viendo, con lo suyo de verdad', () => {
    const { a, b, basicos } = dosAparatos()
    a.avanzar()
    a.hacer(mandarAPapelera('terminos', basicos.termino.id))
    a.hacer(vaciarPapelera())
    b.avanzar(10_000)
    b.guardar('definiciones', null, { ...definicionVacia(basicos.termino.id), cita: 'Cita ficticia posterior.' })
    const { nuevo, informe } = fusionar(a, b.crudo)
    expect(nuevo.e.terminos.get(basicos.termino.id)).toMatchObject({ nombre: 'término de prueba', borradoEn: null })
    // Sigue vaciado: si la definición se va, se va con ella.
    expect(nuevo.crudo.marcas.has(basicos.termino.id)).toBe(true)
    expect(informe.avisos).toEqual([
      'El término «término de prueba» se vació de la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    ])
  })

  it('si no hay ninguna ficha del término, se ve con el nombre que recuerda su definición', () => {
    const { a, b } = conBasicos()
    const sinSuFicha: Crudo = { ...a.crudo, terminos: new Map() }
    const { nuevo, informe } = fusionar(new Aparato(), sinSuFicha)
    expect(nuevo.e.terminos.get(b.termino.id)?.nombre).toBe('término de prueba')
    expect(informe.avisos).toEqual([
      'El término «término de prueba» no consta entre tus datos, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    ])
  })

  it('un mismo término creado en dos dispositivos aparece como posible duplicado', () => {
    const [a, b] = [new Aparato(), new Aparato()]
    crearBasicos(a, 'Oración')
    b.guardar('terminos', null, { nombre: 'ORACION', variantes: [] })
    const { nuevo, informe } = fusionar(a, b.crudo)
    expect(informe).toMatchObject({ anadidos: 1, duplicados: 1 })
    const grupos = posiblesDuplicados(nuevo.calculo)
    expect(grupos).toHaveLength(1)
    expect(grupos[0]).toMatchObject({ tabla: 'terminos' })
    expect(grupos[0]?.ids).toHaveLength(2)
  })

  it('dos preferidas que llegan de dispositivos distintos: queda la más reciente, y se dice cuál es la otra', () => {
    const { a, b, basicos } = dosAparatos()
    const { termino, definicion } = basicos
    const preferida = { ...definicion, terminos: [{ id: termino.id, preferida: true }] }
    a.avanzar()
    a.guardar('definiciones', definicion.id, preferida)
    b.avanzar(2000)
    const otra = b.guardar('definiciones', null, { ...preferida, cita: 'Otra cita ficticia.' })
    const { nuevo, informe } = fusionar(a, b.crudo)
    expect(nuevo.terminosDe(otra.id)).toEqual([{ id: termino.id, preferida: true }])
    expect(nuevo.terminosDe(definicion.id)).toEqual([{ id: termino.id, preferida: false }])
    expect(informe.avisos).toEqual([
      'En «término de prueba» hay más de una definición marcada como preferida: se enseña «Otra cita ficticia.». También: «Cita inventada para las pruebas.».',
    ])
  })
})

// Lo que se ve porque algo lo usa, lo que se ve sin tener ficha y lo que no se puede ver se cuenta por cómo se ve al final.
describe('fusionar: el informe cuenta lo que se ve', () => {
  /** Una copia de la versión 1, tocada a mano: lo que la 1.0.0 arreglaba al importarla. */
  function copiaDeLaV1(tocar: (e: Estado100, ids: { termino: Id; obra: Id }) => void): { crudo: Crudo; ids: { termino: Id; obra: Id } } {
    let hora = Date.UTC(2025, 0, 1)
    const reloj = crearReloj100(() => (hora += 1000))
    const e = estadoVacio100()
    const termino = guardarTerminoEn(e, null, { nombre: 'término de prueba', variantes: [] }, reloj)
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
    const { terminos: _, ...campos } = definicionVacia(termino.id)
    guardarDefinicionEn(e, null, { ...campos, terminoId: termino.id, preferida: false, obraId: obra.id, cita: 'Cita inventada para las pruebas.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }, reloj)
    const ids = { termino: termino.id, obra: obra.id }
    tocar(e, ids)
    return { crudo: convertirV1(datosDesdeEstado(e)), ids }
  }

  it('una obra que llega en la papelera de la copia, pero la usa una definición viva: se ve, y cuenta como lo demás que llega', () => {
    // Como la copia «obra-en-papelera.json» de las pruebas e2e: término, autor, obra (en la papelera) y una definición viva que la usa.
    const { crudo, ids } = copiaDeLaV1((e, { obra }) => {
      const o = e.obras.get(obra)!
      e.obras.set(obra, { ...o, borradoEn: o.actualizadoEn + 1, actualizadoEn: o.actualizadoEn + 1 })
    })
    const { nuevo, informe } = fusionar(new Aparato(), crudo)
    expect(nuevo.e.obras.get(ids.obra)?.borradoEn).toBeNull()
    expect(informe).toMatchObject({ anadidos: 4, actualizados: 0, restaurados: 0, borrados: 0, otros: 0, conservados: 0 })
    expect(informe.avisos).toEqual([
      'El documento «Tratado Inventado de Pruebas» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    ])
    expect(lineasImportacion(informe)[0]).toBe('Fusión terminada: 4 nuevos.')
  })

  it('una obra de la papelera de este dispositivo que usa una definición nueva de la copia: restaurada, no «se quedó como estaba»', () => {
    const { a, b, basicos } = dosAparatos()
    a.avanzar()
    // Aquí, la definición, la edición y la obra van a la papelera.
    a.hacer(mandarAPapelera('definiciones', basicos.definicion.id))
    a.hacer(mandarAPapelera('ediciones', basicos.edicion.id))
    a.hacer(mandarAPapelera('obras', basicos.obra.id))
    // En la copia (de otro dispositivo) hay además una definición nueva de esa obra.
    b.avanzar(5000)
    b.guardar('definiciones', null, { ...basicos.definicion, terminos: [{ id: basicos.termino.id, preferida: false }], cita: 'Otra cita inventada.' })
    const { nuevo, informe } = fusionar(a, b.crudo)
    expect(nuevo.e.obras.get(basicos.obra.id)?.borradoEn).toBeNull()
    expect(informe.avisos).toHaveLength(1)
    // El término, el autor, la edición y la definición de la papelera se quedan como estaban; la obra, no.
    expect(informe).toMatchObject({ anadidos: 1, actualizados: 0, restaurados: 1, borrados: 0, conservados: 4 })
  })

  it('un término vaciado aquí que se vuelve a ver (lo usa una definición nueva de la copia): restaurado', () => {
    const { a, b, basicos } = dosAparatos()
    a.avanzar()
    a.hacer(mandarAPapelera('definiciones', basicos.definicion.id))
    a.hacer(vaciarPapelera())
    a.hacer(mandarAPapelera('terminos', basicos.termino.id))
    a.hacer(vaciarPapelera())
    b.avanzar(9000)
    b.guardar('definiciones', null, { ...basicos.definicion, terminos: [{ id: basicos.termino.id, preferida: false }] })
    const { nuevo, informe } = fusionar(a, b.crudo)
    expect(nuevo.e.terminos.get(basicos.termino.id)?.borradoEn).toBeNull()
    expect(informe.avisos).toEqual([
      'El término «término de prueba» se vació de la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    ])
    expect(informe).toMatchObject({ anadidos: 1, actualizados: 0, restaurados: 1, borrados: 0, conservados: 4 })
  })

  it('un término del que no queda ni el nombre, que se ve para no perder la definición: cuenta como nuevo', () => {
    const { crudo, ids } = copiaDeLaV1((e, { termino }) => void e.terminos.delete(termino))
    const { nuevo, informe } = fusionar(new Aparato(), crudo)
    expect(nuevo.e.terminos.get(ids.termino)?.nombre).toBe(NOMBRE_RECUPERADO)
    // El autor, la obra y la definición de la copia, y el término que no estaba.
    expect(informe).toMatchObject({ anadidos: 4, restaurados: 0 })
    expect(informe.avisos).toEqual([
      `La definición «Cita inventada para las pruebas.» se ha quedado sin su palabra: se enseña en «${NOMBRE_RECUPERADO}». Ponle la que le corresponda.`,
    ])
  })

  it('una edición de la copia cuya obra no existe en ninguna parte: está en la papelera, y no cuenta como nueva', () => {
    const { b } = conBasicos()
    // Una copia tocada a mano: solo la edición, de una obra que no viene.
    const llega: Crudo = { ...crudoVacio(), ediciones: new Map([[b.edicion.id, { ...b.edicion, obraId: 'obra-que-no-existe-ficticia' }]]) }
    const { nuevo, informe } = fusionar(new Aparato(), llega)
    expect(nuevo.e.ediciones.get(b.edicion.id)?.borradoEn).not.toBeNull()
    expect(informe.avisos).toEqual(['La edición «Edición de prueba» es de un documento que ya no existe: está en la papelera.'])
    expect(informe).toMatchObject({ anadidos: 0, actualizados: 0, restaurados: 0, borrados: 0, otros: 1, conservados: 0 })
  })

  it('una edición viva aquí que la copia pasa a una obra que no existe: se va a la papelera, y cuenta como borrada', () => {
    const { a, b } = conBasicos()
    const t = b.edicion.actualizadoEn + 5000
    const llega: Crudo = { ...a.crudo, ediciones: new Map([[b.edicion.id, { ...b.edicion, obraId: 'obra-que-no-existe-ficticia', actualizadoEn: t }]]) }
    const { nuevo, informe } = fusionar(a, llega)
    expect(nuevo.e.ediciones.get(b.edicion.id)?.borradoEn).not.toBeNull()
    expect(informe.avisos).toEqual(['La edición «Edición de prueba» es de un documento que ya no existe: está en la papelera.'])
    expect(informe).toMatchObject({ anadidos: 0, actualizados: 0, restaurados: 0, borrados: 1, otros: 0, conservados: 4 })
  })
})
