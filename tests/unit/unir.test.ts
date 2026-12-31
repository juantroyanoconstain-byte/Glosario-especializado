/**
 * «Unir» posibles duplicados: queda uno, recibe lo de los otros y los otros van a la papelera.
 * Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { posiblesDuplicados, type GrupoDuplicados } from '../../src/datos/duplicados'
import { ErrorOperacion } from '../../src/datos/error-operacion'
import { fuentesDe, vivos } from '../../src/datos/estado'
import { guardarAutorEn, guardarDefinicionEn, guardarObraEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import { crearConsultas } from '../../src/datos/nucleo/consultas'
import type { Gesto } from '../../src/datos/nucleo/escritura'
import { mandarAPapelera, restaurar } from '../../src/datos/nucleo/gestos'
import { informeDeUnion, propuestaConservar, type InformeUnion } from '../../src/datos/nucleo/informe-union'
import { unirAutores, unirObras, unirTerminos, type TablaUnible } from '../../src/datos/nucleo/unir'
import { Repositorio } from '../../src/datos/repositorio'
import { citaCompleta } from '../../src/dominio/cita'
import type { Id } from '../../src/dominio/tipos'
import { estaDocumentada, urlEfectiva } from '../../src/dominio/validacion'
import { Aparato, definicionVacia, obraFicticia } from './ayudas'

const UNIR: Record<TablaUnible, (queda: Id, otros: readonly Id[]) => Gesto> = { terminos: unirTerminos, autores: unirAutores, obras: unirObras }

/** Une en otro aparato con los mismos datos: así se mira lo de antes (en `ap`) y lo de después. Ninguna definición documentada deja de estarlo. */
function unir(ap: Aparato, tabla: TablaUnible, queda: Id, otros: readonly Id[]): { nuevo: Aparato; informe: InformeUnion } {
  const nuevo = ap.otro()
  nuevo.avanzar()
  nuevo.hacer(UNIR[tabla](queda, otros))
  for (const d of vivos(ap.e, 'definiciones')) {
    if (estaDocumentada(d, fuentesDe(ap.e))) expect(estaDocumentada(nuevo.e.definiciones.get(d.id)!, fuentesDe(nuevo.e))).toBe(true)
  }
  return { nuevo, informe: informeDeUnion(tabla, queda, otros, ap.foto, nuevo.foto) }
}

const proponer = (ap: Aparato, { tabla, ids }: GrupoDuplicados): Id =>
  propuestaConservar(ap.crudo, ap.calculo, tabla, ids, (d) => estaDocumentada(d, fuentesDe(ap.e)))

