/**
 * El informe de una importación, de punta a punta: dos aparatos con su base de datos cada uno que se pasan copias de verdad, uno se recarga, el
 * informe sigue ahí y «Recuperar» desde una línea devuelve lo que decía. Todos los datos son inventados.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { informeDeRestaurar, type Linea } from '../../src/datos/informe'
import { loQuePasariaABorradores } from '../../src/datos/informe-borradores'
import { loQueSeQuitaria } from '../../src/datos/informe-quitar'
import { loQueVolveria } from '../../src/datos/informe-recuperar'
import { mandarAPapelera, ponerVersiculo, restaurar, terminarCapitulo, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { vista } from '../../src/datos/nucleo/vista'
import { unirObras } from '../../src/datos/nucleo/unir'
import { AJUSTE, type InformeRepetido, type Repositorio } from '../../src/datos/repositorio'
import type { Id } from '../../src/dominio/tipos'
import { definicionVacia, obraFicticia } from './ayudas'
import { enTexto } from './ayudas-informe'
import { abrir, copiaDeOtro, leida, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

const copiaDe = async (repo: Repositorio) => leida(await repo.exportar())
const seVe = (repo: Repositorio, tabla: 'terminos' | 'definiciones' | 'obras', id: Id): boolean => repo.estado[tabla].get(id)?.borradoEn === null

/** Dos aparatos con lo mismo: «lago», con dos definiciones de un documento, e «isla», con una. */
async function dosAparatos() {
  const nombre = nombreNuevo('informe')
  const [aqui, alli] = [await abrir(nombre), await abrir()]
  const lago = await aqui.guardar('terminos', null, { nombre: 'lago', variantes: [] })
  const isla = await aqui.guardar('terminos', null, { nombre: 'isla', variantes: [] })
  const autor = await aqui.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
  const carta = await aqui.guardar('obras', null, obraFicticia(autor.id, { titulo: 'Carta Inventada' }))
  const conCita = (termino: Id, cita: string) => ({ ...definicionVacia(termino), obraId: carta.id, cita, localizacion: 'cap. 1', fechaConsulta: '2026-01-01' })
  const uno = await aqui.guardar('definiciones', null, conCita(lago.id, 'Cita uno.'))
  const dos = await aqui.guardar('definiciones', null, conCita(lago.id, 'Cita dos.'))
  const tres = await aqui.guardar('definiciones', null, conCita(isla.id, 'Cita tres.'))
  await alli.importar(await copiaDe(aqui), 'fusionar', 'del-computador.json')
  return { nombre, aqui, alli, conCita, lago, isla, carta, uno, dos, tres }
}

const linea = (informe: { lineas: readonly Linea[] } | null, id: Id): Linea => informe?.lineas.find((l) => l.id === id) ?? expect.unreachable('no hay línea de eso')
const elInforme = async (repo: Repositorio): Promise<InformeRepetido> => (await repo.informeDeLaUltimaImportacion()) ?? expect.unreachable('no hay informe')

