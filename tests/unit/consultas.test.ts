// Orden de las definiciones en la ficha de un término (criterio 2): de la más antigua a la más reciente o al revés,
// con la preferida primero y las de fecha desconocida al final. Y, después, qué términos faltan por definir, a cuál
// lleva cada enlace y si una pantalla sigue teniendo algo que enseñar. Todos los datos son ficticios («Autor Ficticio…», «Obra Inventada…», enlaces .invalid y citas que dicen no
// serlo).
import { afterEach, describe, expect, it } from 'vitest'
import { guardarAutorEn, guardarDefinicionEn, guardarObraEn, guardarTerminoEn, registroEditable } from '../../src/datos/guardar-en'
import { mandarAPapelera } from '../../src/datos/nucleo/gestos'
import type { Repositorio } from '../../src/datos/repositorio'
import type { Definicion, Fecha, Id, Tabla, Termino } from '../../src/dominio/tipos'
import { estaDocumentada } from '../../src/dominio/validacion'
import {
  cuentaDe,
  indice,
  ordenarDefiniciones,
  sigueExistiendo,
  slugDe,
  terminosDefinidosY,
  terminosDeSlug,
  terminosQueFaltan,
} from '../../src/ui/consultas'
import type { Ruta } from '../../src/ui/rutas'
import { definicionVacia, obraFicticia } from './ayudas'
import { abrir, limpiarTrasPrueba } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** Una definición de prueba: su etiqueta (con la que se reconoce en los fallos), su autor y sus fechas. */
interface DePrueba {
  etiqueta: string
  /** Fecha de su obra (cada definición tiene la suya). */
  obra: Fecha
  /** Fecha propia de la definición, cuando no coincide con la de su obra. */
  propia?: Fecha
  /** Por defecto, cada una tiene el suyo: «Autor Ficticio» y su número (ver crear). */
  autor?: string
  preferida?: boolean
}

/** Las definiciones tal como están en memoria, en el orden en que se crearon (el que recibe la ficha sin recargar). */
const enMemoria = (repo: Repositorio): Definicion[] => [...repo.estado.definiciones.values()]

interface Creadas {
  repo: Repositorio
  /** El término de todas ellas. */
  terminoId: Id
  /** Las etiquetas de esas definiciones, en el mismo orden. */
  etiquetas: (defs: Definicion[]) => string[]
  /** La definición (tal como está ahora) con esa etiqueta. */
  definicion: (etiqueta: string) => Definicion
}

/** A la papelera. */
const borrar = (repo: Repositorio, tabla: Tabla, id: Id) => repo.hacer(mandarAPapelera(tabla, id))

/**
 * Abre un repositorio nuevo y crea en él esas definiciones, documentadas y del mismo término, en el orden dado (que
 * no es el esperado) y cada una en un gesto, para que se sepa cuál se creó antes. Sus identificadores, los nombres de
 * sus autores, los títulos de sus obras y sus citas llevan un número que va al revés del orden de creación (01 es la
 * última creada): así, ordenarlas por identificador (el orden en que llegan de la base al recargar), por autor, por
 * título o por cita las deja al revés de como se crearon. Si el título o la cita empezaran por la etiqueta, ordenarlas
 * por ellos daría el orden alfabético de las etiquetas, que en alguna prueba es el esperado.
 */
