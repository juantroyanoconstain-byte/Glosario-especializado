/**
 * Lo que se está escribiendo en un formulario, sin guardar (src/datos/formularios.ts): se anota en localStorage y en la base de datos, y al
 * abrir vale lo más reciente. Aquí se corta la luz en cada momento, se llena y se prohíbe el almacenamiento, retrocede el reloj y escriben
 * dos pestañas a la vez. (Con un Chromium de verdad al que se mata, en las notas de la fase.) Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crearBaseDatos, type BaseDatos, type FormularioAnotado } from '../../src/datos/bd'
import { Formularios, formularios } from '../../src/datos/formularios'
import { textoCopia } from '../../src/datos/formato2'
import { basesV1, formulariosBV1, formulariosV1, sembrarBases } from '../datos/v1/cargar'
import { fallarEn, sinFallos } from './ayudas-cortes'
import { abrir, anotarAbierto, conDatos, corte, DIA, escriturasFallan, limpiarTrasPrueba, nombreNuevo, sinEspacio } from './ayudas-repositorio'

const PREFIJO = 'glosario-espiritual:formulario:'
const CUANDO = 'glosario-espiritual:formulario-cuando:'
const T = Date.UTC(2027, 0, 4, 9)

/** El localStorage de un navegador inventado. */
class Navegador {
  readonly datos: Map<string, string>
  /** Cuántas veces más se puede escribir en él. */
  admite = Infinity
  constructor(inicial: Iterable<[string, string]> = []) {
    this.datos = new Map(inicial)
  }
  get length(): number {
    return this.datos.size
  }
  key(i: number): string | null {
    return [...this.datos.keys()][i] ?? null
  }
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null
  }
  setItem(k: string, v: string): void {
    if (this.admite-- <= 0) throw sinEspacio()
    this.datos.set(k, String(v))
  }
  removeItem(k: string): void {
    if (this.admite-- <= 0) throw new DOMException('Prohibido', 'SecurityError')
    this.datos.delete(k)
  }
}

/** Lo que anota un formulario con eso escrito. */
const escrito = (cita: string) => JSON.stringify({ v: 1, cita })

let navegador: Navegador
const ponerNavegador = (n: Navegador | undefined) => {
  if (n) navegador = n
  vi.stubGlobal('localStorage', n)
}
let hora = T
const aLas = (ms: number) => {
  hora = T + ms
}

let nombre: string
beforeEach(() => {
  nombre = nombreNuevo('formularios')
  aLas(0)
  vi.spyOn(Date, 'now').mockImplementation(() => hora)
  ponerNavegador(new Navegador())
})
afterEach(async () => {
  sinFallos()
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
  await Dexie.delete(nombre)
})

/** Una pestaña que abre los datos de ese navegador. */
async function pestana(): Promise<{ f: Formularios; bd: BaseDatos }> {
  const bd = crearBaseDatos(nombre)
  anotarAbierto({ cerrar: () => bd.close() })
  await bd.open()
  const f = new Formularios()
  await f.conectar(bd)
  return { f, bd }
}
const enLaBase = async (bd: BaseDatos): Promise<Record<string, FormularioAnotado>> =>
  Object.fromEntries((await bd.formularios.toArray()).map((fila) => [fila.clave, fila]))

