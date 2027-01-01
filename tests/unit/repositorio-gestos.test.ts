/**
 * De lo que hace el dueño a la base de datos: los gestos, con su anuncio (`preparar` y `hacer`), los formularios, y lo que se sabe de
 * una importación. Todos los datos son ficticios. Que lo guardado sea lo que tiene que ser, con historias al azar, está en
 * repositorio-historias.test.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorOperacion } from '../../src/datos/error-operacion'
import { MENSAJE_YA_GUARDADO } from '../../src/datos/errores'
import { textoCopia } from '../../src/datos/formato2'
import { guardarDefinicionEn, guardarTerminoEn, nuevoId } from '../../src/datos/guardar-en'
import { mismoCrudo } from '../../src/datos/nucleo/crudo'
import {
  crearTerminos,
  fijarPreferida,
  mandarAPapelera,
  ponerVersiculo,
  restaurar,
  terminarCapitulo,
  unirFamilia,
} from '../../src/datos/nucleo/gestos'
import { MARGEN_DEL_RELOJ } from '../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import { AJUSTE, type Caducado, type Hecho, type Plan, type Repositorio } from '../../src/datos/repositorio'
import { definicionVacia, obraFicticia } from './ayudas'
import {
  abrir,
  conDatos,
  conexion,
  guardarYQuedarseSinConexion,
  leida,
  limpiarTrasPrueba,
  nombreNuevo,
  nombres,
  tresImportaciones,
} from './ayudas-repositorio'

afterEach(() => {
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
})

const termino = (repo: Repositorio, nombre: string) => repo.guardar('terminos', null, { nombre, variantes: [] })

/** Dos pestañas con los mismos datos que no se avisan de nada: cada una se entera de lo de la otra al ir a guardar. */
async function dosPestanas() {
  vi.stubGlobal('BroadcastChannel', undefined)
  const nombre = nombreNuevo('dos')
  const una = await abrir(nombre)
  const datos = await conDatos(una)
  return { nombre, una, otra: await abrir(nombre), ...datos }
}

function caducado(r: Hecho | Caducado): Plan {
  if (r.hecho) return expect.unreachable('se hizo, y no era lo que se había anunciado')
  return r.plan
}

