/**
 * «Comprobar la copia» (anexo B, 8, y apartado 10 de DATOS-v2): el dueño elige un archivo, y la app dice si lleva EXACTAMENTE lo que hay
 * ahora y, si no, por qué; y recuerda de cuándo es la última que comprobó. Todos los datos son ficticios.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comparar, leerArchivo, situacionDeLasCopias, type CopiasAnotadas } from '../../src/datos/comprobar-copia'
import { crearCopia, leerCopia, textoCopia } from '../../src/datos/formato2'
import { mismoCrudo } from '../../src/datos/nucleo/crudo'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import { fijarPreferida, mandarAPapelera, ponerExpresion, ponerVersiculo, terminarCapitulo, unirFamilia, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import type { Repositorio } from '../../src/datos/repositorio'
import type { Listas } from '../../src/dominio/tipos'
import { antesDeCadaEscritura } from './ayudas-cortes'
import { crudoAlAzar } from './ayudas-formato2'
import { abrir, borrarBase, cierreForzado, conDatos, corte, DIA, escriturasFallan, leida, limpiarTrasPrueba, nombreNuevo, sinEspacio } from './ayudas-repositorio'
import { crearAzar } from './nucleo/banco/azar'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { crudoDe } from './nucleo/banco/mundo'

afterEach(() => {
  limpiarTrasPrueba()
  vi.unstubAllEnvs()
})

/** El archivo de una copia hecha en ese momento, sin anotarla. */
const copiar = async (repo: Repositorio, ahora = new Date()): Promise<string> => textoCopia(await repo.exportar(ahora))

const ESTA_BIEN = 'Esta copia está bien: lleva exactamente lo que hay ahora en este aparato.'
const termino = (repo: Repositorio, nombre: string) => repo.guardar('terminos', null, { nombre, variantes: [] })

/** Con la hora parada ahí. */
const aLas = (hora: string): number => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(hora))
  return Date.now()
}
const pasaUnMinuto = () => vi.setSystemTime(Date.now() + 60_000)

describe('la copia que se acaba de guardar', () => {
  it('está bien, queda anotada como comprobada y no cambia ningún dato', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const antes = { foto: repo.foto, ultimoCambio: repo.ultimoCambio, listas: repo.listasPersonalizadas }
    const cuando = Date.now() - 5000
    const comprobacion = await repo.comprobarCopia(await copiar(repo, new Date(cuando)))
    const resumen = expect.objectContaining({ terminos: 1, definiciones: 1, autores: 1, obras: 1, ediciones: 0, papelera: 0 })
    expect(comprobacion).toEqual({ igual: true, frase: ESTA_BIEN, prueba: expect.anything(), hechaEn: cuando, resumen, anotada: true })
    expect(repo.foto).toBe(antes.foto)
    expect(repo.ultimoCambio).toBe(antes.ultimoCambio)
    expect(repo.listasPersonalizadas).toBe(antes.listas)
    const copia = { cuando, dias: 0, alDia: true }
    expect(repo.situacionDeLasCopias()).toEqual({ ultima: copia, comprobada: copia, ultimaComprobada: true })
  })

  it('también si el glosario está vacío, y si por el camino le han cambiado los saltos de línea o le han puesto la marca del principio', async () => {
    const repo = await abrir()
    expect(await repo.comprobarCopia(await copiar(repo))).toMatchObject({ igual: true, frase: ESTA_BIEN })
    await conDatos(repo)
    const texto = await copiar(repo)
    expect(await repo.comprobarCopia(`\uFEFF${texto.replaceAll('\n', '\r\n')}`)).toMatchObject({ igual: true, frase: ESTA_BIEN })
  })

  it('y la que se hizo con la 1.0.0, si lo que hay es eso mismo ya puesto al día', async () => {
    const deLaV1 = readFileSync(new URL('../datos/v1/copia-1.0.0.json', import.meta.url), 'utf8')
    const repo = await abrir()
    await repo.importar(await leida(deLaV1), 'reemplazar', 'copia-1.0.0.json')
    expect(repo.estado.definiciones.size).toBeGreaterThan(0)
    expect(await repo.comprobarCopia(deLaV1)).toMatchObject({ igual: true, anotada: true, frase: ESTA_BIEN })
    await termino(repo, 'término de la versión de ahora')
    expect(await repo.comprobarCopia(deLaV1)).toMatchObject({ igual: false, porque: 'de-antes' })
  })
})