describe('lo escrito se anota en los dos almacenes', () => {
  it('en localStorage, en el acto y tal cual, con la clave de siempre; y en la base', async () => {
    const { f, bd } = await pestana()
    const texto = JSON.stringify({ cita: 'Cita inventada: «ñ», á, €, 𐍈, "comillas", \\, \u0000, \u2028 y un cachito suelto \ud800.\n\tFin.' })
    const anotada = f.anotar('nueva', texto)
    // Sin esperar a nada: puede ser lo último que haga la pestaña.
    expect(navegador.getItem(PREFIJO + 'nueva')).toBe(texto)
    expect(f.leer('nueva')).toBe(texto)
    await anotada
    expect(await enLaBase(bd)).toEqual({ nueva: { clave: 'nueva', texto, cuando: T } })
    expect(f.leer('otra')).toBeNull()
  })

  it('no es un cambio de los datos: ni sube la revisión, ni avisa a nadie, ni pide otra copia, ni viaja en ella', async () => {
    const repo = await abrir(nombre)
    await conDatos(repo)
    const { revision, version, ultimoCambio } = repo
    const avisado = vi.fn()
    repo.suscribir(avisado)
    await formularios.anotar('nueva', '{"cita":"Cita inventada a medias"}')
    expect({ revision: repo.revision, version: repo.version, ultimoCambio: repo.ultimoCambio }).toEqual({ revision, version, ultimoCambio })
    expect(avisado).not.toHaveBeenCalled()
    expect(textoCopia(await repo.exportar())).not.toContain('inventada a medias')
    // Y no estorba a quien guarda después.
    await conDatos(repo, 'otro término de prueba')
    expect(formularios.leer('nueva')).toBe('{"cita":"Cita inventada a medias"}')
  })

  it('volver a anotar lo mismo no es escribir: ni cambia de fecha ni pisa lo que la base tenga más reciente y aquí no se vea', async () => {
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('uno'))
    const antes = { local: new Map(navegador.datos), base: await enLaBase(bd) }
    aLas(60_000)
    await f.anotar('nueva', escrito('uno'))
    expect({ local: navegador.datos, base: await enLaBase(bd) }).toEqual(antes)
    // Con localStorage lleno, lo de la otra pestaña solo está en la base. (Si cabe, se ve desde aquí: borrador-dos-pestanas.test.ts.)
    const otra = await pestana()
    navegador.admite = 0
    await otra.f.anotar('nueva', escrito('dos'))
    navegador.admite = Infinity
    aLas(120_000)
    await f.anotar('nueva', escrito('uno'))
    expect((await enLaBase(bd))['nueva']).toEqual({ clave: 'nueva', texto: escrito('dos'), cuando: T + 60_000 })
    // Pero si se vuelve a escribir aquí, sí.
    await f.anotar('nueva', escrito('uno y más'))
    expect((await enLaBase(bd))['nueva']).toEqual({ clave: 'nueva', texto: escrito('uno y más'), cuando: T + 120_000 })
  })

  it('ya no hace falta: se quita de los dos, y no se anota nada si no había nada', async () => {
    const { f, bd } = await pestana()
    await f.anotar('nueva', '{"a":1}')
    aLas(10)
    await f.anotar('nueva', null)
    expect(navegador.getItem(PREFIJO + 'nueva')).toBeNull()
    expect(f.leer('nueva')).toBeNull()
    expect((await enLaBase(bd))['nueva']).toEqual({ clave: 'nueva', texto: null, cuando: T + 10 })
    await f.anotar('nunca-escrita', null)
    expect(Object.keys(await enLaBase(bd))).toEqual(['nueva'])
    expect([...navegador.datos.keys()]).toEqual([CUANDO + 'nueva'])
  })
})

