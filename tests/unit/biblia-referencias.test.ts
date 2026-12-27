/**
 * Referencias: escribirlas, leerlas, ordenarlas y avisar de las que no existen. Los libros con letras, con saltos o sin
 * números son inventados (ayudas-biblia.ts).
 */
import { describe, expect, it } from 'vitest'
import { LIBROS, versiculosDe, type Libro, type Ref } from '../../src/dominio/biblia/libros'
import { avisoDeRef, compararRefs, escribirRef, leerRef, mismaRef } from '../../src/dominio/biblia/referencias'
import { FICTICIO_A, FICTICIOS } from './ayudas-biblia'

const TODOS: readonly Libro[] = [...LIBROS, ...FICTICIOS]

const ref = (libro: string, capitulo: number, versiculo: string): Ref => ({ libro, capitulo, versiculo })

/** Todos los versículos de los libros que tienen números, en su orden. */
const todasLasRefs = TODOS.flatMap((l) =>
  (l.capitulos ?? []).flatMap((_texto, i) => (versiculosDe(l.id, i + 1, TODOS) ?? []).map((v) => ref(l.id, i + 1, v))),
)

/** Lo que entiende la app, ya escrito como referencia; o el aviso, si no la da por buena. */
function lee(texto: string, libroActual: string | null = null): string {
  const r = leerRef(texto, libroActual, TODOS)
  return r.ref ? escribirRef(r.ref, TODOS) : r.aviso
}

describe('escribir', () => {
  it('siempre «Lucas 1,2»: el nombre completo, el capítulo, una coma sin espacio y el versículo', () => {
    expect(escribirRef(ref('lucas', 1, '2'))).toBe('Lucas 1,2')
    expect(escribirRef(ref('ficticio-a', 1, '3b'), TODOS)).toBe('Libro Ficticio A 1,3b')
    expect(escribirRef(ref('2-ficticio-c', 1, '13'), TODOS)).toBe('2 Ficticio C 1,13')
  })

  it('una de un libro que esta versión no conoce se enseña igual, con su identificador', () => {
    expect(escribirRef(ref('libro-de-otra-version', 3, '4'))).toBe('libro-de-otra-version 3,4')
  })
})