describe('Anunciar y hacer', () => {
  it('preparar no guarda ni cambia nada, y dice lo que va a pasar', async () => {
    const repo = await abrir()
    const { termino: t, definicion } = await conDatos(repo)
    const { foto, revision, version } = repo
    const avisos = vi.fn()
    repo.suscribir(avisos)

    const plan = repo.preparar(mandarAPapelera('terminos', t.id))
    expect(plan.efecto.fichas.map((f) => [f.tabla, f.id, f.antes, f.despues])).toEqual([
      ['terminos', t.id, 'viva', 'papelera'],
      ['definiciones', definicion.id, 'viva', 'papelera'],
    ])
    expect(plan.antes).toBe(foto)
    expect(plan.despues.calculo.visto.terminos.get(t.id)?.borradoEn).not.toBeNull()
    expect([repo.foto, repo.revision, repo.version]).toEqual([foto, revision, version])
    expect(avisos).not.toHaveBeenCalled()
  })

  it('hacer el plan guarda lo que se anunció, y lo dice', async () => {
    const nombre = nombreNuevo('plan')
    const repo = await abrir(nombre)
    const { termino: t } = await conDatos(repo)
    const plan = repo.preparar(mandarAPapelera('terminos', t.id))
    const hecho = await repo.hacer(plan)
    expect(hecho).toMatchObject({ hecho: true, antes: plan.antes, efecto: plan.efecto })
    expect(hecho.hecho && hecho.despues.crudo).toBe(repo.foto.crudo)
    expect((await abrir(nombre)).estado.terminos.get(t.id)?.borradoEn).not.toBeNull()
  })

  it('lo que crea un plan es lo que se anunció: los mismos términos, no otros iguales', async () => {
    const repo = await abrir()
    const nuevo = (nombre: string) => ({ nombre, existente: null, otraForma: false })
    const plan = repo.preparar(crearTerminos({ ref: null, terminos: [nuevo('uno ficticio'), nuevo('dos ficticio')], familias: [[0, 1]], expresiones: [] }))
    await repo.hacer(plan)
    expect([...repo.estado.terminos.keys()]).toEqual([...plan.despues.calculo.visto.terminos.keys()])
    expect(repo.estado.terminos.size).toBe(2)
  })

  it('la fecha es la de cuando se confirma, no la de cuando se anunció', async () => {
    const repo = await abrir()
    const { termino: t } = await conDatos(repo)
    const plan = repo.preparar(mandarAPapelera('terminos', t.id))
    const luego = Date.now() + 60 * MARGEN_DEL_RELOJ
    vi.spyOn(Date, 'now').mockReturnValue(luego)
    await repo.hacer(plan)
    expect(repo.foto.crudo.terminos.get(t.id)).toMatchObject({ existeEn: luego, borradoEn: luego })
  })

  it('si no hay nada que cambiar, no se guarda nada ni se avisa a nadie', async () => {
    const repo = await abrir()
    const { definicion, termino: t } = await conDatos(repo)
    const { revision, foto } = repo
    const avisos = vi.fn()
    repo.suscribir(avisos)
    const { efecto, despues } = await repo.hacer(fijarPreferida(definicion.id, t.id, false))
    expect(Object.values(efecto).flat()).toEqual([])
    expect(despues).toEqual(foto)
    expect([repo.revision, repo.foto]).toEqual([revision, foto])
    expect(avisos).not.toHaveBeenCalled()
  })

  it('lo que no se puede hacer se dice al prepararlo y al hacerlo, y no cambia nada', async () => {
    const repo = await abrir()
    const { definicion } = await conDatos(repo)
    const { foto } = repo
    const noSePuede = mandarAPapelera('obras', definicion.obraId!)
    expect(() => repo.preparar(noSePuede)).toThrow(ErrorOperacion)
    await expect(repo.hacer(noSePuede)).rejects.toThrow(/^No se puede borrar este documento/)
    expect(repo.foto).toBe(foto)
  })
})