describe('al abrir vale lo más reciente de los dos', () => {
  const VIEJO = '{"cita":"lo de antes"}'
  const NUEVO = '{"cita":"lo de después"}'
  const casos: { que: string; local: [string | null, number | null]; base: [string | null, number]; vale: string | null; queda?: number }[] = [
    { que: 'la base va por delante (el navegador se cerró de golpe)', local: [VIEJO, 5], base: [NUEVO, 9], vale: NUEVO },
    { que: 'localStorage no llegó a guardar nada', local: [null, null], base: [NUEVO, 9], vale: NUEVO },
    { que: 'localStorage va por delante (la base no se pudo escribir)', local: [NUEVO, 9], base: [VIEJO, 5], vale: NUEVO },
    { que: 'lo de localStorage es de antes de anotar la fecha: lo dejó la 1.0.0 y después se siguió aquí', local: [VIEJO, null], base: [NUEVO, 9], vale: NUEVO },
    { que: 'misma fecha y otro texto: lo escribió después la 1.0.0 en otra pestaña', local: [NUEVO, 5], base: [VIEJO, 5], vale: NUEVO, queda: 2 },
    { que: 'misma fecha y ya no está: la 1.0.0 lo guardó o lo descartó', local: [null, 5], base: [VIEJO, 5], vale: null },
    { que: 'ya no hacía falta, y localStorage no llegó a quitarlo', local: [VIEJO, 5], base: [null, 9], vale: null },
    { que: 'ya no hacía falta, y la base no se enteró', local: [null, 9], base: [VIEJO, 5], vale: null },
    { que: 'los dos dicen lo mismo', local: [NUEVO, 9], base: [NUEVO, 9], vale: NUEVO },
    { que: 'los dos dicen lo mismo, pero la base no se enteró de la última vez', local: [NUEVO, 9], base: [NUEVO, 5], vale: NUEVO },
    { que: 'los dos dicen lo mismo, pero no se enteró localStorage', local: [NUEVO, 5], base: [NUEVO, 9], vale: NUEVO },
  ]
  it.each(casos)('$que', async ({ local: [aqui, cuando], base: [alli, cuandoAlli], vale, queda = vale === null ? 0 : 1 }) => {
    const bd = crearBaseDatos(nombre)
    anotarAbierto({ cerrar: () => bd.close() })
    await bd.formularios.put({ clave: 'nueva', texto: alli, cuando: T + cuandoAlli })
    if (aqui !== null) navegador.setItem(PREFIJO + 'nueva', aqui)
    if (cuando !== null) navegador.setItem(CUANDO + 'nueva', String(T + cuando))

    aLas(20)
    const { f } = await pestana()
    expect(f.leer('nueva')).toBe(vale)
    // Lo más viejo no queda esperando debajo, salvo que lo pisara la 1.0.0: ella no sabe si lo suyo es lo último.
    expect(f.aMedias()).toHaveLength(queda)
    // Y los dos quedan de acuerdo: da igual cuál falte la próxima vez.
    expect(navegador.getItem(PREFIJO + 'nueva')).toBe(vale)
    expect((await enLaBase(bd))['nueva']).toMatchObject({ texto: vale, cuando: Number(navegador.getItem(CUANDO + 'nueva')) })
    ponerNavegador(new Navegador())
    expect((await pestana()).f.leer('nueva')).toBe(vale)
  })

  it('si en la base ya no cabe nada, se trae igual todo lo que tenía más reciente', async () => {
    const bd = crearBaseDatos(nombre)
    anotarAbierto({ cerrar: () => bd.close() })
    // De la primera va por delante localStorage; de las demás, la base.
    await bd.formularios.bulkPut([
      { clave: 'a', texto: VIEJO, cuando: T + 5 },
      { clave: 'b', texto: NUEVO, cuando: T + 9 },
      { clave: 'c', texto: NUEVO, cuando: T + 9 },
    ])
    for (const [clave, texto, cuando] of [['a', NUEVO, 9], ['b', VIEJO, 5]] as const) {
      navegador.setItem(PREFIJO + clave, texto)
      navegador.setItem(CUANDO + clave, String(T + cuando))
    }
    fallarEn(1, 'no cabe')
    const { f } = await pestana()
    expect(['a', 'b', 'c'].map((clave) => f.leer(clave))).toEqual([NUEVO, NUEVO, NUEVO])
    expect((await enLaBase(bd))['a']?.texto).toBe(VIEJO)
  })

  it('al abrir los datos de la app, antes de enseñar nada', async () => {
    const repo = await abrir(nombre)
    await formularios.anotar('nueva', NUEVO)
    repo.cerrar()
    ponerNavegador(new Navegador())
    expect(formularios.leer('nueva')).toBeNull()
    await abrir(nombre)
    expect(formularios.leer('nueva')).toBe(NUEVO)
  })

  it('lo que ya no hacía falta se recuerda un día, y después se olvida del todo', async () => {
    const una = await pestana()
    await una.f.anotar('nueva', VIEJO)
    await una.f.anotar('nueva', null)
    await una.f.anotar('terminos:sigue-a-medias', VIEJO)
    aLas(DIA - 1)
    expect(Object.keys(await enLaBase((await pestana()).bd))).toContain('nueva')
    aLas(DIA + 2)
    const { bd } = await pestana()
    expect(Object.keys(await enLaBase(bd))).toEqual(['terminos:sigue-a-medias'])
    expect([...navegador.datos.keys()].sort()).toEqual([CUANDO + 'terminos:sigue-a-medias', PREFIJO + 'terminos:sigue-a-medias'])
  })

  it('pero no mientras localStorage, que llega tarde al disco, pueda volver a como estaba', async () => {
    const { f } = await pestana()
    await f.anotar('nueva', VIEJO)
    const enElDisco = new Map(navegador.datos)
    await f.anotar('nueva', null)
    // Dos días seguidos se va la luz nada más abrir.
    for (const dia of [2, 3]) {
      aLas(dia * DIA)
      ponerNavegador(new Navegador(enElDisco))
      expect((await pestana()).f.leer('nueva'), `el día ${dia}`).toBeNull()
    }
  })
})

