/**
 * Familias y expresiones, con las «Consultas» de verdad: qué se ofrece con casillas, qué definiciones son de su familia, qué se dice antes
 * de unir o separar, y que lo dicho sea lo que hacen después los gestos. Todo es inventado; «testigos oculares» es el ejemplo del encargo.
 */
import { describe, expect, it } from 'vitest'
import { crearConsultas } from '../../src/datos/nucleo/consultas'
import { claveDeFicha } from '../../src/datos/nucleo/crudo'
import { ensayar } from '../../src/datos/nucleo/escritura'
import { EN_LA_PAPELERA, sacarDeFamilia, unirFamilia } from '../../src/datos/nucleo/gestos'
import type { Calculo, Crudo, EnlaceExpresion, EnlaceFamilia, Termino } from '../../src/datos/nucleo/tipos'
import { vista } from '../../src/datos/nucleo/vista'
import { crearFamilias, esExpresion, type Anuncio, type Familias } from '../../src/dominio/familias'
import { borrada, crudoCon, definicion, enlace, expresion, familia, marca, termino, versiculo } from './nucleo/ayudas'
import { contador } from './nucleo/ayudas-gestos'
import { ver } from './nucleo/ayudas-vista'
import { crearAzar, segunPeso, type Azar } from './nucleo/banco/azar'

/** Como lo hará una pantalla: las consultas, y cómo es cada término que se ve. */
function familiasDe({ visto, derivado }: Calculo, consultas = crearConsultas({ visto, derivado })): Familias {
  return crearFamilias(consultas, (id) => {
    const t = visto.terminos.get(id)
    return t?.borradoEn === null ? { nombre: t.nombre, enUso: derivado.porNecesidad.has(claveDeFicha('terminos', id)) } : undefined
  })
}

/** Términos que se llaman como su identificador: así las pruebas se leen. */
const palabras = (...nombres: string[]): Termino[] => nombres.map((nombre) => termino(nombre, { nombre }))
const familiasCon = (cosas: Parameters<typeof crudoCon>[0]): Familias => familiasDe(ver(crudoCon(cosas)))

/** «testigo», «testigos» y «testiga» son familia; «lago» y «lagos», otra. */
const TERMINOS = ['testigo', 'testigos', 'testiga', 'lago', 'lagos', 'solitaria', 'testigos oculares', 'ocular']
const LAZOS = [familia('testigos', 'testigo'), familia('testigo', 'testiga'), familia('lago', 'lagos')]
const EXPRESIONES = [expresion('testigos oculares', 'testigos'), expresion('testigos oculares', 'ocular')]
const normal = (cosas: Parameters<typeof crudoCon>[0] = {}): Familias =>
  familiasCon({ terminos: palabras(...TERMINOS), familias: LAZOS, expresiones: EXPRESIONES, ...cosas })

const seDice = (anuncio: Anuncio | null): string | undefined => anuncio?.frase

describe('qué es una expresión', () => {
  it('dos palabras o más, estén separadas por lo que estén: lo mismo que al añadir palabras desde un versículo', () => {
    for (const nombre of ['testigos oculares', 'lago de la rana', 'físico-químico', 'l’astro']) expect(esExpresion(nombre), nombre).toBe(true)
    for (const nombre of ['testigo', 'lago 3', '3 lagos', '«lago»', 'la\u00adgo', 'la\u200bgo', 'la\u3164go', '', '3']) expect(esExpresion(nombre), nombre).toBe(false)
  })
})