async function crear(lista: DePrueba[]): Promise<Creadas> {
  const repo = await abrir()
  const etiquetaDe = new Map<Id, string>()
  const { id: terminoId } = await repo.guardar('terminos', null, { nombre: 'término ficticio para ordenar', variantes: [] })
  const autores = new Map<string, Id>()
  for (const [i, p] of lista.entries()) {
    const n = String(lista.length - i).padStart(2, '0')
    const id = `prueba-orden-${n}`
    etiquetaDe.set(id, p.etiqueta)
    await repo.modificar((e) => {
      const nombre = p.autor ?? `Autor Ficticio ${n}`
      const autorId = autores.get(nombre) ?? guardarAutorEn(e, null, { nombre, clase: 'persona', tipos: [], notaFechas: '' })
      autores.set(nombre, autorId)
      const obraId = guardarObraEn(e, null, obraFicticia(autorId, { titulo: `Obra Inventada ${n} (${p.etiqueta})`, fecha: p.obra }))
      guardarDefinicionEn(
        e,
        { nuevo: id },
        {
          ...definicionVacia(terminoId),
          terminos: [{ id: terminoId, preferida: p.preferida ?? false }],
          obraId,
          cita: `Texto de prueba, no es una cita real (${n}: ${p.etiqueta}).`,
          localizacion: 'cap. 1',
          fecha: p.propia ?? null,
          fechaConsulta: '2026-01-01',
        },
      )
    })
  }
  // Todas saldrían en la ficha del término.
  expect(enMemoria(repo).every((d) => estaDocumentada(d, repo.fuentes))).toBe(true)
  return {
    repo,
    terminoId,
    etiquetas: (defs) => defs.map((d) => etiquetaDe.get(d.id) ?? d.id),
    definicion: (etiqueta) => {
      const d = enMemoria(repo).find((x) => etiquetaDe.get(x.id) === etiqueta)
      if (!d) throw new Error(`No hay ninguna definición «${etiqueta}».`)
      return d
    },
  }
}

/**
 * Definiciones con fechas de casi todas las clases, creadas en desorden. Las de «antes de», «después de» y las
 * desconocidas tienen sus propias pruebas, más abajo.
 */
const FECHAS: DePrueba[] = [
  { etiqueta: 's. VI', obra: { precision: 'siglo', siglo: 6 } },
  { etiqueta: 'febrero de 1950', obra: { precision: 'mes', anio: 1950, mes: 2 } },
  { etiqueta: '90 a. C.', obra: { precision: 'anio', anio: -90 } },
  { etiqueta: 'c. 1210–1220', obra: { precision: 'intervalo', anio: 1210, anioFin: 1220, aprox: true } },
  { etiqueta: '610', obra: { precision: 'anio', anio: 610 } },
  { etiqueta: 's. II a. C.', obra: { precision: 'siglo', siglo: -2 } },
  { etiqueta: '15 de enero de 1950', obra: { precision: 'dia', anio: 1950, mes: 1, dia: 15 } },
  { etiqueta: '1225', obra: { precision: 'anio', anio: 1225 } },
  { etiqueta: '210 a. C.', obra: { precision: 'anio', anio: -210 } },
  { etiqueta: '480', obra: { precision: 'anio', anio: 480 } },
]

/**
 * De la más antigua a la más reciente. Cada siglo va entre un año del siglo anterior y otro del siguiente
 * (210 a. C. es del s. III a. C.; 90 a. C., del s. I a. C.); el intervalo, entre un año anterior y otro posterior.
 */
const CRONOLOGICO = [
  '210 a. C.',
  's. II a. C.',
  '90 a. C.',
  '480',
  's. VI',
  '610',
  'c. 1210–1220',
  '1225',
  '15 de enero de 1950',
  'febrero de 1950',
]

