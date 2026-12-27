/**
 * Rutas con «#» (GitHub Pages no reescribe rutas): #/termino/obediencia, #/ajustes…
 *
 * Aquí solo se leen y se escriben: ir de una a otra es cosa de navegacion.ts. Las que ya dio una versión publicada no se
 * cambian nunca: el dueño puede tenerlas en un marcador (ver tests/e2e/direcciones-v1.spec.ts).
 */
export type TablaEditable = 'terminos' | 'autores' | 'obras' | 'ediciones'

/** Las pantallas cuya dirección es solo su nombre (#/copias…). */
const SENCILLAS = ['biblia', 'glosario', 'localizar', 'mas', 'copias', 'borradores', 'papelera', 'ajustes', 'instalar'] as const
type Sencilla = (typeof SENCILLAS)[number]

export type Ruta =
  | { vista: 'inicio' }
  | { vista: Sencilla }
  | { vista: 'termino'; slug: string; autor?: string }
  | { vista: 'nueva'; terminoId?: string }
  | { vista: 'definicion'; id: string }
  | { vista: 'autor'; id: string }
  | { vista: 'editar'; tabla: TablaEditable; id: string }
  | { vista: 'no-encontrada' }

/** Los cinco sitios de la navegación (ver componentes/nav.ts). */
export type Destino = 'inicio' | 'biblia' | 'glosario' | 'localizar' | 'mas'

const TABLAS_EDITABLES: readonly TablaEditable[] = ['terminos', 'autores', 'obras', 'ediciones']

function decodificar(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

export function leerRuta(hash: string): Ruta {
  const sinAlmohadilla = hash.replace(/^#/, '')
  const [camino = '', consulta = ''] = sinAlmohadilla.split('?')
  const partes = camino.split('/').filter(Boolean).map(decodificar)
  const params = new URLSearchParams(consulta)
  const [a, b, c] = partes
  if (partes.length === 0) return { vista: 'inicio' }
  const sencilla = SENCILLAS.find((s) => s === a)
  if (sencilla && partes.length === 1) return { vista: sencilla }
  if (a === 'termino' && b && partes.length === 2) {
    const autor = params.get('autor')
    return autor ? { vista: 'termino', slug: b, autor } : { vista: 'termino', slug: b }
  }
  if (a === 'nueva' && partes.length === 1) {
    const terminoId = params.get('termino')
    return terminoId ? { vista: 'nueva', terminoId } : { vista: 'nueva' }
  }
  if (a === 'definicion' && b && partes.length === 2) return { vista: 'definicion', id: b }
  if (a === 'autor' && b && partes.length === 2) return { vista: 'autor', id: b }
  if (a === 'editar' && b && c && partes.length === 3 && TABLAS_EDITABLES.includes(b as TablaEditable))
    return { vista: 'editar', tabla: b as TablaEditable, id: c }
  return { vista: 'no-encontrada' }
}

export function enlace(r: Ruta): string {
  const e = encodeURIComponent
  switch (r.vista) {
    case 'inicio':
    case 'no-encontrada':
      return '#/'
    case 'termino':
      return `#/termino/${e(r.slug)}${r.autor ? `?autor=${e(r.autor)}` : ''}`
    case 'nueva':
      return `#/nueva${r.terminoId ? `?termino=${e(r.terminoId)}` : ''}`
    case 'definicion':
      return `#/definicion/${e(r.id)}`
    case 'autor':
      return `#/autor/${e(r.id)}`
    case 'editar':
      return `#/editar/${r.tabla}/${e(r.id)}`
    default:
      return `#/${r.vista}`
  }
}

/** Cuál de los cinco sitios de la navegación va marcado en esa pantalla. Ninguno, si no se encontró. */
export function destinoDe(r: Ruta): Destino | null {
  switch (r.vista) {
    case 'inicio':
    case 'biblia':
    case 'localizar':
      return r.vista
    case 'glosario':
    case 'termino':
    case 'autor':
    case 'nueva':
    case 'definicion':
    case 'editar':
      return 'glosario'
    case 'mas':
    case 'copias':
    case 'borradores':
    case 'papelera':
    case 'ajustes':
    case 'instalar':
      return 'mas'
    case 'no-encontrada':
      return null
  }
}

/**
 * La misma pantalla sin lo que solo cambia cómo se ve: la ficha de un término, con la etiqueta que sea. Dos direcciones
 * abren la misma pantalla si esto coincide (ver mismaPantalla).
 */
export function sinFiltros(r: Ruta): Ruta {
  return r.vista === 'termino' ? { vista: 'termino', slug: r.slug } : r
}

/** Si las dos abren la misma pantalla (la misma ficha, el mismo formulario…), aunque se vea con otro filtro. */
export function mismaPantalla(a: Ruta, b: Ruta): boolean {
  return a.vista === b.vista && enlace(sinFiltros(a)) === enlace(sinFiltros(b))
}

/** `r`, con los filtros de `como`: la ficha de un término al que se le cambió el nombre, con la etiqueta que tenía. */
export function conSusFiltros(r: Ruta, como: Ruta): Ruta {
  return r.vista === 'termino' && como.vista === 'termino' && como.autor ? { ...r, autor: como.autor } : r
}