describe('leer', () => {
  it.each([
    'Lucas 1,2', 'lucas 1, 2', 'Lucas 1:2', 'LUCAS 1:2', '  Lucas \n 1 , 2 ', 'Lucas\u00a01,\u202f2', 'Lucas1,2', 'Lu\u00adcas\u200b 1,2\ufeff', 'Lúcas 1,2',
    'Lu\u0301cas 1,2', 'Lucas 01,02',
  ])('«%s» es Lucas 1,2, esté donde esté', (texto) => {
    expect(leerRef(texto)).toEqual({ ref: ref('lucas', 1, '2'), aviso: null })
    expect(leerRef(texto, 'ficticio-a', TODOS)).toEqual({ ref: ref('lucas', 1, '2'), aviso: null })
  })

  it('dentro de un libro basta con el capítulo y el versículo', () => {
    for (const texto of ['1,2', '1:2', ' 1 , 2 ', '1,\u00a02']) {
      expect(leerRef(texto, 'lucas')).toEqual({ ref: ref('lucas', 1, '2'), aviso: null })
      expect(lee(texto, 'ficticio-a')).toBe('Libro Ficticio A 1,2')
    }
    expect(lee('24,53', 'lucas')).toBe('Lucas 24,53')
  })

  it('sin estar en un libro, falta decir cuál', () => {
    for (const texto of ['1,2', '1:2', '1, 2']) expect(lee(texto)).toBe(`Falta el libro delante de «${texto}»: por ejemplo, «Lucas 1,2».`)
  })

  it('versículos con letra y libros con un número delante', () => {
    expect(lee('Libro Ficticio A 1,3b')).toBe('Libro Ficticio A 1,3b')
    expect(lee('libro ficticio a 1:3B')).toBe('Libro Ficticio A 1,3b')
    expect(lee('2,1a', 'ficticio-a')).toBe('Libro Ficticio A 2,1a')
    expect(lee('2 Ficticio C 1,13')).toBe('2 Ficticio C 1,13')
    expect(lee('2 ficticio c 1, 13', 'lucas')).toBe('2 Ficticio C 1,13')
    expect(lee('2Ficticio C 1,13')).toBe('La app no tiene ningún libro llamado «2Ficticio C». Escribe el nombre completo, sin abreviaturas: por ejemplo, «Lucas 1,2».')
  })

  it('capítulos y versículos de tres cifras: Lucas no los tiene, pero la app está preparada para otros libros', () => {
    const largo = [{ ...FICTICIO_A, id: 'ficticio-largo', nombre: 'Libro Ficticio Largo', capitulos: Array.from({ length: 130 }, () => '1-210') }]
    const lejos = ref('ficticio-largo', 128, '205')
    expect(escribirRef(lejos, largo)).toBe('Libro Ficticio Largo 128,205')
    expect(leerRef('Libro Ficticio Largo 128,205', null, largo)).toEqual({ ref: lejos, aviso: null })
    expect(leerRef('128:205', 'ficticio-largo', largo)).toEqual({ ref: lejos, aviso: null })
    expect(leerRef('Libro Ficticio Largo 128,211', null, largo).aviso).toBe('Libro Ficticio Largo 128 llega hasta el versículo 210: no hay 211.')
    expect(leerRef('Libro Ficticio Largo 131,1', null, largo).aviso).toBe('Libro Ficticio Largo tiene 130 capítulos: no hay capítulo 131.')
    const refs = [lejos, ref('ficticio-largo', 20, '1'), ref('ficticio-largo', 128, '30'), ref('ficticio-largo', 9, '1')]
    expect(refs.sort((a, b) => compararRefs(a, b, largo)).map((r) => `${r.capitulo},${r.versiculo}`)).toEqual(['9,1', '20,1', '128,30', '128,205'])
  })

  it('ida y vuelta: cada versículo se lee tal como se escribe, con el libro y dentro de él', () => {
    expect(todasLasRefs).toHaveLength(1151 + 22 + 7 + 13)
    for (const r of todasLasRefs) {
      expect(leerRef(escribirRef(r, TODOS), null, TODOS)).toEqual({ ref: r, aviso: null })
      expect(leerRef(`${r.capitulo},${r.versiculo}`, r.libro, TODOS)).toEqual({ ref: r, aviso: null })
    }
  })

  it.each([
    'Lucas', 'Lucas 1', 'Lucas 1,', 'Lucas ,2', 'Lucas 1.2', 'Lucas 1 2', 'Lucas 1;2', 'Lucas 1,2-4', 'Lucas 1,2–4', 'Lucas 1-2,3', 'Lucas 1,2-2,1', 'Lucas 1,2.4',
    'Lucas 1,2,3', 'Lucas 1,2 y 3', 'Lucas 1,2 a', 'Lucas 1,2ab', 'Lucas -1,2', 'Lucas 1,-2', 'Lucas I,2', '1,2 Lucas', '1 2,3', 'dos palabras', '¿?', '12',
    'Lucas 1a 2,3', 'Lucas, capítulo 1,2', 'Lucas: capítulo 1,2',
  ])('«%s» no se entiende: ni intervalos, ni varios versículos, ni otros signos', (texto) => {
    const aviso = `No se entiende «${texto}». Escribe el libro, el capítulo y un solo versículo: por ejemplo, «Lucas 1,2».`
    expect(leerRef(texto)).toEqual({ ref: null, aviso })
    expect(leerRef(texto, 'lucas')).toEqual({ ref: null, aviso })
  })

  it('sin nada escrito, dice qué hay que escribir', () => {
    for (const nada of ['', '  ', '\u200b\n']) expect(lee(nada)).toBe('Escribe el libro, el capítulo y el versículo: por ejemplo, «Lucas 1,2».')
  })

  it('de lo que no se entiende, el aviso enseña como mucho 40 letras', () => {
    const cuarenta = 'ab'.repeat(20)
    expect(lee(cuarenta)).toContain(`«${cuarenta}».`)
    expect(lee(`${cuarenta}c`)).toContain(`«${cuarenta}…».`)
    // Un emoji ocupa por dentro el sitio de dos letras: el corte no lo parte por la mitad.
    const conEmoji = `${'a'.repeat(39)}\u{1f600}`
    expect(lee(`${conEmoji}b`)).toContain(`«${conEmoji}…».`)
  })

  it('se lee una de 80 letras; con una más ya no se mira, aunque el libro exista', () => {
    const conNombreDe = (letras: number): Libro => ({ ...FICTICIO_A, id: `nombre-de-${letras}`, nombre: 'Libro Ficticio '.padEnd(letras, 'a') })
    const libros = [conNombreDe(76), conNombreDe(77)]
    const [justa = '', larga = ''] = libros.map((l) => `${l.nombre} 1,2`)
    expect([justa.length, larga.length]).toEqual([80, 81])
    expect(leerRef(justa, null, libros)).toEqual({ ref: ref('nombre-de-76', 1, '2'), aviso: null })
    expect(leerRef(larga, null, libros).aviso).toMatch(/^No se entiende «Libro Ficticio a+…»\. Escribe/)
  })

  it('un texto larguísimo se rechaza en el acto y el aviso solo enseña el principio', () => {
    const inicio = performance.now()
    for (const largo of ['1'.repeat(100_000), 'a '.repeat(50_000), `${'1,'.repeat(50_000)}1`, `${'Lucas '.repeat(20_000)}1,2`, 'palabra1'.repeat(12_500)]) {
      const { aviso } = leerRef(largo, 'lucas')
      expect(aviso).toMatch(/^No se entiende «.{1,40}…»\. Escribe/)
    }
    expect(performance.now() - inicio).toBeLessThan(1000)
  })
})