describe('Un plan vale mientras no cambien los datos', () => {
  it('si entretanto se guardó otra cosa aquí, no se hace nada: devuelve el de ahora', async () => {
    const repo = await abrir()
    const { termino: t } = await conDatos(repo)
    const plan = repo.preparar(mandarAPapelera('terminos', t.id))
    await repo.modificar((e) => guardarDefinicionEn(e, null, { ...definicionVacia(t.id), cita: 'Otra cita inventada.' }))

    const deAhora = caducado(await repo.hacer(plan))
    expect(repo.estado.terminos.get(t.id)!.borradoEn).toBeNull()
    expect(plan.efecto.fichas).toHaveLength(2)
    expect(deAhora.efecto.fichas).toHaveLength(3)
    expect(await repo.hacer(deAhora)).toMatchObject({ hecho: true, efecto: deAhora.efecto })
  })

  it('si se guardó en otra pestaña y esta no lo sabía, tampoco: se ve lo suyo y devuelve el plan con ello', async () => {
    const { una, otra, termino: t } = await dosPestanas()
    const plan = una.preparar(mandarAPapelera('terminos', t.id))
    const nueva = await otra.modificar((e) => guardarDefinicionEn(e, null, { ...definicionVacia(t.id), cita: 'Cita inventada en la otra.' }))
    const avisos: string[] = []
    una.suscribir((origen) => avisos.push(origen))

    const deAhora = caducado(await una.hacer(plan))
    expect(una.estado.definiciones.has(nueva.resultado)).toBe(true)
    expect(avisos).toEqual(['otra-pestana'])
    expect(deAhora.efecto.fichas.map((f) => f.id)).toContain(nueva.resultado)
    await una.hacer(deAhora)
    await otra.recargar()
    expect(otra.estado.terminos.get(t.id)!.borradoEn).not.toBeNull()
  })

  it('si ya no se puede hacer, lo dice en vez de devolver otro plan', async () => {
    const repo = await abrir()
    const { termino: t } = await conDatos(repo)
    const obra = await repo.guardar('obras', null, obraFicticia(null, { titulo: 'Otro Tratado Inventado' }))
    const plan = repo.preparar(mandarAPapelera('obras', obra.id))
    await repo.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: obra.id, cita: 'Otra cita inventada.' })
    await expect(repo.hacer(plan)).rejects.toThrow(/^No se puede borrar este documento/)
  })

  it('anotar una copia o cambiar un ajuste no cambia los datos: el plan sigue valiendo', async () => {
    const repo = await abrir()
    const { termino: t } = await conDatos(repo)
    const plan = repo.preparar(mandarAPapelera('terminos', t.id))
    await repo.anotarCopia(Date.now(), repo.ultimoCambio)
    await repo.guardarAjuste('uno-de-prueba', 1)
    expect((await repo.hacer(plan)).hecho).toBe(true)
  })

  it('también si otra pestaña solo anotó la suya: al leerla, los datos son los mismos', async () => {
    const { una, otra, termino: t } = await dosPestanas()
    const plan = una.preparar(mandarAPapelera('terminos', t.id))
    await otra.anotarCopia(Date.now(), otra.ultimoCambio)
    await una.recargar('otra-pestana')
    expect((await una.hacer(plan)).hecho).toBe(true)
  })

  it('si lo que cambió la base fue ese mismo plan, que no se sabía si se había guardado, se dice: no se vuelve a anunciar', async () => {
    const nombre = nombreNuevo('en-duda')
    const repo = await abrir(nombre)
    const { termino: t } = await conDatos(repo)
    const plan = repo.preparar(mandarAPapelera('terminos', t.id))
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(repo.hacer(plan)).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    await expect(repo.hacer(plan)).rejects.toThrow(MENSAJE_YA_GUARDADO)
    expect(repo.estado.terminos.get(t.id)!.borradoEn).not.toBeNull()
  })
})

describe('Nunca se guarda nada que no pudiera volver de una copia', () => {
  const MAL = { libro: 'lucas', capitulo: 1, versiculo: 'el que sea' }

  it('se dice al anunciarlo y al hacerlo, y lo que había sigue igual', async () => {
    const nombre = nombreNuevo('red')
    const repo = await abrir(nombre)
    const { termino: t } = await conDatos(repo)
    const { foto } = repo
    const gesto = ponerVersiculo(t.id, MAL, false)
    expect(() => repo.preparar(gesto)).toThrow(/^No se guardó: una copia con esto no se podría volver a leer/)
    await expect(repo.hacer(gesto)).rejects.toThrow(ErrorOperacion)
    expect(repo.foto).toBe(foto)
    expect((await abrir(nombre)).foto.crudo).toEqual(foto.crudo)
  })

  it('tampoco desde un formulario', async () => {
    const repo = await abrir()
    await expect(
      repo.modificar((e) => {
        const id = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] })
        e.terminos.set(id, { ...e.terminos.get(id)!, nombre: '' })
      }),
    ).rejects.toThrow(/^No se guardó/)
    expect(repo.estado.terminos.size).toBe(0)
  })

  it('algo que ya estaba mal no impide seguir trabajando, ni mandarlo a la papelera, ni corregirlo', async () => {
    const nombre = nombreNuevo('ya-estaba-mal')
    const repo = await abrir(nombre)
    const { termino: t, definicion } = await conDatos(repo)
    // Lo pone otra mano, no la app: un término sin nombre, y otro en un versículo que no se puede leer.
    const bd = conexion(nombre)
    await bd.table('terminos').update(t.id, { nombre: '' })
    await bd.table('versiculos').put({ id: `${t.id}~lucas.1.el que sea`, terminoId: t.id, ...MAL, otraForma: false, actualizadoEn: 1, borradoEn: null })
    await repo.recargar()
    await termino(repo, 'otro término ficticio')
    await repo.hacer(mandarAPapelera('terminos', t.id))
    expect(repo.estado.terminos.get(t.id)!.borradoEn).not.toBeNull()
    await repo.hacer(restaurar('terminos', t.id))
    await repo.guardar('terminos', t.id, { nombre: 'término corregido', variantes: [] })
    expect(nombres(repo)).toEqual(['otro término ficticio', 'término corregido'])
    expect(repo.estado.definiciones.get(definicion.id)!.borradoEn).toBeNull()
  })
})