function base() {
  const ap = new Aparato()
  const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '' })
  const obra = ap.guardar('obras', null, obraFicticia(autor.id))
  const def = (terminoId: string, cambios: Partial<ReturnType<typeof definicionVacia>> = {}) =>
    ap.guardar('definiciones', null, { ...definicionVacia(terminoId), obraId: obra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01', ...cambios })
  return { ap, autor, obra, def }
}

describe('unir términos', () => {
  it('las definiciones pasan al que se queda, sus variantes se añaden y el otro va a la papelera', () => {
    const { ap, def } = base()
    const a = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: ['variante a'] })
    const b = ap.guardar('terminos', null, { nombre: 'Término Fictício', variantes: ['variante b', 'VARIANTE A'] })
    const d1 = def(a.id)
    const d2 = def(b.id, { cita: 'Otra cita inventada.' })
    expect(posiblesDuplicados(ap.calculo)).toEqual([{ tabla: 'terminos', nombre: 'término ficticio', ids: [a.id, b.id] }])

    const { nuevo, informe } = unir(ap, 'terminos', a.id, [b.id])
    expect(informe).toEqual({ definiciones: 1, obras: 0, ediciones: 0, aPapelera: 1, completados: [], tipos: [], avisos: [] })
    // Las dos se ven en el que se queda, y a ninguna se la toca.
    for (const d of [d1, d2]) {
      expect(nuevo.terminosDe(d.id)).toEqual([{ id: a.id, preferida: false }])
      expect(nuevo.e.definiciones.get(d.id)).toBe(d)
    }
    // «Término Fictício» se escribe igual sin mayúsculas ni tildes: no se añade como variante.
    expect(nuevo.e.terminos.get(a.id)!.variantes).toEqual(['variante a', 'variante b'])
    expect(nuevo.e.terminos.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(nuevo.calculo)).toEqual([])
    // No modifica lo de partida.
    expect(ap.terminosDe(d2.id)).toEqual([{ id: b.id, preferida: false }])
    expect(ap.e.terminos.get(b.id)!.borradoEn).toBeNull()
  })

  it('si el que se queda ya tiene «preferida» para esa acepción, la que llega deja de serlo', () => {
    const { ap, def } = base()
    const a = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const b = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const preferidaDe = (id: Id) => ({ terminos: [{ id, preferida: true }] })
    const pa = def(a.id, preferidaDe(a.id))
    const pb = def(b.id, { ...preferidaDe(b.id), cita: 'Otra cita inventada.' })
    const pbOtra = def(b.id, { ...preferidaDe(b.id), acepcion: 'acepción ficticia', cita: 'Tercera cita inventada.' })
    const { nuevo } = unir(ap, 'terminos', a.id, [b.id])
    expect(nuevo.terminosDe(pa.id)).toEqual([{ id: a.id, preferida: true }])
    expect(nuevo.terminosDe(pb.id)).toEqual([{ id: a.id, preferida: false }])
    // Otra acepción: sigue siendo la preferida de esa acepción.
    expect(nuevo.terminosDe(pbOtra.id)).toEqual([{ id: a.id, preferida: true }])
  })

  it('las definiciones de la papelera también pasan al que se queda: al restaurarlas no vuelve el duplicado', () => {
    const { ap, def } = base()
    const a = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const b = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    def(b.id)
    const enPapelera = def(b.id, { cita: 'Cita inventada en la papelera.', terminos: [{ id: b.id, preferida: true }] })
    def(a.id, { cita: 'Cita inventada preferida.', terminos: [{ id: a.id, preferida: true }] })
    ap.hacer(mandarAPapelera('definiciones', enPapelera.id))
    const borradaEn = ap.e.definiciones.get(enPapelera.id)!.borradoEn
    const { nuevo, informe } = unir(ap, 'terminos', a.id, [b.id])
    // Solo cuentan las vivas; la de la papelera sigue en la papelera, pero ya cuelga del que se queda.
    expect(informe.definiciones).toBe(1)
    expect(nuevo.e.definiciones.get(enPapelera.id)!.borradoEn).toBe(borradaEn)
    nuevo.hacer(restaurar('definiciones', enPapelera.id))
    expect(nuevo.e.definiciones.get(enPapelera.id)!.borradoEn).toBeNull()
    expect(nuevo.terminosDe(enPapelera.id)).toEqual([{ id: a.id, preferida: false }])
    expect(nuevo.calculo.derivado.avisos).toEqual([])
    expect(nuevo.e.terminos.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(nuevo.calculo)).toEqual([])
  })
})

describe('unir autores', () => {
  it('las obras (como autor o «promulgado por») pasan al que se queda y sus tipos se añaden', () => {
    const { ap } = base()
    const a = ap.guardar('autores', null, { nombre: 'Autora Ficticia', clase: 'persona', tipos: ['Santo/a'], notaFechas: 'nota a' })
    const b = ap.guardar('autores', null, { nombre: 'autora ficticia', clase: 'persona', tipos: ['Papa', 'santo/a'], notaFechas: 'nota b' })
    const o1 = ap.guardar('obras', null, obraFicticia(b.id, { titulo: 'Obra Inventada Uno' }))
    const o2 = ap.guardar('obras', null, obraFicticia(null, { titulo: 'Obra Inventada Dos', promulgadoPorId: b.id }))
    const { nuevo, informe } = unir(ap, 'autores', a.id, [b.id])
    // Recibe el tipo «Papa» («santo/a» ya lo tenía, escrito de otra forma): se dice en el diálogo y al terminar.
    expect(informe).toEqual({ definiciones: 0, obras: 2, ediciones: 0, aPapelera: 1, completados: [], tipos: ['Papa'], avisos: [] })
    expect(nuevo.e.obras.get(o1.id)!.autorId).toBe(a.id)
    expect(nuevo.e.obras.get(o2.id)!.promulgadoPorId).toBe(a.id)
    expect(nuevo.e.autores.get(a.id)).toMatchObject({ tipos: ['Santo/a', 'Papa'], notaFechas: 'nota a' })
    expect(nuevo.e.autores.get(b.id)!.borradoEn).not.toBeNull()
  })

  it('si el que se queda no tiene fechas, recibe las del otro; las obras de la papelera también pasan', () => {
    const { ap } = base()
    const a = ap.guardar('autores', null, { nombre: 'Autora Ficticia', clase: 'persona', tipos: [], notaFechas: '' })
    const b = ap.guardar('autores', null, { nombre: 'autora ficticia', clase: 'persona', tipos: [], notaFechas: 'fechas ficticias' })
    const enPapelera = ap.guardar('obras', null, obraFicticia(b.id, { titulo: 'Obra Inventada en la Papelera' }))
    ap.hacer(mandarAPapelera('obras', enPapelera.id))
    const { nuevo, informe } = unir(ap, 'autores', a.id, [b.id])
    expect(informe).toMatchObject({ obras: 0, completados: ['fechas'], tipos: [] })
    expect(nuevo.e.autores.get(a.id)!.notaFechas).toBe('fechas ficticias')
    expect(nuevo.e.obras.get(enPapelera.id)).toMatchObject({ autorId: a.id })
    expect(nuevo.e.obras.get(enPapelera.id)!.borradoEn).not.toBeNull()
    nuevo.hacer(restaurar('obras', enPapelera.id))
    expect(nuevo.e.obras.get(enPapelera.id)!.borradoEn).toBeNull()
    expect(nuevo.e.autores.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(nuevo.calculo)).toEqual([])
  })
})