describe('si no es lo que hay ahora, dice por qué', () => {
  beforeEach(() => void aLas('2026-12-31T10:00:00'))

  /** Comprueba una copia de antes de hacer eso, y devuelve lo que dice. */
  async function deAntesDe(repo: Repositorio, hacer: () => Promise<unknown>): Promise<string> {
    pasaUnMinuto()
    const texto = await copiar(repo)
    pasaUnMinuto()
    await hacer()
    const comprobacion = await repo.comprobarCopia(texto)
    expect(comprobacion).toMatchObject({ igual: false, porque: 'de-antes' })
    return comprobacion.frase
  }
  const esDeAntes = (donde: string) => `Esta copia se lee bien, pero es de antes de tus últimos cambios (el último, en ${donde}). Haz otra.`

  it('es de antes de tal cambio, y lo nombra', async () => {
    const repo = await abrir()
    const { termino: uno, definicion } = await conDatos(repo, 'palabra uno')
    let otro!: Awaited<ReturnType<typeof conDatos>>
    // Lo que se escribe de una vez se nombra por su término.
    expect(await deAntesDe(repo, async () => (otro = await conDatos(repo, 'palabra dos')))).toBe(esDeAntes('el término «palabra dos»'))
    const autorId = repo.estado.obras.get(otro.definicion.obraId!)!.autorId!
    const casos: [hacer: () => Promise<unknown>, donde: string][] = [
      [() => repo.guardar('terminos', uno.id, { nombre: 'palabra cambiada', variantes: [] }), 'el término «palabra cambiada»'],
      [() => repo.guardar('autores', autorId, { nombre: 'Autora Ficticia', clase: 'persona', tipos: [], notaFechas: '' }), 'el autor «Autora Ficticia»'],
      [() => repo.hacer(fijarPreferida(definicion.id, uno.id, true)), 'la definición «Cita inventada sobre palabra uno.»'],
      [() => repo.hacer(ponerVersiculo(otro.termino.id, { libro: 'lucas', capitulo: 3, versiculo: '2' }, false)), 'el término «palabra dos»'],
      [() => repo.hacer(terminarCapitulo('lucas', 3)), 'el capítulo Lucas 3'],
      [() => repo.hacer(ponerExpresion(otro.termino.id, uno.id)), 'el término «palabra dos»'],
      [() => repo.hacer(mandarAPapelera('definiciones', definicion.id)), 'la definición «Cita inventada sobre palabra uno.»'],
    ]
    for (const [hacer, donde] of casos) expect(await deAntesDe(repo, hacer)).toBe(esDeAntes(donde))
    // El lazo de una familia se guarda siempre en el mismo orden: se nombra uno de los dos.
    expect(await deAntesDe(repo, () => repo.hacer(unirFamilia(uno.id, otro.termino.id)))).toMatch(/\(el último, en el término «palabra (cambiada|dos)»\)/)
  })

  it('es de antes de vaciar la papelera, que no deja escrito cuándo fue; o en ella se vació y aquí no', async () => {
    const repo = await abrir()
    const { definicion } = await conDatos(repo)
    await repo.hacer(mandarAPapelera('definiciones', definicion.id))
    const conPapelera = await leida(await copiar(repo))
    expect(await deAntesDe(repo, () => repo.hacer(vaciarPapelera()))).toBe('Esta copia se lee bien, pero es de antes de vaciar la papelera. Haz otra.')
    // Si después cambia algo más, se nombra eso, que sí se sabe cuándo fue.
    const vaciada = await copiar(repo)
    expect(await deAntesDe(repo, () => termino(repo, 'palabra de después'))).toBe(esDeAntes('el término «palabra de después»'))
    await repo.importar(conPapelera, 'reemplazar', 'de-antes.json')
    expect(await repo.comprobarCopia(vaciada)).toMatchObject({
      igual: false,
      porque: 'distinta',
      frase: 'Esta copia se lee bien, pero no es de lo que hay ahora en este aparato: en ella se vació la papelera, y aquí no. Quizá es de otro aparato o de otro momento.',
    })
  })

  it('si solo se movió una cosa, la nombra: el documento, la edición, o la definición que se puso en un término o que es su preferida', async () => {
    const repo = await abrir()
    const { definicion } = await conDatos(repo, 'palabra uno')
    const obraId = definicion.obraId!
    await repo.guardar('ediciones', null, { obraId, titulo: '', traductor: '', editorial: 'Editorial Ficticia', lugar: '', anio: '1999', detalles: '', url: '' })
    pasaUnMinuto()
    const archivo = await leerArchivo(await copiar(repo))
    const [crudo, despues] = [repo.foto.crudo, Date.now() + 60_000]
    const [obra, edicion, enlace] = [crudo.obras.get(obraId)!, [...crudo.ediciones.values()][0]!, [...crudo.enlaces.values()][0]!]
    const casos: [aqui: Crudo, donde: string][] = [
      [{ ...crudo, obras: new Map([[obra.id, { ...obra, existeEn: despues }]]) }, ' «Tratado Inventado de palabra uno»'],
      [{ ...crudo, ediciones: new Map([[edicion.id, { ...edicion, actualizadoEn: despues }]]) }, 'la edición «Editorial Ficticia»'],
      [{ ...crudo, enlaces: new Map([[enlace.id, { ...enlace, actualizadoEn: despues }]]) }, 'la definición «Cita inventada sobre palabra uno.»'],
      [{ ...crudo, enlaces: new Map([[enlace.id, { ...enlace, preferida: true, preferidaEn: despues }]]) }, 'la definición «Cita inventada sobre palabra uno.»'],
    ]
    for (const [aqui, donde] of casos) {
      const comparada = comparar(archivo, { crudo: aqui, listas: null })
      expect(comparada).toMatchObject({ igual: false, porque: 'de-antes' })
      expect(comparada.frase).toContain(`${donde}). Haz otra.`)
    }
  })

  it('si le faltan varios cambios, nombra el último', async () => {
    const repo = await abrir()
    await conDatos(repo, 'palabra uno')
    const frase = await deAntesDe(repo, async () => {
      await termino(repo, 'palabra dos')
      await termino(repo, 'palabra tres')
      await repo.hacer(terminarCapitulo('lucas', 4))
    })
    expect(frase).toBe(esDeAntes('el capítulo Lucas 4'))
  })

  it('es de otro aparato, o de otro momento: lleva cosas que aquí no están', async () => {
    const [repo, otro] = [await abrir(), await abrir()]
    await conDatos(repo, 'palabra de aquí')
    await conDatos(otro, 'palabra de allí')
    const comprobacion = await repo.comprobarCopia(await copiar(otro))
    expect(comprobacion).toMatchObject({
      igual: false,
      porque: 'distinta',
      anotada: false,
      frase:
        'Esta copia se lee bien, pero no es de lo que hay ahora en este aparato: lleva cosas que aquí no están o son distintas, como el término «palabra de allí». Quizá es de otro aparato o de otro momento.',
    })
    // Cuando aquí ya está todo lo suyo, no trae nada: pero tampoco es de antes de nada, porque lo que le falta es más viejo que ella.
    const suya = await copiar(otro, new Date(Date.now() + 1000))
    await repo.importar(await leida(suya), 'fusionar', 'de-otro.json')
    expect(await repo.comprobarCopia(suya)).toMatchObject({
      igual: false,
      porque: 'distinta',
      anotada: false,
      frase: 'Esta copia se lee bien, pero le faltan cosas que hay en este aparato, como el término «palabra de aquí». Quizá es de otro aparato. Haz otra.',
    })
  })

  it('un cambio en el mismo milisegundo en que se hizo es de después: si no, iría en ella', async () => {
    const repo = await abrir()
    await conDatos(repo)
    pasaUnMinuto()
    const texto = await copiar(repo)
    const nuevo = await termino(repo, 'palabra de después')
    expect(nuevo.actualizadoEn).toBe(Date.now())
    expect(await repo.comprobarCopia(texto)).toMatchObject({ porque: 'de-antes', frase: esDeAntes('el término «palabra de después»') })
  })

  describe('la última que se hizo aquí es de antes, y no de otro aparato', () => {
    /** Un aparato con una palabra, y la copia que hizo de ella. */
    async function conSuCopia() {
      const repo = await abrir()
      await conDatos(repo, 'palabra de aquí')
      const cuando = aLas('2027-01-10T10:00:00')
      const texto = await copiar(repo)
      await repo.anotarCopia(cuando, repo.ultimoCambio)
      return { repo, texto }
    }

    it('aunque lo que le falta sea más viejo que ella: se trajo después lo de otro aparato', async () => {
      const otro = await abrir()
      await conDatos(otro, 'palabra de allí')
      const suya = await leida(await copiar(otro))
      pasaUnMinuto()
      const { repo, texto } = await conSuCopia()
      pasaUnMinuto()
      await repo.importar(suya, 'fusionar', 'de-otro.json')
      expect(await repo.comprobarCopia(texto)).toMatchObject({ porque: 'de-antes', frase: esDeAntes('el término «palabra de allí»'), anotada: true })
    })

    it('ni si se hizo con la hora adelantada, y después se puso bien', async () => {
      const { repo, texto } = await conSuCopia()
      aLas('2027-01-05T10:00:00')
      await termino(repo, 'palabra de después')
      expect(await repo.comprobarCopia(texto)).toMatchObject({ porque: 'de-antes', frase: esDeAntes('el término «palabra de después»'), anotada: true })
    })

    it('ni si después se volvió a algo más antiguo; y entonces no se pide otra: lo que lleva esta puede hacer falta', async () => {
      const vacia = await leida(await copiar(await abrir()))
      const { repo, texto } = await conSuCopia()
      await repo.importar(vacia, 'reemplazar', 'de-antes.json')
      await termino(repo, 'palabra de después')
      expect(await repo.comprobarCopia(texto)).toMatchObject({
        porque: 'de-antes',
        frase: 'Esta copia se lee bien, pero es de antes de tus últimos cambios: lleva cosas que aquí no están o son distintas, como el término «palabra de aquí».',
        anotada: true,
      })
    })

    it('y la de otro sigue siendo de otro, aunque aquí se haya hecho alguna', async () => {
      const otro = await abrir()
      await conDatos(otro, 'palabra de allí')
      const suya = await copiar(otro)
      pasaUnMinuto()
      const { repo } = await conSuCopia()
      expect(await repo.comprobarCopia(suya)).toMatchObject({ porque: 'distinta', anotada: false })
    })
  })

  it('está vacía, o es aquí donde no hay nada', async () => {
    const repo = await abrir()
    const vacia = await copiar(repo)
    await conDatos(repo)
    const llena = await copiar(repo)
    expect(await repo.comprobarCopia(vacia)).toMatchObject({
      porque: 'vacia',
      frase: 'Esta copia está vacía: no lleva nada de lo que hay ahora en este aparato. Haz otra.',
      resumen: { terminos: 0 },
    })
    expect(await (await abrir()).comprobarCopia(llena)).toMatchObject({
      porque: 'distinta',
      frase: 'Esta copia se lee bien, pero no hay con qué compararla: ahora el glosario de este aparato está vacío.',
      resumen: { terminos: 1, definiciones: 1 },
    })
  })

  it('solo cambian las listas de tipos', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const texto = await copiar(repo)
    await repo.guardarListas({ tiposAutor: ['Tipo inventado'], tiposDocumento: [] })
    expect(await repo.comprobarCopia(texto)).toMatchObject({
      igual: false,
      porque: 'tipos',
      frase: 'Esta copia se lee bien, pero las listas de tipos (de autor y de documento) no son las de ahora. Lo demás es igual. Haz otra.',
    })
    const conEsas = await copiar(repo)
    expect(await repo.comprobarCopia(conEsas)).toMatchObject({ igual: true })
    // Basta con uno más, en cualquiera de las dos.
    for (const listas of [{ tiposAutor: ['Tipo inventado', 'Otro'], tiposDocumento: [] }, { tiposAutor: ['Tipo inventado'], tiposDocumento: ['Otro'] }]) {
      await repo.guardarListas(listas)
      expect(await repo.comprobarCopia(conEsas)).toMatchObject({ igual: false, porque: 'tipos' })
    }
  })

  it('en dos aparatos que se han juntado, los mismos tipos quedan en distinto orden: eso no cuenta', async () => {
    const [movil, tableta] = [await abrir(), await abrir()]
    await conDatos(movil)
    const juntar = async (en: Repositorio, de: Repositorio) => en.importar(await leida(await copiar(de)), 'fusionar', 'del-otro.json')
    await juntar(tableta, movil)
    await movil.guardarListas({ tiposAutor: ['Tipo de los dos', 'Tipo del móvil'], tiposDocumento: ['Uno inventado'] })
    await tableta.guardarListas({ tiposAutor: ['Tipo de los dos', 'Tipo de la tableta'], tiposDocumento: ['Otro inventado'] })
    await juntar(tableta, movil)
    expect(await tableta.comprobarCopia(await copiar(movil))).toMatchObject({ porque: 'tipos' })
    await juntar(movil, tableta)
    expect(movil.listasPersonalizadas).not.toEqual(tableta.listasPersonalizadas)
    expect(await tableta.comprobarCopia(await copiar(movil))).toMatchObject({ igual: true, frase: ESTA_BIEN })
    expect(await movil.comprobarCopia(await copiar(tableta))).toMatchObject({ igual: true, frase: ESTA_BIEN })
  })

  it('no es una copia, está vacío, cortado o cambiado, o es de una versión más nueva', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const texto = await copiar(repo)
    const NO_ES = 'Este archivo no es una copia del glosario. El nombre de las copias empieza por «glosario-».'
    const NO_SE_LEE = 'Esta copia está incompleta o dañada, y no se puede leer. Haz otra.'
    const casos: [que: string, archivo: string, porque: string, frase: string][] = [
      ['un texto cualquiera', 'Lista de la compra inventada', 'otro-archivo', NO_ES],
      ['otro archivo parecido', '{"notas":[1,2,3]}', 'otro-archivo', NO_ES],
      ['«null»', 'null', 'otro-archivo', NO_ES],
      ['una lista', '[]', 'otro-archivo', NO_ES],
      ['nada', '', 'danada', 'Este archivo está vacío: la copia no llegó a guardarse. Haz otra.'],
      ['cortado', texto.slice(0, texto.length / 2), 'danada', NO_SE_LEE],
      ['sin una lista', texto.replace('"versiculos":[]', '"otros":[]'), 'danada', NO_SE_LEE],
      ['sin versión', texto.replace('"schemaVersion":2,', ''), 'danada', NO_SE_LEE],
      ['con una letra cambiada', texto.replace('Cita inventada', 'Cita inventadA'), 'danada', 'Esta copia está dañada, o alguien la cambió después de hacerla. Haz otra.'],
      [
        'de una versión más nueva',
        `\uFEFF${texto.replace('"schemaVersion":2', '"schemaVersion":3')}`,
        'version-nueva',
        'Esta copia se hizo con una versión más nueva de la app, y esta no la sabe leer. Actualiza la app y vuelve a comprobarla.',
      ],
    ]
    for (const [que, archivo, porque, frase] of casos) {
      expect(await repo.comprobarCopia(archivo), que).toEqual({ igual: false, porque, frase, hechaEn: null, resumen: null, anotada: false })
    }
    expect(repo.situacionDeLasCopias()).toEqual({ ultima: null, comprobada: null, ultimaComprobada: false })
  })
})

