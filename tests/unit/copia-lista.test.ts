/**
 * La copia lista antes del toque, y vuelta a leer siempre: lo que se prepara tiene que decir lo mismo que hay guardado o, si no, se dice y no
 * se da por hecha (anexo B, 8). Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copiaAPunto, prepararCopia, type CopiaLista } from '../../src/datos/copia-lista'
import { crearCopia, leerCopia } from '../../src/datos/formato2'
import { vista } from '../../src/datos/nucleo/vista'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import type { Repositorio } from '../../src/datos/repositorio'
import type { Listas } from '../../src/dominio/tipos'
import { crudoAlAzar, listasAlAzar } from './ayudas-formato2'
import { dondeSeHaceUnaCopia, pantallasQueHacenUnaCopia } from './ayudas-planes'
import { abrir, borrarBase, cierreForzado, conDatos, leida, limpiarTrasPrueba, nombreNuevo, nombres } from './ayudas-repositorio'
import { crearAzar } from './nucleo/banco/azar'

afterEach(limpiarTrasPrueba)

const termino = (repo: Repositorio, nombre: string) => repo.guardar('terminos', null, { nombre, variantes: [] })

/** Los términos que lleva una copia. */
const palabrasDe = async (copia: CopiaLista) => [...(await leida(copia.texto)).crudo.terminos.values()].map((t) => t.nombre).sort()

describe('la copia está lista antes del toque', () => {
  it('se prepara una vez, y sirve mientras no cambien los datos: la de ahora mismo, sin esperar', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const aPunto = copiaAPunto(repo)
    expect(copiaAPunto(repo)).toBe(aPunto)
    expect(aPunto.actual).toBeNull()
    const exportar = vi.spyOn(repo, 'exportar')
    const [una, otra] = await Promise.all([aPunto.preparar(), copiaAPunto(repo).preparar()])
    expect(otra).toBe(una)
    expect(aPunto.actual).toBe(una)
    expect(await aPunto.preparar()).toBe(una)
    // Anotar que está hecha no cambia los datos: sigue valiendo.
    expect(una.problema).toBeNull()
    await repo.anotarCopia(una.cuando, una.marca!)
    expect(aPunto.actual).toBe(una)
    expect(exportar).toHaveBeenCalledTimes(1)
    // Es la que se comprobará después: la última que se hizo aquí, y con lo de ahora.
    expect(await repo.comprobarCopia(una.texto)).toMatchObject({ igual: true, hechaEn: una.cuando })
    expect(repo.situacionDeLasCopias()).toMatchObject({ ultima: { cuando: una.cuando, alDia: true }, ultimaComprobada: true })
  })

  it('si cambia algo, deja de valer en ese momento, y se prepara otra con lo nuevo', async () => {
    const repo = await abrir()
    await termino(repo, 'uno')
    const aPunto = copiaAPunto(repo)
    const primera = await aPunto.preparar()
    await termino(repo, 'dos')
    expect(aPunto.actual).toBeNull()
    const segunda = await aPunto.preparar()
    expect(await palabrasDe(primera)).toEqual(['uno'])
    expect(await palabrasDe(segunda)).toEqual(['dos', 'uno'])
    await expect(repo.anotarCopia(primera.cuando, primera.marca!)).rejects.toThrow('no van en ella')
    // Las listas de tipos también van en la copia.
    await repo.guardarListas({ tiposAutor: ['Tipo inventado'], tiposDocumento: [] })
    expect(aPunto.actual).toBeNull()
    expect((await leida((await aPunto.preparar()).texto)).listas).toEqual({ tiposAutor: ['Tipo inventado'], tiposDocumento: [] })
  })

  it('si cambia algo mientras se prepara, la que se entrega ya lo lleva', async () => {
    const repo = await abrir()
    await termino(repo, 'uno')
    const deVerdad = repo.exportar.bind(repo)
    const mientras = (nombre: string) => async (ahora?: Date) => {
      const copia = await deVerdad(ahora)
      await termino(repo, nombre)
      return copia
    }
    const exportar = vi.spyOn(repo, 'exportar').mockImplementationOnce(mientras('dos'))
    const copia = await copiaAPunto(repo).preparar()
    expect(await palabrasDe(copia)).toEqual(['dos', 'uno'])
    expect(copia.marca).toBe(repo.ultimoCambio)
    expect(exportar).toHaveBeenCalledTimes(2)

    // Una suelta es de cuando se pidió, y se nota: no se puede anotar como si llevara lo de después.
    exportar.mockImplementationOnce(mientras('tres'))
    const suelta = await prepararCopia(repo)
    expect(suelta.marca).toBe(copia.marca)
    await expect(repo.anotarCopia(suelta.cuando, suelta.marca!)).rejects.toThrow('no van en ella')
  })

  it('si mientras se prepara cambian solo las listas de tipos, la copia es de cuando se pidió: no es que haya salido mal', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const marca = repo.ultimoCambio
    const deVerdad = repo.exportar.bind(repo)
    vi.spyOn(repo, 'exportar').mockImplementationOnce(async (ahora) => {
      const copia = await deVerdad(ahora)
      await repo.guardarListas({ tiposAutor: ['Tipo inventado'], tiposDocumento: [] })
      return copia
    })
    const suelta = await prepararCopia(repo)
    expect(suelta).toMatchObject({ problema: null, marca })
    await expect(repo.anotarCopia(suelta.cuando, suelta.marca!)).rejects.toThrow('no van en ella')
  })

  it('la de ayer ya no vale: su nombre diría que es de ayer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-30T23:58:00'))
    const repo = await abrir()
    await conDatos(repo)
    const aPunto = copiaAPunto(repo)
    const deAyer = await aPunto.preparar()
    vi.setSystemTime(new Date('2026-12-30T23:59:59'))
    expect(aPunto.actual).toBe(deAyer)
    vi.setSystemTime(new Date('2026-12-31T00:00:01'))
    expect(aPunto.actual).toBeNull()
    expect((await aPunto.preparar()).cuando).toBe(Date.now())
  })

  it('si no se puede hacer, se dice, y se puede volver a intentar', async () => {
    const repo = await abrir()
    await conDatos(repo)
    vi.spyOn(repo, 'exportar').mockRejectedValueOnce(new Error('Fallo de prueba'))
    const aPunto = copiaAPunto(repo)
    await expect(aPunto.preparar()).rejects.toThrow('Fallo de prueba')
    expect(aPunto.actual).toBeNull()
    expect((await aPunto.preparar()).problema).toBeNull()
  })

  it('si el navegador borró los datos con la app abierta, se puede preparar la copia de lo que se ve', async () => {
    const nombre = nombreNuevo('desaparecidos')
    const repo = await abrir(nombre)
    await conDatos(repo, 'palabra uno')
    cierreForzado(nombre)
    await borrarBase(nombre)
    await expect(termino(repo, 'palabra dos')).rejects.toThrow()
    expect(repo.incidencia).toBe('datos-desaparecidos')
    const copia = await copiaAPunto(repo).preparar()
    expect(copia.problema).toBeNull()
    expect(await palabrasDe(copia)).toEqual(['palabra uno'])
  })
})

