/**
 * «Unir» posibles duplicados: queda uno, recibe lo de los otros y los otros van a la papelera.
 * Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { estadoVacio, fuentesDe, vivos, type Estado } from '../../src/datos/estado'
import { ErrorOperacion, guardarAutorEn, guardarDefinicionEn, guardarEdicionEn, guardarObraEn, guardarTerminoEn, mandarAPapelera, restaurar } from '../../src/datos/operaciones'
import { Repositorio } from '../../src/datos/repositorio'
import { propuestaConservar, unir } from '../../src/datos/unir'
import { citaCompleta } from '../../src/dominio/cita'
import { estaDocumentada, urlEfectiva } from '../../src/dominio/validacion'
import { definicionVacia, obraFicticia, relojDePrueba } from './ayudas'

function base() {
  const { reloj } = relojDePrueba()
  const e = estadoVacio()
  const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '' }, reloj)
  const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
  const def = (terminoId: string, cambios: Partial<ReturnType<typeof definicionVacia>> = {}) =>
    guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(terminoId), obraId: obra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01', ...cambios },
      reloj,
    )
  return { e, reloj, autor, obra, def }
}

describe('unir términos', () => {
  it('las definiciones pasan al que se queda, sus variantes se añaden y el otro va a la papelera', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: ['variante a'] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'Término Fictício', variantes: ['variante b', 'VARIANTE A'] }, reloj)
    const d1 = def(a.id)
    const d2 = def(b.id, { cita: 'Otra cita inventada.' })
    expect(posiblesDuplicados(e)).toEqual([{ tabla: 'terminos', nombre: 'término ficticio', ids: [a.id, b.id] }])

    const { nuevo, informe } = unir(e, 'terminos', a.id, [b.id], reloj)
    expect(informe).toEqual({ definiciones: 1, obras: 0, ediciones: 0, aPapelera: 1, completados: [], tipos: [], desdocumentadas: 0, avisos: [] })
    expect(nuevo.definiciones.get(d2.id)!.terminoId).toBe(a.id)
    expect(nuevo.definiciones.get(d2.id)!.actualizadoEn).toBeGreaterThan(d2.actualizadoEn)
    expect(nuevo.definiciones.get(d1.id)).toBe(e.definiciones.get(d1.id))
    // «Término Fictício» se escribe igual sin mayúsculas ni tildes: no se añade como variante.
    expect(nuevo.terminos.get(a.id)!.variantes).toEqual(['variante a', 'variante b'])
    expect(nuevo.terminos.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(nuevo)).toEqual([])
    // No modifica el estado de partida.
    expect(e.definiciones.get(d2.id)!.terminoId).toBe(b.id)
    expect(e.terminos.get(b.id)!.borradoEn).toBeNull()
  })

  it('si el que se queda ya tiene «preferida» para esa acepción, la que llega deja de serlo', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const pa = def(a.id, { preferida: true })
    const pb = def(b.id, { preferida: true, cita: 'Otra cita inventada.' })
    const pbOtra = def(b.id, { preferida: true, acepcion: 'acepción ficticia', cita: 'Tercera cita inventada.' })
    const { nuevo } = unir(e, 'terminos', a.id, [b.id], reloj)
    expect(nuevo.definiciones.get(pa.id)!.preferida).toBe(true)
    expect(nuevo.definiciones.get(pb.id)!.preferida).toBe(false)
    // Otra acepción: sigue siendo la preferida de esa acepción.
    expect(nuevo.definiciones.get(pbOtra.id)!.preferida).toBe(true)
  })

  it('las definiciones de la papelera también pasan al que se queda: al restaurarlas no vuelve el duplicado', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    def(b.id)
    const enPapelera = def(b.id, { cita: 'Cita inventada en la papelera.', preferida: true })
    def(a.id, { cita: 'Cita inventada preferida.', preferida: true })
    const conPapelera = mandarAPapelera(e, 'definiciones', enPapelera.id, reloj).nuevo
    const borradaEn = conPapelera.definiciones.get(enPapelera.id)!.borradoEn
    const { nuevo, informe } = unir(conPapelera, 'terminos', a.id, [b.id], reloj)
    // Solo cuentan las vivas; la de la papelera sigue en la papelera, pero ya cuelga del que se queda.
    expect(informe.definiciones).toBe(1)
    expect(nuevo.definiciones.get(enPapelera.id)).toMatchObject({ terminoId: a.id, borradoEn: borradaEn })
    expect(nuevo.definiciones.get(enPapelera.id)!.actualizadoEn).toBeGreaterThan(conPapelera.definiciones.get(enPapelera.id)!.actualizadoEn)
    const { nuevo: restaurado, avisos } = restaurar(nuevo, 'definiciones', enPapelera.id, reloj)
    expect(restaurado.definiciones.get(enPapelera.id)).toMatchObject({ borradoEn: null, terminoId: a.id, preferida: false })
    expect(avisos).toEqual([])
    expect(restaurado.terminos.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(restaurado)).toEqual([])
  })
})

describe('unir autores', () => {
  it('las obras (como autor o «promulgado por») pasan al que se queda y sus tipos se añaden', () => {
    const { e, reloj } = base()
    const a = guardarAutorEn(e, null, { nombre: 'Autora Ficticia', clase: 'persona', tipos: ['Santo/a'], notaFechas: 'nota a' }, reloj)
    const b = guardarAutorEn(e, null, { nombre: 'autora ficticia', clase: 'persona', tipos: ['Papa', 'santo/a'], notaFechas: 'nota b' }, reloj)
    const o1 = guardarObraEn(e, null, obraFicticia(b.id, { titulo: 'Obra Inventada Uno' }), reloj)
    const o2 = guardarObraEn(e, null, obraFicticia(null, { titulo: 'Obra Inventada Dos', promulgadoPorId: b.id }), reloj)
    const { nuevo, informe } = unir(e, 'autores', a.id, [b.id], reloj)
    // Recibe el tipo «Papa» («santo/a» ya lo tenía, escrito de otra forma): se dice en el diálogo y al terminar.
    expect(informe).toEqual({ definiciones: 0, obras: 2, ediciones: 0, aPapelera: 1, completados: [], tipos: ['Papa'], desdocumentadas: 0, avisos: [] })
    expect(nuevo.obras.get(o1.id)!.autorId).toBe(a.id)
    expect(nuevo.obras.get(o2.id)!.promulgadoPorId).toBe(a.id)
    expect(nuevo.autores.get(a.id)).toMatchObject({ tipos: ['Santo/a', 'Papa'], notaFechas: 'nota a' })
    expect(nuevo.autores.get(b.id)!.borradoEn).not.toBeNull()
  })

  it('si el que se queda no tiene fechas, recibe las del otro; las obras de la papelera también pasan', () => {
    const { e, reloj } = base()
    const a = guardarAutorEn(e, null, { nombre: 'Autora Ficticia', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const b = guardarAutorEn(e, null, { nombre: 'autora ficticia', clase: 'persona', tipos: [], notaFechas: 'fechas ficticias' }, reloj)
    const enPapelera = guardarObraEn(e, null, obraFicticia(b.id, { titulo: 'Obra Inventada en la Papelera' }), reloj)
    const conPapelera = mandarAPapelera(e, 'obras', enPapelera.id, reloj).nuevo
    const { nuevo, informe } = unir(conPapelera, 'autores', a.id, [b.id], reloj)
    expect(informe).toMatchObject({ obras: 0, completados: ['fechas'], tipos: [], desdocumentadas: 0 })
    expect(nuevo.autores.get(a.id)!.notaFechas).toBe('fechas ficticias')
    expect(nuevo.obras.get(enPapelera.id)).toMatchObject({ autorId: a.id })
    expect(nuevo.obras.get(enPapelera.id)!.borradoEn).not.toBeNull()
    const { nuevo: restaurado } = restaurar(nuevo, 'obras', enPapelera.id, reloj)
    expect(restaurado.autores.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(restaurado)).toEqual([])
  })
})

describe('unir obras', () => {
  it('las definiciones y ediciones pasan a la que se queda; la otra va a la papelera', () => {
    const { e, reloj, autor, obra } = base()
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const otra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
    const ed = guardarEdicionEn(
      e,
      null,
      { obraId: otra.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' },
      reloj,
    )
    const d = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: otra.id, edicionId: ed.id, cita: 'Cita inventada.', localizacion: 'p. 3', fechaConsulta: '2026-01-01' },
      reloj,
    )
    expect(posiblesDuplicados(e).map((g) => g.tabla)).toEqual(['obras'])
    const { nuevo, informe } = unir(e, 'obras', obra.id, [otra.id], reloj)
    expect(informe).toEqual({ definiciones: 1, obras: 0, ediciones: 1, aPapelera: 1, completados: [], tipos: [], desdocumentadas: 0, avisos: [] })
    expect(nuevo.definiciones.get(d.id)).toMatchObject({ obraId: obra.id, edicionId: ed.id })
    expect(nuevo.ediciones.get(ed.id)!.obraId).toBe(obra.id)
    expect(nuevo.ediciones.get(ed.id)!.borradoEn).toBeNull()
    expect(nuevo.obras.get(otra.id)!.borradoEn).not.toBeNull()
  })

  it('la obra que queda recibe los datos que le faltan: ninguna definición documentada deja de estarlo', () => {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const promulgador = guardarAutorEn(e, null, { nombre: 'Promulgador Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    // La obra completa (tipo, fecha con su nota, idioma, URL y «promulgado por»)…
    const completa = guardarObraEn(
      e,
      null,
      obraFicticia(autor.id, { titulo: 'Tratado Inventado', promulgadoPorId: promulgador.id, notaFecha: 'Nota ficticia', idiomaOriginal: 'latín' }),
      reloj,
    )
    // …y su duplicado, creado deprisa desde el formulario (solo el título y el autor).
    const rapida = guardarObraEn(e, null, obraFicticia(autor.id, { titulo: 'tratado inventado', tipoDocumento: '', fecha: null, url: '' }), reloj)
    const documentada = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: completa.id, cita: 'Cita inventada uno.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' },
      reloj,
    )
    for (const cita of ['Borrador inventado uno.', 'Borrador inventado dos.'])
      guardarDefinicionEn(e, null, { ...definicionVacia(t.id), obraId: rapida.id, cita, localizacion: 'cap. 2' }, reloj)
    expect(estaDocumentada(e.definiciones.get(documentada.id)!, fuentesDe(e))).toBe(true)

    // No se puede conservar la completa: tiene URL, y los borradores de la rápida (que no muestran ninguna)
    // pasarían a mostrarla como consultada. Se propone la rápida y, si se elige la completa, se explica por qué no.
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(rapida.id)
    expect(() => unir(e, 'obras', completa.id, [rapida.id], reloj)).toThrow(
      /^No se puede conservar la que tiene URL: 2 definiciones de la otra obra no tienen URL y, al pasar a esta, parecería que se consultaron en su URL\. Elige conservar la que no tiene URL/,
    )

    // La rápida recibe todo lo que le faltaba, salvo la URL (se explica); la definición que la usaba la conserva.
    const { nuevo, informe } = unir(e, 'obras', rapida.id, [completa.id], reloj)
    expect(informe).toEqual({
      definiciones: 1,
      obras: 0,
      ediciones: 0,
      aPapelera: 1,
      completados: ['tipo de documento', 'fecha', 'idioma original', 'promulgado por'],
      tipos: [],
      desdocumentadas: 0,
      avisos: [expect.stringContaining('No recibe la URL de la otra obra: 2 definiciones no tienen URL')],
    })
    const queda = nuevo.obras.get(rapida.id)!
    const deCompleta = e.obras.get(completa.id)!
    expect(queda).toMatchObject({
      titulo: 'tratado inventado',
      tipoDocumento: deCompleta.tipoDocumento,
      fecha: deCompleta.fecha,
      notaFecha: 'Nota ficticia',
      idiomaOriginal: 'latín',
      url: '',
      promulgadoPorId: promulgador.id,
    })
    expect(queda.actualizadoEn).toBeGreaterThan(rapida.actualizadoEn)
    expect(estaDocumentada(nuevo.definiciones.get(documentada.id)!, fuentesDe(nuevo))).toBe(true)
    // Cada definición sigue mostrando la misma URL que antes (la documentada, la de la completa; los borradores, ninguna).
    for (const d of e.definiciones.values()) expect(urlEfectiva(nuevo.definiciones.get(d.id)!, fuentesDe(nuevo))).toBe(urlEfectiva(d, fuentesDe(e)))
    expect(urlEfectiva(nuevo.definiciones.get(documentada.id)!, fuentesDe(nuevo))).toBe(deCompleta.url)
  })

  it('una definición que usaba la URL y la fecha de su obra las conserva si la obra que queda tiene otras', () => {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const queda = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://uno.example/tratado', fecha: { precision: 'anio', anio: 1900 } }), reloj)
    const otra = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://dos.example/tratado', fecha: { precision: 'anio', anio: 1901 } }), reloj)
    const d = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: otra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' },
      reloj,
    )
    const conUrlPropia = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: otra.id, cita: 'Otra cita inventada.', localizacion: 'cap. 2', fechaConsulta: '2026-01-01', url: 'https://tres.example/cita' },
      reloj,
    )
    const { nuevo, informe } = unir(e, 'obras', queda.id, [otra.id], reloj)
    expect(informe).toMatchObject({ definiciones: 2, completados: [], desdocumentadas: 0 })
    expect(nuevo.obras.get(queda.id)).toMatchObject({ url: 'https://uno.example/tratado', fecha: { precision: 'anio', anio: 1900 } })
    expect(nuevo.definiciones.get(d.id)).toMatchObject({ obraId: queda.id, url: 'https://dos.example/tratado', fecha: { precision: 'anio', anio: 1901 } })
    // La que ya tenía URL propia la conserva tal cual.
    expect(nuevo.definiciones.get(conUrlPropia.id)).toMatchObject({ url: 'https://tres.example/cita', fecha: { precision: 'anio', anio: 1901 } })
  })

  it('las definiciones y ediciones de la papelera también pasan: al restaurar, la definición conserva su edición', () => {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const queda = guardarObraEn(e, null, obraFicticia(autor.id, { url: '' }), reloj)
    const otra = guardarObraEn(e, null, obraFicticia(autor.id, { url: '' }), reloj)
    const edicion = guardarEdicionEn(
      e,
      null,
      { obraId: otra.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' },
      reloj,
    )
    const edicionBorrada = guardarEdicionEn(
      e,
      null,
      { obraId: otra.id, titulo: 'Edición Ficticia Borrada', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2001', detalles: '', url: '' },
      reloj,
    )
    // Documentada gracias a la edición (editorial, año y página), sin URL.
    const def = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: otra.id, edicionId: edicion.id, cita: 'Cita inventada.', localizacion: 'cap. 1', pagina: '12' },
      reloj,
    )
    expect(estaDocumentada(e.definiciones.get(def.id)!, fuentesDe(e))).toBe(true)
    let conPapelera = mandarAPapelera(e, 'definiciones', def.id, reloj).nuevo
    conPapelera = mandarAPapelera(conPapelera, 'ediciones', edicionBorrada.id, reloj).nuevo

    const { nuevo, informe } = unir(conPapelera, 'obras', queda.id, [otra.id], reloj)
    expect(informe).toMatchObject({ definiciones: 0, ediciones: 1, desdocumentadas: 0 })
    expect(nuevo.ediciones.get(edicion.id)!.obraId).toBe(queda.id)
    expect(nuevo.ediciones.get(edicionBorrada.id)).toMatchObject({ obraId: queda.id })
    expect(nuevo.ediciones.get(edicionBorrada.id)!.borradoEn).not.toBeNull()
    expect(nuevo.definiciones.get(def.id)!.obraId).toBe(queda.id)

    const { nuevo: restaurado, avisos } = restaurar(nuevo, 'definiciones', def.id, reloj)
    const d = restaurado.definiciones.get(def.id)!
    expect(d).toMatchObject({ borradoEn: null, obraId: queda.id, edicionId: edicion.id })
    expect(avisos).toEqual([])
    expect(restaurado.obras.get(otra.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(restaurado)).toEqual([])
    expect(estaDocumentada(d, fuentesDe(restaurado))).toBe(true)
  })
})

describe('unir obras: ninguna definición cambia la URL que muestra como fuente', () => {
  /** Dos obras duplicadas; en `sinUrl`, una definición citada de una edición impresa (sin URL). */
  function obrasConEdicionImpresa(urlQueda: string, urlOtra: string, edicionEn: 'queda' | 'otra') {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const queda = guardarObraEn(e, null, obraFicticia(autor.id, { url: urlQueda }), reloj)
    const otra = guardarObraEn(e, null, obraFicticia(autor.id, { url: urlOtra }), reloj)
    const obraId = edicionEn === 'queda' ? queda.id : otra.id
    const ed = guardarEdicionEn(
      e,
      null,
      { obraId, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' },
      reloj,
    )
    // Como la deja el formulario: con la fecha de consulta que pone por defecto, aunque no haya URL.
    const impresa = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId, edicionId: ed.id, cita: 'Cita inventada.', localizacion: 'cap. 1', pagina: '12', fechaConsulta: '2026-01-01' },
      reloj,
    )
    return { e, reloj, queda, otra, impresa }
  }
  const mismasFuentes = (antes: ReturnType<typeof estadoVacio>, despues: ReturnType<typeof estadoVacio>) => {
    for (const d of antes.definiciones.values()) {
      const ahora = despues.definiciones.get(d.id)!
      expect(urlEfectiva(ahora, fuentesDe(despues))).toBe(urlEfectiva(d, fuentesDe(antes)))
      expect(citaCompleta(ahora, fuentesDe(despues))).toBe(citaCompleta(d, fuentesDe(antes)))
    }
  }

  it('la obra que queda (sin URL) no recibe la de la otra si una definición suya se cita de una edición impresa', () => {
    const { e, reloj, queda, otra, impresa } = obrasConEdicionImpresa('', 'https://otra.invalid/tratado', 'queda')
    expect(estaDocumentada(impresa, fuentesDe(e))).toBe(true)
    expect(citaCompleta(impresa, fuentesDe(e))).not.toContain('consultado')
    const { nuevo, informe } = unir(e, 'obras', queda.id, [otra.id], reloj)
    expect(informe.completados).not.toContain('URL')
    expect(informe.avisos).toEqual([expect.stringContaining('No recibe la URL de la otra obra: 1 definición no tiene URL')])
    expect(informe.desdocumentadas).toBe(0)
    expect(nuevo.obras.get(queda.id)!.url).toBe('')
    expect(estaDocumentada(nuevo.definiciones.get(impresa.id)!, fuentesDe(nuevo))).toBe(true)
    // Nada pasa a decir que se consultó https://otra.invalid/tratado.
    mismasFuentes(e, nuevo)
  })

  it('no se puede conservar una obra con URL si recibiría definiciones sin URL; conservando la otra, todo sigue igual', () => {
    const { e, reloj, queda, otra, impresa } = obrasConEdicionImpresa('https://queda.invalid/tratado', '', 'otra')
    // Una definición de la que tiene URL, que la muestra (heredada de su obra).
    const t = [...e.terminos.values()][0]!
    const enLinea = guardarDefinicionEn(e, null, { ...definicionVacia(t.id), obraId: queda.id, cita: 'Otra cita inventada.', localizacion: 'cap. 2', fechaConsulta: '2026-01-02' }, reloj)
    expect(() => unir(e, 'obras', queda.id, [otra.id], reloj)).toThrow(ErrorOperacion)
    expect(() => unir(e, 'obras', queda.id, [otra.id], reloj)).toThrow(/Elige conservar la que no tiene URL/)
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(otra.id)

    const { nuevo, informe } = unir(e, 'obras', otra.id, [queda.id], reloj)
    expect(informe.desdocumentadas).toBe(0)
    mismasFuentes(e, nuevo)
    // La que usaba la URL de su obra la conserva como suya; la impresa sigue sin URL.
    expect(nuevo.definiciones.get(enLinea.id)!.url).toBe('https://queda.invalid/tratado')
    expect(urlEfectiva(nuevo.definiciones.get(impresa.id)!, fuentesDe(nuevo))).toBe('')
  })

  it('una definición en la papelera tampoco cambia de URL (por si se restaura)', () => {
    const { e, reloj, queda, otra, impresa } = obrasConEdicionImpresa('', 'https://otra.invalid/tratado', 'queda')
    e.definiciones.set(impresa.id, { ...impresa, borradoEn: impresa.actualizadoEn + 1, actualizadoEn: impresa.actualizadoEn + 1 })
    const { nuevo, informe } = unir(e, 'obras', queda.id, [otra.id], reloj)
    expect(informe.completados).not.toContain('URL')
    mismasFuentes(e, nuevo)
  })

  /**
   * La obra B (con URL) tiene una edición con otra URL, que usaba una definición. Las dos están en la papelera: primero
   * la definición y, como ya nadie la usaba, la edición. A, su duplicado (con URL), tiene una definición.
   */
  function definicionYEdicionEnLaPapelera() {
    const { reloj } = relojDePrueba()
    let e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const a = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://a.invalid/obra' }), reloj)
    const b = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://b.invalid/obra' }), reloj)
    const edicion = guardarEdicionEn(
      e,
      null,
      { obraId: b.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: 'https://e.invalid/edicion' },
      reloj,
    )
    guardarDefinicionEn(e, null, { ...definicionVacia(t.id), obraId: a.id, cita: 'Cita inventada A.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }, reloj)
    const deB = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: b.id, edicionId: edicion.id, cita: 'Cita inventada B.', localizacion: 'cap. 2', fechaConsulta: '2026-01-01' },
      reloj,
    )
    e = mandarAPapelera(e, 'definiciones', deB.id, reloj).nuevo
    e = mandarAPapelera(e, 'ediciones', edicion.id, reloj).nuevo
    return { e, reloj, a, b, deB }
  }

  it('una definición y su edición en la papelera: se une con la obra propuesta y, al restaurarla, muestra la URL de su edición, como antes', () => {
    const { e, reloj, a, b, deB } = definicionYEdicionEnLaPapelera()
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(a.id)
    const { nuevo } = unir(e, 'obras', a.id, [b.id], reloj)
    // No recibe como suya la URL de B: al restaurarla vuelve con su edición, que es la URL de su fuente.
    expect(nuevo.definiciones.get(deB.id)).toMatchObject({ obraId: a.id, url: '' })
    const urlAlRestaurar = (x: Estado) => {
      const r = restaurar(x, 'definiciones', deB.id, reloj).nuevo
      return urlEfectiva(r.definiciones.get(deB.id)!, fuentesDe(r))
    }
    expect(urlAlRestaurar(e)).toBe('https://e.invalid/edicion')
    expect(urlAlRestaurar(nuevo)).toBe('https://e.invalid/edicion')
  })

  it('si aun así una definición fuera a mostrar otra URL, no se une; el mensaje no repite «No se unió nada» (Ajustes ya lo antepone)', () => {
    // Un estado que la app no deja crear (una definición viva cuya edición está en la papelera): lo para la comprobación final.
    const { e, reloj, a, b, deB } = definicionYEdicionEnLaPapelera()
    e.definiciones.set(deB.id, { ...e.definiciones.get(deB.id)!, borradoEn: null })
    expect(() => unir(e, 'obras', a.id, [b.id], reloj)).toThrow(
      /^Alguna definición habría pasado a mostrar otra URL como fuente\. Prueba a conservar otra de las obras\.$/,
    )
  })

  it('sin definiciones sin URL, la obra que queda sí recibe la URL de la otra', () => {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const queda = guardarObraEn(e, null, obraFicticia(autor.id, { url: '' }), reloj)
    const otra = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://otra.invalid/tratado' }), reloj)
    guardarDefinicionEn(e, null, { ...definicionVacia(t.id), obraId: otra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }, reloj)
    const { nuevo, informe } = unir(e, 'obras', queda.id, [otra.id], reloj)
    expect(informe.completados).toContain('URL')
    expect(informe.avisos).toEqual([])
    expect(nuevo.obras.get(queda.id)!.url).toBe('https://otra.invalid/tratado')
    mismasFuentes(e, nuevo)
  })
})