describe('solo dice que está bien la que lo está', () => {
  const CUANDO = new Date('2026-12-30T12:00:00.000Z')
  const LISTAS: Listas = { tiposAutor: ['Tipo de prueba'], tiposDocumento: [] }
  const archivoDe = async (crudo: Crudo, listas: Listas | null = null) => textoCopia(await crearCopia(crudo, listas, CUANDO, 'pruebas'))
  const mirar = async (texto: string, crudo: Crudo, listas: Listas | null = null) => comparar(await leerArchivo(texto), { crudo, listas })

  it('cortada por cualquier sitio, o con una letra cambiada en cualquier sitio, nunca se da por buena', async () => {
    const crudo = crudoAlAzar(crearAzar(7), 2)
    const texto = await archivoDe(crudo, LISTAS)
    for (let hasta = 0; hasta < texto.length - 1; hasta++) expect((await mirar(texto.slice(0, hasta), crudo, LISTAS)).igual, `cortada en ${hasta}`).toBe(false)

    // Ni la hora ni la versión de la app, que van al principio, cuentan para la huella; y sin la palabra «huella», no se sabe que la haya.
    const [inicio, huella] = [texto.indexOf('"recuentos"'), texto.indexOf('"huella"')]
    let buenas = 0
    for (let i = 0; i < texto.length; i++) {
      const otra = /\d/.test(texto[i]!) ? String((Number(texto[i]) + 1) % 10) : texto[i] === 'a' ? 'b' : 'a'
      const cambiada = texto.slice(0, i) + otra + texto.slice(i + 1)
      if (!(await mirar(cambiada, crudo, LISTAS)).igual) continue
      buenas++
      expect(i < inicio || (i > huella && i <= huella + 'huella'.length), `la letra ${i}: ${texto.slice(i - 20, i + 20)}`).toBe(true)
    }
    expect(buenas).toBeGreaterThan(10)
    expect(buenas).toBeLessThan(100)
  })

  // Lo que tienen guardado los aparatos de las historias del banco: de cada dos, una copia de uno, comprobada en el otro.
  it.each(Object.keys(PERFILES) as Perfil[])('entre los aparatos de una historia, solo si tienen lo mismo: «%s»', async (perfil) => {
    const cuenta: Record<string, number> = {}
    for (let n = 0; n < 3; n++) {
      const guardados: Crudo[] = []
      let pasos = 0
      const { mundo } = inventar(perfil, PERFILES[perfil].desde + n, (_paso, m) => void (++pasos % 12 === 0 && guardados.push(...m.aparatos.map(crudoDe))))
      guardados.push(...mundo.aparatos.map(crudoDe))
      for (const suyo of guardados) {
        const texto = await archivoDe(suyo)
        for (const aqui of guardados) {
          const comparada = await mirar(texto, aqui)
          expect(comparada.igual).toBe(mismoCrudo(suyo, aqui))
          const porque = comparada.igual ? 'igual' : comparada.porque
          cuenta[porque] = (cuenta[porque] ?? 0) + 1
          // Es de antes: juntándola no llegaría nada.
          if (porque === 'de-antes') expect(mismoCrudo(fusionarCrudo(aqui, suyo).crudo, aqui)).toBe(true)
        }
      }
    }
    expect(cuenta['igual']).toBeGreaterThan(5)
    expect((cuenta['de-antes'] ?? 0) + (cuenta['distinta'] ?? 0)).toBeGreaterThan(5)
  })
})