describe('las casillas', () => {
  /** «[x] lago» si va marcada; con «+» si no es de su familia. */
  const corto = (familias: Familias, ...de: Parameters<Familias['casillas']>): string[] =>
    familias.casillas(...de).map((c) => `[${c.marcada ? 'x' : ' '}] ${c.nombre}${c.aparte ? ' +' : ''}${c.enUso ? ' (en uso)' : ''}`)

  it('al empezar: primero el término desde el que se trabaja, marcado; después su familia por orden alfabético, sin marcar', () => {
    expect(normal().casillas('testigos')).toEqual([
      { terminoId: 'testigos', nombre: 'testigos', marcada: true, aparte: false, enUso: false },
      { terminoId: 'testiga', nombre: 'testiga', marcada: false, aparte: false, enUso: false },
      { terminoId: 'testigo', nombre: 'testigo', marcada: false, aparte: false, enUso: false },
    ])
    expect(corto(normal(), 'solitaria')).toEqual(['[x] solitaria'])
  })

  it('una expresión no sale entre las formas de sus palabras, ni ellas en la suya', () => {
    expect(corto(normal(), 'testigos oculares')).toEqual(['[x] testigos oculares'])
    expect(corto(normal(), 'testigos').join()).not.toContain('oculares')
  })

  it('al corregir: marcados los que ya la tienen, y solo esos', () => {
    const familias = normal({ definiciones: [definicion('d1'), definicion('d2')], enlaces: [enlace('d1', 'testigo'), enlace('d1', 'testiga'), enlace('d2', 'lago')] })
    expect(corto(familias, 'testigo', 'd1')).toEqual(['[x] testigo', '[x] testiga', '[ ] testigos'])
    // Desde la ficha de otro de la familia, que la enseña como «De su familia»: sale el primero, sin marcar.
    expect(corto(familias, 'testigos', 'd1')).toEqual(['[ ] testigos', '[x] testiga', '[x] testigo'])
  })

  it('al corregir: los que ya la tienen y no son de su familia salen al final, marcados y aparte', () => {
    const familias = normal({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 'testigo'), enlace('d1', 'solitaria'), enlace('d1', 'lago')] })
    expect(corto(familias, 'testigo', 'd1')).toEqual(['[x] testigo', '[ ] testiga', '[ ] testigos', '[x] lago +', '[x] solitaria +'])
    // Por orden alfabético, no en el orden en que se enlazaron.
    const alReves = familiasCon({
      terminos: [termino('t1', { nombre: 'sapo' }), termino('t2', { nombre: 'lago' })],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2')],
    })
    expect(corto(alReves, null, 'd1')).toEqual(['[x] lago', '[x] sapo'])
  })

  it('al corregir sin venir de ningún término: primero los que la tienen, después los demás de sus familias', () => {
    const familias = normal({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 'testigo'), enlace('d1', 'lago')] })
    expect(corto(familias, null, 'd1')).toEqual(['[x] lago', '[x] testigo', '[ ] lagos', '[ ] testiga', '[ ] testigos'])
    expect(corto(familias, null)).toEqual([])
  })

  it('el que está en la papelera hace de puente, pero no sale; el que está «en uso», solo donde ya la tiene, para que se vea', () => {
    const cosas = {
      terminos: [...palabras('testigos', 'testiga'), borrada(termino('testigo', { nombre: 'testigo' }), 20)],
      familias: [familia('testigos', 'testigo'), familia('testigo', 'testiga')],
      definiciones: [definicion('d1'), definicion('d2')],
    }
    expect(corto(familiasCon({ ...cosas, enlaces: [enlace('d1', 'testigos')] }), 'testigos', 'd1')).toEqual(['[x] testigos', '[ ] testiga'])
    // Se puso en «testigo» después de borrarlo: por ella se sigue viendo, sin entrar en la familia.
    const conPrueba = familiasCon({ ...cosas, enlaces: [enlace('d1', 'testigo', { actualizadoEn: 30 }), enlace('d2', 'testiga')] })
    expect(corto(conPrueba, 'testigos')).toEqual(['[x] testigos', '[ ] testiga'])
    expect(corto(conPrueba, 'testigos', 'd1')).toEqual(['[ ] testigos', '[ ] testiga', '[x] testigo + (en uso)'])
    expect(corto(conPrueba, 'testigo', 'd1')).toEqual(['[x] testigo (en uso)'])
    // Ni aunque se venga de él: a algo que está en la papelera no se le ofrece otra definición.
    expect(corto(conPrueba, 'testigo')).toEqual([])
    expect(corto(conPrueba, 'testigo', 'd2')).toEqual(['[x] testiga +'])
  })

  it('desde uno que ya no se ve no se ofrece nada, salvo donde está ya la definición', () => {
    const familias = familiasCon({
      terminos: [borrada(termino('lago', { nombre: 'lago' }), 20), ...palabras('lagos', 'testigo')],
      familias: [familia('lago', 'lagos')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'testigo')],
    })
    expect(corto(familias, 'lago')).toEqual([])
    expect(corto(familias, 'no-existe')).toEqual([])
    expect(corto(familias, 'lago', 'd1')).toEqual(['[x] testigo +'])
  })

  it('por orden alfabético en español, y dos que se llaman igual, siempre en el mismo orden', () => {
    const nombres = ['ñu', 'nube', 'Ola', 'ábaco', 'zorro']
    const terminos = [...palabras('eje', ...nombres), termino('b', { nombre: 'nube' }), termino('a', { nombre: 'nube' })]
    const lazos = [...nombres, 'a', 'b'].map((x) => familia('eje', x))
    // Da igual de cuál se pregunte primero.
    for (const primero of ['eje', 'b', 'nube']) {
      const familias = familiasCon({ terminos, familias: lazos })
      familias.casillas(primero)
      expect(familias.casillas('eje').map((c) => c.terminoId), primero).toEqual(['eje', 'ábaco', 'a', 'b', 'nube', 'ñu', 'Ola', 'zorro'])
    }
  })
})

