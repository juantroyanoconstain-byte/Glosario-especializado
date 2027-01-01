/**
 * Las direcciones de las pantallas (src/ui/rutas.ts): cada una se escribe y se lee igual, lo raro no rompe nada y cada
 * pantalla sabe en cuál de los cinco destinos de la navegación está. (Las que daba la versión 1.0.0 las guarda, escritas
 * a mano, tests/e2e/direcciones-v1.spec.ts.)
 */
import { describe, expect, it } from 'vitest'
import { conSusFiltros, destinoDe, enlace, leerRuta, mismaPantalla, type Destino, type Ruta } from '../../src/ui/rutas'

const NO_ENCONTRADA: Ruta = { vista: 'no-encontrada' }

/** Cada pantalla, con su dirección y el destino que va marcado mientras se está en ella. */
const PANTALLAS: [ruta: Ruta, direccion: string, destino: Destino][] = [
  [{ vista: 'inicio' }, '#/', 'inicio'],
  [{ vista: 'biblia' }, '#/biblia', 'biblia'],
  [{ vista: 'glosario' }, '#/glosario', 'glosario'],
  [{ vista: 'glosario', faltan: true }, '#/glosario?faltan=1', 'glosario'],
  [{ vista: 'termino', slug: 'palabra-ficticia' }, '#/termino/palabra-ficticia', 'glosario'],
  [{ vista: 'termino', slug: 'palabra-ficticia', autor: 'autor-1' }, '#/termino/palabra-ficticia?autor=autor-1', 'glosario'],
  [{ vista: 'termino', slug: 'palabra-ficticia', definicion: 'def-1' }, '#/termino/palabra-ficticia?definicion=def-1', 'glosario'],
  [{ vista: 'termino', slug: 'palabra-ficticia', autor: 'autor-1', definicion: 'def-1' }, '#/termino/palabra-ficticia?autor=autor-1&definicion=def-1', 'glosario'],
  [{ vista: 'autor', id: 'autor-1' }, '#/autor/autor-1', 'glosario'],
  [{ vista: 'nueva' }, '#/nueva', 'glosario'],
  [{ vista: 'nueva', terminoId: 'termino-1' }, '#/nueva?termino=termino-1', 'glosario'],
  [{ vista: 'nueva', nombre: 'palabra' }, '#/nueva?nombre=palabra', 'glosario'],
  [{ vista: 'definicion', id: 'definicion-1' }, '#/definicion/definicion-1', 'glosario'],
  [{ vista: 'definicion', id: 'definicion-1', terminoId: 'termino-1' }, '#/definicion/definicion-1?termino=termino-1', 'glosario'],
  [{ vista: 'editar', tabla: 'terminos', id: 'termino-1' }, '#/editar/terminos/termino-1', 'glosario'],
  [{ vista: 'editar', tabla: 'autores', id: 'autor-1' }, '#/editar/autores/autor-1', 'glosario'],
  [{ vista: 'editar', tabla: 'obras', id: 'obra-1' }, '#/editar/obras/obra-1', 'glosario'],
  [{ vista: 'editar', tabla: 'ediciones', id: 'edicion-1' }, '#/editar/ediciones/edicion-1', 'glosario'],
  [{ vista: 'localizar' }, '#/localizar', 'localizar'],
  [{ vista: 'mas' }, '#/mas', 'mas'],
  [{ vista: 'copias' }, '#/copias', 'mas'],
  [{ vista: 'borradores' }, '#/borradores', 'mas'],
  [{ vista: 'papelera' }, '#/papelera', 'mas'],
  [{ vista: 'ajustes' }, '#/ajustes', 'mas'],
  [{ vista: 'instalar' }, '#/instalar', 'mas'],
]