describe('Los formularios', () => {
  it('el mismo formulario nuevo guardado dos veces no crea dos fichas; con cambios, se quedan en la misma', async () => {
    const repo = await abrir()
    const id = nuevoId()
    const guardar = (nombre: string) => repo.modificar((e) => guardarTerminoEn(e, { nuevo: id }, { nombre, variantes: [] }))
    expect((await guardar('término ficticio')).resultado).toBe(id)
    const { revision } = repo
    const otra = await guardar('término ficticio')
    expect([otra.resultado, repo.revision]).toEqual([id, revision])
    await guardar('término ficticio corregido')
    expect(nombres(repo)).toEqual(['término ficticio corregido'])
  })

  it('dos veces a la vez, tampoco (dos toques rápidos)', async () => {
    const repo = await abrir()
    const id = nuevoId()
    const guardar = () => repo.modificar((e) => guardarTerminoEn(e, { nuevo: id }, { nombre: 'término ficticio', variantes: [] }))
    expect((await Promise.all([guardar(), guardar()])).map((h) => h.resultado)).toEqual([id, id])
    expect(repo.estado.terminos.size).toBe(1)
  })

  it('si no se supo que se había guardado y se vuelve a guardar al recargar, tampoco', async () => {
    const nombre = nombreNuevo('otra-vez')
    const repo = await abrir(nombre)
    const id = nuevoId()
    const guardar = (r: Repositorio) => r.modificar((e) => guardarTerminoEn(e, { nuevo: id }, { nombre: 'término ficticio', variantes: [] }))
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardar(repo)).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    repo.cerrar()
    const recargada = await abrir(nombre)
    expect((await guardar(recargada)).resultado).toBe(id)
    expect(nombres(recargada)).toEqual(['término ficticio'])
  })

  it('si entretanto se mandó a la papelera, se crea otra con lo escrito, y la de la papelera se queda en ella', async () => {
    const repo = await abrir()
    const id = nuevoId()
    const guardar = () => repo.modificar((e) => guardarTerminoEn(e, { nuevo: id }, { nombre: 'término ficticio', variantes: [] }))
    await guardar()
    await repo.hacer(mandarAPapelera('terminos', id))
    const { resultado } = await guardar()
    expect(resultado).not.toBe(id)
    expect([...repo.estado.terminos.values()].map((t) => [t.id === id, t.borradoEn === null])).toEqual([[true, false], [false, true]])
  })

  it('dicen lo que ha cambiado además de lo escrito: la preferida que deja de serlo', async () => {
    const repo = await abrir()
    const { termino: t, definicion } = await conDatos(repo)
    await repo.hacer(fijarPreferida(definicion.id, t.id, true))
    const { resultado, efecto } = await repo.modificar((e) =>
      guardarDefinicionEn(e, null, { ...definicionVacia(t.id), terminos: [{ id: t.id, preferida: true }], cita: 'Otra cita inventada.' }),
    )
    expect(efecto.preferidas).toMatchObject([{ antes: definicion.id, despues: resultado }])
  })
})

describe('Una copia lleva lo que hay cuando se pide', () => {
  it('aunque cambie mientras se termina de hacer', async () => {
    const repo = await abrir()
    await termino(repo, 'término ficticio')
    const pedida = repo.exportar()
    await termino(repo, 'uno de después')
    expect((await leida(textoCopia(await pedida))).crudo.terminos.size).toBe(1)
    expect((await leida(textoCopia(await repo.exportar()))).crudo.terminos.size).toBe(2)
  })
})