describe('las definiciones de una ficha', () => {
  const familias = normal({
    definiciones: ['d1', 'd2', 'd3', 'd4', 'd5'].map((d) => definicion(d)),
    enlaces: [
      enlace('d1', 'testigo'),
      enlace('d2', 'testigo'), enlace('d2', 'testigos'),
      enlace('d3', 'testigos'), enlace('d3', 'testiga'),
      enlace('d4', 'testigos oculares'),
      enlace('d5', 'testiga'), enlace('d5', 'lago'),
    ],
  })

  it('primero las suyas y aparte las de su familia, cada una una sola vez y diciendo de cuáles son', () => {
    expect(familias.definicionesDe('testigo')).toEqual({ suyas: ['d1', 'd2'], deSuFamilia: [{ id: 'd3', de: ['testiga', 'testigos'] }, { id: 'd5', de: ['testiga'] }] })
    expect(familias.definicionesDe('testigos')).toEqual({ suyas: ['d2', 'd3'], deSuFamilia: [{ id: 'd5', de: ['testiga'] }, { id: 'd1', de: ['testigo'] }] })
  })

  it('las de una expresión no son de la familia de sus palabras, ni al revés', () => {
    expect(familias.definicionesDe('testigos oculares')).toEqual({ suyas: ['d4'], deSuFamilia: [] })
    expect(familias.definicionesDe('ocular')).toEqual({ suyas: [], deSuFamilia: [] })
  })

  it('ninguna se queda fuera ni sale dos veces, se mire la que se mire', () => {
    for (const t of ['testigo', 'testigos', 'testiga']) {
      const { suyas, deSuFamilia } = familias.definicionesDe(t)
      expect([...suyas, ...deSuFamilia.map((d) => d.id)].sort(), t).toEqual(['d1', 'd2', 'd3', 'd5'])
    }
  })

  it('un término sin familia, o que no se ve, no tiene ninguna de su familia', () => {
    expect(familias.definicionesDe('solitaria')).toEqual({ suyas: [], deSuFamilia: [] })
    expect(familias.definicionesDe('no-existe')).toEqual({ suyas: [], deSuFamilia: [] })
  })
})