describe('unir obras', () => {
  it('las definiciones y ediciones pasan a la que se queda; la otra va a la papelera', () => {
    const { ap, autor, obra } = base()
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const otra = ap.guardar('obras', null, obraFicticia(autor.id))
    const ed = ap.guardar('ediciones', null, { obraId: otra.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' })
    const d = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: otra.id, edicionId: ed.id, cita: 'Cita inventada.', localizacion: 'p. 3', fechaConsulta: '2026-01-01' })
    expect(posiblesDuplicados(ap.calculo).map((g) => g.tabla)).toEqual(['obras'])
    const { nuevo, informe } = unir(ap, 'obras', obra.id, [otra.id])
    expect(informe).toEqual({ definiciones: 1, obras: 0, ediciones: 1, aPapelera: 1, completados: [], tipos: [], avisos: [] })
    expect(nuevo.e.definiciones.get(d.id)).toMatchObject({ obraId: obra.id, edicionId: ed.id })
    expect(nuevo.e.ediciones.get(ed.id)!.obraId).toBe(obra.id)
    expect(nuevo.e.ediciones.get(ed.id)!.borradoEn).toBeNull()
    expect(nuevo.e.obras.get(otra.id)!.borradoEn).not.toBeNull()
  })

  it('la obra que queda recibe los datos que le faltan: ninguna definición documentada deja de estarlo', () => {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const promulgador = ap.guardar('autores', null, { nombre: 'Promulgador Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    // La obra completa (tipo, fecha con su nota, idioma, URL y «promulgado por»)…
    const completa = ap.guardar('obras', null, obraFicticia(autor.id, { titulo: 'Tratado Inventado', promulgadoPorId: promulgador.id, notaFecha: 'Nota ficticia', idiomaOriginal: 'latín' }))
    // …y su duplicado, creado deprisa desde el formulario (solo el título y el autor).
    const rapida = ap.guardar('obras', null, obraFicticia(autor.id, { titulo: 'tratado inventado', tipoDocumento: '', fecha: null, url: '' }))
    const documentada = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: completa.id, cita: 'Cita inventada uno.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
    for (const cita of ['Borrador inventado uno.', 'Borrador inventado dos.'])
      ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: rapida.id, cita, localizacion: 'cap. 2' })
    expect(estaDocumentada(ap.e.definiciones.get(documentada.id)!, fuentesDe(ap.e))).toBe(true)

    // No se puede conservar la completa: tiene URL, y los borradores de la rápida (que no muestran ninguna)
    // pasarían a mostrarla como consultada. Se propone la rápida y, si se elige la completa, se explica por qué no.
    const [grupo] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo!)).toBe(rapida.id)
    expect(() => unir(ap, 'obras', completa.id, [rapida.id])).toThrow(
      /^No se puede conservar el que tiene enlace: 2 definiciones del otro documento no tienen enlace y, al pasar a este, parecería que se consultaron en su enlace\. Elige conservar el que no tiene enlace/,
    )

    // La rápida recibe todo lo que le faltaba, salvo la URL (se explica); la definición que la usaba la conserva.
    const { nuevo, informe } = unir(ap, 'obras', rapida.id, [completa.id])
    expect(informe).toEqual({
      definiciones: 1,
      obras: 0,
      ediciones: 0,
      aPapelera: 1,
      completados: ['tipo de documento', 'fecha', 'idioma original', 'promulgado por'],
      tipos: [],
      avisos: [expect.stringContaining('No recibe el enlace del otro documento: 2 definiciones no tienen enlace')],
    })
    const queda = nuevo.e.obras.get(rapida.id)!
    const deCompleta = ap.e.obras.get(completa.id)!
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
    expect(estaDocumentada(nuevo.e.definiciones.get(documentada.id)!, fuentesDe(nuevo.e))).toBe(true)
    // Cada definición sigue mostrando la misma URL que antes (la documentada, la de la completa; los borradores, ninguna).
    for (const d of ap.e.definiciones.values()) expect(urlEfectiva(nuevo.e.definiciones.get(d.id)!, fuentesDe(nuevo.e))).toBe(urlEfectiva(d, fuentesDe(ap.e)))
    expect(urlEfectiva(nuevo.e.definiciones.get(documentada.id)!, fuentesDe(nuevo.e))).toBe(deCompleta.url)
  })

  it('una definición que usaba la URL y la fecha de su obra las conserva si la obra que queda tiene otras', () => {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const queda = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://uno.example/tratado', fecha: { precision: 'anio', anio: 1900 } }))
    const otra = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://dos.example/tratado', fecha: { precision: 'anio', anio: 1901 } }))
    const d = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: otra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
    const conUrlPropia = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: otra.id, cita: 'Otra cita inventada.', localizacion: 'cap. 2', fechaConsulta: '2026-01-01', url: 'https://tres.example/cita' })
    const { nuevo, informe } = unir(ap, 'obras', queda.id, [otra.id])
    expect(informe).toMatchObject({ definiciones: 2, completados: [] })
    expect(nuevo.e.obras.get(queda.id)).toMatchObject({ url: 'https://uno.example/tratado', fecha: { precision: 'anio', anio: 1900 } })
    expect(nuevo.e.definiciones.get(d.id)).toMatchObject({ obraId: queda.id, url: 'https://dos.example/tratado', fecha: { precision: 'anio', anio: 1901 } })
    // La que ya tenía URL propia la conserva tal cual.
    expect(nuevo.e.definiciones.get(conUrlPropia.id)).toMatchObject({ url: 'https://tres.example/cita', fecha: { precision: 'anio', anio: 1901 } })
  })

  it('las definiciones y ediciones de la papelera también pasan: al restaurar, la definición conserva su edición', () => {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const queda = ap.guardar('obras', null, obraFicticia(autor.id, { url: '' }))
    const otra = ap.guardar('obras', null, obraFicticia(autor.id, { url: '' }))
    const edicion = ap.guardar('ediciones', null, { obraId: otra.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' })
    const edicionBorrada = ap.guardar('ediciones', null, { obraId: otra.id, titulo: 'Edición Ficticia Borrada', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2001', detalles: '', url: '' })
    // Documentada gracias a la edición (editorial, año y página), sin URL.
    const def = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: otra.id, edicionId: edicion.id, cita: 'Cita inventada.', localizacion: 'cap. 1', pagina: '12' })
    expect(estaDocumentada(ap.e.definiciones.get(def.id)!, fuentesDe(ap.e))).toBe(true)
    ap.hacer(mandarAPapelera('definiciones', def.id))
    ap.hacer(mandarAPapelera('ediciones', edicionBorrada.id))

    const { nuevo, informe } = unir(ap, 'obras', queda.id, [otra.id])
    expect(informe).toMatchObject({ definiciones: 0, ediciones: 1 })
    expect(nuevo.e.ediciones.get(edicion.id)!.obraId).toBe(queda.id)
    expect(nuevo.e.ediciones.get(edicionBorrada.id)).toMatchObject({ obraId: queda.id })
    expect(nuevo.e.ediciones.get(edicionBorrada.id)!.borradoEn).not.toBeNull()
    expect(nuevo.e.definiciones.get(def.id)!.obraId).toBe(queda.id)

    nuevo.hacer(restaurar('definiciones', def.id))
    const d = nuevo.e.definiciones.get(def.id)!
    expect(d).toMatchObject({ borradoEn: null, obraId: queda.id, edicionId: edicion.id })
    expect(nuevo.calculo.derivado.avisos).toEqual([])
    expect(nuevo.e.obras.get(otra.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(nuevo.calculo)).toEqual([])
    expect(estaDocumentada(d, fuentesDe(nuevo.e))).toBe(true)
  })
})

describe('unir obras: ninguna definición cambia la URL que muestra como fuente', () => {
  /** Dos obras duplicadas; en `sinUrl`, una definición citada de una edición impresa (sin URL). */
  function obrasConEdicionImpresa(urlQueda: string, urlOtra: string, edicionEn: 'queda' | 'otra') {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const queda = ap.guardar('obras', null, obraFicticia(autor.id, { url: urlQueda }))
    const otra = ap.guardar('obras', null, obraFicticia(autor.id, { url: urlOtra }))
    const obraId = edicionEn === 'queda' ? queda.id : otra.id
    const ed = ap.guardar('ediciones', null, { obraId, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' })
    // Como la deja el formulario: con la fecha de consulta que pone por defecto, aunque no haya URL.
    const impresa = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId, edicionId: ed.id, cita: 'Cita inventada.', localizacion: 'cap. 1', pagina: '12', fechaConsulta: '2026-01-01' })
    return { ap, queda, otra, impresa }
  }
  const mismasFuentes = ({ e: antes }: Aparato, { e: despues }: Aparato) => {
    expect(despues.definiciones.size).toBe(antes.definiciones.size)
    for (const d of antes.definiciones.values()) {
      const ahora = despues.definiciones.get(d.id)!
      expect(urlEfectiva(ahora, fuentesDe(despues))).toBe(urlEfectiva(d, fuentesDe(antes)))
      expect(citaCompleta(ahora, fuentesDe(despues))).toBe(citaCompleta(d, fuentesDe(antes)))
    }
  }

  it('la obra que queda (sin URL) no recibe la de la otra si una definición suya se cita de una edición impresa', () => {
    const { ap, queda, otra, impresa } = obrasConEdicionImpresa('', 'https://otra.invalid/tratado', 'queda')
    expect(estaDocumentada(impresa, fuentesDe(ap.e))).toBe(true)
    expect(citaCompleta(impresa, fuentesDe(ap.e))).not.toContain('consultado')
    const { nuevo, informe } = unir(ap, 'obras', queda.id, [otra.id])
    expect(informe.completados).not.toContain('enlace')
    expect(informe.avisos).toEqual([expect.stringContaining('No recibe el enlace del otro documento: 1 definición no tiene enlace')])
    expect(nuevo.e.obras.get(queda.id)!.url).toBe('')
    expect(estaDocumentada(nuevo.e.definiciones.get(impresa.id)!, fuentesDe(nuevo.e))).toBe(true)
    // Nada pasa a decir que se consultó https://otra.invalid/tratado.
    mismasFuentes(ap, nuevo)
  })

  it('no se puede conservar una obra con URL si recibiría definiciones sin URL; conservando la otra, todo sigue igual', () => {
    const { ap, queda, otra, impresa } = obrasConEdicionImpresa('https://queda.invalid/tratado', '', 'otra')
    // Una definición de la que tiene URL, que la muestra (heredada de su obra).
    const t = [...ap.e.terminos.values()][0]!
    const enLinea = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: queda.id, cita: 'Otra cita inventada.', localizacion: 'cap. 2', fechaConsulta: '2026-01-02' })
    expect(() => unir(ap, 'obras', queda.id, [otra.id])).toThrow(ErrorOperacion)
    expect(() => unir(ap, 'obras', queda.id, [otra.id])).toThrow(/Elige conservar el que no tiene enlace/)
    const [grupo] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo!)).toBe(otra.id)

    const { nuevo } = unir(ap, 'obras', otra.id, [queda.id])
    mismasFuentes(ap, nuevo)
    // La que usaba la URL de su obra la conserva como suya; la impresa sigue sin URL.
    expect(nuevo.e.definiciones.get(enLinea.id)!.url).toBe('https://queda.invalid/tratado')
    expect(urlEfectiva(nuevo.e.definiciones.get(impresa.id)!, fuentesDe(nuevo.e))).toBe('')
  })

  it('una definición en la papelera tampoco cambia de URL (por si se restaura)', () => {
    const { ap, queda, otra, impresa } = obrasConEdicionImpresa('', 'https://otra.invalid/tratado', 'queda')
    ap.hacer(mandarAPapelera('definiciones', impresa.id))
    const { nuevo, informe } = unir(ap, 'obras', queda.id, [otra.id])
    expect(informe.completados).not.toContain('enlace')
    mismasFuentes(ap, nuevo)
  })

  /**
   * La obra B (con URL) tiene una edición con otra URL, que usaba una definición. Las dos están en la papelera: primero
   * la definición y, como ya nadie la usaba, la edición. A, su duplicado (con URL), tiene una definición.
   */
  function definicionYEdicionEnLaPapelera() {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const a = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://a.invalid/obra' }))
    const b = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://b.invalid/obra' }))
    const edicion = ap.guardar('ediciones', null, { obraId: b.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: 'https://e.invalid/edicion' })
    ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: a.id, cita: 'Cita inventada A.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
    const deB = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: b.id, edicionId: edicion.id, cita: 'Cita inventada B.', localizacion: 'cap. 2', fechaConsulta: '2026-01-01' })
    ap.hacer(mandarAPapelera('definiciones', deB.id))
    ap.hacer(mandarAPapelera('ediciones', edicion.id))
    return { ap, a, b, deB }
  }
  const urlDe = ({ e }: Aparato, id: Id) => urlEfectiva(e.definiciones.get(id)!, fuentesDe(e))

  it('una definición y su edición en la papelera: se une con la obra propuesta y, al restaurarla, muestra la URL de su edición, como antes', () => {
    const { ap, a, b, deB } = definicionYEdicionEnLaPapelera()
    const [grupo] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo!)).toBe(a.id)
    const { nuevo } = unir(ap, 'obras', a.id, [b.id])
    // No recibe como suya la URL de B: al restaurarla vuelve con su edición, que es la URL de su fuente.
    expect(nuevo.e.definiciones.get(deB.id)).toMatchObject({ obraId: a.id, url: '' })
    for (const x of [ap, nuevo]) {
      x.hacer(restaurar('definiciones', deB.id))
      expect(urlDe(x, deB.id)).toBe('https://e.invalid/edicion')
    }
  })

  it('una definición viva cuya edición está en la papelera (se restauró ella sola): también se une, y sigue mostrando la URL de su edición', () => {
    const { ap, a, b, deB } = definicionYEdicionEnLaPapelera()
    ap.hacer(restaurar('definiciones', deB.id))
    expect(urlDe(ap, deB.id)).toBe('https://e.invalid/edicion')
    const { nuevo } = unir(ap, 'obras', a.id, [b.id])
    expect(nuevo.e.definiciones.get(deB.id)!.obraId).toBe(a.id)
    mismasFuentes(ap, nuevo)
  })

  it('sin definiciones sin URL, la obra que queda sí recibe la URL de la otra', () => {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const queda = ap.guardar('obras', null, obraFicticia(autor.id, { url: '' }))
    const otra = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://otra.invalid/tratado' }))
    ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: otra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
    const { nuevo, informe } = unir(ap, 'obras', queda.id, [otra.id])
    expect(informe.completados).toContain('enlace')
    expect(informe.avisos).toEqual([])
    expect(nuevo.e.obras.get(queda.id)!.url).toBe('https://otra.invalid/tratado')
    mismasFuentes(ap, nuevo)
  })
})