describe('se vuelve a leer siempre, y tiene que decir lo mismo', () => {
  /** Lo que le hace falta de un repositorio, con esos datos. */
  const conEso = (crudo: Crudo, listas: Listas | null) => ({
    foto: { crudo, calculo: vista(crudo) },
    listasPersonalizadas: listas,
    ultimoCambio: 7,
    exportar: (ahora?: Date) => crearCopia(crudo, listas, ahora ?? new Date(), 'pruebas'),
  })

  it('la de cualquier cosa que se pueda guardar sale bien', async () => {
    for (let semilla = 1; semilla <= 40; semilla++) {
      const azar = crearAzar(semilla)
      const [crudo, listas] = [crudoAlAzar(azar, 3), listasAlAzar(azar)]
      expect(await prepararCopia(conEso(crudo, listas)), `semilla ${semilla}`).toMatchObject({ problema: null, marca: 7 })
    }
  })

  /** Abre la app con la base estropeada a mano: con ese registro cambiado, o esas listas. */
  async function conLaBaseTocada(tabla: string, cambios: object): Promise<Repositorio> {
    const nombre = nombreNuevo('tocada')
    const repo = await abrir(nombre)
    const { termino: uno } = await conDatos(repo, 'palabra uno')
    await repo.guardarListas({ tiposAutor: ['Tipo inventado'], tiposDocumento: [] })
    await repo.guardar('terminos', uno.id, { nombre: 'palabra uno', variantes: ['otra forma'] })
    repo.cerrar()
    const bd = await new Dexie(nombre).open()
    const tablaDe = bd.table<Record<string, unknown>>(tabla)
    const suyo = (await tablaDe.toArray()).find((x) => tabla !== 'ajustes' || x['clave'] === 'listas')!
    await tablaDe.put({ ...suyo, ...cambios })
    bd.close()
    return abrir(nombre)
  }
  const noHaSalidoBien = (donde: string) =>
    `Esta copia no ha salido bien: algo falla en ${donde}, y no se podría volver a leer. Si puedes, corrígelo y haz otra; mientras tanto, no borres las copias que ya tengas.`

  it.each([
    ['un término sin nombre', 'terminos', { nombre: undefined }, 'el término «sin nombre»'],
    ['un término sin fechas', 'terminos', { creadoEn: undefined }, 'el término «palabra uno»'],
    ['una definición con una clase que no existe', 'definiciones', { clase: 'inventada' }, 'la definición «Cita inventada sobre palabra uno.»'],
    ['un enlace con otro identificador', 'enlaces', { id: 'otro' }, 'la definición «Cita inventada sobre palabra uno.»'],
    ['las listas de tipos', 'ajustes', { valor: { tiposAutor: 'Tipo inventado', tiposDocumento: [] } }, 'las listas de tipos'],
  ] as const)('si no, lo dice, con el nombre de lo que falla, y no se puede dar por hecha: %s', async (_que, tabla, cambios, donde) => {
    const repo = await conLaBaseTocada(tabla, cambios)
    // La app abre y se ve todo.
    expect(nombres(repo)).toHaveLength(1)
    const copia = await copiaAPunto(repo).preparar()
    expect(copia).toMatchObject({ problema: noHaSalidoBien(donde), marca: null })
    // El archivo está, por si sirve para arreglarlo.
    expect(copia.texto).toContain('Tratado Inventado de palabra uno')
    expect(copiaAPunto(repo).actual).toBe(copia)
    // @ts-expect-error Con un problema no hay marca: no se puede anotar sin mirarlo antes.
    const anotar = () => repo.anotarCopia(copia.cuando, copia.marca)
    await expect(anotar()).rejects.toThrow()
    expect(repo.situacionDeLasCopias().ultima).toBeNull()
  })

  it('una marca de la papelera estropeada también', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const { crudo } = repo.foto
    const mala = { ...crudo, marcas: new Map([['x', { id: 'x', tabla: 'terminos' as const, borradoEn: -1, actualizadoEn: 5 }]]) }
    expect(await prepararCopia(conEso(mala, null))).toMatchObject({ problema: noHaSalidoBien('la papelera'), marca: null })
  })

  it('si al escribirla se estropea, no se da por buena', async () => {
    const repo = await abrir()
    await conDatos(repo, 'palabra uno')
    const buena = await repo.exportar()
    // Se lee sin quejas, pero no dice lo mismo; o lo dice, y la huella no es la suya.
    const otra = structuredClone(buena)
    otra.datos.terminos[0]!['nombre'] = 'palabra dos'
    delete otra.huella
    for (const mala of [otra, { ...buena, huella: '0'.repeat(64) }]) {
      expect((await leerCopia(JSON.stringify(mala))).ok).toBe(true)
      vi.spyOn(repo, 'exportar').mockResolvedValueOnce(mala)
      expect((await prepararCopia(repo)).problema).not.toBeNull()
    }
  })
})

describe('ninguna pantalla hace una copia por su cuenta', () => {
  it('todas salen de prepararCopia, que las vuelve a leer', () => {
    expect(pantallasQueHacenUnaCopia(), 'Usa copiaAPunto(repo), y si la copia trae un problema, dilo').toEqual([])
  })

  it.each([
    ['la del repositorio', 'const copia = await repo.exportar()\ndescargar(copia)', [1]],
    ['con otro nombre', "const { exportar } = repo\nawait ctx.repo['exportar'](ahora)\nconst x = repo.exportar.bind(repo)", [1, 2, 3]],
    ['hecha a mano', "import {\n  crearCopia,\n  textoCopia as texto,\n} from '../datos/formato2'", [2, 3]],
    ['la que ya está leída', "import { botonesCopia } from './exportar'\nawait copiaAPunto(repo).preparar() // y no repo.exportar()", []],
  ])('%s', (_nombre, codigo, lineas) => {
    expect(dondeSeHaceUnaCopia('pantalla.ts', codigo)).toEqual(lineas)
  })
})
