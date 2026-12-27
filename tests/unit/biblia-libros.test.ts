/**
 * Los libros de la Biblia: sus capítulos y versículos, y la dirección de su página oficial. De verdad solo está Lucas;
 * las letras, los saltos y los libros a medias se prueban con libros inventados (ayudas-biblia.ts).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buscarLibro, existeRef, LIBROS, primeroDe, siguiente, urlOficial, versiculosDe, type Libro, type Ref } from '../../src/dominio/biblia/libros'
import { FICTICIO_A, FICTICIO_B, FICTICIOS } from './ayudas-biblia'

/**
 * El encargo del dueño. Lo que la tabla toma de él se compara con él mismo: escrito otra vez aquí, una errata podría
 * estar en los dos sitios.
 */
const ENCARGO = readFileSync(new URL('../../docs/prompt-v2-glosario-biblico.md', import.meta.url), 'utf8')

/** Un libro inventado con esos capítulos, para probar cómo se leen. */
const conCapitulos = (...capitulos: string[]): readonly Libro[] => [{ ...FICTICIO_A, capitulos }]

describe('la tabla de libros', () => {
  it('hoy solo tiene Lucas: los demás nombres los tiene que confirmar antes el dueño', () => {
    expect(LIBROS.map((l) => [l.id, l.nombre, l.orden])).toEqual([['lucas', 'Lucas', 49]])
  })

  it('está bien escrita: identificadores, nombres y puestos sin repetir, capítulos que se leen y direcciones https', () => {
    for (const lista of [LIBROS, FICTICIOS]) {
      expect(new Set(lista.map((l) => l.id)).size).toBe(lista.length)
      expect(new Set(lista.map((l) => l.nombre)).size).toBe(lista.length)
      expect(new Set(lista.map((l) => l.orden)).size).toBe(lista.length)
      for (const l of lista) {
        expect(l.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
        l.capitulos?.forEach((_texto, i) => expect(versiculosDe(l.id, i + 1, lista)?.length).toBeGreaterThan(0))
        if (l.web) expect(l.web.url).toMatch(/^https:\/\/[^#?\s]+\/$/)
      }
    }
  })

  it('un libro se busca por su identificador, no por su nombre', () => {
    expect(buscarLibro('lucas')?.nombre).toBe('Lucas')
    expect(buscarLibro('Lucas')).toBeNull()
    expect(buscarLibro('ficticio-b')).toBeNull()
    expect(buscarLibro('ficticio-b', FICTICIOS)?.nombre).toBe('Libro Ficticio B')
  })
})

describe('Lucas', () => {
  const capitulos = Array.from({ length: 24 }, (_x, i) => versiculosDe('lucas', i + 1) ?? [])

  it('tiene 24 capítulos y 1 151 versículos, numerados seguidos desde el 1', () => {
    expect(buscarLibro('lucas')?.capitulos).toHaveLength(24)
    expect(capitulos.reduce((n, c) => n + c.length, 0)).toBe(1151)
    for (const c of capitulos) expect(c).toEqual(c.map((_v, i) => String(i + 1)))
  })

  it('cada capítulo llega hasta el versículo que dice el anexo A del encargo', () => {
    const frase = /Último versículo de cada capítulo: ([\d, y]+)\./.exec(ENCARGO)?.[1] ?? ''
    const ultimos = frase.split(/, | y /)
    expect(ultimos).toHaveLength(24)
    expect(capitulos.map((c) => c.at(-1))).toEqual(ultimos)
  })

  it('Lucas 1,80 existe; no existen ni el 81, ni el 0, ni el capítulo 25', () => {
    expect(existeRef({ libro: 'lucas', capitulo: 1, versiculo: '80' })).toBe(true)
    expect(existeRef({ libro: 'lucas', capitulo: 1, versiculo: '81' })).toBe(false)
    expect(existeRef({ libro: 'lucas', capitulo: 1, versiculo: '0' })).toBe(false)
    expect(existeRef({ libro: 'lucas', capitulo: 25, versiculo: '1' })).toBe(false)
    expect(existeRef({ libro: 'lucas', capitulo: 0, versiculo: '1' })).toBe(false)
  })
})

describe('capítulos con letras o saltos', () => {
  it('valen los versículos escritos y en ese orden', () => {
    expect(versiculosDe('ficticio-a', 1, FICTICIOS)?.join(' ')).toBe('1 2 3 3a 3b 3c 4 5 6 7 8 9 11 12 13 14 15 16 17 18 19 20')
    expect(versiculosDe('ficticio-a', 2, FICTICIOS)?.join(' ')).toBe('1a 1b 1 2 3 4 5')
    expect(versiculosDe('ficticio-a', 1, conCapitulos('5,1-2,7a,3'))?.join(' ')).toBe('5 1 2 7a 3')
    expect(versiculosDe('ficticio-a', 1, conCapitulos('1-1,2a-2a'))?.join(' ')).toBe('1 2a')
  })

  it('un salto o una letra que no están no existen', () => {
    const existe = (capitulo: number, versiculo: string) => existeRef({ libro: 'ficticio-a', capitulo, versiculo }, FICTICIOS)
    expect([existe(1, '3a'), existe(1, '9'), existe(1, '11'), existe(2, '1b')]).toEqual([true, true, true, true])
    expect([existe(1, '10'), existe(1, '3d'), existe(1, '3A'), existe(1, '03'), existe(1, ''), existe(2, '1c')]).toEqual([false, false, false, false, false, false])
  })

  it('un capítulo mal escrito en la tabla falla y dice cuál es: no se adivina', () => {
    for (const mal of ['', '1-', '-3', '3-1', '0-5', '1-3a', '3a-4', '3a-4b', '3c-3a', '1 - 3', '1-3,', '1,,3', '1-5,3-7', '1-3,2', '1–3', '1-3,3A']) {
      expect(() => versiculosDe('ficticio-a', 1, conCapitulos(mal)), `«${mal}»`).toThrow(`«${mal}»`)
    }
  })

  it('sin versículos que enseñar no se inventa ninguno: libro desconocido, sin números todavía o capítulo que no existe', () => {
    expect(versiculosDe('no-existe', 1, FICTICIOS)).toBeNull()
    expect(versiculosDe('ficticio-b', 1, FICTICIOS)).toBeNull()
    for (const capitulo of [0, 3, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(versiculosDe('ficticio-a', capitulo, FICTICIOS)).toBeNull()
  })
})

describe('el versículo siguiente', () => {
  const tras = (libro: string, capitulo: number, versiculo: string) => {
    const r = siguiente({ libro, capitulo, versiculo }, [...LIBROS, ...FICTICIOS])
    return r && `${r.libro} ${r.capitulo},${r.versiculo}`
  }

  it('es el que viene detrás en la lista del capítulo, con sus letras y sus saltos', () => {
    expect(tras('lucas', 1, '2')).toBe('lucas 1,3')
    expect(tras('ficticio-a', 1, '3')).toBe('ficticio-a 1,3a')
    expect(tras('ficticio-a', 1, '3c')).toBe('ficticio-a 1,4')
    expect(tras('ficticio-a', 1, '9')).toBe('ficticio-a 1,11')
  })

  it('tras el último de un capítulo, el primero del siguiente; tras el último del libro, ninguno', () => {
    expect(tras('lucas', 1, '80')).toBe('lucas 2,1')
    expect(tras('ficticio-a', 1, '20')).toBe('ficticio-a 2,1a')
    expect(tras('ficticio-a', 2, '5')).toBeNull()
    expect(tras('lucas', 24, '53')).toBeNull()
  })

  it('de un versículo que no existe no sale ninguno', () => {
    expect([tras('lucas', 1, '81'), tras('lucas', 25, '1'), tras('ficticio-a', 1, '10'), tras('ficticio-b', 1, '1'), tras('no-existe', 1, '1')]).toEqual([null, null, null, null, null])
  })

  it('de uno en uno, desde Lucas 1,1 se pasa por los 1 151 una sola vez', () => {
    const vistos = new Set<string>()
    for (let r: Ref | null = { libro: 'lucas', capitulo: 1, versiculo: '1' }; r; r = siguiente(r)) {
      vistos.add(`${r.capitulo},${r.versiculo}`)
      if (vistos.size > 1151) break
    }
    expect(vistos.size).toBe(1151)
    expect([...vistos].at(-1)).toBe('24,53')
  })

  it('el primero de un capítulo es el primero de su lista, aunque lleve letra', () => {
    expect(primeroDe('lucas', 2)).toEqual({ libro: 'lucas', capitulo: 2, versiculo: '1' })
    expect(primeroDe('ficticio-a', 2, FICTICIOS)).toEqual({ libro: 'ficticio-a', capitulo: 2, versiculo: '1a' })
    expect([primeroDe('lucas', 25), primeroDe('ficticio-b', 1, FICTICIOS)]).toEqual([null, null])
  })

  it('devuelve solo una referencia, aunque reciba algo con más datos', () => {
    const apunte = { libro: 'lucas', capitulo: 1, versiculo: '2', nota: 'dato inventado' }
    expect(siguiente(apunte)).toEqual({ libro: 'lucas', capitulo: 1, versiculo: '3' })
  })
})

describe('la página oficial', () => {
  it('la de Lucas es, letra por letra, la que da el encargo', () => {
    const direccion = urlOficial('lucas', 1)?.url
    expect(ENCARGO.includes(`\`${direccion}\``), direccion).toBe(true)
  })

  it('la de Lucas lleva a cada uno de sus 24 capítulos', () => {
    const pagina = buscarLibro('lucas')?.web?.url ?? ''
    expect(pagina).not.toBe('')
    for (let c = 1; c <= 24; c++) expect(urlOficial('lucas', c)).toEqual({ url: `${pagina}#cap${c}` })
    expect([urlOficial('lucas', 0), urlOficial('lucas', 25), urlOficial('lucas', 1.5)]).toEqual([null, null, null])
  })

  it('si la página no permite llegar al capítulo, se abre la página y se dice qué buscar', () => {
    const esperado = { url: 'https://biblia.invalid/ficticios/', aviso: 'En esa página, busca «Libro Ficticio A».' }
    expect(urlOficial('ficticio-a', 1, FICTICIOS)).toEqual(esperado)
    expect(urlOficial('ficticio-a', 2, FICTICIOS)).toEqual(esperado)
    expect(urlOficial('ficticio-a', 3, FICTICIOS)).toBeNull()
  })

  it('un libro sin números todavía, pero con su dirección comprobada, sí tiene botón', () => {
    const web = { url: 'https://biblia.invalid/b/', ancla: 'pagina' } as const
    expect(urlOficial('ficticio-b', 3, [{ ...FICTICIO_B, web }])).toEqual({ url: 'https://biblia.invalid/b/' })
    expect(urlOficial('ficticio-b', 0, [{ ...FICTICIO_B, web }])).toBeNull()
  })

  it('sin dirección comprobada no hay botón, y no se deduce del nombre ni del identificador', () => {
    expect(urlOficial('ficticio-b', 1, FICTICIOS)).toBeNull()
    expect(urlOficial('2-ficticio-c', 1, FICTICIOS)).toBeNull()
    expect(urlOficial('no-existe', 1, FICTICIOS)).toBeNull()
    const lucas = buscarLibro('lucas')!
    expect(urlOficial('lucas', 1, [{ ...lucas, web: null }])).toBeNull()
    expect(urlOficial('otro', 1, [{ ...lucas, id: 'otro', nombre: 'Otro nombre' }])).toEqual(urlOficial('lucas', 1))
  })
})
