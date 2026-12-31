/**
 * Rutas con «#» (GitHub Pages no reescribe rutas): #/termino/obediencia, #/ajustes…
 *
 * Aquí solo se leen y se escriben: ir de una a otra es cosa de navegacion.ts. Las que ya dio una versión publicada no se
 * cambian nunca: el dueño puede tenerlas en un marcador (ver tests/e2e/direcciones-v1.spec.ts).
 */
export type TablaEditable = 'terminos' | 'autores' | 'obras' | 'ediciones'

/** Las pantallas cuya dirección es solo su nombre (#/copias…). */
const SENCILLAS = ['biblia', 'localizar', 'mas', 'copias', 'borradores', 'papelera', 'ajustes', 'instalar'] as const
type Sencilla = (typeof SENCILLAS)[number]

export type Ruta =
  | { vista: 'inicio' }
  | { vista: Sencilla }
  /** `faltan`: también los términos que aún no tienen ninguna definición. */
  | { vista: 'glosario'; faltan?: true }
  /** `autor`: de quién se ven las definiciones. `definicion`: a cuál de ellas se va (un resultado del buscador). */
  | { vista: 'termino'; slug: string; autor?: string; definicion?: string }
  /** `nombre`: el del término, ya escrito, cuando aún no existe («Añadir este término»). */
  | { vista: 'nueva'; terminoId?: string; nombre?: string }
  /** `terminoId`: el de la ficha de la que se viene. La definición puede estar en varios, y el formulario enseña ese. */
  | { vista: 'definicion'; id: string; terminoId?: string }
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
  /** Lo que va detrás del «?», si no está vacío. */
  const con = <C extends string>(clave: C): { [k in C]?: string } => {
    const valor = params.get(clave)
    return (valor ? { [clave]: valor } : {}) as { [k in C]?: string }
  }
  const [a, b, c] = partes
  if (partes.length === 0) return { vista: 'inicio' }
  const sencilla = SENCILLAS.find((s) => s === a)
  if (sencilla && partes.length === 1) return { vista: sencilla }
  if (a === 'glosario' && partes.length === 1) return params.get('faltan') === '1' ? { vista: 'glosario', faltan: true } : { vista: 'glosario' }
  if (a === 'termino' && b && partes.length === 2) return { vista: 'termino', slug: b, ...con('autor'), ...con('definicion') }
  if (a === 'nueva' && partes.length === 1) {
    const terminoId = params.get('termino')
    return { vista: 'nueva', ...(terminoId ? { terminoId } : con('nombre')) }
  }
  if (a === 'definicion' && b && partes.length === 2) {
    const terminoId = params.get('termino')
    return { vista: 'definicion', id: b, ...(terminoId ? { terminoId } : {}) }
  }
  if (a === 'autor' && b && partes.length === 2) return { vista: 'autor', id: b }
  if (a === 'editar' && b && c && partes.length === 3 && TABLAS_EDITABLES.includes(b as TablaEditable))
    return { vista: 'editar', tabla: b as TablaEditable, id: c }
  return { vista: 'no-encontrada' }
}

export function enlace(r: Ruta): string {
  const e = encodeURIComponent
  /** «?clave=valor&otra=…», solo con lo que haya. */
  const con = (lo: Record<string, string | undefined>): string => {
    const partes = Object.entries(lo).flatMap(([clave, valor]) => (valor ? [`${clave}=${e(valor)}`] : []))
    return partes.length ? `?${partes.join('&')}` : ''
  }
  switch (r.vista) {
    case 'inicio':
    case 'no-encontrada':
      return '#/'
    case 'glosario':
      return `#/glosario${con({ faltan: r.faltan && '1' })}`
    case 'termino':
      return `#/termino/${e(r.slug)}${con({ autor: r.autor, definicion: r.definicion })}`
    case 'nueva':
      return `#/nueva${con(r.terminoId ? { termino: r.terminoId } : { nombre: r.nombre })}`
    case 'definicion':
      return `#/definicion/${e(r.id)}${con({ termino: r.terminoId })}`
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
 * La misma pantalla sin lo que solo cambia cómo se ve: la ficha de un término, con la etiqueta que sea y se fuera a la
 * definición que se fuera; el Glosario, con los que faltan por definir o sin ellos; el formulario de una definición, se
 * viniera de la ficha que se viniera. Dos direcciones abren la misma pantalla si esto coincide (ver mismaPantalla).
 */
export function sinFiltros(r: Ruta): Ruta {
  switch (r.vista) {
    case 'termino':
      return { vista: 'termino', slug: r.slug }
    case 'definicion':
      return { vista: 'definicion', id: r.id }
    case 'glosario':
      return { vista: 'glosario' }
    default:
      return r
  }
}

/** Si las dos abren la misma pantalla (la misma ficha, el mismo formulario…), aunque se vea con otro filtro. */
export function mismaPantalla(a: Ruta, b: Ruta): boolean {
  return a.vista === b.vista && enlace(sinFiltros(a)) === enlace(sinFiltros(b))
}

/** `r`, con los filtros de `como`: la ficha de un término al que se le cambió el nombre, con la etiqueta que tenía. */
export function conSusFiltros(r: Ruta, como: Ruta): Ruta {
  if (r.vista !== 'termino' || como.vista !== 'termino') return r
  return { ...r, ...(como.autor ? { autor: como.autor } : {}), ...(como.definicion ? { definicion: como.definicion } : {}) }
}
