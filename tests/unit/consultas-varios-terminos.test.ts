/**
 * Lo que las pantallas preguntan a los datos de la versión 2: definiciones que están en varios términos, familias, versículos, lo que se ve
 * porque está en uso, lo pendiente y las ayudas de los formularios. Todo es inventado, y cada término se llama como su identificador.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { alReves, autor, borrada, crudoCon, definicion, enlace, expresion, familia, obra, termino, versiculo } from './nucleo/ayudas'
import { Aparato, definicionVacia } from './ayudas'
import { con, conCrudo, DOCUMENTO, documentada, ids, nombres, palabras } from './ayudas-consultas'
import { abrir, conDatos, limpiarTrasPrueba } from './ayudas-repositorio'
import { gestoDeFormulario, guardarDefinicionEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import { cambiarTerminosDe, mandarAPapelera, ponerVersiculo } from '../../src/datos/nucleo/gestos'
import type { Definicion, Id } from '../../src/dominio/tipos'
import {
  citas,
  consultas,
  cuentaDe,
  cuentaPendientes,
  datosDe,
  dejanDeEstarDefinidos,
  editadaDespuesDelCotejo,
  expresionesDe,
  familiaDe,
  familias,
  indice,
  ordenarDefiniciones,
  parecidos,
  pendientes,
  preferidasDe,
  sigueExistiendo,
  slugDe,
  terminosDe,
  terminosDeDefinicion,
  terminosDeSlug,
  terminosQueFaltan,
} from '../../src/ui/consultas'

afterEach(() => {
  limpiarTrasPrueba()
  vi.unstubAllEnvs()
})

const deBorradores = (bs: readonly { definicion: Definicion }[] | undefined) => (bs ?? []).map((b) => b.definicion.id)

describe('una definición que está en varios términos', () => {
  const datos = con({
    terminos: palabras('lagos', 'lago', 'ánfora'),
    definiciones: [
      documentada('de 1900'),
      documentada('de 1800', { fecha: { precision: 'anio', anio: 1800 } }),
      documentada('de 1700', { fecha: { precision: 'anio', anio: 1700 } }),
      definicion('a medias'),
    ],
    enlaces: [
      enlace('de 1900', 'lago', { preferida: true }),
      enlace('de 1900', 'lagos'),
      enlace('de 1800', 'lago'),
      enlace('de 1800', 'lagos', { preferida: true }),
      enlace('de 1700', 'lago'),
      enlace('de 1700', 'lagos', { borradoEn: 20, actualizadoEn: 20 }),
      enlace('a medias', 'lagos'),
      enlace('a medias', 'ánfora'),
    ],
  })

  it('sale en la ficha de cada uno, y va la primera donde es la preferida; en el que se le quitó, no', () => {
    expect(ids(indice(datos).documentadasPor.get('lago'))).toEqual(['de 1900', 'de 1700', 'de 1800'])
    expect(ids(indice(datos).documentadasPor.get('lagos'))).toEqual(['de 1800', 'de 1900'])
    expect([...preferidasDe('lago', datos)]).toEqual(['de 1900'])
    expect([...preferidasDe('lagos', datos)]).toEqual(['de 1800'])
  })

  it('se recorre, se cuenta y sale en Borradores una sola vez, con todos sus términos', () => {
    const { documentadas, borradores, borradoresPor } = indice(datos)
    expect([...documentadas.keys()].sort()).toEqual(['de 1700', 'de 1800', 'de 1900'])
    expect(borradores.map((b) => [b.definicion.id, ...nombres(b.terminos)])).toEqual([['a medias', 'ánfora', 'lagos']])
    expect(borradores[0]?.faltan.map((p) => p.campo)).toEqual(['obra', 'localizacion', 'fecha', 'consulta'])
    // Cada término sabe cuáles son los suyos.
    expect(['ánfora', 'lago', 'lagos'].map((id) => deBorradores(borradoresPor.get(id)))).toEqual([['a medias'], [], ['a medias']])
    expect(cuentaPendientes(indice(datos))).toBe(1)
    expect(deBorradores(pendientes(datos).borradores)).toEqual(['a medias'])
  })

  it('se sabe cuáles son sus términos, de la A a la Z; si está en la papelera, los que tenía', () => {
    expect(nombres(terminosDeDefinicion('de 1900', datos))).toEqual(['lago', 'lagos'])
    expect(nombres(terminosDeDefinicion('de 1700', datos))).toEqual(['lago'])
    expect(terminosDeDefinicion('no-existe', datos)).toEqual([])
    const enLaPapelera = con({
      terminos: palabras('lagos', 'ánfora'),
      definiciones: [borrada(documentada('d'), 20)],
      enlaces: [enlace('d', 'lagos'), enlace('d', 'ánfora')],
    })
    expect(nombres(terminosDeDefinicion('d', enLaPapelera))).toEqual(['ánfora', 'lagos'])
  })
  it('dos con la misma fecha, del mismo autor y creadas a la vez van siempre igual, lleguen como lleguen', () => {
    const iguales = [documentada('una'), documentada('otra')]
    const datos = con({ terminos: palabras('lago'), definiciones: iguales, enlaces: iguales.map((d) => enlace(d.id, 'lago')) })
    for (const defs of [iguales, [...iguales].reverse()]) expect(ids(ordenarDefiniciones(defs, 'lago', datos))).toEqual(['otra', 'una'])
  })
})

describe('Borradores', () => {
  it('por su primer término y, dentro de él, primero el último que se tocó: cambiarlo o sacarlo de la papelera', () => {
    const aMedias = (id: Id, actualizadoEn: number, existeEn: number) => definicion(id, { actualizadoEn, existeEn })
    const datos = con({
      terminos: palabras('lagos', 'árbol', 'lago'),
      definiciones: [
        aMedias('cambiado en 30', 30, 10),
        aMedias('creado en 30', 30, 30),
        aMedias('restaurado en 40', 20, 40),
        aMedias('cambiado en 35', 35, 10),
        aMedias('de otros', 90, 10),
        aMedias('de árbol', 5, 5),
      ],
      enlaces: [
        ...['creado en 30', 'cambiado en 30', 'restaurado en 40', 'cambiado en 35'].map((id) => enlace(id, 'lago')),
        enlace('de otros', 'lagos'),
        enlace('de árbol', 'árbol'),
        // También está en «lagos», pero ya ha salido en el primero de los suyos.
        enlace('cambiado en 30', 'lagos'),
      ],
    })
    const esperado = ['de árbol', 'restaurado en 40', 'cambiado en 35', 'cambiado en 30', 'creado en 30', 'de otros']
    expect(deBorradores(indice(datos).borradores)).toEqual(esperado)
    expect(deBorradores(indice(conCrudo(alReves(datos.foto.crudo))).borradores)).toEqual(esperado)
    expect(deBorradores(indice(datos).borradoresPor.get('lagos'))).toEqual(['cambiado en 30', 'de otros'])
  })
})

describe('lo que está en la papelera', () => {
  // A «lago» se le puso una definición después de mandarlo a la papelera, en otro aparato: se ve, porque está en uso. «charca» no la usa nadie.
  const datos = con({
    terminos: [borrada(termino('lago', { nombre: 'lago' }), 20), borrada(termino('charca', { nombre: 'charca' }), 20), termino('río', { nombre: 'río' })],
    definiciones: [documentada('d')],
    enlaces: [enlace('d', 'lago', { actualizadoEn: 30 })],
  })

  it('si está en uso, cuenta como lo demás que se ve; si no, no está en ningún sitio', () => {
    expect(datos.foto.calculo.derivado.porNecesidad.has('terminos:lago')).toBe(true)
    expect(nombres(indice(datos).terminos)).toEqual(['lago', 'río'])
    expect(nombres(indice(datos).terminosIndice)).toEqual(['lago'])
    expect(datosDe('lago', datos).definiciones).toBe('1 definición')
    expect(nombres(pendientes(datos).sinDefinir)).toEqual(['río'])
    expect(nombres(pendientes(datos).sinVersiculo)).toEqual(['lago', 'río'])
    expect(nombres(terminosDeSlug('lago', datos))).toEqual(['lago'])
    expect(terminosDeSlug('charca', datos)).toEqual([])
    expect(['lago', 'charca', 'río'].map((slug) => sigueExistiendo({ vista: 'termino', slug }, datos))).toEqual([true, false, true])
    expect(['lago', 'charca', 'río'].map((terminoId) => sigueExistiendo({ vista: 'nueva', terminoId }, datos))).toEqual([true, false, true])
  })
})

describe('los dos datos de un término', () => {
  it('dicen lo suyo y, si no tiene ninguna, cuántas hay en su familia: las documentadas, y cada una una vez', () => {
    const datos = con({
      terminos: palabras('lago', 'lagos', 'laguito', 'charca', 'sola'),
      familias: [familia('lago', 'lagos'), familia('lagos', 'laguito')],
      definiciones: [documentada('en los dos'), documentada('solo en lagos'), definicion('a medias'), definicion('otra a medias')],
      enlaces: [
        enlace('en los dos', 'lago'),
        enlace('en los dos', 'lagos'),
        enlace('solo en lagos', 'lagos'),
        enlace('a medias', 'lagos'),
        enlace('a medias', 'laguito'),
        enlace('otra a medias', 'charca'),
      ],
    })
    expect(['lago', 'lagos', 'laguito', 'charca', 'sola'].map((id) => datosDe(id, datos).definiciones)).toEqual([
      '1 definición',
      '2 definiciones',
      'solo borradores · 2 en su familia',
      'solo borradores',
      'sin definir',
    ])
    expect(datosDe('sola', datos).lugares).toBe('biblioteca sin cargar')
    const lago = datos.foto.calculo.visto.terminos.get('lago')!
    expect(cuentaDe(lago, datos)).toEqual({ documentadas: 1, borradores: 0, enSuFamilia: 1 })
  })
})

describe('quién está con quién', () => {
  const datos = con({
    terminos: palabras('testigos oculares', 'testigos', 'árbol', 'testigo', 'Testiga', 'ocular', 'los testigos', 'ámbito de los testigos', 'ex testigo'),
    familias: [familia('testigo', 'testigos'), familia('testigos', 'Testiga'), familia('Testiga', 'ex testigo')],
    expresiones: ['testigos oculares', 'los testigos', 'ámbito de los testigos'].map((x) => expresion(x, 'testigos')).concat(expresion('testigos oculares', 'ocular')),
    versiculos: [
      versiculo('testigos', '2'),
      versiculo('ocular', '2', { otraForma: true }),
      versiculo('árbol', '2'),
      versiculo('testigo', '10'),
      versiculo('testigo', '3', { borradoEn: 20 }),
      versiculo('ocular', '2', { capitulo: 2 }),
    ],
  })

  it('la familia y las expresiones, de la A a la Z', () => {
    expect(nombres(familiaDe('testigos', datos))).toEqual(['ex testigo', 'Testiga', 'testigo'])
    expect(familiaDe('árbol', datos)).toEqual([])
    expect(nombres(expresionesDe('testigos', datos))).toEqual(['ámbito de los testigos', 'los testigos', 'testigos oculares'])
    expect(expresionesDe('testigo', datos)).toEqual([])
  })

  it('los términos de cada versículo de un capítulo, de la A a la Z y en qué forma están', () => {
    const corto = (capitulo: number) =>
      [...terminosDe('lucas', capitulo, datos)].map(([v, suyos]) => [v, ...suyos.map((x) => `${x.termino.nombre}${x.otraForma ? ' (otra forma)' : ''}`)])
    expect(corto(1)).toEqual([
      ['2', 'árbol', 'ocular (otra forma)', 'testigos'],
      ['10', 'testigo'],
    ])
    expect(corto(2)).toEqual([['2', 'ocular']])
    expect(corto(3)).toEqual([])
  })

  it('las familias saben quién está en la papelera, pero en uso: su familia no se puede cambiar', () => {
    const enUso = con({
      terminos: [borrada(termino('lago', { nombre: 'lago' }), 20), termino('lagos', { nombre: 'lagos' })],
      definiciones: [documentada('d'), documentada('e')],
      enlaces: [enlace('d', 'lago', { actualizadoEn: 30 }), enlace('e', 'lagos')],
    })
    expect(['d', 'e'].map((id) => familias(enUso).casillas(null, id).map((c) => [c.nombre, c.enUso]))).toEqual([[['lago', true]], [['lagos', false]]])
    expect(familias(enUso).alUnir('lago', 'lagos').sePuede).toBe(false)
  })
})

describe('dos términos con el mismo enlace', () => {
  it('se dan los dos, siempre en el mismo orden, y cada uno tiene además el suyo', () => {
    const datos = con({ terminos: [termino('t2', { nombre: 'sion' }), termino('t1', { nombre: 'Sión' }), termino('t0', { nombre: 'SION', creadoEn: 20 })] })
    for (const x of [datos, conCrudo(alReves(datos.foto.crudo))]) {
      // Primero, los que se crearon antes; y si es a la vez, por su identificador.
      expect(ids(terminosDeSlug('sion', x))).toEqual(['t1', 't2', 't0'])
      expect(ids(terminosDeSlug('Sión', x))).toEqual(['t1', 't2', 't0'])
      expect(ids(terminosDeSlug('t2', x))).toEqual(['t2'])
      expect(ids(indice(x).terminos)).toEqual(['t1', 't2', 't0'])
      expect(indice(x).terminos.map((t) => slugDe(t, x))).toEqual(['t1', 't2', 't0'])
    }
  })
})

describe('lo pendiente', () => {
  /** A las doce de ese día de mayo, en este aparato. */
  const elDia = (dia: number, hora = 12, minuto = 0) => new Date(2026, 4, dia, hora, minuto).getTime()
  const verificada = (cambios: Partial<Definicion>) => documentada('v', { estado: 'verificada', fechaVerificacion: '2026-05-10', cotejadaCon: 'Edición Inventada', ...cambios })

  it('sin definir, los que no tienen ninguna documentada: también los que solo las tienen a medias', () => {
    const datos = con({
      terminos: palabras('lago', 'charca', 'árbol'),
      definiciones: [documentada('d'), definicion('b')],
      enlaces: [enlace('d', 'lago'), enlace('b', 'charca')],
    })
    expect(nombres(pendientes(datos).sinDefinir)).toEqual(['árbol', 'charca'])
    expect(nombres(terminosQueFaltan(datos))).toEqual(['árbol', 'charca'])
    expect(nombres(indice(datos).terminosSinDefiniciones)).toEqual(['árbol'])
    // Lo que cuenta la pantalla de Borradores: el borrador y el término que no tiene nada.
    expect(cuentaPendientes(indice(datos))).toBe(2)
  })

  it('sin versículo, los que no tienen ninguno puesto; en otra forma también vale', () => {
    const datos = con({
      terminos: palabras('lago', 'lagos', 'charca', 'árbol'),
      versiculos: [versiculo('lago', '1'), versiculo('lagos', '1', { otraForma: true }), versiculo('charca', '1', { borradoEn: 20 })],
    })
    expect(nombres(pendientes(datos).sinVersiculo)).toEqual(['árbol', 'charca'])
  })

  it('por cotejar: las que lo dicen y las «Verificada» editadas otro día; cada una una vez, y también si están a medias', () => {
    const datos = con({
      terminos: palabras('lagos', 'lago', 'charca'),
      definiciones: [
        documentada('por cotejar', { estado: 'por-cotejar' }),
        documentada('sin verificar'),
        { ...verificada({ actualizadoEn: elDia(12) }), id: 'editada después' },
        { ...verificada({ actualizadoEn: elDia(10) }), id: 'cotejada' },
        definicion('a medias', { estado: 'por-cotejar' }),
        borrada(documentada('en la papelera', { estado: 'por-cotejar' }), 20),
      ],
      enlaces: [
        ...['por cotejar', 'sin verificar', 'cotejada', 'en la papelera'].map((d) => enlace(d, 'lago')),
        enlace('por cotejar', 'lagos'),
        enlace('editada después', 'lagos'),
        enlace('a medias', 'charca'),
      ],
    })
    expect(pendientes(datos).porCotejar.map((x) => [x.definicion.id, x.editadaDespues, ...nombres(x.terminos)])).toEqual([
      ['por cotejar', false, 'lago', 'lagos'],
      ['editada después', true, 'lagos'],
      ['a medias', false, 'charca'],
    ])
    expect(deBorradores(pendientes(datos).borradores)).toEqual(['a medias'])
  })

  it('una «Verificada» se señala desde el día siguiente al de su cotejo, con los días de este aparato', () => {
    // Aquí, la medianoche de Madrid no es la de la hora universal.
    vi.stubEnv('TZ', 'Europe/Madrid')
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(10, 0, 1) }))).toBe(false)
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(10, 23, 59) }))).toBe(false)
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(11, 0, 1) }))).toBe(true)
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(9) }))).toBe(false)
  })

  it('lo que cuenta es cuándo cambió lo cotejado; si no consta, cuándo cambió cualquier cosa', () => {
    // Después del cotejo solo se le puso una nota.
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(20), contenidoEn: elDia(9) }))).toBe(false)
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(20), contenidoEn: elDia(15) }))).toBe(true)
    // Solo las «Verificada», y si se sabe qué día se cotejaron.
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(20), estado: 'por-cotejar' }))).toBe(false)
    expect(editadaDespuesDelCotejo(verificada({ actualizadoEn: elDia(20), fechaVerificacion: '' }))).toBe(false)
  })
})

