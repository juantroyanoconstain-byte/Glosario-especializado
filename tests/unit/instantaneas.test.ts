/**
 * Instantáneas: antes de importar, de restaurar y de migrar; «Deshacer la última importación»;
 * «Restaurar instantánea»; se conservan las 3 últimas. Todos los datos son ficticios.
 */
import Dexie, { type Table } from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { abrirBaseDatos, MENSAJE_DATOS_MAS_NUEVOS, versionInstalada } from '../../src/datos/apertura'
import { crearBaseDatos, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { textoCopia, type Copia } from '../../src/datos/formato2'
import { guardarAutorEn, guardarDefinicionEn, guardarObraEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import type { CopiaLeida } from '../../src/datos/importacion'
import { AlmacenInstantaneas, MAXIMO_INSTANTANEAS, nombreBaseInstantaneas, resumenDe } from '../../src/datos/instantaneas'
import { mismoCrudo } from '../../src/datos/nucleo/crudo'
import { mandarAPapelera, ponerExpresion, ponerVersiculo, reabrirCapitulo, terminarCapitulo, unirFamilia, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { AJUSTE, Repositorio } from '../../src/datos/repositorio'
import { LISTAS_POR_DEFECTO } from '../../src/dominio/tipos'
import { Aparato, conBasicos, definicionVacia, obraFicticia } from './ayudas'
import { leida } from './ayudas-repositorio'

/** La tabla tal como la usa el código (`bd.contenidos`; `bd.table()` devuelve otro objeto). */
function tablaContenidos(nombreBase: string): Table {
  const bd = (Dexie as unknown as { connections: Dexie[] }).connections.find((d) => d.name === nombreBase)!
  return (bd as unknown as Record<string, Table>)['contenidos']!
}

let contador = 0
const nombreNuevo = (base: string) => `${base}-${Date.now()}-${contador++}`
let abiertos: { cerrar(): void }[] = []

afterEach(() => {
  vi.restoreAllMocks()
  for (const r of abiertos) r.cerrar()
  abiertos = []
})

async function abrir(nombre = nombreNuevo('inst')): Promise<Repositorio> {
  const r = await Repositorio.abrir(nombre)
  abiertos.push(r)
  return r
}

function almacen(nombre = nombreNuevo('almacen')): AlmacenInstantaneas {
  const a = new AlmacenInstantaneas(nombre)
  abiertos.push(a)
  return a
}

/** Un término con una definición documentada (y otra en la papelera), todo ficticio. */
async function conDatos(repo: Repositorio, nombre = 'término de prueba') {
  const { resultado: otra } = await repo.modificar((e) => {
    const termino = guardarTerminoEn(e, null, { nombre, variantes: ['variante ficticia'] })
    const autor = guardarAutorEn(e, null, { nombre: `Autor Ficticio de ${nombre}`, clase: 'persona', tipos: [], notaFechas: '' })
    const obra = guardarObraEn(e, null, obraFicticia(autor, { titulo: `Tratado Inventado de ${nombre}` }))
    const def = { ...definicionVacia(termino), obraId: obra, cita: `Cita inventada sobre ${nombre}.`, localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }
    guardarDefinicionEn(e, null, def)
    return guardarDefinicionEn(e, null, { ...def, cita: 'Otra cita inventada.' })
  })
  await repo.hacer(mandarAPapelera('definiciones', otra))
}

/** La copia completa sin la fecha de exportación, para comparar datos. */
async function sinFecha(repo: Repositorio): Promise<unknown> {
  const c = JSON.parse(textoCopia(await repo.exportar())) as Partial<Copia>
  delete c.exportedAt
  return c
}

/** Una copia hecha en otro «dispositivo» (otra base de datos). */
async function copiaDeOtro(nombreTermino: string): Promise<CopiaLeida> {
  const otro = await abrir()
  await conDatos(otro, nombreTermino)
  return leida(await otro.exportar())
}

/** El resumen de una copia vacía: el que lleva la instantánea cuando a la prueba le da igual. */
const SIN_NADA = resumenDe(new Aparato().calculo)

describe('almacén de instantáneas', () => {
  it('guarda sin borrar nada; al podar quedan las 3 más recientes, de la más reciente a la más antigua', async () => {
    const a = almacen()
    const ids: string[] = []
    const resumen = resumenDe(conBasicos().a.calculo)
    for (let i = 1; i <= 5; i++) ids.push((await a.guardar('importar', `n.º ${i}`, { ficticia: i }, resumen, 1000 * i)).id)
    // Guardar no borra ninguna: eso se hace solo cuando la operación que la necesitaba terminó bien.
    expect((await a.listar()).map((x) => x.detalle)).toEqual(['n.º 5', 'n.º 4', 'n.º 3', 'n.º 2', 'n.º 1'])
    await a.podar()
    const lista = await a.listar()
    expect(MAXIMO_INSTANTANEAS).toBe(3)
    expect(lista.map((x) => x.detalle)).toEqual(['n.º 5', 'n.º 4', 'n.º 3'])
    expect(await a.existe(ids[0]!)).toBe(false)
    expect(await a.contenido(ids[0]!)).toBeUndefined()
    expect(await a.contenido(ids[4]!)).toEqual({ ficticia: 5 })
    expect(lista[0]!.resumen).toMatchObject({ terminos: 1, papelera: 0 })
  })

  it('su resumen dice cuánto se ve y, aparte, cuánto hay en la papelera; de lo que se vació, nada', () => {
    const a = new Aparato()
    const [uno, dos] = ['uno', 'dos', 'tres'].map((n) => a.guardar('terminos', null, { nombre: `término ${n} ficticio`, variantes: [] }))
    a.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    a.hacer(mandarAPapelera('terminos', uno!.id))
    a.hacer(vaciarPapelera())
    a.hacer(mandarAPapelera('terminos', dos!.id))
    const sinApuntes = { versiculos: 0, familias: 0, expresiones: 0, capitulos: 0 }
    expect(resumenDe(a.calculo)).toEqual({ terminos: 1, definiciones: 0, autores: 1, obras: 0, ediciones: 0, papelera: 1, ...sinApuntes })
  })

  it('y cuánto de lo que el dueño ha apuntado sin que sea una ficha: solo lo de los términos que se ven', () => {
    const a = new Aparato()
    const termino = (nombre: string) => a.guardar('terminos', null, { nombre, variantes: [] }).id
    const [lago, lagos, laguna, vida, deVida, borrado] = ['lago', 'lagos', 'laguna', 'vida', 'de vida', 'borrado'].map(termino) as [string, string, string, string, string, string]
    const en = (versiculo: string) => ({ libro: 'lucas', capitulo: 1, versiculo })
    // El mismo versículo tal cual y en otra forma es uno; y una palabra que se ha borrado sigue uniendo a las otras dos.
    for (const forma of [false, true]) a.hacer(ponerVersiculo(lago, en('2'), forma))
    a.hacer(ponerVersiculo(lagos, en('2'), false))
    a.hacer(ponerVersiculo(borrado, en('3'), false))
    a.hacer(unirFamilia(lago, borrado))
    a.hacer(unirFamilia(borrado, lagos))
    a.hacer(ponerExpresion(deVida, vida))
    a.hacer(ponerExpresion(deVida, laguna))
    for (const capitulo of [1, 2, 3]) a.hacer(terminarCapitulo('lucas', capitulo))
    a.hacer(reabrirCapitulo('lucas', 3))
    a.hacer(mandarAPapelera('terminos', borrado))
    expect(resumenDe(a.calculo)).toMatchObject({ terminos: 5, papelera: 1, versiculos: 2, familias: 1, expresiones: 1, capitulos: 2 })
  })

  it('si el reloj retrocede, la nueva sigue contando como la más reciente', async () => {
    const a = almacen()
    await a.guardar('importar', 'primera', {}, SIN_NADA, 5000)
    const segunda = await a.guardar('importar', 'segunda', {}, SIN_NADA, 1000)
    expect(segunda.creadaEn).toBeGreaterThan(5000)
    expect((await a.listar())[0]!.detalle).toBe('segunda')
  })

  it('si falta espacio, no borra ninguna de las anteriores para hacer sitio: avisa con un error claro y no guarda nada', async () => {
    const nombre = nombreNuevo('cuota')
    const a = almacen(nombre)
    const antigua = await a.guardar('importar', 'antigua', { x: 1 }, SIN_NADA)
    const tabla = tablaContenidos(nombre)
    const original = tabla.add.bind(tabla)
    let fallos = 1
    vi.spyOn(tabla, 'add').mockImplementation((...args: Parameters<typeof original>) =>
      fallos-- > 0 ? (Promise.reject(new DOMException('Sin espacio', 'QuotaExceededError')) as never) : original(...args),
    )
    await expect(a.guardar('importar', 'nueva', { x: 2 }, SIN_NADA)).rejects.toMatchObject({
      faltaEspacio: true,
      message: expect.stringContaining('No queda espacio'),
    })
    expect((await a.listar()).map((x) => x.detalle)).toEqual(['antigua'])
    expect(await a.contenido(antigua.id)).toEqual({ x: 1 })
  })

  it('si sigue faltando espacio, sigue sin guardar nada y sin borrar las anteriores', async () => {
    const nombre = nombreNuevo('cuota')
    const a = almacen(nombre)
    await a.guardar('importar', 'antigua', { x: 1 }, SIN_NADA)
    vi.spyOn(tablaContenidos(nombre), 'add').mockImplementation(() => Promise.reject(new DOMException('Sin espacio', 'QuotaExceededError')) as never)
    for (let i = 0; i < 3; i++)
      await expect(a.guardar('importar', 'nueva', { x: 2 }, SIN_NADA)).rejects.toMatchObject({ faltaEspacio: true, message: expect.stringContaining('No queda espacio') })
    expect((await a.listar()).map((x) => x.detalle)).toEqual(['antigua'])
  })

  it('descartar quita solo la indicada', async () => {
    const a = almacen()
    const uno = await a.guardar('importar', 'uno', { x: 1 }, SIN_NADA)
    const dos = await a.guardar('importar', 'dos', { x: 2 }, SIN_NADA)
    await a.descartar(dos.id)
    expect((await a.listar()).map((x) => x.id)).toEqual([uno.id])
    expect(await a.contenido(dos.id)).toBeUndefined()
  })
})

describe('importar con instantánea y deshacer', () => {
  it('«Reemplazar» y deshacer deja todo exactamente como estaba (también la papelera y las listas)', async () => {
    const repo = await abrir()
    await conDatos(repo)
    await repo.guardarListas({ tiposAutor: ['Tipo Ficticio'], tiposDocumento: ['Documento Ficticio'] })
    await repo.hacer(mandarAPapelera('terminos', [...repo.estado.terminos.values()][0]!.id))
    await repo.hacer(vaciarPapelera())
    await conDatos(repo, 'segundo término')
    const antes = await sinFecha(repo)

    const informe = await repo.importar(await copiaDeOtro('término de la copia'), 'reemplazar', 'glosario-ficticio.json')
    expect(informe.cambios).toBe(true)
    expect(await sinFecha(repo)).not.toEqual(antes)
    const puntero = await repo.ultimaImportacion()
    expect(puntero).toMatchObject({ modo: 'reemplazar', archivo: 'glosario-ficticio.json' })
    const [inst] = await repo.instantaneas()
    expect(inst).toMatchObject({ motivo: 'importar', detalle: 'Antes de importar «glosario-ficticio.json» (Reemplazar)' })
    expect(inst!.id).toBe(puntero!.instantanea)

    const deshecho = await repo.deshacerUltimaImportacion()
    expect(deshecho.cambios).toBe(true)
    expect(await sinFecha(repo)).toEqual(antes)
    expect(repo.listasPersonalizadas).toEqual({ tiposAutor: ['Tipo Ficticio'], tiposDocumento: ['Documento Ficticio'] })
    expect(await repo.ultimaImportacion()).toBeNull()
    // Antes de deshacer, se guardó lo que había (por si se quiere volver a ello).
    expect((await repo.instantaneas())[0]).toMatchObject({ motivo: 'restaurar', detalle: 'Antes de deshacer la importación de «glosario-ficticio.json»' })
  })

  it('«Fusionar» y deshacer deja todo exactamente como estaba', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const antes = await sinFecha(repo)
    await repo.importar(await copiaDeOtro('término fusionado'), 'fusionar', 'otra.json')
    expect(await sinFecha(repo)).not.toEqual(antes)
    await repo.deshacerUltimaImportacion()
    expect(await sinFecha(repo)).toEqual(antes)
  })

  it('sabe si hubo cambios después de importar (para avisar antes de deshacer)', async () => {
    const repo = await abrir()
    await conDatos(repo)
    await repo.importar(await copiaDeOtro('término importado'), 'fusionar', 'otra.json')
    const puntero = (await repo.ultimaImportacion())!
    expect(puntero).toMatchObject({ modo: 'fusionar', archivo: 'otra.json' })
    expect(repo.cambiosDespuesDe(puntero)).toBe(false)
    // Anotar una copia no es un cambio de los datos.
    await repo.anotarCopia(Date.now(), repo.ultimoCambio)
    expect(repo.cambiosDespuesDe(puntero)).toBe(false)
    await new Promise((r) => setTimeout(r, 5))
    await conDatos(repo, 'término escrito después')
    expect(repo.cambiosDespuesDe(puntero)).toBe(true)
  })

  it('justo después de importar no hay «cambios después», aunque el reloj avance a cada consulta', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const copia = await copiaDeOtro('término de la copia')
    let t = Date.now()
    vi.spyOn(Date, 'now').mockImplementation(() => ++t)
    await repo.importar(copia, 'fusionar', 'otra.json')
    expect(repo.cambiosDespuesDe((await repo.ultimaImportacion())!)).toBe(false)
  })

  it('lo deshecho se conserva al reabrir', async () => {
    const nombre = nombreNuevo('reabrir')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const antes = await sinFecha(repo)
    await repo.importar(await copiaDeOtro('término de la copia'), 'reemplazar', 'x.json')
    await repo.deshacerUltimaImportacion()
    repo.cerrar()
    const otra = await abrir(nombre)
    expect(await sinFecha(otra)).toEqual(antes)
    expect(await otra.ultimaImportacion()).toBeNull()
  })

  it('una copia que no cambia nada no guarda instantánea ni cambia «la última importación»', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const copia = await leida(await repo.exportar())
    const informe = await repo.importar(copia, 'fusionar', 'igual.json')
    expect(informe.cambios).toBe(false)
    expect(await repo.instantaneas()).toEqual([])
    expect(await repo.ultimaImportacion()).toBeNull()
    const reemplazo = await repo.importar(copia, 'reemplazar', 'igual.json')
    expect(reemplazo.cambios).toBe(false)
    expect(await repo.instantaneas()).toEqual([])
  })

  it('si no se puede guardar la instantánea, no se importa nada', async () => {
    const nombre = nombreNuevo('sin-espacio')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const antes = await sinFecha(repo)
    // La base de las instantáneas se abre al usarla por primera vez.
    await repo.instantaneas()
    vi.spyOn(tablaContenidos(nombreBaseInstantaneas(nombre)), 'add').mockImplementation(
      () => Promise.reject(new DOMException('Sin espacio', 'QuotaExceededError')) as never,
    )
    await expect(repo.importar(await copiaDeOtro('término de la copia'), 'reemplazar', 'x.json')).rejects.toThrow(/No queda espacio.*Libera espacio/)
    expect(await sinFecha(repo)).toEqual(antes)
    expect(repo.ajuste(AJUSTE.ultimaImportacion)).toBeUndefined()
  })

  it('«Restaurar instantánea» vuelve exactamente a esa instantánea', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const primero = await sinFecha(repo)
    await repo.importar(await copiaDeOtro('uno'), 'fusionar', 'uno.json')
    const segundo = await sinFecha(repo)
    await repo.importar(await copiaDeOtro('dos'), 'fusionar', 'dos.json')
    const [deDos, deUno] = await repo.instantaneas()
    expect(deDos!.detalle).toContain('dos.json')
    expect(deUno!.detalle).toContain('uno.json')

    await repo.restaurarInstantanea(deUno!.id, 'Antes de restaurar la instantánea de prueba')
    expect(await sinFecha(repo)).toEqual(primero)
    expect(await repo.ultimaImportacion()).toBeNull()
    await repo.restaurarInstantanea(deDos!.id)
    expect(await sinFecha(repo)).toEqual(segundo)
  })

  it('solo se conservan 3; si la instantánea de la última importación ya no está, no se ofrece deshacerla', async () => {
    const nombre = nombreNuevo('sin-instantanea')
    const repo = await abrir(nombre)
    await conDatos(repo)
    await repo.importar(await copiaDeOtro('uno'), 'fusionar', 'uno.json')
    expect(await repo.ultimaImportacion()).not.toBeNull()
    for (const n of ['dos', 'tres', 'cuatro']) await repo.importar(await copiaDeOtro(n), 'fusionar', `${n}.json`)
    expect((await repo.instantaneas()).map((i) => i.detalle)).toEqual([
      'Antes de importar «cuatro.json» (Fusionar)',
      'Antes de importar «tres.json» (Fusionar)',
      'Antes de importar «dos.json» (Fusionar)',
    ])
    const puntero = (await repo.ultimaImportacion())!
    expect(puntero.archivo).toBe('cuatro.json')
    // Si desaparece (p. ej., la borra el navegador), ya no se ofrece, y deshacer no cambia nada.
    await almacen(nombreBaseInstantaneas(nombre)).descartar(puntero.instantanea)
    expect(await repo.ultimaImportacion()).toBeNull()
    const antes = await sinFecha(repo)
    await expect(repo.deshacerUltimaImportacion()).rejects.toThrow(/Ya no está la instantánea/)
    expect(await sinFecha(repo)).toEqual(antes)
  })

  it('restaurar una instantánea igual a lo actual no cambia nada: ni guarda otra, ni quita «Deshacer la última importación»', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const copia = await copiaDeOtro('término de la copia')
    await repo.importar(copia, 'reemplazar', 'x.json')
    await repo.deshacerUltimaImportacion()
    await repo.importar(copia, 'reemplazar', 'x.json')
    // La de antes de deshacer tiene lo mismo que hay ahora (lo de la copia).
    const lista = await repo.instantaneas()
    const igualALoActual = lista.find((i) => i.detalle.startsWith('Antes de deshacer'))!
    const puntero = await repo.ultimaImportacion()
    expect(puntero).toMatchObject({ archivo: 'x.json' })
    const revision = repo.revision
    const informe = await repo.restaurarInstantanea(igualALoActual.id)
    expect(informe.cambios).toBe(false)
    expect(await repo.instantaneas()).toEqual(lista)
    expect(await repo.ultimaImportacion()).toEqual(puntero)
    expect(repo.revision).toBe(revision) // no se guardó nada
  })

  it('deshacer cuando ya estaba todo como antes de importar: no guarda otra instantánea y la importación queda deshecha', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const listas = { tiposAutor: [...LISTAS_POR_DEFECTO.tiposAutor, 'Tipo ficticio uno'], tiposDocumento: [...LISTAS_POR_DEFECTO.tiposDocumento] }
    await repo.guardarListas(listas)
    // Una copia con los mismos datos y un tipo de autor más: importarla solo añade ese tipo.
    const conOtroTipo = { ...(await leida(await repo.exportar())), listas: { ...listas, tiposAutor: [...listas.tiposAutor, 'Tipo ficticio dos'] } }
    const importado = await repo.importar(conOtroTipo, 'fusionar', 'tipos.json')
    expect(importado.cambios).toBe(true)
    await repo.guardarListas(listas) // se quita a mano el tipo añadido
    const lista = await repo.instantaneas()
    const informe = await repo.deshacerUltimaImportacion()
    expect(informe.cambios).toBe(false)
    expect(await repo.ultimaImportacion()).toBeNull()
    expect(await repo.instantaneas()).toEqual(lista)
  })

  it('si la instantánea está dañada, no se cambia nada', async () => {
    const nombre = nombreNuevo('danada')
    const repo = await abrir(nombre)
    await conDatos(repo)
    await repo.importar(await copiaDeOtro('uno'), 'reemplazar', 'uno.json')
    const despues = await sinFecha(repo)
    const puntero = (await repo.ultimaImportacion())!
    const bd = (Dexie as unknown as { connections: Dexie[] }).connections.find((d) => d.name === nombreBaseInstantaneas(nombre))!
    await bd.table('contenidos').put({ id: puntero.instantanea, copia: { formato: 'otra cosa' } })
    await expect(repo.deshacerUltimaImportacion()).rejects.toThrow(/no se puede usar/)
    expect(await sinFecha(repo)).toEqual(despues)
  })

  it('la instantánea es una copia válida (con el mismo formato que el archivo exportado)', async () => {
    const nombre = nombreNuevo('formato')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const antes = await repo.exportar()
    await repo.importar(await copiaDeOtro('uno'), 'reemplazar', 'uno.json')
    const puntero = (await repo.ultimaImportacion())!
    const a = almacen(nombreBaseInstantaneas(nombre))
    const contenido = (await a.contenido(puntero.instantanea)) as Copia
    expect(contenido.datos).toEqual(antes.datos)
    expect((await leida(contenido)).crudo).toEqual((await leida(antes)).crudo)
  })
})

