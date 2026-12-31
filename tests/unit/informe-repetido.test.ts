/**
 * El informe de una importación cuando se vuelve a pedir, después de recargar la app y de hacer más cosas; y el de restaurar una instantánea, que
 * no habla de ninguna copia. Historias cortas, con datos inventados.
 */
import { describe, expect, it } from 'vitest'
import { informeDeRestaurar, informeDesdeLaInstantanea, loDicho, type Informe } from '../../src/datos/informe'
import type { Gesto } from '../../src/datos/nucleo/escritura'
import { mandarAPapelera, ponerVersiculo, quitarVersiculo, reabrirCapitulo, recuperar, restaurar, terminarCapitulo, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import { alImportar, corregir, crear, despuesDe, enTexto, foto, tras, type Importado } from './ayudas-informe'
import { loQueElInformeDiceMal, loQueRepiteMal } from './informe-comprobado'
import { crudoCon, definicion, enlace, obra, termino } from './nucleo/ayudas'
import { retrato, seVe } from './nucleo/banco/retrato'

/** «lago» tiene dos definiciones, d1 y d2; «isla», una, d3. */
const base = crudoCon({
  terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'isla' })],
  obras: [obra('o1', { titulo: 'Carta Inventada' })],
  definiciones: [definicion('d1', { cita: 'Cita uno.', obraId: 'o1' }), definicion('d2', { cita: 'Cita dos.' }), definicion('d3', { cita: 'Cita tres.' })],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d3', 't2')],
})
const borrar = mandarAPapelera
const VACIAR = vaciarPapelera()
const versiculo = (numero: string) => ({ libro: 'lucas', capitulo: 1, versiculo: numero })

/** Lo que dice el informe si después de importar se hace eso y se vuelve a pedir. Lo apuntado pasa por la base de datos, como al recargar. */
function repetir({ informe, antes, despues }: Importado, ...gestos: Gesto[]): Informe {
  const [dicho, momentos] = [structuredClone(loDicho(informe, despues.crudo)), [despues.crudo]]
  for (const gesto of gestos) momentos.push(tras(momentos.at(-1)!, gesto))
  const ahora = foto(momentos.at(-1)!)
  const repetido = informeDesdeLaInstantanea(antes, ahora, { dicho, cambiosDespues: gestos.length > 0 })
  const haVuelto = (clave: string): boolean => momentos.slice(1).some((crudo) => seVe(retrato(foto(crudo).calculo), clave))
  if (gestos.length > 0) expect(loQueRepiteMal(repetido, informe, { antes, alImportar: despues, ahora, haVuelto })).toEqual([])
  return repetido
}
const diceDespues = (importado: Importado, ...gestos: Gesto[]): string[] => enTexto(repetir(importado, ...gestos))

/** Allí se borró «lago», se corrigió la cita de «isla» y se quitó un versículo; aquí no se sabía. */
const enLosDos = tras(base, ponerVersiculo('t2', versiculo('2'), false), terminarCapitulo('lucas', 1), terminarCapitulo('lucas', 2))
const copia = tras(
  enLosDos,
  borrar('terminos', 't1'),
  corregir('definiciones', 'd3', { cita: 'Cita tres, corregida.' }),
  quitarVersiculo('t2', versiculo('2')),
  reabrirCapitulo('lucas', 1),
  crear('terminos', 't9', { nombre: 'monte' }),
)
const importado = alImportar(enLosDos, copia)
const LAGO = 'papelera: El término «lago» y 2 definiciones suyas están en la papelera.'
const CORREGIDA = 'sustituida: La definición «Cita tres, corregida.» ha cambiado: cita literal.'
const VERSICULO = 'versiculos: El término «isla» ya no tiene el versículo Lucas 1,2.'