describe('se calcula una vez, mientras los datos no cambien', () => {
  const deTodo = [consultas, indice, familias, pendientes, terminosQueFaltan, citas, parecidos.terminos, parecidos.autores, parecidos.obras]

  it('guardar un ajuste no lo rehace; cambiar los datos, sí', async () => {
    const repo = await abrir()
    const { termino: t } = await conDatos(repo)
    const antes = deTodo.map((f) => f(repo))
    const tipos = parecidos.tiposDocumento(repo)
    await repo.guardarAjuste('ajuste-de-prueba', 'valor inventado')
    expect(deTodo.map((f, i) => f(repo) === antes[i])).toEqual(deTodo.map(() => true))
    expect(parecidos.tiposDocumento(repo)).toBe(tipos)
    await repo.hacer(ponerVersiculo(t.id, { libro: 'lucas', capitulo: 1, versiculo: '2' }, false))
    expect(deTodo.map((f, i) => f(repo) === antes[i])).toEqual(deTodo.map(() => false))
    expect(pendientes(repo).sinVersiculo).toEqual([])
  })

  it('se puede preguntar cómo quedaría todo antes de hacerlo, y lo de ahora no cambia', async () => {
    const repo = await abrir()
    const { termino: t, definicion: d } = await conDatos(repo)
    const plan = repo.preparar(mandarAPapelera('definiciones', d.id))
    expect(datosDe(t.id, { foto: plan.despues }).definiciones).toBe('sin definir')
    expect(datosDe(t.id, repo).definiciones).toBe('1 definición')
    await repo.hacer(plan)
    expect(datosDe(t.id, repo).definiciones).toBe('sin definir')
    // Lo que se guardó de antes sigue contando lo de antes.
    expect(datosDe(t.id, { foto: plan.antes }).definiciones).toBe('1 definición')
  })
})