describe('dos aparatos que se pasan copias', () => {
  it('lo que se fue se dice, se sigue diciendo al recargar, y se recupera desde su línea', async () => {
    const { nombre, aqui, alli, conCita, lago, isla, uno, dos, tres } = await dosAparatos()
    // Allí se borra «lago» y se corrige una cita; aquí, mientras, se trabaja en otra cosa.
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    await alli.guardar('definiciones', tres.id, conCita(isla.id, 'Cita tres, corregida.'))
    await alli.hacer(terminarCapitulo('lucas', 3))
    await aqui.guardar('terminos', null, { nombre: 'monte', variantes: [] })

    const importado = await aqui.importar(await copiaDe(alli), 'fusionar', 'del-telefono.json')
    const dice = enTexto(importado.informe!)
    expect(dice).toEqual([
      'papelera: El término «lago» y 2 definiciones suyas están en la papelera: en la copia, el término estaba borrado.',
      'sustituida: La definición «Cita tres, corregida.» ha cambiado por lo que traía la copia: cita literal.',
    ])
    expect(importado.informe!.contado.map((x) => x.frase)).toEqual(['Un capítulo terminado más: Lucas 3.'])
    expect(linea(importado.informe, tres.id).textos).toEqual([{ campo: 'cita', etiqueta: 'Cita literal', antes: 'Cita tres.', despues: 'Cita tres, corregida.' }])

    // Se cierra la app y se vuelve a abrir.
    aqui.cerrar()
    const recargado = await abrir(nombre)
    const { informe, antes, importacion } = await elInforme(recargado)
    expect(enTexto(informe)).toEqual(dice)
    expect(informe.contado).toEqual(importado.informe!.contado)
    expect(importacion.archivo).toBe('del-telefono.json')

    // «Recuperar»: se prepara, se dice lo que va a pasar y se hace.
    const suya = linea(informe, lago.id)
    const plan = recargado.preparar(suya.recuperar!)
    const vuelve = loQueVolveria(plan, suya, antes)
    expect(vuelve.frases).toEqual(['El término «lago» y 2 definiciones suyas volverán a verse.'])
    expect(vuelve.fichas.map((f) => f.id).sort()).toEqual([lago.id, uno.id, dos.id].sort())
    expect(seVe(recargado, 'terminos', lago.id)).toBe(false)
    expect(await recargado.hacer(plan)).toMatchObject({ hecho: true })
    for (const { tabla, id } of vuelve.fichas) expect(seVe(recargado, tabla as 'terminos', id)).toBe(true)

    // Lo recuperado ya no sale; y lo que el dueño haga después no se le achaca a la copia.
    await recargado.hacer(mandarAPapelera('definiciones', uno.id))
    expect(enTexto((await elInforme(recargado)).informe)).toEqual(['sustituida: La definición «Cita tres, corregida.» ha cambiado: cita literal.'])
  })

  it('una copia que solo trae apuntes no dice que todo sigue igual', async () => {
    const { aqui, alli, lago } = await dosAparatos()
    await alli.hacer(ponerVersiculo(lago.id, { libro: 'lucas', capitulo: 1, versiculo: '2' }, false))
    const importado = await aqui.importar(await copiaDe(alli), 'fusionar')
    expect(importado).toMatchObject({ cambios: true, anadidos: 0, informe: { lineas: [], seVeIgual: false } })
    expect(importado.informe!.contado.map((x) => x.frase)).toEqual(['Un versículo nuevo en «lago»: Lucas 1,2.'])
  })

  it('la misma copia dos veces: la segunda no cambia nada, y el informe sigue siendo el de la primera', async () => {
    const { aqui, alli, lago } = await dosAparatos()
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    const copia = await copiaDe(alli)
    const primera = await aqui.importar(copia, 'fusionar', 'uno.json')
    const segunda = await aqui.importar(copia, 'fusionar', 'otra-vez.json')
    expect(segunda).toMatchObject({ cambios: false, informe: { lineas: [], contado: [], reabiertos: null, seVeIgual: true } })
    const repetido = await elInforme(aqui)
    expect(repetido.importacion.archivo).toBe('uno.json')
    expect(enTexto(repetido.informe)).toEqual(enTexto(primera.informe!))
  })
})