describe('las cuentas de cada fila de una lista', () => {
  const enlaces = [
    enlace('d1', 'testigo'), enlace('d2', 'testigo'), enlace('d2', 'testigos'), enlace('d3', 'testigos'), enlace('d4', 'testigos'), enlace('d4', 'testiga'),
  ]
  const familias = normal({ definiciones: ['d1', 'd2', 'd3', 'd4'].map((d) => definicion(d)), enlaces })

  it('las suyas documentadas, sus borradores y las documentadas que solo tiene su familia', () => {
    const cuentaDe = familias.contar((d) => d !== 'd3')
    expect(cuentaDe('testigo')).toEqual({ documentadas: 2, borradores: 0, enSuFamilia: 1 })
    expect(cuentaDe('testigos')).toEqual({ documentadas: 2, borradores: 1, enSuFamilia: 1 })
    expect(cuentaDe('testiga')).toEqual({ documentadas: 1, borradores: 0, enSuFamilia: 2 })
    expect(cuentaDe('lago')).toEqual({ documentadas: 0, borradores: 0, enSuFamilia: 0 })
  })

  it('dice lo mismo que la ficha', () => {
    const documentada = (d: string) => d !== 'd2'
    const cuentaDe = familias.contar(documentada)
    for (const t of TERMINOS) {
      const { suyas, deSuFamilia } = familias.definicionesDe(t)
      expect(cuentaDe(t), t).toEqual({
        documentadas: suyas.filter(documentada).length,
        borradores: suyas.filter((d) => !documentada(d)).length,
        enSuFamilia: deSuFamilia.filter((d) => documentada(d.id)).length,
      })
    }
  })
})

describe('las expresiones', () => {
  it('en cuáles aparece, y en cuáles aparece otra forma suya', () => {
    const familias = normal({
      terminos: palabras(...TERMINOS, 'buen testigo', 'testigos del lago'),
      expresiones: [...EXPRESIONES, expresion('testigos del lago', 'testigos'), expresion('testigos del lago', 'lago'), expresion('buen testigo', 'testigo')],
    })
    expect(familias.expresionesDe('testigos')).toEqual({ suyas: ['testigos del lago', 'testigos oculares'], deSuFamilia: [{ id: 'buen testigo', de: ['testigo'] }] })
    expect(familias.expresionesDe('ocular')).toEqual({ suyas: ['testigos oculares'], deSuFamilia: [] })
    expect(familias.expresionesDe('solitaria')).toEqual({ suyas: [], deSuFamilia: [] })
  })

  it('una expresión no sale en su propia ficha, aunque otro aparato la metiera en la familia de una palabra suya', () => {
    const familias = normal({ familias: [familia('testigos', 'testigo'), familia('testigos', 'testigos oculares')] })
    expect(familias.expresionesDe('testigos oculares')).toEqual({ suyas: [], deSuFamilia: [] })
    expect(familias.expresionesDe('testigos')).toEqual({ suyas: ['testigos oculares'], deSuFamilia: [] })
    expect(familias.expresionesDe('testigo')).toEqual({ suyas: [], deSuFamilia: [{ id: 'testigos oculares', de: ['testigos'] }] })
  })

  it('las palabras que la forman, en el orden en que se leen en ella', () => {
    const formadaPor = (nombre: string, ...suyas: string[]): readonly string[] =>
      familiasCon({ terminos: palabras(nombre, ...suyas), expresiones: suyas.map((p) => expresion(nombre, p)) }).palabrasDe(nombre)
    expect(formadaPor('testigos oculares', 'oculares', 'testigos')).toEqual(['testigos', 'oculares'])
    // Si no se creó la palabra pero sí su otra forma, la expresión está enlazada con esa.
    expect(formadaPor('testigos oculares', 'ocular', 'testigos')).toEqual(['testigos', 'ocular'])
    expect(formadaPor('Zorros y Árboles', 'árboles', 'zorro')).toEqual(['zorro', 'árboles'])
    expect(formadaPor('jóvenes zorros', 'joven', 'zorro')).toEqual(['joven', 'zorro'])
    expect(formadaPor('joven zorro', 'jóvenes', 'zorro')).toEqual(['jóvenes', 'zorro'])
    // Las tildes deciden si están las dos; si no, vale la que se le parezca.
    expect(formadaPor('público que publicó', 'publicó', 'público')).toEqual(['público', 'publicó'])
    expect(formadaPor('zorro ágil', 'agil', 'zorro')).toEqual(['zorro', 'agil'])
    expect(formadaPor('ágil zorro', 'agil', 'zorro')).toEqual(['agil', 'zorro'])
    // La que no se reconoce, al final; no se pierde ninguna.
    expect(formadaPor('zorro azul', 'azul', 'barca', 'zorro')).toEqual(['zorro', 'azul', 'barca'])
    expect(normal().palabrasDe('testigo')).toEqual([])
  })
})