describe('unir obras: si la fuente de las definiciones que llegan va a mostrar otros datos, se dice antes de unir', () => {
  type CambiosObra = Parameters<typeof obraFicticia>[1]
  /** Dos obras duplicadas: se queda A; de B llegan `definiciones` (las `enPapelera` primeras, en la papelera). */
  function dosObras(queda: CambiosObra, otra: CambiosObra, definiciones = 1, enPapelera = 0, propia: ReturnType<typeof definicionVacia>['fecha'] = null) {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const a = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://uno.invalid/x', ...queda }))
    const b = ap.guardar('obras', null, obraFicticia(autor.id, { url: 'https://uno.invalid/x', ...otra }))
    for (let i = 0; i < definiciones; i++) {
      const d = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: b.id, cita: `Cita inventada ${i}.`, localizacion: 'cap. 1', fechaConsulta: '2026-01-01', fecha: propia })
      if (i < enPapelera) ap.hacer(mandarAPapelera('definiciones', d.id))
    }
    // Lo que se ve en el ensayo (lo que Copias enseña en el diálogo antes de unir).
    return unir(ap, 'obras', a.id, [b.id]).informe.avisos
  }

  it('la fecha de la otra obra pasa a verse como propia de la cita y sin su nota', () => {
    expect(
      dosObras(
        { fecha: { precision: 'anio', anio: 1900 }, notaFecha: '' },
        { fecha: { precision: 'intervalo', anio: 1800, anioFin: 1810, aprox: true }, notaFecha: 'Datación ficticia según una fuente secundaria' },
      ),
    ).toEqual([
      '1 definición del otro documento pasa a mostrar su fecha (c. 1800–1810) como propia de la cita, sin la nota «Datación ficticia según una fuente secundaria».',
    ])
    // Sin nota, también se dice (se verá «propia de esta cita»).
    expect(dosObras({ fecha: { precision: 'anio', anio: 1900 } }, { fecha: { precision: 'anio', anio: 1901 } }, 2)).toEqual([
      '2 definiciones del otro documento pasan a mostrar su fecha (1901) como propia de la cita.',
    ])
  })

  it('misma fecha y notas distintas: pasa a verse la nota de la que se queda', () => {
    expect(
      dosObras(
        { fecha: { precision: 'anio', anio: 1900 }, notaFecha: 'Nota ficticia A' },
        { fecha: { precision: 'anio', anio: 1900 }, notaFecha: 'Nota ficticia B' },
      ),
    ).toEqual(['1 definición del otro documento pasa a mostrar la nota de la fecha «Nota ficticia A» en vez de «Nota ficticia B».'])
  })

  it('tipo de documento e idioma distintos; cuántas de esas definiciones están en la papelera', () => {
    const avisos = dosObras({ tipoDocumento: 'Carta', idiomaOriginal: 'latín' }, { tipoDocumento: 'Decreto', idiomaOriginal: 'griego' }, 3, 1)
    expect(avisos).toEqual([
      '3 definiciones del otro documento (1 está en la papelera) pasan a mostrar el tipo de documento «Carta» en vez de «Decreto».',
      '3 definiciones del otro documento (1 está en la papelera) pasan a mostrar el idioma original «latín» en vez de «griego».',
    ])
  })

  it('«Promulgado por» distinto: se dice con los nombres, aunque el de la que se queda esté en la papelera; si no existe, no cambia', () => {
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const uno = ap.guardar('autores', null, { nombre: 'Promulgador Ficticio Uno', clase: 'persona', tipos: [], notaFechas: '' })
    const dos = ap.guardar('autores', null, { nombre: 'Promulgadora Ficticia Dos', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const a = ap.guardar('obras', null, obraFicticia(autor.id, { promulgadoPorId: uno.id }))
    const b = ap.guardar('obras', null, obraFicticia(autor.id, { promulgadoPorId: dos.id }))
    ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: b.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
    const seDice = ['1 definición del otro documento pasa a mostrar como «Promulgado por» a «Promulgador Ficticio Uno» en vez de «Promulgadora Ficticia Dos».']
    expect(unir(ap, 'obras', a.id, [b.id]).informe.avisos).toEqual(seDice)
    // Dos estados que la app no deja crear, pero que pueden llegar de otro aparato. En la papelera: se ve porque la obra lo usa.
    const conAutores = (autores: Aparato['crudo']['autores']) => new Aparato({ ...ap.crudo, autores }, ap.hora)
    const borrado = conAutores(new Map(ap.crudo.autores).set(uno.id, { ...uno, existeEn: ap.hora, borradoEn: ap.hora }))
    expect(unir(borrado, 'obras', a.id, [b.id]).informe.avisos).toEqual(seDice)
    // Y sin su ficha: la obra que se queda no enseñaba a nadie, y recibe a quien promulgó la otra.
    const sinSuFicha = conAutores(new Map([...ap.crudo.autores].filter(([id]) => id !== uno.id)))
    expect(unir(sinSuFicha, 'obras', a.id, [b.id]).informe).toMatchObject({ avisos: [], completados: ['promulgado por'] })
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
    const ap = new Aparato()
    const autor = ap.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const t = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const ids: string[] = []
    for (const [i, o] of lista.entries()) {
      const obra = ap.guardar('obras', null, obraFicticia(autor.id, { url: o.url }))
      ids.push(obra.id)
      for (let n = 0; n < (o.definiciones ?? 0); n++) {
        // Un borrador sin URL (aún sin dónde consultarlo).
        const d = ap.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: obra.id, cita: `Borrador inventado ${i}-${n}.` })
        if (n < (o.enPapelera ?? 0)) ap.hacer(mandarAPapelera('definiciones', d.id))
      }
    }
    return { ap, ids }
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
    const { ap, ids } = obras([{ url: 'https://a.invalid/obra' }, { url: '', definiciones: 1, enPapelera: 1 }])
    const [a, c] = ids as [string, string]
    expect(vivos(ap.e, 'definiciones').filter((d) => d.obraId === c)).toHaveLength(0)
    const [grupo] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo!)).toBe(c)
    expect(motivo(() => unir(ap, 'obras', a, [c]))).toBe(
      'No se puede conservar el que tiene enlace: 1 definición del otro documento no tiene enlace (1 está en la papelera) y, al pasar a este, parecería que se consultó en su enlace. Elige conservar el que no tiene enlace: las definiciones que usan un enlace lo conservarán.',
    )
  })

  it('con más de dos obras: «las otras obras», el verbo según cuántas definiciones y a cuál cambiar', () => {
    const tres = obras([{ url: 'https://a.invalid/obra' }, { url: '', definiciones: 2, enPapelera: 1 }, { url: '' }])
    expect(motivo(() => unir(tres.ap, 'obras', tres.ids[0]!, tres.ids.slice(1)))).toBe(
      'No se puede conservar el que tiene enlace: 2 definiciones de los otros documentos no tienen enlace (1 está en la papelera) y, al pasar a este, parecería que se consultaron en su enlace. Elige conservar uno de los que no tienen enlace: las definiciones que usan un enlace lo conservarán.',
    )
    const dosConUrl = obras([{ url: 'https://a.invalid/obra' }, { url: 'https://b.invalid/obra' }, { url: '', definiciones: 1 }])
    expect(motivo(() => unir(dosConUrl.ap, 'obras', dosConUrl.ids[0]!, dosConUrl.ids.slice(1)))).toBe(
      'No se puede conservar un documento con enlace: 1 definición de los otros documentos no tiene enlace y, al pasar a este, parecería que se consultó en su enlace. Elige conservar el que no tiene enlace: las definiciones que usan un enlace lo conservarán.',
    )
  })

  it('«No recibe la URL»: de la otra obra o de las otras, y el verbo según cuántas definiciones', () => {
    const dos = obras([{ url: '', definiciones: 1 }, { url: 'https://b.invalid/obra' }])
    expect(unir(dos.ap, 'obras', dos.ids[0]!, [dos.ids[1]!]).informe.avisos).toEqual([
      'No recibe el enlace del otro documento: 1 definición no tiene enlace y parecería que se consultó en él. Las definiciones que usaban ese enlace lo conservan.',
    ])
    const tres = obras([{ url: '', definiciones: 3, enPapelera: 2 }, { url: 'https://b.invalid/obra' }, { url: '' }])
    expect(unir(tres.ap, 'obras', tres.ids[0]!, tres.ids.slice(1)).informe.avisos).toEqual([
      'No recibe el enlace de los otros documentos: 3 definiciones no tienen enlace (2 están en la papelera) y parecería que se consultaron en él. Las definiciones que usaban ese enlace lo conservan.',
    ])
  })
})