describe('si se corta la luz', () => {
  // Anotar son tres pasos: el texto y su fecha en localStorage, y la base. De lo que diera tiempo a hacer, vale lo último.
  it.each([
    ['antes de empezar', 0, false, 'antes'],
    ['entre el texto y su fecha', 1, false, 'después'],
    ['antes de llegar a la base', 2, false, 'después'],
    ['cuando ya estaba en los dos', 2, true, 'después'],
  ])('%s, lo escrito es lo de entonces', async (_cuando, pasos, llegaALaBase, queda) => {
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('antes'))
    aLas(1000)
    navegador.admite = pasos
    if (!llegaALaBase) bd.close()
    await f.anotar('nueva', escrito('después'))
    // Otra vez encendido.
    ponerNavegador(new Navegador(navegador.datos))
    expect((await pestana()).f.leer('nueva')).toBe(escrito(queda))
  })

  it.each([
    ['entre quitar el texto y anotar la fecha', 1],
    ['antes de llegar a la base', 2],
  ])('al quitar lo que ya no hace falta, %s: no vuelve', async (_cuando, pasos) => {
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('ya guardado'))
    aLas(1000)
    navegador.admite = pasos
    bd.close()
    await f.anotar('nueva', null)
    ponerNavegador(new Navegador(navegador.datos))
    expect((await pestana()).f.leer('nueva')).toBeNull()
  })

  it('y localStorage no había llegado al disco: lo tiene la base', async () => {
    const { f } = await pestana()
    await f.anotar('nueva', escrito('hace un minuto'))
    const enElDisco = new Map(navegador.datos)
    for (let i = 1; i <= 50; i++) {
      aLas(i * 1000)
      await f.anotar('nueva', escrito(`hasta aquí, ${i}`))
    }
    ponerNavegador(new Navegador(enElDisco))
    const { f: despues } = await pestana()
    expect(despues.leer('nueva')).toBe(escrito('hasta aquí, 50'))
    expect(despues.aMedias()).toEqual([{ clave: 'nueva', de: null, cuando: T + 50_000 }])
  })
})

describe('con el reloj hacia atrás', () => {
  it('lo último que se escribió sigue siendo lo último, en los dos almacenes', async () => {
    aLas(5 * DIA)
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('con el reloj adelantado'))
    aLas(0)
    await f.anotar('nueva', escrito('con el reloj en hora'))
    expect((await enLaBase(bd))['nueva']).toEqual({ clave: 'nueva', texto: escrito('con el reloj en hora'), cuando: T + 5 * DIA + 1 })
    ponerNavegador(new Navegador())
    expect((await pestana()).f.leer('nueva')).toBe(escrito('con el reloj en hora'))
    await f.anotar('nueva', null)
    expect((await pestana()).f.leer('nueva')).toBeNull()
  })
})

describe('con dos pestañas en el mismo formulario', () => {
  it('vale lo último que se anotó en cualquiera de las dos, también tras un cierre de golpe', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    await una.f.anotar('nueva', escrito('una, 1'))
    await otra.f.anotar('nueva', escrito('otra, 2'))
    await Promise.all([una.f.anotar('nueva', escrito('una, 3')), otra.f.anotar('nueva', escrito('otra, 4'))])
    expect([una.f.leer('nueva'), otra.f.leer('nueva')]).toEqual([escrito('otra, 4'), escrito('otra, 4')])
    ponerNavegador(new Navegador())
    expect((await pestana()).f.leer('nueva')).toBe(escrito('otra, 4'))
  })

  it('lo que una llega tarde a poner en la base no pisa lo que la otra anotó después', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    // Sin localStorage, cada una solo sabe de lo suyo.
    ponerNavegador(undefined)
    aLas(2000)
    await otra.f.anotar('nueva', escrito('lo último'))
    aLas(1000)
    await una.f.anotar('nueva', escrito('lo que tardó'))
    expect((await enLaBase(una.bd))['nueva']?.texto).toBe(escrito('lo último'))
    // Y en el mismo instante, vale lo que llegue después.
    aLas(2000)
    await una.f.anotar('nueva', escrito('a la vez'))
    expect((await enLaBase(una.bd))['nueva']?.texto).toBe(escrito('a la vez'))
  })

  it('al abrir otra no se toca lo que se está escribiendo en la primera', async () => {
    const una = await pestana()
    await una.f.anotar('nueva', escrito('sigo escribiendo'))
    const antes = new Map(navegador.datos)
    aLas(60_000)
    await pestana()
    expect(navegador.datos).toEqual(antes)
    expect(una.f.leer('nueva')).toBe(escrito('sigo escribiendo'))
  })
})