describe('qué términos dejan de estar definidos con un cambio', () => {
  /** Dos términos con una definición en común; «lagos» tiene además otra. */
  const aparato = () =>
    new Aparato(
      crudoCon({
        ...DOCUMENTO,
        terminos: palabras('lagos', 'lago', 'charca'),
        definiciones: [documentada('común'), documentada('de lagos'), definicion('a medias')],
        enlaces: [enlace('común', 'lago'), enlace('común', 'lagos'), enlace('común', 'charca'), enlace('de lagos', 'lagos'), enlace('a medias', 'charca')],
      }),
    )
  const conElCambio = (hacer: (a: Aparato) => void) => {
    const a = aparato()
    const antes = a.foto
    hacer(a)
    return nombres(dejanDeEstarDefinidos({ antes, despues: a.foto }))
  }

  it('al mandar una definición a la papelera, los que no tenían otra; tener borradores no cuenta', () => {
    expect(conElCambio((a) => a.hacer(mandarAPapelera('definiciones', 'común')))).toEqual(['charca', 'lago'])
    expect(conElCambio((a) => a.hacer(mandarAPapelera('definiciones', 'de lagos')))).toEqual([])
  })

  it('al quitarla de un término, ese; y si deja de estar documentada, los de todos sus términos', () => {
    expect(conElCambio((a) => a.hacer(cambiarTerminosDe('común', { poner: [], quitar: ['lago', 'lagos'] })))).toEqual(['lago'])
    const sinObra = { ...definicionVacia('lago'), cita: 'Cita ficticia.', terminos: ['lago', 'lagos', 'charca'].map((id) => ({ id, preferida: false })) }
    expect(conElCambio((a) => a.guardar('definiciones', 'común', sinObra))).toEqual(['charca', 'lago'])
  })

  it('un término que se manda a la papelera no «queda sin definir»: ya no está', () => {
    expect(conElCambio((a) => a.hacer(mandarAPapelera('terminos', 'lago')))).toEqual([])
  })

  it('se nombran como quedan', () => {
    const cambio = gestoDeFormulario((e) => {
      guardarTerminoEn(e, 'lago', { nombre: 'laguna', variantes: [] })
      guardarDefinicionEn(e, 'común', { ...definicionVacia('lago'), cita: 'Cita ficticia.' })
    })
    expect(conElCambio((a) => a.hacer(cambio))).toEqual(['charca', 'laguna'])
  })
})