describe('avisar de lo que no existe', () => {
  it('un versículo pasado el último dice hasta dónde llega el capítulo', () => {
    expect(lee('Lucas 1,81')).toBe('Lucas 1 llega hasta el versículo 80: no hay 81.')
    expect(lee('1:81', 'lucas')).toBe('Lucas 1 llega hasta el versículo 80: no hay 81.')
    expect(lee('Lucas 24,999999')).toBe('Lucas 24 llega hasta el versículo 53: no hay 999999.')
    expect(lee('Libro Ficticio A 1,21')).toBe('Libro Ficticio A 1 llega hasta el versículo 20: no hay 21.')
    expect(lee('Lucas 1,81b')).toBe('Lucas 1 llega hasta el versículo 80: no hay 81b.')
  })

  it('el último es el del número mayor, aunque no sea el último de la lista', () => {
    const raro: readonly Libro[] = [{ ...FICTICIO_A, capitulos: ['1-5,9a-9b,6-8'] }]
    expect(avisoDeRef(ref('ficticio-a', 1, '10'), raro)).toBe('Libro Ficticio A 1 llega hasta el versículo 9b: no hay 10.')
  })

  it('un versículo antes del primero o en un salto dice dónde está el hueco', () => {
    expect(lee('Lucas 1,0')).toBe('Lucas 1 empieza en el versículo 1: no hay 0.')
    expect(lee('Libro Ficticio A 2,0')).toBe('Libro Ficticio A 2 empieza en el versículo 1a: no hay 0.')
    expect(lee('Libro Ficticio A 1,10')).toBe('Libro Ficticio A 1 no tiene versículo 10: pasa del 9 al 11.')
    expect(lee('Libro Ficticio A 1,10a')).toBe('Libro Ficticio A 1 no tiene versículo 10a: pasa del 9 al 11.')
  })

  it('un versículo con una letra que no está dice qué hay con ese número', () => {
    expect(lee('Lucas 1,2a')).toBe('Lucas 1 no tiene versículo 2a: el 2 va sin letra.')
    expect(lee('Libro Ficticio A 1,3d')).toBe('Libro Ficticio A 1 no tiene versículo 3d: con letra están 3a, 3b y 3c.')
    const letras: readonly Libro[] = [{ ...FICTICIO_A, capitulos: ['1a-1b,2a,3'] }]
    expect(avisoDeRef(ref('ficticio-a', 1, '1'), letras)).toBe('Libro Ficticio A 1 no tiene versículo 1 sin letra: están 1a y 1b.')
    expect(avisoDeRef(ref('ficticio-a', 1, '2'), letras)).toBe('Libro Ficticio A 1 no tiene versículo 2 sin letra: está 2a.')
    expect(avisoDeRef(ref('ficticio-a', 1, '2b'), letras)).toBe('Libro Ficticio A 1 no tiene versículo 2b: con letra está 2a.')
  })

  it('un versículo mal escrito tampoco existe (un dato estropeado)', () => {
    for (const roto of ['', 'x', ' 2', '02', '2 ', '2-4', '2A', '2ab', '-1', '1e1', '٢']) {
      expect(avisoDeRef(ref('lucas', 1, roto)), roto).toBe(`Lucas 1 no tiene versículo «${roto}».`)
    }
  })

  it('un capítulo que no existe dice cuántos tiene el libro', () => {
    expect(lee('Lucas 25,1')).toBe('Lucas tiene 24 capítulos: no hay capítulo 25.')
    expect(lee('Lucas 0,1')).toBe('Lucas tiene 24 capítulos: no hay capítulo 0.')
    expect(lee('2 Ficticio C 2,1')).toBe('2 Ficticio C tiene un solo capítulo: no hay capítulo 2.')
  })

  it('un libro que no está en la app lo dice, sin negar que exista, y pide el nombre completo', () => {
    const aviso = (libro: string) => `La app no tiene ningún libro llamado «${libro}». Escribe el nombre completo, sin abreviaturas: por ejemplo, «Lucas 1,2».`
    expect(lee('Lc 1,2')).toBe(aviso('Lc'))
    expect(lee('Lc. 1,2', 'lucas')).toBe(aviso('Lc.'))
    expect(lee('L 1,2')).toBe(aviso('L'))
    expect(lee('Libro Inexistente 1,2')).toBe(aviso('Libro Inexistente'))
    // La tabla de verdad no conoce los libros inventados.
    expect(leerRef('Libro Ficticio A 1,2').aviso).toBe(aviso('Libro Ficticio A'))
    expect(avisoDeRef(ref('libro-de-otra-version', 1, '2'))).toBe(aviso('libro-de-otra-version'))
  })

  it('de un libro sin números todavía no se puede saber: no se da por buena', () => {
    expect(lee('Libro Ficticio B 3,4')).toBe('De Libro Ficticio B la app no tiene todavía los capítulos ni los versículos: no se puede comprobar si existe 3,4.')
  })

  it('una que existe no da aviso', () => {
    for (const r of todasLasRefs) expect(avisoDeRef(r, TODOS)).toBeNull()
  })
})