describe('si el mismo formulario se queda a medias en varias pestañas', () => {
  const TODOS = 'glosario-espiritual:formulario-todos:'
  const [A, B, C] = ['de A', 'de B', 'de C'].map(escrito) as [string, string, string]
  /** Lo que va saliendo al volver a abrir la app y acabar cada vez lo que se recupera. */
  async function loQueSale(): Promise<string[]> {
    const { f } = await pestana()
    const salen: string[] = []
    for (let texto = f.leer('nueva'); texto !== null && salen.length < 10; texto = f.leer('nueva')) {
      salen.push(texto)
      await f.anotar('nueva', null)
    }
    return salen
  }

  it('queda lo último de cada una, en los dos almacenes; y cada una cambia y quita solo lo suyo', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    await una.f.anotar('nueva', A, null)
    aLas(1000)
    await otra.f.anotar('nueva', B, null)
    // En su sitio de siempre, lo último: es lo que lee la 1.0.0.
    expect(navegador.getItem(PREFIJO + 'nueva')).toBe(B)
    expect(await enLaBase(una.bd)).toEqual({ nueva: { clave: 'nueva', texto: B, cuando: T + 1000, todos: [A, B] } })
    expect(una.f.aMedias()).toEqual([
      { clave: 'nueva', de: null, cuando: T + 1000 },
      { clave: 'nueva', de: null, cuando: null },
    ])
    aLas(2000)
    await una.f.anotar('nueva', escrito('de A, y más'), A)
    expect(otra.f.leer('nueva')).toBe(escrito('de A, y más'))
    aLas(3000)
    await una.f.anotar('nueva', null, escrito('de A, y más'))
    expect(otra.f.leer('nueva')).toBe(B)
    expect(otra.f.aMedias()).toEqual([{ clave: 'nueva', de: null, cuando: T + 3000 }])
    // Con lo de una sola, todo está como siempre. También si en las dos se ha escrito lo mismo.
    const comoSiempre = { nueva: { clave: 'nueva', texto: B, cuando: T + 3000 } }
    expect([...navegador.datos.keys()].sort()).toEqual([CUANDO + 'nueva', PREFIJO + 'nueva'])
    expect(await enLaBase(una.bd)).toEqual(comoSiempre)
    aLas(4000)
    await una.f.anotar('nueva', B, null)
    expect(await enLaBase(una.bd)).toEqual(comoSiempre)
  })

  it('tras un cierre de golpe, la base tiene lo de todas', async () => {
    const [una, otra, tercera] = [await pestana(), await pestana(), await pestana()]
    await una.f.anotar('nueva', A, null)
    await otra.f.anotar('nueva', B, null)
    await tercera.f.anotar('nueva', C, null)
    ponerNavegador(new Navegador())
    expect(await loQueSale()).toEqual([C, B, A])
  })

  it.each([0, 1, 2, 3, 4])('si se corta la luz tras %i pasos en localStorage, no falta lo de ninguna', async (pasos) => {
    const { f, bd } = await pestana()
    // Lo de la primera no llegó a la base.
    bd.close()
    await f.anotar('nueva', A, null)
    const alEscribir = new Map(navegador.datos)
    navegador.admite = pasos
    aLas(1000)
    await f.anotar('nueva', B, null)
    ponerNavegador(new Navegador(navegador.datos))
    expect(await loQueSale()).toContain(A)

    // Y al acabar la de encima, igual: sale lo de debajo.
    ponerNavegador(new Navegador([...alEscribir, [TODOS + 'nueva', JSON.stringify([A, B])], [PREFIJO + 'nueva', B], [CUANDO + 'nueva', String(T + 2000)]]))
    const otra = await pestana()
    otra.bd.close()
    navegador.admite = pasos
    aLas(3000)
    await otra.f.anotar('nueva', null, B)
    ponerNavegador(new Navegador(navegador.datos))
    expect(await loQueSale()).toContain(A)
  })

  it('al salir sin haber escrito nada más, no se cambia nada; pero si la base no pudo, se vuelve a intentar', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    await una.f.anotar('nueva', A, null)
    aLas(1000)
    escriturasFallan(nombre, corte)
    vi.spyOn(Date, 'now').mockImplementation(() => hora)
    await otra.f.anotar('nueva', B, null)
    vi.restoreAllMocks()
    vi.spyOn(Date, 'now').mockImplementation(() => hora)
    aLas(2000)
    const antes = new Map(navegador.datos)
    for (const { f, suyo } of [{ ...una, suyo: A }, { ...otra, suyo: B }]) await f.asegurar('nueva', suyo)
    expect(navegador.datos).toEqual(antes)
    expect(await enLaBase(una.bd)).toEqual({ nueva: { clave: 'nueva', texto: B, cuando: T + 1000, todos: [A, B] } })
  })

  it('al salir, lo que otra pestaña recuperó y ya guardó no vuelve; lo que se ha perdido, sí', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    await una.f.anotar('nueva', A, null)
    await otra.f.anotar('nueva', null)
    await una.f.asegurar('nueva', A)
    expect(una.f.leer('nueva')).toBeNull()
    // Se borran los datos del sitio con el formulario abierto.
    await una.f.anotar('nueva', B, A)
    ponerNavegador(new Navegador())
    await una.f.asegurar('nueva', B)
    expect(una.f.leer('nueva')).toBe(B)
  })

  it('con localStorage lleno, la otra no puede ver lo de esta: al salir se vuelve a anotar, y quedan las dos', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    await una.f.anotar('obras:o-1', A, null)
    navegador.admite = 0
    await una.f.anotar('obras:o-1', escrito('de A, y más'), A)
    navegador.admite = Infinity
    aLas(1000)
    await otra.f.anotar('obras:o-1', B, null)
    aLas(2000)
    await una.f.asegurar('obras:o-1', escrito('de A, y más'))
    expect(otra.f.leer('obras:o-1')).toBe(B)
    expect((await enLaBase(una.bd))['obras:o-1']?.todos).toEqual([escrito('de A, y más'), A, B])
    // Ya cupo, y la otra lo ha podido ver: si lo recupera y lo acaba, no vuelve.
    await otra.f.descartarTodos()
    await una.f.asegurar('obras:o-1', escrito('de A, y más'))
    expect(una.f.aMedias()).toEqual([])
  })

  it('al descartarlos no queda lo de ninguna, ni vuelve; lo que no se puede leer no espera turno', async () => {
    const [una, otra] = [await pestana(), await pestana()]
    navegador.setItem(PREFIJO + 'nueva', '{"v":1')
    await una.f.anotar('nueva', A, null)
    await otra.f.anotar('nueva', B, null)
    expect((await enLaBase(una.bd))['nueva']?.todos).toEqual([A, B])
    // Aunque la 1.0.0 haya quitado lo de encima, lo demás sigue contando.
    navegador.removeItem(PREFIJO + 'nueva')
    expect(una.f.aMedias()).toHaveLength(2)
    await una.f.descartarTodos()
    expect(una.f.aMedias()).toEqual([])
    expect([...navegador.datos.keys()]).toEqual([CUANDO + 'nueva'])
    ponerNavegador(new Navegador())
    expect(await loQueSale()).toEqual([])
  })

  it('si lo de las demás no se puede leer, vale lo de encima', async () => {
    const { f } = await pestana()
    await f.anotar('nueva', A, null)
    for (const roto of ['[1', '7', 'null', '[1,{}]']) {
      navegador.setItem(TODOS + 'nueva', roto)
      expect(f.leer('nueva')).toBe(A)
      expect(f.aMedias()).toHaveLength(1)
    }
  })

  // La 1.0.0 no sabe de otras pestañas: al cerrarse escribe en su sitio de siempre, sin fecha, y al guardar o cancelar lo quita.
  describe('y una de ellas es de la 1.0.0', () => {
    const DE_LA_V1 = escrito('de la 1.0.0')

    it('se cierra la última y lo pisa: no se pierde lo que se escribió después en la nueva', async () => {
      const { f } = await pestana()
      await f.anotar('nueva', A, null)
      navegador.setItem(PREFIJO + 'nueva', DE_LA_V1)
      expect(await loQueSale()).toEqual([DE_LA_V1, A])
      // También si había algo de más pestañas.
      await f.anotar('nueva', A, null)
      await f.anotar('nueva', B, null)
      navegador.setItem(PREFIJO + 'nueva', DE_LA_V1)
      expect(await loQueSale()).toEqual([DE_LA_V1, B, A])
    })

    it('lo pisa o lo quita mientras la nueva sigue abierta: al salir de la nueva, lo suyo vuelve, sin tapar lo de la otra', async () => {
      const { f, bd } = await pestana()
      await f.anotar('nueva', A, null)
      navegador.setItem(PREFIJO + 'nueva', DE_LA_V1)
      aLas(1000)
      await f.asegurar('nueva', A)
      expect((await enLaBase(bd))['nueva']).toEqual({ clave: 'nueva', texto: DE_LA_V1, cuando: T + 1000, todos: [A, DE_LA_V1] })
      await f.descartarTodos()
      await f.anotar('nueva', B, null)
      navegador.removeItem(PREFIJO + 'nueva')
      await f.asegurar('nueva', B)
      expect(f.leer('nueva')).toBe(B)
    })
  })
})