describe('Orden de las definiciones de un término (criterio 2)', () => {
  it('de la más antigua a la más reciente, aunque se crearan en desorden: años a. C., siglos, intervalos, meses y días', async () => {
    const { repo, terminoId, etiquetas } = await crear(FECHAS)
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(CRONOLOGICO)
    // Da igual el orden en que lleguen.
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo).reverse(), terminoId, repo))).toEqual(CRONOLOGICO)
  })

  it('en orden inverso, de la más reciente a la más antigua', async () => {
    const { repo, terminoId, etiquetas } = await crear(FECHAS)
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo, true))).toEqual([...CRONOLOGICO].reverse())
  })

  it('la preferida va primero, en los dos órdenes', async () => {
    const { repo, terminoId, etiquetas } = await crear([
      { etiqueta: '1300', obra: { precision: 'anio', anio: 1300 } },
      { etiqueta: 's. VI, la preferida', obra: { precision: 'siglo', siglo: 6 }, preferida: true },
      { etiqueta: '1950', obra: { precision: 'anio', anio: 1950 } },
      { etiqueta: '100', obra: { precision: 'anio', anio: 100 } },
    ])
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(['s. VI, la preferida', '100', '1300', '1950'])
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo, true))).toEqual(['s. VI, la preferida', '1950', '1300', '100'])
  })

  it('las de fecha desconocida van al final, en los dos órdenes', async () => {
    const { repo, terminoId, etiquetas } = await crear([
      { etiqueta: 'desconocida', obra: { precision: 'desconocida' } },
      { etiqueta: '1600', obra: { precision: 'anio', anio: 1600 } },
      { etiqueta: '1500', obra: { precision: 'anio', anio: 1500 } },
    ])
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(['1500', '1600', 'desconocida'])
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo, true))).toEqual(['1600', '1500', 'desconocida'])
  })

  it('la preferida va primero aunque su fecha sea desconocida, en los dos órdenes', async () => {
    const { repo, terminoId, etiquetas } = await crear([
      { etiqueta: '1300', obra: { precision: 'anio', anio: 1300 } },
      { etiqueta: 'desconocida, la preferida', obra: { precision: 'desconocida' }, preferida: true },
      { etiqueta: '100', obra: { precision: 'anio', anio: 100 } },
    ])
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(['desconocida, la preferida', '100', '1300'])
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo, true))).toEqual(['desconocida, la preferida', '1300', '100'])
  })

  it('manda la fecha propia de la definición, si la tiene, sobre la de su obra', async () => {
    const { repo, terminoId, etiquetas } = await crear([
      { etiqueta: 'propia de 1800 (obra de 1600)', obra: { precision: 'anio', anio: 1600 }, propia: { precision: 'anio', anio: 1800 } },
      { etiqueta: 'obra de 1700, sin fecha propia', obra: { precision: 'anio', anio: 1700 } },
      { etiqueta: 'propia de 1500 (obra de 1900)', obra: { precision: 'anio', anio: 1900 }, propia: { precision: 'anio', anio: 1500 } },
    ])
    const esperado = ['propia de 1500 (obra de 1900)', 'obra de 1700, sin fecha propia', 'propia de 1800 (obra de 1600)']
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(esperado)
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo, true))).toEqual([...esperado].reverse())
  })

  it('a igual fecha, por autor como en un diccionario español (la ñ después de la n) y después por cuándo se creó', async () => {
    const mismaFecha: Fecha = { precision: 'anio', anio: 1900 }
    const { repo, terminoId, etiquetas, definicion } = await crear([
      { etiqueta: 'Ocaso', autor: 'Autor Ficticio Ocaso', obra: mismaFecha },
      { etiqueta: 'Nube, creada antes', autor: 'Autor Ficticio Nube', obra: mismaFecha },
      { etiqueta: 'Ñandú', autor: 'Autor Ficticio Ñandú', obra: mismaFecha },
      { etiqueta: 'Nube, creada después', autor: 'Autor Ficticio Nube', obra: mismaFecha },
    ])
    // La creada antes se edita al final: cuenta cuándo se creó, no cuándo cambió por última vez.
    const { id } = definicion('Nube, creada antes')
    const miNota = 'Nota inventada: se editó después de crear las demás.'
    await repo.modificar((e) => guardarDefinicionEn(e, id, { ...registroEditable(e, 'definiciones', id), terminos: [{ id: terminoId, preferida: false }], miNota }))
    expect(definicion('Nube, creada antes').actualizadoEn).toBeGreaterThan(definicion('Nube, creada después').actualizadoEn)

    // Ni los títulos de las obras ni las citas siguen este orden (ver crear): solo lo explican el autor y cuándo se creó.
    const esperado = ['Nube, creada antes', 'Nube, creada después', 'Ñandú', 'Ocaso']
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(esperado)
    // Da igual el orden en que lleguen (aquí, al revés de como se crearon).
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo).reverse(), terminoId, repo))).toEqual(esperado)
  })

  it('«antes de» y «después de» van por su año: antes y después de ese mismo año, en los dos órdenes', async () => {
    const { repo, terminoId, etiquetas } = await crear([
      { etiqueta: 'después de 1000', obra: { precision: 'despues', anio: 1000 } },
      { etiqueta: '1500', obra: { precision: 'anio', anio: 1500 } },
      { etiqueta: 'antes de 1000', obra: { precision: 'antes', anio: 1000 } },
      { etiqueta: '500', obra: { precision: 'anio', anio: 500 } },
      { etiqueta: '1000', obra: { precision: 'anio', anio: 1000 } },
    ])
    // Ni van al final, como las desconocidas, ni al principio de todo: junto al año que se escribió.
    const esperado = ['500', 'antes de 1000', '1000', 'después de 1000', '1500']
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo))).toEqual(esperado)
    expect(etiquetas(ordenarDefiniciones(enMemoria(repo), terminoId, repo, true))).toEqual([...esperado].reverse())
  })
})