describe('de cuándo son las copias', () => {
  const NINGUNA: CopiasAnotadas = { ultimaCopia: null, ultimoCambioCopiado: null, copiaComprobada: null, ultimoCambio: null }
  const a = (hora: string) => new Date(hora).getTime()

  it('se cuentan los días del calendario, y una fecha por venir no se cuenta', () => {
    vi.stubEnv('TZ', 'Europe/Madrid')
    const hace = (ultimaCopia: string, ahora: string) => situacionDeLasCopias({ ...NINGUNA, ultimaCopia: a(ultimaCopia) }, a(ahora)).ultima?.dias
    expect(hace('2026-12-31T00:05:00', '2026-12-31T23:50:00')).toBe(0)
    expect(hace('2026-12-30T23:55:00', '2026-12-31T00:05:00')).toBe(1)
    expect(hace('2026-12-22T18:00:00', '2026-12-31T09:00:00')).toBe(9)
    // Con un cambio de hora por medio, cada día sigue siendo uno.
    expect(hace('2026-03-28T23:30:00', '2026-03-30T00:15:00')).toBe(2)
    expect(hace('2026-10-24T00:15:00', '2026-10-26T23:30:00')).toBe(2)
    expect(hace('2027-01-02T09:00:00', '2026-12-31T09:00:00')).toBeNull()
  })

  it('nada anotado, o solo una sin comprobar', () => {
    expect(situacionDeLasCopias(NINGUNA, a('2026-12-31T09:00:00'))).toEqual({ ultima: null, comprobada: null, ultimaComprobada: false })
    const cuando = a('2026-12-30T09:00:00')
    expect(situacionDeLasCopias({ ...NINGUNA, ultimaCopia: cuando, ultimoCambioCopiado: 7, ultimoCambio: 8 }, a('2026-12-31T09:00:00'))).toEqual({
      ultima: { cuando, dias: 1, alDia: false },
      comprobada: null,
      ultimaComprobada: false,
    })
  })

  it('la última que se hizo aquí, comprobada días después, queda comprobada aunque ya no lleve los últimos cambios', async () => {
    const repo = await abrir()
    const cuando = aLas('2026-12-22T18:00:00')
    await conDatos(repo)
    const texto = await copiar(repo, new Date(cuando))
    await repo.anotarCopia(cuando, repo.ultimoCambio)
    aLas('2026-12-29T09:00:00')
    await termino(repo, 'término posterior')
    expect(repo.situacionDeLasCopias()).toEqual({ ultima: { cuando, dias: 7, alDia: false }, comprobada: null, ultimaComprobada: false })

    aLas('2026-12-31T09:00:00')
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: false, porque: 'de-antes', anotada: true })
    const copia = { cuando, dias: 9, alDia: false }
    expect(repo.situacionDeLasCopias()).toEqual({ ultima: copia, comprobada: copia, ultimaComprobada: true })
    // Y si la vuelve a comprobar, igual.
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: false, porque: 'de-antes', anotada: true })
    expect(repo.situacionDeLasCopias().comprobada).toEqual(copia)
  })

  it('si se ha hecho otra después, la que está comprobada no es la última', async () => {
    const repo = await abrir()
    const primera = aLas('2026-12-22T18:00:00')
    await conDatos(repo)
    await repo.comprobarCopia(await copiar(repo, new Date(primera)))
    const segunda = aLas('2026-12-30T18:00:00')
    await termino(repo, 'término posterior')
    await repo.anotarCopia(segunda, repo.ultimoCambio)
    expect(repo.situacionDeLasCopias()).toEqual({
      ultima: { cuando: segunda, dias: 0, alDia: true },
      comprobada: { cuando: primera, dias: 8, alDia: false },
      ultimaComprobada: false,
    })
  })

  it('una más vieja que la última no se anota, ni la de otro aparato; y la que se tocó a mano, tampoco', async () => {
    const repo = await abrir()
    const primera = aLas('2026-12-01T18:00:00')
    await conDatos(repo)
    const [vieja, laUltima] = [await copiar(repo, new Date(primera)), new Date(aLas('2026-12-22T18:00:00'))]
    await termino(repo, 'segundo término')
    const texto = await copiar(repo, laUltima)
    await repo.anotarCopia(laUltima.getTime(), repo.ultimoCambio)
    await termino(repo, 'tercer término')
    const otro = await abrir()
    await conDatos(otro, 'palabra de allí')
    // La de otro aparato, hecha en el mismo milisegundo, tampoco: no llevaría lo de aquí. Pero eso no puede pasar sin querer.
    for (const que of [vieja, await copiar(otro, new Date(primera)), texto.replace('segundo término', 'segunda palabra'), texto.replace(/"huella":"\w+",\n/, '')]) {
      expect(await repo.comprobarCopia(que)).toMatchObject({ igual: false, anotada: false })
    }
    expect(repo.situacionDeLasCopias().comprobada).toBeNull()
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: false, anotada: true })
  })

  it('comprobar una de hace días que sigue siendo igual a lo de ahora no quita la que se hizo después', async () => {
    const repo = await abrir()
    const primera = aLas('2026-12-22T18:00:00')
    await conDatos(repo)
    const texto = await copiar(repo, new Date(primera))
    const segunda = aLas('2026-12-30T18:00:00')
    await repo.anotarCopia(segunda, repo.ultimoCambio)
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: true })
    expect(repo.situacionDeLasCopias()).toEqual({
      ultima: { cuando: segunda, dias: 0, alDia: true },
      comprobada: { cuando: primera, dias: 8, alDia: true },
      ultimaComprobada: false,
    })
  })

  it('con la hora mal puesta: una copia «de mañana» se hizo, como muy tarde, ahora; y una «última» por venir deja de mandar', async () => {
    const repo = await abrir()
    const manana = aLas('2027-03-01T10:00:00')
    await conDatos(repo)
    const texto = await copiar(repo, new Date(manana))
    await repo.anotarCopia(manana, repo.ultimoCambio)
    // El dueño pone bien la hora.
    const ahora = aLas('2026-12-31T10:00:00')
    expect(repo.situacionDeLasCopias().ultima).toEqual({ cuando: manana, dias: null, alDia: true })
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: true })
    const copia = { cuando: ahora, dias: 0, alDia: true }
    expect(repo.situacionDeLasCopias()).toEqual({ ultima: copia, comprobada: copia, ultimaComprobada: true })
    // Y sigue contando los días desde ahí.
    expect(repo.situacionDeLasCopias(ahora + 3 * DIA).comprobada?.dias).toBe(3)
  })

  it('si la hora iba adelantada al comprobar una, y ya va bien, la que se hace después no cuenta como comprobada hasta que se comprueba', async () => {
    const repo = await abrir()
    aLas('2027-03-01T10:00:00')
    await conDatos(repo)
    await repo.comprobarCopia(await copiar(repo))
    const cuando = aLas('2026-12-31T10:00:00')
    await termino(repo, 'segundo término')
    const texto = await copiar(repo)
    await repo.anotarCopia(cuando, repo.ultimoCambio)
    expect(repo.situacionDeLasCopias()).toMatchObject({ ultima: { cuando, dias: 0, alDia: true }, ultimaComprobada: false })
    await termino(repo, 'tercer término')
    expect(await repo.comprobarCopia(texto)).toMatchObject({ porque: 'de-antes', anotada: true })
    expect(repo.situacionDeLasCopias()).toMatchObject({ comprobada: { cuando, dias: 0, alDia: false }, ultimaComprobada: true })
  })

  it('una copia que no dice cuándo se hizo también vale: se hizo, como muy tarde, ahora', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const ahora = aLas('2026-12-31T10:00:00')
    const texto = (await copiar(repo)).replace(/"exportedAt":"[^"]*"/, '"exportedAt":""')
    expect((await leerCopia(texto)).ok).toBe(true)
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: true })
    expect(repo.situacionDeLasCopias().comprobada).toEqual({ cuando: ahora, dias: 0, alDia: true })
  })
})