describe('ordenar', () => {
  /** Siempre el mismo desorden, para que la prueba dé siempre lo mismo. */
  function desordenar<T>(lista: readonly T[]): T[] {
    const salida = [...lista]
    let semilla = 7
    for (let i = salida.length - 1; i > 0; i--) {
      semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0
      const j = (semilla >>> 8) % (i + 1)
      ;[salida[i], salida[j]] = [salida[j]!, salida[i]!]
    }
    return salida
  }

  it('por el libro, el capítulo y el puesto en la lista del capítulo', () => {
    const refs = desordenar(todasLasRefs)
    expect(refs).not.toEqual(todasLasRefs)
    expect(refs.sort((a, b) => compararRefs(a, b, TODOS))).toEqual(todasLasRefs)
    const algunas = [ref('ficticio-a', 2, '1'), ref('lucas', 10, '1'), ref('ficticio-a', 2, '1b'), ref('lucas', 2, '10'), ref('ficticio-a', 1, '4'), ref('lucas', 2, '9'), ref('ficticio-a', 1, '3c')]
    expect(algunas.sort((a, b) => compararRefs(a, b, TODOS)).map((r) => escribirRef(r, TODOS))).toEqual([
      'Lucas 2,9', 'Lucas 2,10', 'Lucas 10,1', 'Libro Ficticio A 1,3c', 'Libro Ficticio A 1,4', 'Libro Ficticio A 2,1b', 'Libro Ficticio A 2,1',
    ])
  })

  it('el libro manda por su puesto, no por su nombre ni por el sitio en la tabla', () => {
    const alReves = [...TODOS].reverse()
    const refs = [ref('ficticio-a', 1, '1'), ref('2-ficticio-c', 1, '1'), ref('lucas', 1, '1')]
    expect(refs.sort((a, b) => compararRefs(a, b, alReves)).map((r) => r.libro)).toEqual(['lucas', 'ficticio-a', '2-ficticio-c'])
  })

  const DESCONOCIDAS = [
    ref('lucas', 1, '81'), ref('lucas', 1, '100'), ref('lucas', 1, '100a'), ref('lucas', 25, '1'), ref('ficticio-a', 1, '10'),
    ref('ficticio-b', 1, '2'), ref('ficticio-b', 1, '10'), ref('ficticio-b', 2, '1'), ref('libro-x', 1, '1'), ref('libro-y', 1, '1'),
  ]

  it('las que no existen (de una copia de otra versión) van al final, sin perderse', () => {
    const refs = [...DESCONOCIDAS, ref('ficticio-a', 2, '5'), ref('lucas', 24, '53'), ref('lucas', 1, '1')]
    expect(desordenar(refs).sort((a, b) => compararRefs(a, b, TODOS))).toEqual([ref('lucas', 1, '1'), ref('lucas', 24, '53'), ref('ficticio-a', 2, '5'), ...DESCONOCIDAS])
  })

  it('un versículo estropeado va detrás de los que llevan número', () => {
    const refs = ['x', '81', '-3', '100', '!x'].map((v) => ref('lucas', 1, v))
    expect(refs.sort((a, b) => compararRefs(a, b)).map((r) => r.versiculo)).toEqual(['81', '100', '!x', '-3', 'x'])
  })

  it('es un orden de verdad: no depende de cómo lleguen, y solo empatan las iguales', () => {
    const rotas = ['', 'x', 'y', '!x', ' 5', '05', '-3', '5 '].map((v) => ref('lucas', 1, v))
    const muestra = [...todasLasRefs.filter((_r, i) => i % 40 === 0), ...DESCONOCIDAS, ...rotas]
    for (const [i, a] of muestra.entries()) {
      for (const [j, b] of muestra.entries()) {
        const ab = Math.sign(compararRefs(a, b, TODOS))
        expect(ab).toBe(-Math.sign(compararRefs(b, a, TODOS)) + 0)
        expect(ab === 0).toBe(i === j)
        for (const c of muestra) if (ab < 0 && compararRefs(b, c, TODOS) < 0) expect(compararRefs(a, c, TODOS)).toBeLessThan(0)
      }
    }
  })
})

describe('la misma referencia', () => {
  it('lo es si coinciden el libro, el capítulo y el versículo', () => {
    expect(mismaRef(ref('lucas', 1, '2'), ref('lucas', 1, '2'))).toBe(true)
    expect([mismaRef(ref('lucas', 1, '2'), ref('ficticio-a', 1, '2')), mismaRef(ref('lucas', 1, '2'), ref('lucas', 2, '2')), mismaRef(ref('lucas', 1, '2'), ref('lucas', 1, '2a'))]).toEqual([false, false, false])
  })
})
