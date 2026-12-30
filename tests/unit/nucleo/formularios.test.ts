import { describe, expect, it } from 'vitest'
import type { Tabla } from '../../../src/dominio/tipos'
import { noEscribeNada, type Gesto } from '../../../src/datos/nucleo/escritura'
import { clonarVisto, escrituraDeFormulario, idParaCrear } from '../../../src/datos/nucleo/formularios'
import { EN_LA_PAPELERA } from '../../../src/datos/nucleo/gestos'
import type { Enlace, Estado, Modificable, Registro } from '../../../src/datos/nucleo/tipos'
import { autor, borrada, capitulo, crudoCon, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './ayudas'
import { contador, hacer, noHaceNada, PREFERIDA, seNiega, SIGUE_VIVA, SIN_PREFERIDA, T } from './ayudas-gestos'
import { seVeEn, ver } from './ayudas-vista'

type Clon = Modificable<Estado>

/** Lo que hace un formulario: cambiar un clon de lo que se ve y sacar de ahí la escritura. */
const formulario = (cambia: (clon: Clon) => void): Gesto => (crudo, c) => {
  const clon = clonarVisto(c.visto)
  cambia(clon)
  return escrituraDeFormulario(crudo, c, clon)
}
/** Cambia una ficha del clon como la cambian las pantallas: con otro objeto, y con su propia fecha, que no cuenta. */
const poner = (tabla: Tabla, id: string, campos: object): Gesto => formulario((clon) => cambiar(clon, tabla, id, campos))
function cambiar(clon: Clon, tabla: Tabla, id: string, campos: object): void {
  const fichas: Map<string, Registro> = clon[tabla]
  const ficha = fichas.get(id)
  if (!ficha) throw new Error(`no está ${id}`)
  fichas.set(id, { ...ficha, actualizadoEn: 77, ...campos })
}
const conEnlaces = (...enlaces: Enlace[]): Gesto => formulario((clon) => enlaces.forEach((l) => clon.enlaces.set(l.id, l)))

const base = crudoCon({
  terminos: [termino('t1'), termino('t2'), termino('t3')],
  autores: [autor('a1')],
  obras: [obra('o1', { autorId: 'a1', fecha: { precision: 'anio', anio: 1234 } }), obra('o2')],
  ediciones: [edicion('e1', 'o1'), edicion('e2', 'o1')],
  definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' }), definicion('d2')],
  enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2'), enlace('d2', 't1')],
})

describe('Lo que escribe un formulario', () => {
  it.each<[Tabla, string, object]>([
    ['terminos', 't1', { nombre: 'otra ficticia' }],
    ['autores', 'a1', { notaFechas: 'fechas inventadas' }],
    ['obras', 'o1', { titulo: 'Otra Obra Ficticia' }],
    ['ediciones', 'e1', { editorial: 'Editorial Ficticia' }],
  ])('%s: solo los campos que cambian; la ficha queda viva', (tabla, id, campos) => {
    expect(hacer(base, poner(tabla, id, campos)).cambios).toEqual({ [`${tabla}:${id}`]: { ...campos, actualizadoEn: T, ...SIGUE_VIVA } })
  })

  it('definiciones: lo mismo, y cuándo cambió por última vez lo que se coteja', () => {
    const escrita = { actualizadoEn: T, ...SIGUE_VIVA }
    expect(hacer(base, poner('definiciones', 'd1', { miNota: 'Nota ficticia.' })).cambios).toEqual({ 'definiciones:d1': { miNota: 'Nota ficticia.', contenidoEn: 10, ...escrita } })
    expect(hacer(base, poner('definiciones', 'd1', { cita: 'Otra cita ficticia.' })).cambios).toEqual({ 'definiciones:d1': { cita: 'Otra cita ficticia.', contenidoEn: T, ...escrita } })
  })

  it('guardar sin haber cambiado nada no escribe nada, aunque la fecha del texto sea otro objeto igual', () => {
    noHaceNada(base, formulario(() => {}))
    noHaceNada(base, poner('obras', 'o1', { fecha: { precision: 'anio', anio: 1234 } }))
  })

  it('una definición nueva, con todo lo que haga falta crear para ella', () => {
    const x = hacer(base, formulario((clon) => {
      clon.terminos.set('t9', termino('t9', { creadoEn: 77, actualizadoEn: 77 }))
      clon.obras.set('o9', obra('o9'))
      clon.definiciones.set('d9', definicion('d9', { obraId: 'o9' }))
      for (const l of [enlace('d9', 't9', { preferida: true, actualizadoEn: 77 }), enlace('d9', 't3')]) clon.enlaces.set(l.id, l)
    }))
    const nueva = { creadoEn: T, actualizadoEn: T, existeEn: T }
    expect(x.cambios).toEqual({
      'terminos:t9': termino('t9', nueva),
      'obras:o9': obra('o9', nueva),
      'definiciones:d9': definicion('d9', { obraId: 'o9', ...nueva }),
      'enlaces:d9~t9': enlace('d9', 't9', { actualizadoEn: T, ...PREFERIDA }),
      'enlaces:d9~t3': enlace('d9', 't3', { actualizadoEn: T, preferidaEn: 0 }), // de si es la preferida no se ha dicho nada
    })
  })

  describe('una referencia que se veía vacía', () => {
    // La edición e9 no está, y la obra de d2 tampoco: se ven vacías.
    const rotas = crudoCon({
      terminos: [termino('t1')],
      obras: [obra('o1', { autorId: 'a9' }), obra('o2')],
      ediciones: [edicion('e1', 'o1')],
      definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e9' }), definicion('d2', { obraId: 'o9', edicionId: 'e9' })],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
    })
    const loQueCambia = (gesto: Gesto) => {
      const [[, campos] = []] = Object.entries(hacer(rotas, gesto).cambios)
      return Object.keys(campos ?? {}).sort()
    }

    it('se queda guardada como estaba al cambiar otra cosa', () => {
      expect(ver(rotas).visto.definiciones.get('d2')).toMatchObject({ obraId: null, edicionId: null })
      expect(loQueCambia(poner('definiciones', 'd2', { miNota: 'x' }))).toEqual(['actualizadoEn', 'contenidoEn', 'existeEn', 'miNota'])
      expect(loQueCambia(poner('obras', 'o1', { url: 'https://fuentes.invalid/' }))).toEqual(['actualizadoEn', 'existeEn', 'url'])
    })

    it('si el dueño elige otro documento, la edición se guarda como quedó: vacía', () => {
      expect(hacer(rotas, poner('definiciones', 'd1', { obraId: 'o2' })).cambios['definiciones:d1']).toMatchObject({ obraId: 'o2', edicionId: null })
      expect(hacer(rotas, poner('definiciones', 'd2', { obraId: 'o1' })).cambios['definiciones:d2']).toMatchObject({ obraId: 'o1', edicionId: null })
    })

    it('y si elige también edición, la que eligió', () => {
      expect(hacer(rotas, poner('definiciones', 'd2', { obraId: 'o1', edicionId: 'e1' })).cambios['definiciones:d2']).toMatchObject({ obraId: 'o1', edicionId: 'e1' })
      expect(hacer(rotas, poner('definiciones', 'd1', { edicionId: 'e1' })).cambios['definiciones:d1']).toEqual({ edicionId: 'e1', actualizadoEn: T, contenidoEn: T, ...SIGUE_VIVA })
    })
  })

  describe('los términos de una definición: solo la diferencia, y la definición queda viva', () => {
    const quitado = { actualizadoEn: 77, borradoEn: 77 }

    it('poner uno, quitar otro y cambiar la preferida', () => {
      const x = hacer(base, conEnlaces(enlace('d1', 't1', { preferida: false }), enlace('d1', 't2', quitado), enlace('d1', 't3', { preferida: true })))
      expect(x.cambios).toEqual({
        'definiciones:d1': SIGUE_VIVA,
        'enlaces:d1~t1': { actualizadoEn: T, ...SIN_PREFERIDA },
        'enlaces:d1~t2': { actualizadoEn: T, borradoEn: T },
        'enlaces:d1~t3': enlace('d1', 't3', { actualizadoEn: T, ...PREFERIDA }),
      })
    })

    it('la que era la preferida deja de serlo aunque el clon no lo diga, y no se toca nada más de ella', () => {
      const x = hacer(base, conEnlaces(enlace('d2', 't1', { preferida: true })))
      expect(x.cambios).toEqual({
        'definiciones:d2': SIGUE_VIVA,
        'enlaces:d2~t1': { actualizadoEn: T, ...PREFERIDA },
        'enlaces:d1~t1': SIN_PREFERIDA,
      })
    })

    it('uno que falta en el clon también está quitado', () => {
      const x = hacer(base, formulario((clon) => clon.enlaces.delete('d1~t2')))
      expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t2': { actualizadoEn: T, borradoEn: T } })
    })

    it('otro objeto que dice lo mismo no es un cambio', () => {
      noHaceNada(base, conEnlaces(enlace('d1', 't1', { preferida: true, actualizadoEn: 77, nombre: 'otro' })))
    })

    it('el de un término que no se ve no está en el formulario: si falta, nadie lo ha quitado', () => {
      const conOtro = crudoCon({
        terminos: [termino('t1'), borrada(termino('t2'), 50)],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't1'), enlace('d1', 't2')],
      })
      noHaceNada(conOtro, formulario((clon) => clon.enlaces.delete('d1~t2')))
      noHaceNada(conOtro, conEnlaces(enlace('d1', 't2', quitado)))
    })

    it('sin ninguno no se puede, ni al cambiarla ni al crearla', () => {
      const SIN_TERMINO = 'Una definición necesita al menos un término.'
      seNiega(base, conEnlaces(enlace('d2', 't1', quitado)), SIN_TERMINO)
      seNiega(base, formulario((clon) => clon.definiciones.set('d9', definicion('d9'))), SIN_TERMINO)
      const conOtro = crudoCon({ terminos: [termino('t1'), borrada(termino('t2'), 50)], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1'), enlace('d1', 't2')] })
      seNiega(conOtro, conEnlaces(enlace('d1', 't1', quitado)), SIN_TERMINO)
    })

    it('ni en un término de la papelera, o que ya no está', () => {
      const conBorrado = crudoCon({ terminos: [termino('t1'), borrada(termino('t2'), 50)], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] })
      seNiega(conBorrado, conEnlaces(enlace('d1', 't2')), 'El término elegido está en la papelera: restáuralo o elige otro.')
      seNiega(conBorrado, conEnlaces(enlace('d1', 't9')), 'El término elegido ya no existe: quizá se borró en otra pestaña. Elige otro.')
    })

    it('uno que vuelve no trae la marca de preferida que tuvo', () => {
      const conQuitado = crudoCon({
        terminos: [termino('t1'), termino('t2')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't1'), enlace('d1', 't2', { actualizadoEn: 50, borradoEn: 50, preferida: true })],
      })
      const x = hacer(conQuitado, conEnlaces(enlace('d1', 't2')))
      expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t2': { actualizadoEn: T, borradoEn: null, ...SIN_PREFERIDA } })
      expect(seVeEn(x.calculo, 'd1')).toEqual(['t1', 't2'])
    })
  })
})