describe('qué términos hay y cuáles faltan por definir', () => {
  /** Un término con esas definiciones: «d», documentada; «b», en borrador. */
  const conDefiniciones = async (repo: Repositorio, nombre: string, cuales: string): Promise<Termino> => {
    const { resultado } = await repo.modificar((e) => {
      const t = guardarTerminoEn(e, null, { nombre, variantes: [] })
      const autorId = [...e.autores.keys()][0] ?? guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
      const obraId = [...e.obras.keys()][0] ?? guardarObraEn(e, null, obraFicticia(autorId))
      for (const cual of cuales) {
        const d = { ...definicionVacia(t), cita: 'Texto de prueba, no es una cita real.' }
        guardarDefinicionEn(e, null, cual === 'd' ? { ...d, obraId, localizacion: 'cap. 1', fechaConsulta: '2026-01-01' } : d)
      }
      return t
    })
    return repo.estado.terminos.get(resultado)!
  }
  const nombres = (ts: readonly Termino[]) => ts.map((t) => t.nombre)

  it('faltan los que no tienen ninguna definición documentada, en orden alfabético; con ellos o sin ellos, la lista va en orden', async () => {
    const repo = await abrir()
    await conDefiniciones(repo, 'cesta inventada', 'db')
    await conDefiniciones(repo, 'barca inventada', 'bb')
    await conDefiniciones(repo, 'ancla inventada', '')
    const definido = await conDefiniciones(repo, 'ánfora inventada', 'dd')
    const cuentas = [...repo.estado.terminos.values()].map((t) => {
      const { documentadas, borradores } = cuentaDe(t, repo)
      return `${t.nombre}: ${documentadas} y ${borradores}`
    })
    expect(cuentas).toEqual(['cesta inventada: 1 y 1', 'barca inventada: 0 y 2', 'ancla inventada: 0 y 0', 'ánfora inventada: 2 y 0'])

    expect(nombres(terminosQueFaltan(repo))).toEqual(['ancla inventada', 'barca inventada'])
    expect(nombres(terminosDefinidosY([], repo))).toEqual(['ánfora inventada', 'cesta inventada'])
    expect(nombres(terminosDefinidosY(terminosQueFaltan(repo), repo))).toEqual(['ancla inventada', 'ánfora inventada', 'barca inventada', 'cesta inventada'])
    // Al juntarlos no se tocan los del índice, que usan las demás pantallas.
    expect(nombres(indice(repo).terminosIndice)).toEqual(['ánfora inventada', 'cesta inventada'])

    // Lo que está en la papelera no falta, y al cambiar los datos se vuelve a mirar.
    for (const d of indice(repo).documentadasPor.get(definido.id) ?? []) await borrar(repo, 'definiciones', d.id)
    expect(nombres(terminosQueFaltan(repo))).toEqual(['ancla inventada', 'ánfora inventada', 'barca inventada'])
    await borrar(repo, 'terminos', definido.id)
    expect(nombres(terminosQueFaltan(repo))).toEqual(['ancla inventada', 'barca inventada'])
  })

  it('un enlace lleva a su término; si dos se escriben casi igual, a los dos, y cada uno tiene además el suyo', async () => {
    const repo = await abrir()
    const uno = await conDefiniciones(repo, 'Sauce Inventado', 'd')
    expect(slugDe(uno, repo)).toBe('sauce-inventado')
    expect(terminosDeSlug('sauce-inventado', repo)).toEqual([uno])
    const otro = await conDefiniciones(repo, 'saucé inventado', '')
    // El enlace que se guardó cuando solo había uno: ahora pueden ser los dos.
    expect(nombres(terminosDeSlug('sauce-inventado', repo))).toEqual(['Sauce Inventado', 'saucé inventado'])
    expect([slugDe(uno, repo), slugDe(otro, repo)]).toEqual([uno.id, otro.id])
    expect(nombres(terminosDeSlug(otro.id, repo))).toEqual(['saucé inventado'])
    await borrar(repo, 'terminos', uno.id)
    expect(nombres(terminosDeSlug('sauce-inventado', repo))).toEqual(['saucé inventado'])
    expect(terminosDeSlug(uno.id, repo)).toEqual([])
    expect(terminosDeSlug('no-existe', repo)).toEqual([])
  })
})