describe('las direcciones de las pantallas', () => {
  it.each(PANTALLAS)('%o ↔ %s, en «%s»', (ruta, direccion, destino) => {
    expect(enlace(ruta)).toBe(direccion)
    expect(leerRuta(direccion)).toEqual(ruta)
    expect(destinoDe(ruta)).toBe(destino)
  })

  it('lo que lleva una dirección (un enlace, un identificador) va y vuelve aunque tenga signos', () => {
    for (const raro of ['a/b', 'a?b', 'a#b', 'a&b=c', 'a+b', '100 %', '%41', 'ñandú y «comillas»', '..', 'λόγος', '👩‍👧', ' ']) {
      const rutas: Ruta[] = [
        { vista: 'termino', slug: raro },
        { vista: 'termino', slug: raro, autor: raro },
        { vista: 'termino', slug: raro, autor: raro, definicion: raro },
        { vista: 'nueva', terminoId: raro },
        { vista: 'nueva', nombre: raro },
        { vista: 'definicion', id: raro },
        { vista: 'definicion', id: raro, terminoId: raro },
        { vista: 'autor', id: raro },
        { vista: 'editar', tabla: 'terminos', id: raro },
      ]
      for (const r of rutas) expect(leerRuta(enlace(r)), enlace(r)).toEqual(r)
    }
  })

  it('sin nada detrás de la almohadilla, o sin ella, es Inicio', () => {
    for (const d of ['', '#', '#/', '#//', '#?', '#/?autor=x']) expect(leerRuta(d), d).toEqual({ vista: 'inicio' })
  })

  it('una barra de más, o algo que no se conoce detrás del «?», no estorban', () => {
    expect(leerRuta('#/glosario/')).toEqual({ vista: 'glosario' })
    expect(leerRuta('#//copias')).toEqual({ vista: 'copias' })
    expect(leerRuta('#/mas?algo=1')).toEqual({ vista: 'mas' })
    expect(leerRuta('#/termino/palabra?autor=')).toEqual({ vista: 'termino', slug: 'palabra' })
    expect(leerRuta('#/termino/palabra?otro=1&autor=a')).toEqual({ vista: 'termino', slug: 'palabra', autor: 'a' })
    expect(leerRuta('#/termino/palabra?definicion=')).toEqual({ vista: 'termino', slug: 'palabra' })
    expect(leerRuta('#/definicion/d?termino=')).toEqual({ vista: 'definicion', id: 'd' })
    expect(leerRuta('#/nueva?termino=')).toEqual({ vista: 'nueva' })
    expect(leerRuta('#/nueva?nombre=')).toEqual({ vista: 'nueva' })
    // Con un término que ya existe, el nombre sobra.
    expect(leerRuta('#/nueva?nombre=palabra&termino=termino-1')).toEqual({ vista: 'nueva', terminoId: 'termino-1' })
    for (const d of ['#/glosario?faltan=', '#/glosario?faltan=0', '#/glosario?faltan=si', '#/glosario?otro=1']) expect(leerRuta(d), d).toEqual({ vista: 'glosario' })
    // Mal escrita (un «%» suelto): se toma tal cual, sin que falle la app.
    expect(leerRuta('#/termino/100%')).toEqual({ vista: 'termino', slug: '100%' })
  })

  it('lo que no es ninguna pantalla se dice que no se encontró, y no se marca ningún destino', () => {
    const raras = [
      '#/no-existe',
      '#/Glosario',
      '#/glosario/a',
      '#/mas/copias',
      '#/copias/1',
      '#/localizar/a',
      // Aún no existe: el libro y su capítulo llegan con la pantalla de Biblia.
      '#/biblia/lucas',
      '#/termino',
      '#/termino/',
      '#/termino/a/b',
      '#/definicion',
      '#/autor',
      '#/editar',
      '#/editar/terminos',
      '#/editar/definiciones/a',
      '#/editar/terminos/a/b',
      '#/constructor',
      '#/__proto__',
    ]
    for (const d of raras) expect(leerRuta(d), d).toEqual(NO_ENCONTRADA)
    expect(destinoDe(NO_ENCONTRADA)).toBeNull()
    expect(enlace(NO_ENCONTRADA)).toBe('#/')
  })
})

describe('mismaPantalla: si dos direcciones abren lo mismo, aunque se vea con otro filtro', () => {
  const ficha: Ruta = { vista: 'termino', slug: 'palabra' }

  it('la misma, también con otra etiqueta elegida', () => {
    for (const [r] of PANTALLAS) expect(mismaPantalla(r, r), enlace(r)).toBe(true)
    expect(mismaPantalla(ficha, { ...ficha, autor: 'a' })).toBe(true)
    expect(mismaPantalla({ ...ficha, autor: 'a' }, { ...ficha, autor: 'b' })).toBe(true)
    // Ir a una de sus definiciones es ir a la misma ficha; el Glosario con los que faltan es el mismo Glosario.
    expect(mismaPantalla(ficha, { ...ficha, definicion: 'd' })).toBe(true)
    expect(mismaPantalla({ vista: 'glosario' }, { vista: 'glosario', faltan: true })).toBe(true)
    // Una definición de varios términos es una, y su formulario también, se venga de la ficha que se venga.
    expect(mismaPantalla({ vista: 'definicion', id: 'd', terminoId: 'a' }, { vista: 'definicion', id: 'd', terminoId: 'b' })).toBe(true)
  })

  it('no lo es la ficha de otro término, ni otra pantalla del mismo destino', () => {
    expect(mismaPantalla(ficha, { vista: 'termino', slug: 'otra' })).toBe(false)
    expect(mismaPantalla(ficha, { vista: 'autor', id: 'palabra' })).toBe(false)
    expect(mismaPantalla({ vista: 'mas' }, { vista: 'copias' })).toBe(false)
    expect(mismaPantalla({ vista: 'editar', tabla: 'obras', id: 'x' }, { vista: 'editar', tabla: 'autores', id: 'x' })).toBe(false)
    // «Añadir definición» en blanco y con un término ya puesto son dos formularios distintos.
    expect(mismaPantalla({ vista: 'nueva' }, { vista: 'nueva', terminoId: 'x' })).toBe(false)
    expect(mismaPantalla({ vista: 'nueva' }, { vista: 'nueva', nombre: 'x' })).toBe(false)
  })
})

describe('conSusFiltros: la misma ficha, con otra dirección, conserva la etiqueta elegida', () => {
  it('la de un término al que se le cambió el nombre', () => {
    const conEtiqueta: Ruta = { vista: 'termino', slug: 'nombre-de-antes', autor: 'a' }
    expect(conSusFiltros({ vista: 'termino', slug: 'nombre-de-ahora' }, conEtiqueta)).toEqual({ vista: 'termino', slug: 'nombre-de-ahora', autor: 'a' })
    expect(conSusFiltros({ vista: 'termino', slug: 'nombre-de-ahora' }, { vista: 'termino', slug: 'nombre-de-antes' })).toEqual({
      vista: 'termino',
      slug: 'nombre-de-ahora',
    })
    expect(conSusFiltros({ vista: 'termino', slug: 'nombre-de-ahora' }, { ...conEtiqueta, definicion: 'd' })).toEqual({
      vista: 'termino',
      slug: 'nombre-de-ahora',
      autor: 'a',
      definicion: 'd',
    })
  })

  it('las que no tienen filtros se quedan igual', () => {
    expect(conSusFiltros({ vista: 'autor', id: 'x' }, { vista: 'termino', slug: 'palabra', autor: 'a' })).toEqual({ vista: 'autor', id: 'x' })
    expect(conSusFiltros({ vista: 'termino', slug: 'palabra' }, { vista: 'glosario' })).toEqual({ vista: 'termino', slug: 'palabra' })
  })
})