describe('si falla uno de los dos almacenes, se sigue con el otro y sin decir nada', () => {
  it('localStorage lleno: mientras siga abierta la app se lee lo último, y al volver a abrirla lo da la base', async () => {
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('cabía'))
    aLas(1000)
    navegador.admite = 0
    await f.anotar('nueva', escrito('ya no cabe'))
    expect(navegador.getItem(PREFIJO + 'nueva')).toBe(escrito('cabía'))
    expect(f.leer('nueva')).toBe(escrito('ya no cabe'))
    expect((await enLaBase(bd))['nueva']?.texto).toBe(escrito('ya no cabe'))

    const sigueLleno = await pestana()
    expect(sigueLleno.f.leer('nueva')).toBe(escrito('ya no cabe'))
    expect(sigueLleno.f.aMedias()).toEqual([{ clave: 'nueva', de: null, cuando: T + 1000 }])
    // Se hace sitio: vuelve a su sitio de siempre.
    navegador.admite = Infinity
    aLas(2000)
    await sigueLleno.f.anotar('nueva', escrito('cabe otra vez'))
    expect(navegador.getItem(PREFIJO + 'nueva')).toBe(escrito('cabe otra vez'))
    // Lo que escriba después otra pestaña manda sobre lo que esta tuvo que apartar.
    aLas(3000)
    navegador.admite = 0
    await sigueLleno.f.anotar('nueva', escrito('apartado'))
    navegador.admite = Infinity
    aLas(4000)
    await (await pestana()).f.anotar('nueva', escrito('de la otra pestaña'))
    expect(sigueLleno.f.leer('nueva')).toBe(escrito('de la otra pestaña'))
  })

  it.each([
    ['no existe', () => ponerNavegador(undefined)],
    [
      'está prohibido',
      () =>
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          get: () => {
            throw new DOMException('Prohibido', 'SecurityError')
          },
        }),
    ],
  ])('localStorage %s: todo pasa por la base', async (_que, quitarlo) => {
    quitarlo()
    const { f } = await pestana()
    await f.anotar('nueva', escrito('solo en la base'))
    await f.anotar('obras:o-1', escrito('otro'))
    await f.anotar('obras:o-1', null)
    expect(f.leer('nueva')).toBe(escrito('solo en la base'))
    const otra = await pestana()
    expect(otra.f.leer('nueva')).toBe(escrito('solo en la base'))
    expect(otra.f.aMedias().map((x) => x.clave)).toEqual(['nueva'])
    await otra.f.descartarTodos()
    expect((await pestana()).f.aMedias()).toEqual([])
  })

  it.each([
    ['está cerrada', (bd: BaseDatos) => bd.close()],
    ['no tiene sitio', () => escriturasFallan(nombre, sinEspacio)],
    ['ha perdido la conexión', () => escriturasFallan(nombre, corte)],
  ])('la base %s: queda en localStorage, y la base se pone al día cuando puede', async (_que, estropear) => {
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('de antes'))
    estropear(bd)
    aLas(1000)
    await expect(f.anotar('nueva', escrito('de después'))).resolves.toBeUndefined()
    expect(f.leer('nueva')).toBe(escrito('de después'))
    vi.restoreAllMocks()
    vi.spyOn(Date, 'now').mockImplementation(() => hora)
    const otra = await pestana()
    expect(otra.f.leer('nueva')).toBe(escrito('de después'))
    expect((await enLaBase(otra.bd))['nueva']?.texto).toBe(escrito('de después'))
  })

  it('la base falla una vez: al salir de la pantalla se vuelve a intentar, aunque no se haya escrito nada más', async () => {
    const { f, bd } = await pestana()
    escriturasFallan(nombre, corte)
    await f.anotar('nueva', escrito('uno'))
    vi.restoreAllMocks()
    vi.spyOn(Date, 'now').mockImplementation(() => hora)
    expect(await enLaBase(bd)).toEqual({})
    aLas(1000)
    await f.anotar('nueva', escrito('uno'))
    expect(await enLaBase(bd)).toEqual({ nueva: { clave: 'nueva', texto: escrito('uno'), cuando: T } })
  })

  it('la base no se puede ni leer al abrir: la app se abre igual, con lo de localStorage', async () => {
    const bd = crearBaseDatos(nombre)
    await bd.open()
    bd.close()
    navegador.setItem(PREFIJO + 'nueva', escrito('lo de siempre'))
    const f = new Formularios()
    await expect(f.conectar(bd)).resolves.toBeUndefined()
    expect(f.leer('nueva')).toBe(escrito('lo de siempre'))
  })

  it('con los datos ya cerrados se sigue anotando en localStorage', async () => {
    ;(await abrir(nombre)).cerrar()
    await formularios.anotar('nueva', escrito('ya sin base'))
    expect(formularios.leer('nueva')).toBe(escrito('ya sin base'))
    expect(await enLaBase((await pestana()).bd)).toEqual({})
  })
})

