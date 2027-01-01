// Búsqueda (criterio 5). Los términos de prueba son palabras sueltas y las citas, claramente inventadas.
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearBuscador, dondeEstan, procesarPalabra, type DocumentoBusqueda } from '../../src/busqueda/buscador'
import { guardarDefinicionEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import { Repositorio } from '../../src/datos/repositorio'
import { buscar } from '../../src/ui/busqueda'
import { datosDe } from '../../src/ui/consultas'
import { ID_FUENTES } from '../e2e/sinteticos'
import { definicionVacia } from './ayudas'
import { cargarCuatroFuentes } from './ayudas-repositorio'

const termino = (id: string, nombre: string, variantes = ''): DocumentoBusqueda => ({
  id: `t:${id}`,
  tipo: 'termino',
  refId: id,
  termino: nombre,
  variantes,
})

const DOCUMENTOS: DocumentoBusqueda[] = [
  termino('obediencia', 'obediencia', 'oboedientia'),
  termino('oracion', 'oración'),
  termino('pinguino', 'pingüino'),
  termino('anio', 'año'),
  termino('gracia', 'gracia'),
  { id: 'a:tomas', tipo: 'autor', refId: 'tomas', autor: 'Santo Tomás de Aquino' },
  {
    id: 'd:1',
    tipo: 'definicion',
    refId: 'def-tomas',
    termino: 'obediencia',
    autor: 'Santo Tomás de Aquino',
    obra: 'Obra Inventada',
    cita: 'Cita inventada para las pruebas.',
  },
  {
    id: 'd:2',
    tipo: 'definicion',
    refId: 'def-otro',
    termino: 'obediencia',
    autor: 'Autor Ficticio',
    obra: 'Tratado Inventado de Pruebas',
    cita: 'Otra cita inventada que menciona la gracia.',
  },
]

const buscador = crearBuscador(DOCUMENTOS)
const ids = (consulta: string) => buscador.buscar(consulta).map((c) => c.refId)

describe('Buscador', () => {
  it('«OBEDIENCIA» y «obediéncia» encuentran «obediencia» (primero, por el peso del término)', () => {
    expect(ids('OBEDIENCIA')[0]).toBe('obediencia')
    expect(ids('obediéncia')[0]).toBe('obediencia')
  })

  it('«aquino» encuentra a santo Tomás (como autor y en su definición)', () => {
    expect(ids('aquino')).toEqual(expect.arrayContaining(['tomas', 'def-tomas']))
    expect(ids('aquino')).not.toContain('def-otro')
  })

  it('«oracion» encuentra «oración»', () => {
    expect(ids('oracion')).toContain('oracion')
  })

  it('«pingüino» se pliega a «pinguino» y lo encuentran las dos grafías', () => {
    expect(procesarPalabra('pingüino')).toBe('pinguino')
    expect(ids('pinguino')).toContain('pinguino')
    expect(ids('pingüino')).toContain('pinguino')
  })

  it('«ano» no devuelve «año» (la ñ se conserva), pero «año» sí', () => {
    expect(procesarPalabra('AÑO')).toBe('año')
    expect(ids('ano')).not.toContain('anio')
    expect(ids('año')).toContain('anio')
  })

  it('busca por prefijo mientras escribes', () => {
    expect(ids('obedi')).toContain('obediencia')
    expect(ids('ora')).toContain('oracion')
  })

  it('tolera erratas solo en palabras de 5 letras o más', () => {
    expect(ids('obedencia')).toContain('obediencia')
    expect(ids('aqino')).toContain('tomas')
    expect(ids('ana')).toEqual([])
  })

  it('el término pesa más que la cita', () => {
    const r = ids('gracia')
    expect(r).toEqual(['gracia', 'def-otro'])
  })

  it('exige todas las palabras: «obediencia aquino» solo encuentra la de santo Tomás', () => {
    expect(ids('obediencia aquino')).toEqual(['def-tomas'])
  })

  it('encuentra variantes y no devuelve nada con la consulta vacía', () => {
    expect(ids('oboedientia')).toContain('obediencia')
    expect(ids('   ')).toEqual([])
  })
})

describe('dónde está lo encontrado, para señalarlo', () => {
  /** Lo que se señalaría en ese texto al buscar eso. */
  const senaladas = (consulta: string, refId: string, texto: string) => {
    const palabras = buscador.buscar(consulta).find((c) => c.refId === refId)?.palabras ?? []
    return dondeEstan(texto, new Set(palabras)).map(([desde, hasta]) => texto.slice(desde, hasta))
  }

  it('la palabra entera tal como está escrita, se busque con tilde o sin ella, a medias o con una errata', () => {
    for (const consulta of ['inventada', 'INVENTADA', 'invént', 'inventaad']) {
      expect(senaladas(consulta, 'def-tomas', 'Cita inventada para las pruebas: «Inventada».'), consulta).toEqual(['inventada', 'Inventada'])
    }
    expect(senaladas('oracion', 'oracion', 'oración')).toEqual(['oración'])
  })

  it('todas las palabras de la búsqueda, y ninguna otra', () => {
    expect(senaladas('gracia cita', 'def-otro', 'Otra cita inventada que menciona la gracia.')).toEqual(['cita', 'gracia'])
    expect(senaladas('gracia', 'gracia', 'desgracia, gracias; gracia')).toEqual(['gracia'])
  })

  it('sin nada que señalar, nada', () => {
    expect(dondeEstan('Un texto inventado.', new Set())).toEqual([])
    expect(dondeEstan('', new Set(['texto']))).toEqual([])
  })
})

describe('Buscar en los datos de la app', () => {
  let abiertos: Repositorio[] = []
  let n = 0
  afterEach(() => {
    for (const r of abiertos) r.cerrar()
    abiertos = []
  })
  const abrir = async () => {
    const r = await Repositorio.abrir(`busqueda-${Date.now()}-${n++}`)
    abiertos.push(r)
    return r
  }

  it('con las cuatro fuentes: «medieval» encuentra a esa autora y su definición; «catecismo», la del catecismo', async () => {
    const repo = await abrir()
    await cargarCuatroFuentes(repo)
    const r = buscar(repo, 'medieval')
    expect(r.autores.elementos.map((a) => a.id)).toEqual([ID_FUENTES.medieval])
    expect(r.definiciones.elementos.map((d) => d.id)).toEqual([ID_FUENTES.defTratado])
    expect(buscar(repo, 'catecismo').definiciones.elementos.map((d) => d.id)).toEqual([ID_FUENTES.defCatecismo])
    expect(buscar(repo, 'PALABRA').terminos.elementos.map((t) => t.nombre)).toEqual(['palabra ficticia'])
  })

  it('los borradores salen aparte, y su término, con los demás: su dato dice que solo tiene borradores', async () => {
    const repo = await abrir()
    await cargarCuatroFuentes(repo)
    await repo.modificar((e) => {
      const t = guardarTerminoEn(e, null, { nombre: 'relleno', variantes: [] })
      guardarDefinicionEn(e, null, { ...definicionVacia(t), cita: 'Texto ficticio apuntado en borrador.' })
    })
    const r = buscar(repo, 'relleno')
    expect(r.terminos.elementos.map((t) => [t.nombre, datosDe(t.id, repo).definiciones])).toEqual([['relleno', 'solo borradores']])
    // La cita de la regla contiene «relleno»: también se busca en las citas.
    expect(r.definiciones.elementos.map((d) => d.id)).toEqual([ID_FUENTES.defRegla])
    // El borrador se encuentra por el nombre de su término, y sale una sola vez.
    expect(r.borradores.elementos.map((d) => d.cita)).toEqual(['Texto ficticio apuntado en borrador.'])
    // Y de cada uno, qué palabras suyas coinciden.
    expect([...(r.palabras.get(ID_FUENTES.defRegla) ?? [])]).toEqual(['relleno'])
    // Las documentadas no se mezclan con los borradores.
    expect(buscar(repo, 'apuntado').borradores.total).toBe(1)
    expect(buscar(repo, 'apuntado').definiciones.total).toBe(0)
  })

  it('un término sin ninguna definición se encuentra entre los términos, no en «Borradores»; con un borrador, salen los dos', async () => {
    const repo = await abrir()
    const t = await repo.guardar('terminos', null, { nombre: 'humildad', variantes: ['humilitas'] })
    const encontrado = () => {
      const r = buscar(repo, 'humilitas')
      return [r.terminos.elementos.map((x) => `${x.nombre}: ${datosDe(x.id, repo).definiciones}`), r.borradores.elementos.map((d) => d.cita), r.total]
    }
    expect(encontrado()).toEqual([['humildad: sin definir'], [], 1])
    await repo.guardar('definiciones', null, { ...definicionVacia(t.id), cita: 'Cita inventada en borrador.' })
    expect(encontrado()).toEqual([['humildad: solo borradores'], ['Cita inventada en borrador.'], 2])
  })

  it('el índice se actualiza al cambiar los datos', async () => {
    const repo = await abrir()
    expect(buscar(repo, 'palabra').total).toBe(0)
    await cargarCuatroFuentes(repo)
    expect(buscar(repo, 'palabra').terminos.total).toBe(1)
  })

  it('lo que tarda en construirse el índice se mide solo al construirlo, y queda una sola medida', async () => {
    // La medida que anota la prueba de rendimiento con 5.000 definiciones (tests/e2e/consulta.spec.ts).
    const inicios = () => performance.getEntriesByName('glosario:indice', 'measure').map((m) => m.startTime)
    performance.clearMeasures('glosario:indice')
    const repo = await abrir()
    await cargarCuatroFuentes(repo)
    buscar(repo, 'palabra')
    const primera = inicios()
    expect(primera).toHaveLength(1)
    // Con los mismos datos, el índice sale de la caché: no se vuelve a medir.
    buscar(repo, 'medieval')
    expect(inicios()).toEqual(primera)
    // Al cambiar los datos se construye otra vez: la medida nueva sustituye a la anterior, no se le suma.
    await repo.guardar('terminos', null, { nombre: 'humildad', variantes: [] })
    buscar(repo, 'humildad')
    const segunda = inicios()
    expect(segunda).toHaveLength(1)
    expect(segunda[0]).toBeGreaterThan(primera[0] ?? Number.POSITIVE_INFINITY)
  })

  it('si el navegador no sabe medir lo que tarda el índice, se busca igual', async () => {
    const repo = await abrir()
    await cargarCuatroFuentes(repo)
    // Como un navegador sin esa forma de medir: las dos llamadas fallan.
    const medir = vi.spyOn(performance, 'measure').mockImplementation(() => {
      throw new TypeError('measure ficticio que no funciona')
    })
    const borrar = vi.spyOn(performance, 'clearMeasures').mockImplementation(() => {
      throw new TypeError('clearMeasures ficticio que no funciona')
    })
    try {
      expect(buscar(repo, 'palabra').terminos.elementos.map((t) => t.nombre)).toEqual(['palabra ficticia'])
      // Se intentó medir (el índice se construyó en esta búsqueda), y el fallo no llegó a la búsqueda.
      expect(borrar).toHaveBeenCalled()
      expect(buscar(repo, 'medieval').autores.elementos.map((a) => a.id)).toEqual([ID_FUENTES.medieval])
    } finally {
      medir.mockRestore()
      borrar.mockRestore()
    }
  })
})