describe('unir: comprobaciones', () => {
  it('rechaza grupos de uno, elementos que no existen o que están en la papelera', () => {
    const { ap } = base()
    const a = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const b = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    expect(() => unir(ap, 'terminos', a.id, [a.id])).toThrow(ErrorOperacion)
    expect(() => unir(ap, 'terminos', a.id, ['no-existe'])).toThrow(/ya no existe/)
    ap.hacer(mandarAPapelera('terminos', b.id))
    expect(() => unir(ap, 'terminos', a.id, [b.id])).toThrow(/papelera/)
  })

  it('propone conservar el que más cosas tiene (y, en empate, el más antiguo)', () => {
    const { ap, def } = base()
    const a = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const b = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const [grupo] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo!)).toBe(a.id)
    def(b.id)
    expect(proponer(ap, grupo!)).toBe(b.id)
  })

  it('propone conservar antes el que tiene más definiciones documentadas que el que tiene más borradores', () => {
    const { ap, def } = base()
    const a = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const b = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    def(a.id)
    def(b.id, { localizacion: '' })
    def(b.id, { localizacion: '', cita: 'Otra cita inventada.' })
    const [grupo] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo!)).toBe(a.id)
    // En empate de documentadas, el más completo (con variantes).
    const c = ap.guardar('terminos', null, { nombre: 'término ficticio', variantes: ['variante ficticia'] })
    def(c.id)
    const [grupo2] = posiblesDuplicados(ap.calculo)
    expect(proponer(ap, grupo2!)).toBe(c.id)
  })
})