describe('cuántos hay a medias, y descartarlos', () => {
  it('dice cuáles son y de cuándo; lo que no se puede leer no cuenta', async () => {
    const { f } = await pestana()
    await f.anotar('nueva', '{"cita":"a"}')
    aLas(5)
    for (const clave of ['d-1', 'terminos:t-1', 'autores:a-1', 'obras:o-1', 'ediciones:e-1', 'ya-guardada']) await f.anotar(clave, '{"b":1}')
    await f.anotar('ya-guardada', null)
    navegador.setItem(PREFIJO + 'de-la-1.0.0', '{"v":1}')
    navegador.setItem(PREFIJO + 'roto', '{"v":1')
    navegador.setItem('glosario-espiritual:tema', 'oscuro')
    navegador.setItem('otra-app:formulario:x', '{"v":1}')
    expect(f.aMedias()).toEqual([
      { clave: 'nueva', de: null, cuando: T },
      { clave: 'd-1', de: { tabla: 'definiciones', id: 'd-1' }, cuando: T + 5 },
      { clave: 'terminos:t-1', de: { tabla: 'terminos', id: 't-1' }, cuando: T + 5 },
      { clave: 'autores:a-1', de: { tabla: 'autores', id: 'a-1' }, cuando: T + 5 },
      { clave: 'obras:o-1', de: { tabla: 'obras', id: 'o-1' }, cuando: T + 5 },
      { clave: 'ediciones:e-1', de: { tabla: 'ediciones', id: 'e-1' }, cuando: T + 5 },
      { clave: 'de-la-1.0.0', de: { tabla: 'definiciones', id: 'de-la-1.0.0' }, cuando: null },
    ])
  })

  it('al descartarlos no queda ninguno, ni vuelven tras un cierre de golpe; lo demás del navegador no se toca', async () => {
    const { f } = await pestana()
    for (let i = 0; i < 40; i++) await f.anotar(`terminos:t-${i}`, `{"n":${i}}`)
    navegador.setItem(PREFIJO + 'roto', '{"v":1')
    navegador.setItem('glosario-espiritual:tema', 'oscuro')
    const enElDisco = new Map(navegador.datos)
    expect(f.aMedias()).toHaveLength(40)
    await f.descartarTodos()
    expect(f.aMedias()).toEqual([])
    expect([...navegador.datos.keys()].filter((k) => k.startsWith(PREFIJO))).toEqual([])
    expect(navegador.getItem('glosario-espiritual:tema')).toBe('oscuro')
    // localStorage no había llegado al disco: lo sabe la base.
    ponerNavegador(new Navegador(enElDisco))
    expect((await pestana()).f.aMedias()).toEqual([])
  })
})