describe('el informe, otra vez', () => {
  it('si después se vacía la papelera, lo que se fue con la copia se sigue diciendo, sin decir quién lo vació', async () => {
    const { aqui, alli, lago } = await dosAparatos()
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    await aqui.importar(await copiaDe(alli), 'fusionar')
    await aqui.hacer(vaciarPapelera())
    const { informe } = await elInforme(aqui)
    expect(enTexto(informe)).toEqual(['no-se-ve: El término «lago» y 2 definiciones suyas ya no se ven: se vaciaron de la papelera.'])
    await aqui.hacer(aqui.preparar(linea(informe, lago.id).recuperar!))
    expect(seVe(aqui, 'terminos', lago.id)).toBe(true)
  })

  it('no lo hay si no se ha importado nada, si se deshizo o si su instantánea ya no está', async () => {
    const { aqui, alli, lago } = await dosAparatos()
    expect(await aqui.informeDeLaUltimaImportacion()).toBeNull()
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    await aqui.importar(await copiaDe(alli), 'fusionar')
    await aqui.deshacerUltimaImportacion()
    expect(await aqui.informeDeLaUltimaImportacion()).toBeNull()
    await aqui.importar(await copiaDe(alli), 'fusionar')
    expect(await aqui.informeDeLaUltimaImportacion()).not.toBeNull()
    // Con tres operaciones más, su instantánea es la cuarta: se borra.
    const { instantanea } = (await aqui.ultimaImportacion())!
    for (let i = 0; i < 3; i++) await aqui.restaurarInstantanea((await aqui.instantaneas()).at(-1)!.id)
    expect((await aqui.instantaneas()).map((x) => x.id)).not.toContain(instantanea)
    expect(await aqui.informeDeLaUltimaImportacion()).toBeNull()
  })

  it('es el de la última: si se importa otra copia, habla de esa', async () => {
    const { aqui, alli, lago } = await dosAparatos()
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    await aqui.importar(await copiaDe(alli), 'fusionar', 'uno.json')
    await aqui.importar(await copiaDeOtro('valle'), 'fusionar', 'dos.json')
    const { informe, importacion } = await elInforme(aqui)
    expect(importacion.archivo).toBe('dos.json')
    expect(informe.lineas).toEqual([])
    expect(informe.contado[0]?.frase).toBe('Un término nuevo: «valle».')
  })

  it('si se le da el que ya se enseña, no vuelve a leer la instantánea y dice lo mismo; si entretanto se importó otra copia, habla de esa', async () => {
    const { aqui, alli, lago, tres } = await dosAparatos()
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    await alli.hacer(mandarAPapelera('definiciones', tres.id))
    await aqui.importar(await copiaDe(alli), 'fusionar', 'uno.json')
    const repetido = await elInforme(aqui)
    await aqui.hacer(aqui.preparar(linea(repetido.informe, lago.id).recuperar!))

    const otraVez = await aqui.informeDeLaUltimaImportacion(repetido)
    expect(otraVez?.antes).toBe(repetido.antes)
    expect(enTexto(otraVez!.informe)).toEqual(['papelera: La definición «Cita tres.» está en la papelera.'])
    expect(enTexto(otraVez!.informe)).toEqual(enTexto((await elInforme(aqui)).informe))

    await aqui.importar(await copiaDeOtro('valle'), 'fusionar', 'dos.json')
    const deLaOtra = await aqui.informeDeLaUltimaImportacion(otraVez)
    expect(deLaOtra).toMatchObject({ importacion: { archivo: 'dos.json' }, informe: { lineas: [] } })
    expect(deLaOtra?.antes).not.toBe(repetido.antes)
  })

  it('el de una importación que hizo la versión 1, que no apuntó de qué habló: lo dice todo, sin nombrar la copia', async () => {
    const { aqui, alli, lago } = await dosAparatos()
    await alli.hacer(mandarAPapelera('terminos', lago.id))
    await aqui.importar(await copiaDe(alli), 'fusionar')
    const { dicho: _, ...puntero } = (await aqui.ultimaImportacion())!
    await aqui.guardarAjuste(AJUSTE.ultimaImportacion, puntero)
    expect(enTexto((await elInforme(aqui)).informe)).toEqual(['papelera: El término «lago» y 2 definiciones suyas están en la papelera.'])
  })
})