describe('si no se puede anotar, lo que dice del archivo sigue siendo verdad', () => {
  it.each([
    ['no queda sitio', sinEspacio, null],
    ['se pierde la conexión', corte, 'conexion-perdida'],
  ] as const)('%s', async (_que, error, incidencia) => {
    const nombre = nombreNuevo('sin-anotar')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const texto = await copiar(repo)
    escriturasFallan(nombre, error)
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: false, frase: ESTA_BIEN })
    expect(repo.incidencia).toBe(incidencia)
    expect(repo.situacionDeLasCopias().comprobada).toBeNull()
  })

  it('el navegador borró los datos con la app abierta: se puede comprobar la copia de lo que se ve, que es lo único que queda', async () => {
    const nombre = nombreNuevo('desaparecidos')
    const repo = await abrir(nombre)
    await conDatos(repo)
    cierreForzado(nombre)
    await borrarBase(nombre)
    const texto = await copiar(repo)
    expect(await repo.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: false, frase: ESTA_BIEN })
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect(await repo.comprobarCopia(texto.slice(0, -40))).toMatchObject({ igual: false, porque: 'danada' })
    expect(repo.estado.terminos.size).toBe(1)
  })
})

describe('dos pestañas', () => {
  /** `a` hace la copia de lo suyo; `b`, la otra, ya lo ha leído. */
  async function dosPestanas() {
    const nombre = nombreNuevo('dos-pestanas')
    const [a, b] = [await abrir(nombre), await abrir(nombre)]
    await conDatos(a, 'palabra uno')
    await b.recargar()
    return { nombre, a, b, texto: await copiar(a) }
  }

  it('si la otra acaba de guardar algo y esta aún no lo sabe, no dice que está bien', async () => {
    const { nombre, a, b, texto } = await dosPestanas()
    const cuenta = antesDeCadaEscritura(nombre, () => termino(b, 'palabra dos'))
    const comprobacion = await a.comprobarCopia(texto)
    expect(comprobacion).toMatchObject({ igual: false, porque: 'de-antes', anotada: false })
    expect(comprobacion.frase).toContain('«palabra dos»')
    expect(cuenta.veces).toBe(1)
  })

  it('si la otra solo anotó algo suyo, la copia está bien y se anota', async () => {
    const { nombre, a, b, texto } = await dosPestanas()
    const cuenta = antesDeCadaEscritura(nombre, (vez) => (vez === 1 ? b.guardarAjuste('de prueba', vez) : Promise.resolve()))
    expect(await a.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: true })
    expect(cuenta.veces).toBe(2)
    await b.recargar()
    expect(b.situacionDeLasCopias()).toMatchObject({ comprobada: { dias: 0, alDia: true }, ultimaComprobada: true })
  })

  it('si la otra no para de anotar cosas, la copia está bien, pero no se anota: no se queda esperando', async () => {
    const { nombre, a, b, texto } = await dosPestanas()
    const cuenta = antesDeCadaEscritura(nombre, (vez) => b.guardarAjuste('de prueba', vez))
    expect(await a.comprobarCopia(texto)).toMatchObject({ igual: true, anotada: false })
    expect(cuenta.veces).toBe(3)
  })
})