describe('ayudas para no repetir', () => {
  const datos = con({
    terminos: [
      termino('t1', { nombre: 'Tentación', variantes: ['temptatio'] }),
      termino('t2', { nombre: 'tentaciones' }),
      borrada(termino('t3', { nombre: 'charca' }), 20),
    ],
    familias: [familia('t1', 't2')],
    autores: [autor('a', { nombre: 'Autor Ficticio' }), borrada(autor('b', { nombre: 'Autora Borrada' }), 20)],
    obras: [
      obra('o', { titulo: 'Carta Inventada', autorId: 'a', tipoDocumento: 'Carta de prueba', fecha: { precision: 'anio', anio: 1900 }, url: 'https://ejemplo.invalid/o' }),
      obra('p', { titulo: 'Tratado Inventado' }),
    ],
    definiciones: [documentada('d', { cita: 'Una cita inventada, de prueba.' }), borrada(documentada('e', { cita: 'Otra cita que ya no está.' }), 20)],
    enlaces: [enlace('d', 't2'), enlace('e', 't1')],
  })
  const repo = { ...datos, listas: { tiposAutor: [], tiposDocumento: ['Homilía'] } }
  const ayudas = { terminos: parecidos.terminos(datos), autores: parecidos.autores(datos), obras: parecidos.obras(datos) }

  it('términos, también por sus variantes; autores; y documentos, con su autor', () => {
    expect(ayudas.terminos('tentacion').map((p) => [p.id, p.nombre])).toEqual([['t1', 'Tentación']])
    expect(ayudas.terminos('Temptatio').map((p) => [p.id, p.nombre])).toEqual([['t1', 'temptatio']])
    expect(ayudas.autores('autor fictício').map((p) => p.id)).toEqual(['a'])
    expect(ayudas.obras('Carta inventada', { autor: 'Autor Ficticio' }).map((p) => [p.id, p.autor])).toEqual([['o', 'Autor Ficticio']])
    expect(ayudas.obras('Tratado inventado').map((p) => [p.id, p.autor])).toEqual([['p', '']])
    // Lo que está en la papelera no se ofrece.
    expect(ayudas.terminos('charca')).toEqual([])
    expect(ayudas.autores('Autora Borrada')).toEqual([])
  })

  it('un documento es el mismo si también lo son su tipo y su fecha; si falta algo, se pregunta, y siempre se dice de cuándo es', () => {
    const el = { autor: 'Autor Ficticio', tipo: 'Carta de prueba', fecha: '1900' }
    const frases = (nombre: string, ademas: object) => ayudas.obras(nombre, ademas).map((p) => [p.seguro, p.frase])
    expect(frases('carta inventada', el)).toEqual([[true, 'Ya tienes «Carta Inventada», de Autor Ficticio (1900).']])
    for (const distinto of [{ tipo: '' }, { tipo: 'Homilía' }, { fecha: '' }, { fecha: '1901' }])
      expect(frases('carta inventada', { ...el, ...distinto })).toEqual([[false, 'Ya tienes «Carta Inventada», de Autor Ficticio (1900). ¿Es el mismo?']])
    expect(frases('tratado inventado', el)).toEqual([[false, 'Ya tienes «Tratado Inventado», sin autor ni fecha. ¿Es el mismo?']])
  })

  it('tipos de documento: los de la lista y los que ya se usan; si cambia la lista, se mira la nueva', () => {
    const buscar = parecidos.tiposDocumento(repo)
    expect(buscar('homilia').map((p) => p.id)).toEqual(['Homilía'])
    expect(buscar('carta de Prueba').map((p) => p.id)).toEqual(['Carta de prueba'])
    const conOtra = { ...datos, listas: { tiposAutor: [], tiposDocumento: ['Sermón'] } }
    expect(parecidos.tiposDocumento(conOtra)('homilia')).toEqual([])
    expect(parecidos.tiposDocumento(conOtra)('sermon').map((p) => p.id)).toEqual(['Sermón'])
  })

  it('citas repetidas: dónde está la que ya hay, sin contar lo que está en la papelera', () => {
    const buscar = citas(datos)
    expect(buscar('una cita inventada de prueba', { terminoId: 't1' }).map((r) => [r.definicionId, r.donde, r.terminos])).toEqual([['d', 'familia', ['t2']]])
    expect(buscar('una cita inventada de prueba', { terminoId: 't2', obraId: 'p' })[0]?.frase).toContain('Carta Inventada')
    expect(buscar('otra cita que ya no está', { terminoId: 't1' })).toEqual([])
  })
})