describe('unir obras: si la fuente de las definiciones que llegan va a mostrar otros datos, se dice antes de unir', () => {
  type CambiosObra = Parameters<typeof obraFicticia>[1]
  /** Dos obras duplicadas: se queda A; de B llegan `definiciones` (las `enPapelera` primeras, en la papelera). */
  function dosObras(queda: CambiosObra, otra: CambiosObra, definiciones = 1, enPapelera = 0, propia: ReturnType<typeof definicionVacia>['fecha'] = null) {
    const { reloj } = relojDePrueba()
    let e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const a = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://uno.invalid/x', ...queda }), reloj)
    const b = guardarObraEn(e, null, obraFicticia(autor.id, { url: 'https://uno.invalid/x', ...otra }), reloj)
    for (let i = 0; i < definiciones; i++) {
      const d = guardarDefinicionEn(
        e,
        null,
        { ...definicionVacia(t.id), obraId: b.id, cita: `Cita inventada ${i}.`, localizacion: 'cap. 1', fechaConsulta: '2026-01-01', fecha: propia },
        reloj,
      )
      if (i < enPapelera) e = mandarAPapelera(e, 'definiciones', d.id, reloj).nuevo
    }
    // Lo que se ve en el ensayo (lo que Ajustes enseña en el diálogo antes de unir).
    return unir(e, 'obras', a.id, [b.id], reloj).informe.avisos
  }

  it('la fecha de la otra obra pasa a verse como propia de la cita y sin su nota', () => {
    expect(
      dosObras(
        { fecha: { precision: 'anio', anio: 1900 }, notaFecha: '' },
        { fecha: { precision: 'intervalo', anio: 1800, anioFin: 1810, aprox: true }, notaFecha: 'Datación ficticia según una fuente secundaria' },
      ),
    ).toEqual([
      '1 definición de la otra obra pasa a mostrar su fecha (c. 1800–1810) como propia de la cita, sin la nota «Datación ficticia según una fuente secundaria».',
    ])
    // Sin nota, también se dice (se verá «propia de esta cita»).
    expect(dosObras({ fecha: { precision: 'anio', anio: 1900 } }, { fecha: { precision: 'anio', anio: 1901 } }, 2)).toEqual([
      '2 definiciones de la otra obra pasan a mostrar su fecha (1901) como propia de la cita.',
    ])
  })

  it('misma fecha y notas distintas: pasa a verse la nota de la que se queda', () => {
    expect(
      dosObras(
        { fecha: { precision: 'anio', anio: 1900 }, notaFecha: 'Nota ficticia A' },
        { fecha: { precision: 'anio', anio: 1900 }, notaFecha: 'Nota ficticia B' },
      ),
    ).toEqual(['1 definición de la otra obra pasa a mostrar la nota de la fecha «Nota ficticia A» en vez de «Nota ficticia B».'])
  })

  it('tipo de documento e idioma distintos; cuántas de esas definiciones están en la papelera', () => {
    const avisos = dosObras({ tipoDocumento: 'Carta', idiomaOriginal: 'latín' }, { tipoDocumento: 'Decreto', idiomaOriginal: 'griego' }, 3, 1)
    expect(avisos).toEqual([
      '3 definiciones de la otra obra (1 está en la papelera) pasan a mostrar el tipo de documento «Carta» en vez de «Decreto».',
      '3 definiciones de la otra obra (1 está en la papelera) pasan a mostrar el idioma original «latín» en vez de «griego».',
    ])
  })

  it('«Promulgado por» distinto: se dice con los nombres; y si deja de verse, también', () => {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const uno = guardarAutorEn(e, null, { nombre: 'Promulgador Ficticio Uno', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const dos = guardarAutorEn(e, null, { nombre: 'Promulgadora Ficticia Dos', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const a = guardarObraEn(e, null, obraFicticia(autor.id, { promulgadoPorId: uno.id }), reloj)
    const b = guardarObraEn(e, null, obraFicticia(autor.id, { promulgadoPorId: dos.id }), reloj)
    guardarDefinicionEn(e, null, { ...definicionVacia(t.id), obraId: b.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }, reloj)
    expect(unir(e, 'obras', a.id, [b.id], reloj).informe.avisos).toEqual([
      '1 definición de la otra obra pasa a mostrar como «Promulgado por» a «Promulgador Ficticio Uno» en vez de «Promulgadora Ficticia Dos».',
    ])
    // Un estado que la app no deja crear (la obra que se queda apunta a un autor de la papelera, que no se ve): la
    // definición deja de mostrar quién la promulgó, y también se dice.
    e.autores.set(uno.id, { ...uno, borradoEn: uno.actualizadoEn + 1 })
    expect(unir(e, 'obras', a.id, [b.id], reloj).informe.avisos).toEqual([
      '1 definición de la otra obra deja de mostrar como «Promulgado por» a «Promulgadora Ficticia Dos».',
    ])
  })

  it('no se dice nada si se ve lo mismo, si la que se queda solo añade lo que faltaba o si la fecha ya era propia', () => {
    expect(dosObras({}, {})).toEqual([])
    expect(dosObras({ tipoDocumento: 'Carta', idiomaOriginal: 'latín', notaFecha: 'Nota ficticia A' }, { tipoDocumento: '', idiomaOriginal: '', notaFecha: '' })).toEqual([])
    expect(dosObras({ fecha: { precision: 'anio', anio: 1900 } }, { fecha: { precision: 'anio', anio: 1901 } }, 1, 0, { precision: 'anio', anio: 1850 })).toEqual([])
  })
})

describe('unir obras: el rechazo y los avisos dicen cuál y cuántas', () => {
  /** Obras duplicadas (mismo título y autor) con o sin URL; `definiciones` dice cuántas sin URL tiene cada una y cuántas de ellas en la papelera. */
  function obras(lista: { url: string; definiciones?: number; enPapelera?: number }[]) {
    const { reloj } = relojDePrueba()
    let e = estadoVacio()
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const ids: string[] = []
    for (const [i, o] of lista.entries()) {
      const obra = guardarObraEn(e, null, obraFicticia(autor.id, { url: o.url }), reloj)
      ids.push(obra.id)
      for (let n = 0; n < (o.definiciones ?? 0); n++) {
        // Un borrador sin URL (aún sin dónde consultarlo).
        const d = guardarDefinicionEn(e, null, { ...definicionVacia(t.id), obraId: obra.id, cita: `Borrador inventado ${i}-${n}.` }, reloj)
        if (n < (o.enPapelera ?? 0)) e = mandarAPapelera(e, 'definiciones', d.id, reloj).nuevo
      }
    }
    return { e, reloj, ids }
  }
  const motivo = (f: () => unknown): string => {
    try {
      f()
    } catch (err) {
      return (err as Error).message
    }
    return ''
  }

  it('nombra la obra por su URL y dice cuántas de esas definiciones están en la papelera (la lista no las cuenta)', () => {
    // A, con URL (y sus definiciones con URL); C, sin URL, con una sola definición, en la papelera.
    const { e, reloj, ids } = obras([{ url: 'https://a.invalid/obra' }, { url: '', definiciones: 1, enPapelera: 1 }])
    const [a, c] = ids as [string, string]
    expect(vivos(e, 'definiciones').filter((d) => d.obraId === c)).toHaveLength(0)
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(c)
    expect(motivo(() => unir(e, 'obras', a, [c], reloj))).toBe(
      'No se puede conservar la que tiene URL: 1 definición de la otra obra no tiene URL (1 está en la papelera) y, al pasar a esta, parecería que se consultó en su URL. Elige conservar la que no tiene URL: las definiciones que usan una URL la conservarán.',
    )
  })

  it('con más de dos obras: «las otras obras», el verbo según cuántas definiciones y a cuál cambiar', () => {
    const tres = obras([{ url: 'https://a.invalid/obra' }, { url: '', definiciones: 2, enPapelera: 1 }, { url: '' }])
    expect(motivo(() => unir(tres.e, 'obras', tres.ids[0]!, tres.ids.slice(1), tres.reloj))).toBe(
      'No se puede conservar la que tiene URL: 2 definiciones de las otras obras no tienen URL (1 está en la papelera) y, al pasar a esta, parecería que se consultaron en su URL. Elige conservar una de las que no tienen URL: las definiciones que usan una URL la conservarán.',
    )
    const dosConUrl = obras([{ url: 'https://a.invalid/obra' }, { url: 'https://b.invalid/obra' }, { url: '', definiciones: 1 }])
    expect(motivo(() => unir(dosConUrl.e, 'obras', dosConUrl.ids[0]!, dosConUrl.ids.slice(1), dosConUrl.reloj))).toBe(
      'No se puede conservar una obra con URL: 1 definición de las otras obras no tiene URL y, al pasar a esta, parecería que se consultó en su URL. Elige conservar la que no tiene URL: las definiciones que usan una URL la conservarán.',
    )
  })

  it('«No recibe la URL»: de la otra obra o de las otras, y el verbo según cuántas definiciones', () => {
    const dos = obras([{ url: '', definiciones: 1 }, { url: 'https://b.invalid/obra' }])
    expect(unir(dos.e, 'obras', dos.ids[0]!, [dos.ids[1]!], dos.reloj).informe.avisos).toEqual([
      'No recibe la URL de la otra obra: 1 definición no tiene URL y parecería que se consultó en ella. Las definiciones que usaban esa URL la conservan.',
    ])
    const tres = obras([{ url: '', definiciones: 3, enPapelera: 2 }, { url: 'https://b.invalid/obra' }, { url: '' }])
    expect(unir(tres.e, 'obras', tres.ids[0]!, tres.ids.slice(1), tres.reloj).informe.avisos).toEqual([
      'No recibe la URL de las otras obras: 3 definiciones no tienen URL (2 están en la papelera) y parecería que se consultaron en ella. Las definiciones que usaban esa URL la conservan.',
    ])
  })
})

describe('unir: comprobaciones', () => {
  it('rechaza grupos de uno, elementos que no existen o que están en la papelera', () => {
    const { e, reloj } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    expect(() => unir(e, 'terminos', a.id, [a.id], reloj)).toThrow(ErrorOperacion)
    expect(() => unir(e, 'terminos', a.id, ['no-existe'], reloj)).toThrow(/ya no existe/)
    const conB = mandarAPapelera(e, 'terminos', b.id, reloj).nuevo
    expect(() => unir(conB, 'terminos', a.id, [b.id], reloj)).toThrow(/papelera/)
  })

  it('propone conservar el que más cosas tiene (y, en empate, el más antiguo)', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(a.id)
    def(b.id)
    expect(propuestaConservar(e, grupo!)).toBe(b.id)
  })

  it('propone conservar antes el que tiene más definiciones documentadas que el que tiene más borradores', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    def(a.id)
    def(b.id, { localizacion: '' })
    def(b.id, { localizacion: '', cita: 'Otra cita inventada.' })
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(a.id)
    // En empate de documentadas, el más completo (con variantes).
    const c = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: ['variante ficticia'] }, reloj)
    def(c.id)
    const [grupo2] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo2!)).toBe(c.id)
  })
})

describe('unir desde el repositorio', () => {
  let repo: Repositorio | null = null
  afterEach(() => repo?.cerrar())

  it('guarda todo junto y se conserva al reabrir', async () => {
    const nombre = `unir-${Date.now()}`
    repo = await Repositorio.abrir(nombre)
    const { a, b } = await repo.modificar((e, reloj) => {
      const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
      const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
      const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
      const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
      guardarDefinicionEn(e, null, { ...definicionVacia(b.id), obraId: obra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }, reloj)
      return { a, b }
    })
    const informe = await repo.unir('terminos', a.id, [b.id])
    expect(informe.definiciones).toBe(1)
    repo.cerrar()
    repo = await Repositorio.abrir(nombre)
    expect(vivos(repo.estado, 'terminos').map((t) => t.id)).toEqual([a.id])
    expect(vivos(repo.estado, 'definiciones').every((d) => d.terminoId === a.id)).toBe(true)
  })

  it('si algo falla, no cambia nada', async () => {
    repo = await Repositorio.abrir(`unir-error-${Date.now()}`)
    const a = await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const version = repo.version
    await expect(repo.unir('terminos', a.id, ['no-existe'])).rejects.toThrow(ErrorOperacion)
    expect(repo.version).toBe(version)
  })
})