describe('unir dos familias: lo que se dice antes', () => {
  it('quiénes quedarán juntas: las de una y las de la otra', () => {
    const familias = familiasCon({ terminos: palabras('testigo', 'testigos', 'testiga', 'testigas'), familias: [familia('testigo', 'testigos')] })
    expect(familias.alUnir('testigo', 'testiga')).toEqual({ sePuede: true, grupos: [['testigo', 'testigos', 'testiga']], frase: '«testigo», «testigos» y «testiga» quedarán juntas.' })
    expect(familias.alUnir('testiga', 'testigos')).toEqual({ sePuede: true, grupos: [['testiga', 'testigos', 'testigo']], frase: '«testiga», «testigos» y «testigo» quedarán juntas.' })
    expect(seDice(familias.alUnir('testiga', 'testigas'))).toBe('«testiga» y «testigas» quedarán juntas.')
  })

  it('con «e» si toca', () => {
    expect(seDice(familiasCon({ terminos: palabras('ínsula', 'isla') }).alUnir('ínsula', 'isla'))).toBe('«ínsula» e «isla» quedarán juntas.')
  })

  it('consigo misma, o si ya lo son, no hay nada que unir', () => {
    expect(normal().alUnir('lago', 'lago')).toEqual({ sePuede: false, frase: 'Es el mismo término: elige otro.' })
    expect(normal().alUnir('testigos', 'testiga')).toEqual({ sePuede: false, frase: '«testigos» y «testiga» ya son de la misma familia.' })
  })

  it('una palabra con una expresión, no, y se dice por qué; da igual desde cuál', () => {
    const frase = '«testigos oculares» es una expresión, no otra forma de «lago»: no puede entrar en su familia.'
    expect(normal().alUnir('lago', 'testigos oculares')).toEqual({ sePuede: false, frase })
    expect(normal().alUnir('testigos oculares', 'lago')).toEqual({ sePuede: false, frase })
  })

  it('si la palabra ya está enlazada con ella, se dice también', () => {
    const frase = '«testigos oculares» es una expresión, no otra forma de «ocular»: no puede entrar en su familia. Ya están enlazadas: cada una sale en la ficha de la otra.'
    expect(normal().alUnir('ocular', 'testigos oculares')).toEqual({ sePuede: false, frase })
    expect(normal().alUnir('testigos oculares', 'ocular')).toEqual({ sePuede: false, frase })
  })

  it('dos expresiones sí pueden ser formas de la misma', () => {
    const familias = familiasCon({ terminos: palabras('lago azul', 'lagos azules') })
    expect(seDice(familias.alUnir('lago azul', 'lagos azules'))).toBe('«lago azul» y «lagos azules» quedarán juntas.')
  })

  it('tampoco por el camino: si en una de las dos familias hay ya una expresión, primero hay que sacarla', () => {
    const mezclada = [familia('lago', 'lagos'), familia('lago', 'lago azul')]
    const familias = familiasCon({ terminos: palabras('lago', 'lagos', 'lago azul', 'lago verde', 'laguna'), familias: mezclada })
    const frase = 'Antes hay que sacar «lago azul» de su familia: es una expresión, y las demás no.'
    expect(familias.alUnir('laguna', 'lagos')).toEqual({ sePuede: false, frase })
    expect(familias.alUnir('lagos', 'laguna')).toEqual({ sePuede: false, frase })
    expect(seDice(familias.alUnir('lago azul', 'lago verde'))).toBe('Antes hay que sacar «lago» y «lagos» de su familia: no son expresiones, y las demás sí.')
    const conDos = familiasCon({ terminos: palabras('lago', 'lago azul', 'isla verde', 'laguna'), familias: [familia('lago', 'lago azul'), familia('laguna', 'isla verde')] })
    expect(seDice(conDos.alUnir('lago', 'laguna'))).toBe('Antes hay que sacar «isla verde» y «lago azul» de su familia: son expresiones, y las demás no.')
  })

  it('con una que está en la papelera, o que solo se ve «en uso», no', () => {
    const familias = familiasCon({
      terminos: [...palabras('lago'), borrada(termino('lagos', { nombre: 'lagos' }), 20), borrada(termino('laguna', { nombre: 'laguna' }), 20)],
      versiculos: [versiculo('laguna', '1', { actualizadoEn: 30 })],
    })
    expect(familias.alUnir('lago', 'laguna')).toEqual({ sePuede: false, frase: '«laguna» está en la papelera: restáurala antes.' })
    expect(familias.alUnir('laguna', 'lago')).toEqual({ sePuede: false, frase: '«laguna» está en la papelera: restáurala antes.' })
    expect(familias.alUnir('lago', 'lagos')).toEqual({ sePuede: false, frase: 'Esa palabra ya no está: puede que se borrara en otra pestaña.' })
  })
})