describe('Lo que se sabe al terminar de importar', () => {
  /**
   * Aquí hay una definición restaurada ella sola (su término se ve porque ella lo usa: eso ya se había dicho) y, después de la copia,
   * otra nueva. En el otro aparato, el término de otra definición se fue a la papelera, y después su obra, que es la que usa la nueva.
   */
  async function dosAparatos() {
    const [aqui, alli] = [await abrir(), await abrir()]
    const suelta = await conDatos(aqui, 'término de la papelera')
    await aqui.hacer(mandarAPapelera('terminos', suelta.termino.id))
    await aqui.hacer(restaurar('definiciones', suelta.definicion.id))
    const { termino: t, definicion } = await conDatos(aqui, 'término ficticio')
    await alli.importar(await leida(await aqui.exportar()), 'reemplazar')
    await alli.hacer(mandarAPapelera('definiciones', definicion.id))
    await alli.hacer(mandarAPapelera('obras', definicion.obraId!))
    await aqui.guardar('definiciones', null, { ...definicionVacia(t.id), obraId: definicion.obraId, cita: 'Otra cita inventada.' })
    expect(aqui.derivado.avisos).toHaveLength(1)
    return { aqui, antes: aqui.foto, copia: await leida(await alli.exportar()) }
  }

  it('al fusionar: cuántas cosas cambian, qué hay que decir y no se había dicho, cómo estaba y cómo queda, y de quién es cada cosa', async () => {
    const { aqui, antes, copia } = await dosAparatos()
    const informe = await aqui.importar(copia, 'fusionar', 'de-alli.json')
    // Se ha ido una definición; la obra sigue viéndose, porque la usa la nueva; y las otras seis de la copia no cambian nada.
    expect(informe).toMatchObject({ modo: 'fusionar', cambios: true, anadidos: 0, restaurados: 0, borrados: 1, actualizados: 0, otros: 1, conservados: 6 })
    expect(informe.avisos).toEqual([expect.stringContaining('Tratado Inventado de término ficticio')])
    expect(informe.antes).toBe(antes)
    expect(informe.despues).toBe(aqui.foto)
    expect(informe.gano).toEqual(fusionarCrudo(antes.crudo, copia.crudo).gano)
  })

  it('al reemplazar, lo de aquí que no va en la copia también se ha ido; y no hay nada de lo que decir de quién es', async () => {
    const { aqui, antes, copia } = await dosAparatos()
    const informe = await aqui.importar(copia, 'reemplazar', 'de-alli.json')
    expect(informe).toMatchObject({ modo: 'reemplazar', cambios: true, anadidos: 0, restaurados: 0, borrados: 3, actualizados: 0, otros: 0, conservados: 0 })
    expect(informe).toMatchObject({ avisos: [], gano: null })
    expect(informe.antes).toBe(antes)
    expect(informe.despues).toBe(aqui.foto)
    expect(mismoCrudo(aqui.foto.crudo, copia.crudo)).toBe(true)
  })

  it('las listas de tipos se juntan al fusionar, y son las de la copia al reemplazar', async () => {
    const [aqui, alli] = [await abrir(), await abrir()]
    const deAqui = { tiposAutor: ['Tipo de Aquí'], tiposDocumento: ['Documento Ficticio'] }
    const deAlli = { tiposAutor: ['Tipo de Allí'], tiposDocumento: ['documento ficticio'] }
    await aqui.guardarListas(deAqui)
    await alli.guardarListas(deAlli)
    const copia = await leida(await alli.exportar())
    await aqui.importar(copia, 'fusionar')
    expect(aqui.listas).toEqual({ tiposAutor: ['Tipo de Aquí', 'Tipo de Allí'], tiposDocumento: ['Documento Ficticio'] })
    await aqui.importar(copia, 'reemplazar')
    expect(aqui.listas).toEqual(deAlli)
  })

  it('si un identificador es aquí de otra cosa, no se fusiona, y no cambia nada', async () => {
    const [aqui, alli] = [await abrir(), await abrir()]
    const { resultado: id } = await aqui.modificar((e) => guardarTerminoEn(e, { nuevo: 'uno-ficticio' }, { nombre: 'término ficticio', variantes: [] }))
    await alli.guardar('autores', { nuevo: id }, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const { foto } = aqui
    await expect(aqui.importar(await leida(await alli.exportar()), 'fusionar')).rejects.toThrow(/pertenecen a otra cosa/)
    expect([aqui.foto, await aqui.instantaneas()]).toEqual([foto, []])
  })
})

describe('Cómo estaba todo antes de la última importación', () => {
  it('se puede saber mientras siga guardada su instantánea, también al volver a abrir la app', async () => {
    const nombre = nombreNuevo('antes')
    const repo = await abrir(nombre)
    expect(await repo.fotoDeAntesDeImportar()).toBeNull()
    await termino(repo, 'término de antes')
    const antes = repo.foto
    const otro = await abrir()
    const { termino: uno } = await conDatos(otro, 'término de allí')
    await otro.hacer(unirFamilia(uno.id, (await termino(otro, 'otro de allí')).id))
    await otro.hacer(terminarCapitulo('lucas', 1))
    await repo.importar(await leida(await otro.exportar()), 'fusionar', 'de-alli.json')
    await termino(repo, 'término de después')

    const foto = (await repo.fotoDeAntesDeImportar())!
    expect(mismoCrudo(foto.crudo, antes.crudo)).toBe(true)
    expect(foto.calculo).toEqual(antes.calculo)
    repo.cerrar()
    expect(mismoCrudo((await (await abrir(nombre)).fotoDeAntesDeImportar())!.crudo, antes.crudo)).toBe(true)
  })

  it('es la de la última, y no la hay si ya no está o si la importación se deshizo', async () => {
    const nombre = nombreNuevo('la-ultima')
    const { repo, lista } = await tresImportaciones(nombre)
    expect([...(await repo.fotoDeAntesDeImportar())!.calculo.visto.terminos.values()].map((t) => t.nombre)).toEqual(['término dos ficticio'])
    // Con tres instantáneas más, la suya ya no está. (Aunque se siga diciendo cuál fue la última importación.)
    const ultima = repo.ajuste(AJUSTE.ultimaImportacion)
    for (const n of ['uno', 'dos', 'tres']) {
      await termino(repo, `cambio ${n} ficticio`)
      await repo.restaurarInstantanea((await repo.instantaneas())[0]!.id)
    }
    await repo.guardarAjuste(AJUSTE.ultimaImportacion, ultima)
    expect((await repo.instantaneas()).map((i) => i.id)).not.toContain(lista[0]!.id)
    expect(await repo.fotoDeAntesDeImportar()).toBeNull()

    const { repo: dos } = await tresImportaciones(nombreNuevo('deshecha'))
    await dos.deshacerUltimaImportacion()
    expect(await dos.fotoDeAntesDeImportar()).toBeNull()
  })

  it('si la instantánea está estropeada, lo dice', async () => {
    const nombre = nombreNuevo('estropeada')
    const { repo, lista } = await tresImportaciones(nombre)
    await conexion(`${nombre}-instantaneas`).table('contenidos').put({ id: lista[0]!.id, copia: { formato: 'otra cosa' } })
    await expect(repo.fotoDeAntesDeImportar()).rejects.toThrow(/^La instantánea no se puede usar/)
  })
})

it('restaurar algo que estaba en la papelera vuelve a dejarlo como estaba, también después de unir', async () => {
  const repo = await abrir()
  const { termino: t, definicion } = await conDatos(repo)
  const otro = await termino(repo, 'otro término ficticio')
  await repo.hacer(repo.preparar(unirTerminos(otro.id, [t.id])))
  expect(repo.estado.terminos.get(t.id)!.unidoA).toBe(otro.id)
  await repo.hacer(repo.preparar(restaurar('terminos', t.id)))
  expect(repo.estado.terminos.get(t.id)!.borradoEn).toBeNull()
  expect(repo.estado.enlaces.get(`${definicion.id}~${t.id}`)?.borradoEn).toBeNull()
})