describe('lo que la 1.0.0 dejó a medias', () => {
  it.each([
    ['a', formulariosV1(), 3],
    ['b', formulariosBV1(), 6],
  ] as const)('la foto «%s»: al actualizar, ni un carácter de menos, y nada más del navegador cambia', async (foto, congelado, cuantos) => {
    ponerNavegador(new Navegador(Object.entries(congelado.localStorage)))
    await sembrarBases(basesV1(foto).map((b) => ({ ...b, nombre: b.nombre.replace('glosario-espiritual', nombre) })))
    await abrir(nombre)
    expect(Object.fromEntries(navegador.datos)).toEqual(congelado.localStorage)
    for (const { clave } of Object.values(congelado.casos)) expect(formularios.leer(clave.slice(PREFIJO.length)), clave).toBe(congelado.localStorage[clave])
    const aMedias = formularios.aMedias()
    expect(aMedias.map((x) => PREFIJO + x.clave).sort()).toEqual(Object.values(congelado.casos).map((c) => c.clave).sort())
    expect(aMedias).toHaveLength(cuantos)
    expect(new Set(aMedias.map((x) => x.cuando))).toEqual(new Set([null]))
  })

  it('si se abre y se deja tal cual, desde entonces lleva fecha y está también en la base', async () => {
    navegador.setItem(PREFIJO + 'nueva', escrito('lo de antes'))
    const { f, bd } = await pestana()
    await f.anotar('nueva', escrito('lo de antes'))
    expect(await enLaBase(bd)).toEqual({ nueva: { clave: 'nueva', texto: escrito('lo de antes'), cuando: T } })
    // Aunque se pierda lo de localStorage.
    ponerNavegador(new Navegador())
    expect((await pestana()).f.leer('nueva')).toBe(escrito('lo de antes'))
  })
})