describe('el informe, otra vez', () => {
  it('si no se ha hecho nada después, es el mismo', () => {
    expect(enTexto(repetir(importado))).toEqual([
      'papelera: El término «lago» y 2 definiciones suyas están en la papelera: en la copia, el término estaba borrado.',
      'sustituida: La definición «Cita tres, corregida.» ha cambiado por lo que traía la copia: cita literal.',
      VERSICULO,
    ])
    const { lineas, ...lodemas } = importado.informe
    expect(repetir(importado)).toMatchObject(lodemas)
    expect(lodemas).toMatchObject({ reabiertos: { frase: 'Un capítulo que ya no está terminado: Lucas 1.' }, contado: [{ frase: 'Un término nuevo: «monte».' }], seVeIgual: false })
    expect(lineas).toHaveLength(3)
  })

  it('si se ha hecho algo, ya no dice quién ha sido: no se sabe', () => {
    expect(diceDespues(importado, crear('terminos', 't8', { nombre: 'valle' }))).toEqual([LAGO, CORREGIDA, VERSICULO])
  })

  it('lo que ya se ha recuperado no sale; ni si después lo borra él', () => {
    expect(diceDespues(importado, restaurar('terminos', 't1'))).toEqual([CORREGIDA, VERSICULO])
    expect(diceDespues(importado, restaurar('terminos', 't1'), borrar('definiciones', 'd1'))).toEqual([CORREGIDA, VERSICULO])
    // Si borra otra vez el término, no se sabe si sus definiciones habían vuelto: ante la duda, lo dice.
    expect(diceDespues(importado, restaurar('terminos', 't1'), borrar('terminos', 't1'))).toEqual([LAGO, CORREGIDA, VERSICULO])
  })

  it('si solo se recupera una de las que se fueron con él, la otra sigue saliendo', () => {
    expect(diceDespues(importado, restaurar('definiciones', 'd1'))).toEqual([
      'papelera: El término «lago» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo. Una definición suya ya no se ve: está en la papelera.',
      CORREGIDA,
      VERSICULO,
    ])
  })

  it('lo que ha hecho él después no sale: borrar, vaciar, unir, corregir otra, quitar, reabrir', () => {
    const suyo = [
      crear('terminos', 't8', { nombre: 'valle' }),
      borrar('terminos', 't9'),
      corregir('obras', 'o1', { titulo: 'Carta Inventada, segunda parte' }),
      unirTerminos('t8', ['t2']),
      reabrirCapitulo('lucas', 2),
    ]
    const repetido = repetir(importado, ...suyo)
    expect(enTexto(repetido)).toEqual([LAGO, CORREGIDA])
    expect(repetido.reabiertos?.frase).toBe('Un capítulo que ya no está terminado: Lucas 1.')
    // Lo contado se repite: es lo que hizo la importación.
    expect(repetido.contado).toMatchObject([{ frase: 'Un término nuevo: «monte».', terminos: [{ id: 't9', donde: 'papelera' }] }])
  })

  it('un capítulo que él vuelve a terminar no sale; ni un versículo que vuelve a poner', () => {
    const repetido = repetir(importado, terminarCapitulo('lucas', 1), ponerVersiculo('t2', versiculo('2'), false))
    expect({ lineas: enTexto(repetido), reabiertos: repetido.reabiertos }).toEqual({ lineas: [LAGO, CORREGIDA], reabiertos: null })
  })

  it('si él la corrige otra vez, se siguen dando los dos textos: el de antes de importar y el de ahora', () => {
    const { lineas } = repetir(importado, corregir('definiciones', 'd3', { cita: 'Cita tres, de otra manera.' }))
    expect(lineas[1]).toMatchObject({ frase: 'La definición «Cita tres, de otra manera.» ha cambiado: cita literal.', textos: [{ antes: 'Cita tres.', despues: 'Cita tres, de otra manera.' }] })
  })

  it('lo que se fue y después él vació de la papelera se sigue diciendo, y se puede recuperar', () => {
    const { lineas } = repetir(importado, VACIAR)
    expect(lineas[0]).toMatchObject({ clase: 'no-se-ve', frase: 'El término «lago» y 2 definiciones suyas ya no se ven: se vaciaron de la papelera.', con: [{ id: 'd1' }, { id: 'd2' }] })
    expect(lineas[0]?.recuperar).not.toBeNull()
    expect(diceDespues(importado, VACIAR, recuperar('terminos', 't1'))).toEqual([CORREGIDA, VERSICULO])
  })

  it('también lo que se fue con un término que se sigue viendo, si después se vacía: ya no lo dice él', () => {
    // Aquí se le puso un versículo a «lago» después de que allí se borrara: él se sigue viendo, y sus definiciones no.
    const aqui = despuesDe(copia, enLosDos, ponerVersiculo('t1', versiculo('4'), false))
    expect(diceDespues(alImportar(aqui, copia), VACIAR).filter((l) => l.startsWith('no-se-ve'))).toEqual([
      'no-se-ve: La definición «Cita dos.» ya no se ve: se vació de la papelera.',
      'no-se-ve: La definición «Cita uno.» ya no se ve: se vació de la papelera.',
    ])
  })

  it('lo que estaba en la papelera y él vacía después no es cosa de la importación', () => {
    const conPapelera = (crudo: Crudo) => tras(crudo, borrar('terminos', 't2'))
    const { informe, ...momentos } = alImportar(conPapelera(base), tras(conPapelera(base), crear('terminos', 't9', { nombre: 'monte' })))
    expect(diceDespues({ informe, ...momentos }, VACIAR)).toEqual([])
  })

  it('de una importación que hizo la versión 1 no hay nada apuntado: lo dice todo, sin nombrar la copia', () => {
    const { antes, despues } = importado
    const ahora = foto(tras(despues.crudo, borrar('terminos', 't9'), borrar('definiciones', 'd3')))
    const repetido = informeDesdeLaInstantanea(antes, ahora, { dicho: undefined, cambiosDespues: true })
    expect(loQueElInformeDiceMal(repetido, antes, ahora)).toEqual([])
    expect(enTexto(repetido)).toEqual([
      'papelera: La definición «Cita tres, corregida.» está en la papelera.',
      LAGO,
      'sustituida: La definición «Cita tres, corregida.», que está en la papelera, ha cambiado: cita literal.',
      VERSICULO,
    ])
    // Y aunque no se haya hecho nada desde entonces.
    expect(enTexto(informeDesdeLaInstantanea(antes, despues, { dicho: undefined, cambiosDespues: false }))).toEqual([LAGO, CORREGIDA, VERSICULO])
  })
})

describe('al restaurar una instantánea o deshacer una importación', () => {
  it('dice lo mismo sin hablar de ninguna copia, y que se vuelve con la instantánea más reciente', () => {
    const [antes, despues] = [importado.despues, importado.antes]
    const informe = informeDeRestaurar(antes, despues)
    expect(loQueElInformeDiceMal(informe, antes, despues)).toEqual([])
    expect(enTexto(informe)).toEqual([
      'no-se-ve: El término «monte» ya no está entre tus datos.',
      'sustituida: La definición «Cita tres.» ha cambiado: cita literal.',
      'vuelve: El término «lago» y 2 definiciones suyas han vuelto a verse.',
    ])
    expect(informe.contado.map((x) => x.frase)).toEqual(['Un versículo nuevo en «isla»: Lucas 1,2.', 'Un capítulo terminado más: Lucas 1.'])
    expect(informe.comoVolver).toBe(
      'Para volver a tener lo que no lleva «Recuperar», ponlo otra vez a mano o, si prefieres dejarlo todo como estaba justo antes, restaura la instantánea más reciente.',
    )
  })
})
