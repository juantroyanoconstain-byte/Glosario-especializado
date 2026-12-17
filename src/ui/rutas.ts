/**
 * Rutas con «#» (GitHub Pages no reescribe rutas): #/termino/obediencia, #/ajustes…
 */
export type TablaEditable = 'terminos' | 'autores' | 'obras' | 'ediciones'

export type Ruta =
  | { vista: 'inicio' }
  | { vista: 'termino'; slug: string; autor?: string }
  | { vista: 'nueva'; terminoId?: string }
  | { vista: 'definicion'; id: string }
  | { vista: 'borradores' }
  | { vista: 'ajustes' }
  | { vista: 'papelera' }
  | { vista: 'autor'; id: string }
  | { vista: 'editar'; tabla: TablaEditable; id: string }
  | { vista: 'instalar' }
  | { vista: 'no-encontrada' }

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
  if (a === 'termino' && b && partes.length === 2) {
    const autor = params.get('autor')
    return autor ? { vista: 'termino', slug: b, autor } : { vista: 'termino', slug: b }
  }
  if (a === 'nueva' && partes.length === 1) {
    const terminoId = params.get('termino')
    return terminoId ? { vista: 'nueva', terminoId } : { vista: 'nueva' }
  }
  if (a === 'definicion' && b && partes.length === 2) return { vista: 'definicion', id: b }
  if (a === 'borradores' && partes.length === 1) return { vista: 'borradores' }
  if (a === 'ajustes' && partes.length === 1) return { vista: 'ajustes' }
  if (a === 'papelera' && partes.length === 1) return { vista: 'papelera' }
  if (a === 'instalar' && partes.length === 1) return { vista: 'instalar' }
  if (a === 'autor' && b && partes.length === 2) return { vista: 'autor', id: b }
  if (a === 'editar' && b && c && partes.length === 3 && TABLAS_EDITABLES.includes(b as TablaEditable))
    return { vista: 'editar', tabla: b as TablaEditable, id: c }
  return { vista: 'no-encontrada' }
}

export function enlace(r: Ruta): string {
  const e = encodeURIComponent
  switch (r.vista) {
    case 'inicio':
      return '#/'
    case 'termino':
      return `#/termino/${e(r.slug)}${r.autor ? `?autor=${e(r.autor)}` : ''}`
    case 'nueva':
      return `#/nueva${r.terminoId ? `?termino=${e(r.terminoId)}` : ''}`
    case 'definicion':
      return `#/definicion/${e(r.id)}`
    case 'borradores':
      return '#/borradores'
    case 'ajustes':
      return '#/ajustes'
    case 'papelera':
      return '#/papelera'
    case 'instalar':
      return '#/instalar'
    case 'autor':
      return `#/autor/${e(r.id)}`
    case 'editar':
      return `#/editar/${r.tabla}/${e(r.id)}`
    case 'no-encontrada':
      return '#/'
  }
}

export function ir(r: Ruta): void {
  const destino = enlace(r)
  if (location.hash === destino) window.dispatchEvent(new HashChangeEvent('hashchange'))
  else location.hash = destino
}