describe('sacar a una de su familia: lo que se dice antes', () => {
  it('ella se queda sola y las demás siguen juntas', () => {
    expect(normal().alSacar('testigo')).toEqual({
      sePuede: true,
      grupos: [['testigo'], ['testiga', 'testigos']],
      frase: '«testigo» quedará sola. «testiga» y «testigos» seguirán juntas.',
    })
  })

  it('si eran dos, las dos se quedan solas', () => {
    expect(normal().alSacar('lagos')).toEqual({ sePuede: true, grupos: [['lagos'], ['lago']], frase: '«lagos» y «lago» dejarán de estar juntas.' })
  })

  it('si no tiene familia, o está en la papelera, no hay de dónde sacarla', () => {
    expect(normal().alSacar('solitaria')).toEqual({ sePuede: false, frase: '«solitaria» no tiene familia.' })
    expect(normal().alSacar('no-existe')).toEqual({ sePuede: false, frase: 'Esa palabra ya no está: puede que se borrara en otra pestaña.' })
  })
})

describe('cambiarle el nombre a una que tiene familia', () => {
  it('si con el nombre nuevo es una expresión, deja su familia de palabras, y se dice cuál', () => {
    expect(normal().alRenombrar('testigo', 'testigo falso')).toEqual({
      sePuede: true,
      grupos: [['testigo'], ['testiga', 'testigos']],
      frase: 'Con ese nombre es una expresión: dejará de estar junto a «testiga» y «testigos».',
    })
  })

  it('si sigue siendo una palabra, o no tiene familia, no hay nada que decir', () => {
    expect(normal().alRenombrar('testigo', 'testimonio')).toBeNull()
    expect(normal().alRenombrar('solitaria', 'casa solitaria')).toBeNull()
    expect(normal().alRenombrar('no-existe', 'casa solitaria')).toBeNull()
  })

  it('de expresión a palabra pasa lo mismo, al revés', () => {
    const familias = familiasCon({ terminos: palabras('lago azul', 'lagos azules'), familias: [familia('lago azul', 'lagos azules')] })
    expect(seDice(familias.alRenombrar('lago azul', 'laguna'))).toBe('Con ese nombre ya no es una expresión: dejará de estar junto a «lagos azules».')
    expect(familias.alRenombrar('lago azul', 'lago celeste')).toBeNull()
  })

  it('si ya estaba mezclada, no se avisa al arreglarla, ni de lo que no cambia', () => {
    const familias = familiasCon({ terminos: palabras('lago', 'lago azul'), familias: [familia('lago', 'lago azul')] })
    expect(familias.alRenombrar('lago azul', 'lagos')).toBeNull()
    expect(familias.alRenombrar('lago', 'laguna')).toBeNull()
  })
})