describe('antes de migrar la estructura de los datos', () => {
  /** Una versión 3 ficticia, solo para la prueba: añade un índice y marca cada término. */
  const CON_V3: VersionBD[] = [
    ...VERSIONES_BD,
    {
      numero: 3,
      tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' },
      migrar: (tx) => tx.table('terminos').toCollection().modify((t: Record<string, unknown>) => {
        t['migradoEnPrueba'] = true
      }),
    },
  ]

  it('guarda una instantánea con los datos tal como estaban y después migra', async () => {
    const nombre = nombreNuevo('migrar')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const antes = await repo.exportar()
    repo.cerrar()
    expect(await versionInstalada(nombre)).toBe(2)

    const a = almacen(nombreBaseInstantaneas(nombre))
    const bd = await abrirBaseDatos(a, nombre, CON_V3)
    abiertos.push({ cerrar: () => bd.close() })
    expect(await versionInstalada(nombre)).toBe(3)
    expect((await bd.table('terminos').toArray()).every((t: Record<string, unknown>) => t['migradoEnPrueba'] === true)).toBe(true)

    const [inst] = await a.listar()
    expect(inst).toMatchObject({ motivo: 'migrar', detalle: 'Antes de actualizar la estructura de los datos (de la versión 2 a la 3)' })
    // Mismos registros (la instantánea los guarda en el orden de la base de datos).
    const guardada = await leida((await a.contenido(inst!.id)) as Copia)
    expect(mismoCrudo(guardada.crudo, (await leida(antes)).crudo)).toBe(true)
  })

  it('si no se puede guardar la instantánea, no migra', async () => {
    const nombre = nombreNuevo('migrar-sin-espacio')
    const repo = await abrir(nombre)
    await conDatos(repo)
    repo.cerrar()
    const falla = { guardar: () => Promise.reject(new Error('Sin espacio')) } as unknown as AlmacenInstantaneas
    await expect(abrirBaseDatos(falla, nombre, CON_V3)).rejects.toThrow('Sin espacio')
    expect(await versionInstalada(nombre)).toBe(2)
  })

  it('si la base no existe, no guarda instantánea ni crea nada al mirar su versión', async () => {
    const nombre = nombreNuevo('nueva')
    expect(await versionInstalada(nombre)).toBe(0)
    expect(await Dexie.exists(nombre)).toBe(false)
    const a = almacen(nombreBaseInstantaneas(nombre))
    const bd = await abrirBaseDatos(a, nombre)
    abiertos.push({ cerrar: () => bd.close() })
    expect(await a.listar()).toEqual([])
  })

  it('si los datos son de una versión más nueva que la app, no los abre', async () => {
    const nombre = nombreNuevo('mas-nueva')
    const nueva = crearBaseDatos(nombre, CON_V3)
    await nueva.open()
    // Con datos, como los dejaría esa versión más nueva (ficticios): un término y un ajuste.
    const termino = {
      id: 'termino-ficticio-de-una-version-mas-nueva',
      nombre: 'término de prueba de una versión más nueva',
      variantes: ['variante ficticia'],
      creadoEn: 1000,
      actualizadoEn: 2000,
      borradoEn: null,
      migradoEnPrueba: true,
    }
    const ajuste = { clave: 'ajuste-ficticio-de-una-version-mas-nueva', valor: 'valor de prueba' }
    await nueva.table('terminos').add(termino)
    await nueva.table('ajustes').add(ajuste)
    nueva.close()
    await expect(Repositorio.abrir(nombre)).rejects.toThrow(MENSAJE_DATOS_MAS_NUEVOS)
    // Los datos no se tocan: la base sigue en esa versión, con lo mismo en cada tabla.
    expect(await versionInstalada(nombre)).toBe(3)
    const despues = crearBaseDatos(nombre, CON_V3)
    abiertos.push({ cerrar: () => despues.close() })
    await despues.open()
    expect(await despues.table('terminos').toArray()).toEqual([termino])
    expect(await despues.table('ajustes').toArray()).toEqual([ajuste])
    for (const tabla of ['autores', 'obras', 'ediciones', 'definiciones', 'marcas']) expect(await despues.table(tabla).count(), tabla).toBe(0)
  })

  it('con la versión actual, abrir no guarda ninguna instantánea', async () => {
    const nombre = nombreNuevo('actual')
    const repo = await abrir(nombre)
    await conDatos(repo)
    repo.cerrar()
    const otra = await abrir(nombre)
    expect(await otra.instantaneas()).toEqual([])
  })
})