describe('unir desde el repositorio', () => {
  let repo: Repositorio | null = null
  afterEach(() => repo?.cerrar())

  it('guarda todo junto y se conserva al reabrir', async () => {
    const nombre = `unir-${Date.now()}`
    repo = await Repositorio.abrir(nombre)
    const { a, b } = (
      await repo.modificar((e) => {
        const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] })
        const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] })
        const autorId = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
        const obraId = guardarObraEn(e, null, obraFicticia(autorId))
        guardarDefinicionEn(e, null, { ...definicionVacia(b), obraId, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
        return { a, b }
      })
    ).resultado
    // Lo que se anuncia es lo que se hace.
    const plan = repo.preparar(unirTerminos(a, [b]))
    const anunciado = informeDeUnion('terminos', a, [b], plan.antes, plan.despues)
    expect(anunciado.definiciones).toBe(1)
    const hecho = await repo.hacer(plan)
    if (!hecho.hecho) throw new Error('El plan no debería haber caducado')
    expect(informeDeUnion('terminos', a, [b], hecho.antes, hecho.despues)).toEqual(anunciado)
    repo.cerrar()
    repo = await Repositorio.abrir(nombre)
    expect(vivos(repo.estado, 'terminos').map((t) => t.id)).toEqual([a])
    expect(crearConsultas(repo.foto.calculo).enlacesDeTermino(a)).toHaveLength(1)
  })

  it('si algo falla, no cambia nada', async () => {
    repo = await Repositorio.abrir(`unir-error-${Date.now()}`)
    const a = await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const version = repo.version
    expect(() => repo!.preparar(unirTerminos(a.id, ['no-existe']))).toThrow(ErrorOperacion)
    await expect(repo.hacer(unirTerminos(a.id, ['no-existe']))).rejects.toThrow(ErrorOperacion)
    expect(repo.version).toBe(version)
  })
})