describe('Lo que un formulario no hace', () => {
  const conLoDeLaPapelera = crudoCon({
    terminos: [borrada(termino('t1'), 50), termino('t2'), borrada(termino('t3'), 50)],
    definiciones: [definicion('d1', { existeEn: 60 }), borrada(definicion('d2'), 50)],
    enlaces: [enlace('d1', 't1'), enlace('d2', 't2')],
  })

  it('cambiar lo que está en la papelera, tampoco si se ve porque algo lo usa: hay que restaurarlo', () => {
    seNiega(conLoDeLaPapelera, poner('terminos', 't3', { nombre: 'otra' }), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, poner('terminos', 't1', { nombre: 'otra' }), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, poner('definiciones', 'd2', { cita: 'otra' }), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, conEnlaces(enlace('d2', 't2', { preferida: true })), EN_LA_PAPELERA)
  })

  it.each<[string, Gesto]>([
    ['borrar una ficha', formulario((clon) => clon.terminos.delete('t3'))],
    ['mandarla a la papelera', poner('terminos', 't3', { borradoEn: 77 })],
    ['restaurarla', poner('terminos', 't4', { borradoEn: null })],
    ['cambiar desde cuándo está', poner('terminos', 't3', { existeEn: 77 })],
    ['unirla a otra', poner('terminos', 't4', { unidoA: 't1' })],
    ['crear una en la papelera', formulario((clon) => clon.autores.set('a9', borrada(autor('a9'), 77)))],
    ['crear una con el identificador de otra', formulario((clon) => clon.autores.set('a9', autor('a8')))],
    ['crear una con un identificador que ya se usó', formulario((clon) => clon.terminos.set('t5', termino('t5')))],
    ['poner un enlace con la clave de otro', formulario((clon) => clon.enlaces.set('d1~t3', enlace('d1', 't4')))],
    ['poner un versículo', formulario((clon) => clon.versiculos.set('t1~lucas.1.9', versiculo('t1', '9')))],
    ['cambiar un versículo', formulario((clon) => clon.versiculos.set('t1~lucas.1.2', versiculo('t1', '2')))],
    ['quitar un lazo de familia', formulario((clon) => clon.familias.delete('t1~t3'))],
    ['quitar una palabra de una expresión', formulario((clon) => clon.expresiones.delete('t1~t3'))],
    ['reabrir un capítulo', formulario((clon) => clon.capitulos.delete('lucas.1'))],
    ['quitar una marca', formulario((clon) => clon.marcas.delete('t5'))],
  ])('%s es un fallo del programa', (_, gesto) => {
    const conDeTodo = crudoCon({
      terminos: [termino('t1'), termino('t3'), borrada(termino('t4'), 50), borrada(termino('t5'), 50)],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1')],
      versiculos: [versiculo('t1', '2')],
      familias: [familia('t1', 't3')],
      expresiones: [expresion('t1', 't3')],
      capitulos: [capitulo(1)],
      marcas: [marca('terminos', 't5', 50)],
    })
    expect(() => gesto(conDeTodo, ver(conDeTodo), contador())).toThrow(/^Esto no lo hace un formulario: /)
  })

  it('cambiar lo que se ve: el clon tiene sus propias tablas', () => {
    const c = ver(base)
    const clon = clonarVisto(c.visto)
    for (const tabla of Object.values(clon)) if (tabla instanceof Map) tabla.clear()
    expect(c).toEqual(ver(base))
    expect(noEscribeNada(escrituraDeFormulario(base, c, clonarVisto(c.visto)))).toBe(true)
  })
})

describe('El identificador de una ficha nueva', () => {
  const usados = crudoCon({
    terminos: [termino('viva'), borrada(termino('en-la-papelera'), 50), borrada(termino('vaciada'), 50)],
    autores: [autor('de-otra-tabla')],
    marcas: [marca('terminos', 'vaciada', 50), marca('obras', 'solo-la-marca', 50)],
  })
  it('el propuesto, si nadie lo ha usado', () => {
    expect(idParaCrear(usados, 'libre', contador())).toBe('libre')
  })
  it.each([null, 'viva', 'en-la-papelera', 'vaciada', 'solo-la-marca', 'de-otra-tabla'])('%s: uno nuevo', (propuesto) => {
    expect(idParaCrear(usados, propuesto, contador())).toBe('nuevo-1')
  })
})