describe('con muchos términos', () => {
  it('cada familia se calcula una vez, aunque se pregunte por cada uno de sus términos', () => {
    const grupos = Array.from({ length: 200 }, (_, i) => Array.from({ length: 5 }, (_, j) => `t${i}-${j}`))
    const calculo = vista(crudoCon({
      terminos: grupos.flat().map((t) => termino(t)),
      familias: grupos.flatMap((g) => g.slice(1).map((t, j) => familia(g[j]!, t))),
      definiciones: grupos.map((_, i) => definicion(`d${i}`)),
      enlaces: grupos.map((g, i) => enlace(`d${i}`, g[0]!)),
    }))
    const deVerdad = crearConsultas(calculo)
    let veces = 0
    const familias = familiasDe(calculo, { ...deVerdad, familiaDe: (t) => (veces++, deVerdad.familiaDe(t)) })
    let miradas = 0
    const cuentaDe = familias.contar(() => (miradas++, true))
    for (const t of grupos.flat()) {
      expect(familias.casillas(t)).toHaveLength(5)
      expect(cuentaDe(t).enSuFamilia).toBe(t.endsWith('-0') ? 0 : 1)
      familias.definicionesDe(t)
      familias.alSacar(t)
    }
    expect(veces).toBe(grupos.length)
    expect(miradas, 'cada definición: una por su término y otra por su familia').toBe(2 * grupos.length)
  })
})