describe('si una pantalla sigue teniendo algo que enseñar (para no volver a la de algo borrado)', () => {
  it('la de algo que está en la papelera, o que no existe, no; las demás, sí', async () => {
    const { repo, terminoId, definicion } = await crear([{ etiqueta: 'la que se borra', obra: { precision: 'anio', anio: 1225 } }])
    const def = definicion('la que se borra')
    const termino = repo.estado.terminos.get(terminoId)
    const obra = repo.estado.obras.get(def.obraId ?? '')
    if (!termino || !obra?.autorId) throw new Error('Faltan los datos de la prueba.')
    const autorId = obra.autorId
    const slug = slugDe(termino, repo)

    const deLaDefinicion: Ruta[] = [{ vista: 'definicion', id: def.id }]
    const delTermino: Ruta[] = [
      { vista: 'termino', slug },
      { vista: 'termino', slug, autor: autorId },
      { vista: 'nueva', terminoId: termino.id },
      { vista: 'editar', tabla: 'terminos', id: termino.id },
    ]
    const delAutor: Ruta[] = [
      { vista: 'autor', id: autorId },
      { vista: 'editar', tabla: 'autores', id: autorId },
    ]
    const deLaObra: Ruta[] = [{ vista: 'editar', tabla: 'obras', id: obra.id }]
    const siempre: Ruta[] = [{ vista: 'inicio' }, { vista: 'glosario' }, { vista: 'nueva' }, { vista: 'copias' }, { vista: 'mas' }]
    const cuales = (rutas: Ruta[]) => rutas.map((r) => sigueExistiendo(r, repo))

    for (const rutas of [deLaDefinicion, delTermino, delAutor, deLaObra, siempre]) expect(cuales(rutas)).not.toContain(false)
    // De lo que depende de otra cosa a lo que no: cada una se lleva sus pantallas y ninguna más.
    await borrar(repo, 'definiciones', def.id)
    expect(cuales(deLaDefinicion)).not.toContain(true)
    for (const rutas of [delTermino, delAutor, deLaObra, siempre]) expect(cuales(rutas)).not.toContain(false)
    await borrar(repo, 'terminos', termino.id)
    expect(cuales(delTermino)).not.toContain(true)
    for (const rutas of [delAutor, deLaObra, siempre]) expect(cuales(rutas)).not.toContain(false)
    await borrar(repo, 'obras', obra.id)
    await borrar(repo, 'autores', autorId)
    expect(cuales([...delAutor, ...deLaObra])).not.toContain(true)
    expect(cuales(siempre)).not.toContain(false)
    expect(cuales([{ vista: 'autor', id: 'no-existe' }, { vista: 'termino', slug: 'no-existe' }, { vista: 'no-encontrada' }])).not.toContain(true)
  })
})