describe('al reemplazar, al deshacer y al restaurar', () => {
  it('doce capítulos terminados y un versículo que se van: se dice antes, y también después', async () => {
    const { aqui, lago } = await dosAparatos()
    const deAntes = await copiaDe(aqui)
    for (let capitulo = 1; capitulo <= 12; capitulo++) await aqui.hacer(terminarCapitulo('lucas', capitulo))
    await aqui.hacer(ponerVersiculo(lago.id, { libro: 'lucas', capitulo: 1, versiculo: '2' }, false))

    const quita = 'Se quitarán de este aparato un versículo y 12 capítulos terminados que esa'
    expect(loQueSeQuitaria(aqui.foto.calculo, vista(deAntes.crudo), 'copia')?.frase).toBe(`${quita} copia no tiene.`)
    const importado = await aqui.importar(deAntes, 'reemplazar')
    const [instantanea] = await aqui.instantaneas()
    expect(instantanea?.resumen).toMatchObject({ terminos: 2, versiculos: 1, familias: 0, expresiones: 0, capitulos: 12 })
    expect(enTexto(importado.informe!)).toEqual(['versiculos: El término «lago» ya no tiene el versículo Lucas 1,2.'])
    expect(importado.informe!.reabiertos?.frase).toMatch(/^12 capítulos que ya no están terminados: Lucas 1, .* Lucas 10 y 2 más\.$/)
    expect(importado.informe!.comoVolver).toContain('usa «Deshacer la última importación».')

    // Deshacer lo devuelve, y lo dice.
    const deshecho = await aqui.deshacerUltimaImportacion()
    expect(deshecho.informe!.contado.map((x) => x.que)).toEqual(['versiculos', 'capitulos'])
    expect([deshecho.antes, deshecho.despues].map((f) => f.calculo.visto.capitulos.size)).toEqual([0, 12])

    // Y restaurar la de antes de deshacer se lo vuelve a llevar: también se dice antes, y después, sin hablar de ninguna copia.
    const [sinNada] = await aqui.instantaneas()
    const { calculo } = (await aqui.fotoDeInstantanea(sinNada!.id))!
    expect(loQueSeQuitaria(aqui.foto.calculo, calculo, 'instantanea')?.frase).toBe(`${quita} instantánea no tiene.`)
    const restaurado = await aqui.restaurarInstantanea(sinNada!.id)
    expect(enTexto(restaurado.informe!)).toEqual(['versiculos: El término «lago» ya no tiene el versículo Lucas 1,2.'])
    expect(restaurado.informe!.reabiertos?.capitulos).toHaveLength(12)
    expect(restaurado.informe!.comoVolver).toBe(
      'Para volver a tener lo que no lleva «Recuperar», ponlo otra vez a mano o, si prefieres dejarlo todo como estaba justo antes, restaura la instantánea más reciente.',
    )
    expect(await aqui.fotoDeInstantanea('no-hay')).toBeNull()
  })

  it('«Recuperar» sirve también en el de restaurar; hecho otra vez con lo de ahora, esa línea ya no sale y las demás siguen', async () => {
    const { aqui, lago } = await dosAparatos()
    await aqui.hacer(mandarAPapelera('terminos', lago.id))
    await aqui.importar(await copiaDeOtro('valle'), 'fusionar')
    await aqui.hacer(restaurar('terminos', lago.id))
    const [conLagoBorrado] = await aqui.instantaneas()
    const { informe, antes } = await aqui.restaurarInstantanea(conLagoBorrado!.id)
    const suya = linea(informe, lago.id)
    expect(suya.frase).toBe('El término «lago» y 2 definiciones suyas están en la papelera.')

    const plan = aqui.preparar(suya.recuperar!)
    expect(loQueVolveria(plan, suya, antes).frases).toEqual(['El término «lago» y 2 definiciones suyas volverán a verse.'])
    await aqui.hacer(plan)
    const lasDemas = informe!.lineas.filter((l) => l !== suya).map((l) => l.frase)
    expect(lasDemas).toContain('El término «valle» y una definición suya ya no están entre tus datos.')
    expect(informeDeRestaurar(antes, aqui.foto).lineas.map((l) => l.frase)).toEqual(lasDemas)
  })
})

it('antes de unir dos documentos se sabe qué definiciones pasarían a Borradores', async () => {
  const { aqui, carta, uno } = await dosAparatos()
  const sinAutor = await aqui.guardar('obras', null, obraFicticia(null, { titulo: 'Libro Inventado' }))
  const plan = aqui.preparar(unirObras(sinAutor.id, [carta.id]))
  const [linea] = loQuePasariaABorradores(plan)
  expect(linea?.frase).toBe('3 definiciones del documento «Libro Inventado» pasarían a Borradores. Falta el autor (persona u organización).')
  expect(linea?.con.map((d) => d.id)).toContain(uno.id)
  // Solo se ha ensayado.
  expect(seVe(aqui, 'obras', carta.id)).toBe(true)
})