describe('lo que se dice es lo que pasa', () => {
  const NOMBRES = ['testigo', 'testigos', 'testiga', 'lago', 'lagos', 'isla', 'islas', 'ola', 'rana', 'lago azul', 'testigos oculares']
  const GRUPOS = 2500

  /** Un grupo al azar: vivos, en la papelera, vaciados, unidos a otro o «en uso», con lazos puestos y quitados. */
  function grupoAlAzar(az: Azar): { crudo: Crudo; ids: string[] } {
    const ids = Array.from({ length: 3 + az.entero(6) }, (_, i) => `t${i}`)
    const terminos: Termino[] = []
    const marcas = []
    const definiciones = []
    const enlaces = []
    const versiculos = []
    for (const id of ids) {
      const ficha = termino(id, { nombre: az.elige(NOMBRES) })
      const estado = segunPeso(az, [['viva', 10], ['papelera', 3], ['tapada', 1], ['vaciada', 1], ['unida', 1], ['en uso', 2]] as const)
      if (estado === 'viva') terminos.push(ficha)
      if (estado === 'papelera') terminos.push(borrada(ficha, 20))
      if (estado === 'unida') terminos.push(borrada(ficha, 20, az.elige(ids.filter((t) => t !== id))))
      if (estado === 'tapada') terminos.push(ficha)
      if (estado === 'tapada' || estado === 'vaciada') marcas.push(marca('terminos', id, 25))
      if (estado === 'en uso') {
        terminos.push(borrada(ficha, 20))
        if (az.prob(0.5)) versiculos.push(versiculo(id, '3', { actualizadoEn: 30 }))
        else {
          definiciones.push(definicion(`d-${id}`))
          enlaces.push(enlace(`d-${id}`, id, { actualizadoEn: 30 }))
        }
      }
    }
    const lazos = new Map<string, EnlaceFamilia>()
    const expresiones = new Map<string, EnlaceExpresion>()
    for (let i = az.entero(ids.length * 2); i > 0; i--) {
      const [a, b] = [az.elige(ids), az.elige(ids)]
      if (a === b) continue
      const lazo = familia(a, b, az.prob(0.2) ? { actualizadoEn: 15, borradoEn: 15 } : {})
      lazos.set(lazo.id, lazo)
      if (az.prob(0.2)) expresiones.set(`${a}~${b}`, expresion(a, b))
    }
    return { crudo: crudoCon({ terminos, marcas, definiciones, enlaces, versiculos, familias: [...lazos.values()], expresiones: [...expresiones.values()] }), ids }
  }

  /** Quién está con quién: cada término → su familia, con él. */
  const deQuien = (calculo: Calculo, ids: readonly string[]): Record<string, string[]> => {
    const consultas = crearConsultas(calculo)
    return Object.fromEntries(ids.map((id) => [id, [id, ...consultas.familiaDe(id)].sort()]))
  }

  it(`al unir y al sacar, en ${GRUPOS} grupos al azar con puentes en la papelera, vaciados, unidos y «en uso»`, () => {
    const salen: Record<string, number> = {}
    const apuntar = (que: string) => (salen[que] = (salen[que] ?? 0) + 1)
    for (let semilla = 1; semilla <= GRUPOS; semilla++) {
      const az = crearAzar(semilla)
      const { crudo, ids } = grupoAlAzar(az)
      const calculo = vista(crudo)
      const familias = familiasDe(calculo)
      const antes = deQuien(calculo, ids)
      const [a, b] = [az.elige(ids), az.elige(ids)]
      const nombre = (id: string) => calculo.visto.terminos.get(id)?.nombre ?? ''

      const gestos = [
        { que: 'unir', anuncio: familias.alUnir(a, b), gesto: unirFamilia(a, b), nombradas: [a, b] },
        { que: 'sacar', anuncio: familias.alSacar(a), gesto: sacarDeFamilia(a), nombradas: [a] },
      ]
      for (const { que, anuncio, gesto, nombradas } of gestos) {
        const hacerlo = () => deQuien(ensayar(crudo, calculo, gesto, 100, contador()).calculo, ids)
        if (!anuncio.sePuede) {
          // Lo que no se puede: o el gesto tampoco lo hace, o no cambiaría nada, o mezclaría palabras y expresiones.
          const motivo = /papelera/.test(anuncio.frase) ? 'en la papelera' : /mismo término|ya no está/.test(anuncio.frase) ? 'no está' : /expresi/.test(anuncio.frase) ? 'mezcla' : 'nada que hacer'
          apuntar(`${que}: ${motivo}`)
          if (motivo === 'en la papelera') expect(hacerlo, `${semilla}`).toThrow(EN_LA_PAPELERA)
          if (motivo === 'no está') expect(hacerlo, `${semilla}`).toThrow()
          if (motivo === 'nada que hacer') expect(hacerlo(), `${semilla}`).toEqual(antes)
          if (motivo === 'mezcla') expect(new Set(hacerlo()[a]!.map((id) => esExpresion(nombre(id)))).size, `${semilla}`).toBe(2)
          continue
        }
        apuntar(`${que}: se puede`)
        const despues = { ...antes }
        for (const grupo of anuncio.grupos) for (const id of grupo) despues[id] = [...grupo].sort()
        expect(hacerlo(), `${que}, semilla ${semilla}`).toEqual(despues)
        // Y lo que se lee nombra a todas, una vez a cada una.
        const comillas = [...anuncio.frase.matchAll(/«([^»]+)»/g)].map((m) => m[1])
        expect(comillas.sort(), `${semilla}`).toEqual(anuncio.grupos.flat().map(nombre).sort())
        expect(anuncio.grupos.flat()).toEqual(expect.arrayContaining(nombradas))
      }
    }
    // Que no se haya probado siempre lo mismo.
    for (const caso of ['unir: se puede', 'unir: en la papelera', 'unir: no está', 'unir: mezcla', 'unir: nada que hacer', 'sacar: se puede', 'sacar: en la papelera', 'sacar: no está', 'sacar: nada que hacer']) {
      expect(salen[caso] ?? 0, `${caso}: ${JSON.stringify(salen)}`).toBeGreaterThan(20)
    }
  })
})
