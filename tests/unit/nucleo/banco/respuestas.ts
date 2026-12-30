/**
 * Lo que la app pregunta sobre la vista —las consultas, los avisos y el informe de una unión— dice lo que de verdad se ve. Se compara con
 * el retrato, que mira la vista por su cuenta.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { crearConsultas } from '../../../../src/datos/nucleo/consultas'
import { informeDeUnion } from '../../../../src/datos/nucleo/informe-union'
import type { Calculo, ClaseDeAviso, Registro } from '../../../../src/datos/nucleo/tipos'
import { comoEsta, texto } from './guardado'
import type { Paso } from './mundo'
import { definicionesDe, retrato, seVe, terminosDe } from './retrato'
import type { Momento } from './sorpresas'

/** P6. Lo que contestan las consultas es lo que se ve. */
export function loQueContestanMal(c: Calculo): string[] {
  const [r, q] = [retrato(c), crearConsultas(c)]
  const malos: string[] = []
  const igual = (que: string, dicho: readonly unknown[], visto: readonly unknown[]): void => {
    const [a, b] = [dicho, visto].map((x) => texto(x.map(texto).sort()))
    if (a !== b) malos.push(`${que}: contesta ${a} y se ve ${b}`)
  }
  const suyos = (prefijo: string): string[] => [...r.keys()].filter((k) => k.startsWith(prefijo)).map((k) => k.slice(prefijo.length))
  const como = (d: Id, t: Id): string => `${d}~${t} ${r.get(`en:${d}~${t}`)}`
  const deEnlace = (l: { definicionId: Id; terminoId: Id; preferida: boolean }): string => `${l.definicionId}~${l.terminoId} ${l.preferida ? 'preferida' : 'sí'}`
  const expresiones = suyos('expresion:').map((k) => [k.slice(0, k.lastIndexOf('~')), k.slice(k.lastIndexOf('~') + 1)] as const)
  const versiculos = suyos('versiculo:').map((k) => ({ termino: k.slice(0, k.lastIndexOf('~')), donde: k.slice(k.lastIndexOf('~') + 1), como: r.get(`versiculo:${k}`) }))

  for (const id of c.visto.terminos.keys()) {
    igual(`las definiciones de ${id}`, q.enlacesDeTermino(id).map(deEnlace), definicionesDe(r, id).map((d) => como(d, id)))
    igual(`la familia de ${id}`, [q.familiaDe(id).join(' ')], [r.get(`familia:${id}`) ?? ''])
    igual(`las expresiones de ${id}`, q.expresionesDe(id), expresiones.filter(([, palabra]) => palabra === id).map(([expresion]) => expresion))
    igual(`las palabras de ${id}`, q.palabrasDe(id), expresiones.filter(([expresion]) => expresion === id).map(([, palabra]) => palabra))
    const suyosDe = q.versiculosDeTermino(id).map((v) => `${v.libro}.${v.capitulo}.${v.versiculo} ${v.otraForma ? 'otra' : 'misma'}`)
    igual(`los versículos de ${id}`, suyosDe, versiculos.filter((v) => v.termino === id).map((v) => `${v.donde} ${v.como}`))
  }
  for (const id of c.visto.definiciones.keys()) {
    if (seVe(r, `definiciones:${id}`)) igual(`los términos de ${id}`, q.enlacesDeDefinicion(id).map(deEnlace), terminosDe(r, id).map((t) => como(id, t)))
  }
  for (const capitulo of [1, 2]) {
    const suyosDe = [...q.terminosDe('lucas', capitulo)].flatMap(([v, ts]) => ts.map((t) => `${t.terminoId} ${v} ${t.otraForma ? 'otra' : 'misma'}`))
    const delCapitulo = versiculos.filter((v) => v.donde.startsWith(`lucas.${capitulo}.`))
    igual(`los términos del capítulo ${capitulo}`, suyosDe, delCapitulo.map((v) => `${v.termino} ${v.donde.slice(`lucas.${capitulo}.`.length)} ${v.como}`))
    igual(`si el capítulo ${capitulo} está terminado`, [q.estaTerminado('lucas', capitulo)], [r.has(`capitulo:lucas.${capitulo}`)])
  }
  return malos
}

/** P12. Lo que se ve de otra manera que como está guardado lleva su aviso, y lo que dice cada aviso es verdad. */
export function loQueNoSeAvisa({ crudo, calculo }: Momento): string[] {
  const { visto, derivado } = calculo
  const r = retrato(calculo)
  const malos: string[] = []
  const hay = (tabla: Tabla, id: Id, ...clases: ClaseDeAviso[]): boolean => derivado.avisos.some((a) => a.tabla === tabla && a.id === id && clases.includes(a.clase))
  const exigir = (si: boolean, tabla: Tabla, id: Id, que: string, ...clases: ClaseDeAviso[]): void => {
    if (si !== hay(tabla, id, ...clases)) malos.push(`${tabla}:${id} ${si ? '' : 'no '}${que}, y ${si ? 'no ' : ''}se avisa (${clases.join(' o ')})`)
  }
  const enPapelera = (tabla: Tabla, id: Id): boolean => comoEsta(crudo, tabla, id) === 'papelera'

  for (const tabla of TABLAS) {
    for (const { id } of visto[tabla].values()) exigir(seVe(r, `${tabla}:${id}`) && comoEsta(crudo, tabla, id) !== 'viva', tabla, id, 'se ve sin estar viva', 'por-necesidad', 'sin-palabra', 'circulo')
  }
  /** El término lleva a este, por ser él o por haberse unido a él, y la definición está puesta en él. */
  const puestaEn = (d: Id, t: Id): boolean =>
    [...crudo.enlaces.values()].some((l) => l.definicionId === d && l.borradoEn === null && (l.terminoId === t || derivado.destino.get(l.terminoId) === t))
  for (const d of visto.definiciones.values()) {
    const viva = d.borradoEn === null
    const guardada = crudo.definiciones.get(d.id)
    const tieneEnlaces = [...crudo.enlaces.values()].some((l) => l.definicionId === d.id)
    if (viva) for (const t of terminosDe(r, d.id)) if (tieneEnlaces && !puestaEn(d.id, t)) exigir(true, 'definiciones', d.id, `se ve en ${t} sin estar puesta en él`, 'devuelta')
    exigir(viva && d.obraId === null && Boolean(guardada?.obraId), 'definiciones', d.id, 'tiene una obra que no se ve', 'sin-obra')
    exigir(viva && d.obraId !== null && d.edicionId === null && Boolean(guardada?.edicionId), 'definiciones', d.id, 'tiene una edición que no se ve', 'sin-edicion', 'edicion-de-otra-obra')
    const suyosEnPapelera = [...visto.enlaces.values()].some((l) => l.definicionId === d.id && l.borradoEn === null && enPapelera('terminos', l.terminoId))
    exigir(!viva && comoEsta(crudo, 'definiciones', d.id) === 'viva' && !suyosEnPapelera, 'definiciones', d.id, 'está en la papelera sin ninguno de sus términos', 'termino-vaciado')
  }
  for (const e of visto.ediciones.values()) {
    exigir(e.borradoEn !== null && comoEsta(crudo, 'ediciones', e.id) === 'viva' && !enPapelera('obras', e.obraId), 'ediciones', e.id, 'está en la papelera sin su documento', 'documento-vaciado')
  }
  for (const o of visto.obras.values()) {
    const guardada = crudo.obras.get(o.id)
    exigir(o.borradoEn === null && o.autorId === null && Boolean(guardada?.autorId), 'obras', o.id, 'tiene un autor que no se ve', 'sin-autor')
    exigir(o.borradoEn === null && o.promulgadoPorId === null && Boolean(guardada?.promulgadoPorId), 'obras', o.id, 'tiene un promulgador que no se ve', 'sin-promulgador')
  }
  for (const a of derivado.avisos) {
    if (!visto[a.tabla].has(a.id)) malos.push(`se avisa de ${a.tabla}:${a.id}, que no se ve`)
    if (!/^[A-ZÑ].+[.]$/u.test(a.frase) || /undefined|null|NaN|~/.test(a.frase)) malos.push(`una frase mal hecha: ${a.frase}`)
  }
  return malos
}

/** P15. Los números y los datos que enseña el diálogo de unir son los que cambian. */
export function loQueElInformeDiceMal({ pedido: p, antes, ensayo }: Extract<Paso, { que: 'gesto' }>): string[] {
  if (p.op !== 'unir') return []
  const informe = informeDeUnion(p.tabla, p.queda, p.otros, antes, ensayo)
  const [a, d] = [retrato(antes.calculo), retrato(ensayo.calculo)]
  const usan = (tabla: 'obras' | 'ediciones' | 'definiciones', campos: readonly string[]): number =>
    [...(antes.calculo.visto[tabla] as ReadonlyMap<Id, Registro>).values()].filter((f) => f.borradoEn === null && campos.some((k) => p.otros.includes((f as unknown as Record<string, Id>)[k]!))).length
  const [antesDe, despuesDe] = [antes, ensayo].map((m) => m.calculo.visto[p.tabla].get(p.queda) as unknown as Record<string, unknown>)
  const cambian = Object.keys(antesDe!).filter((k) => !['actualizadoEn', 'existeEn', 'borradoEn', 'unidoA', 'tipos', 'variantes'].includes(k) && texto(antesDe![k]) !== texto(despuesDe![k]))
  const debe = {
    definiciones: p.tabla === 'terminos' ? definicionesDe(d, p.queda).length - definicionesDe(a, p.queda).length : p.tabla === 'obras' ? usan('definiciones', ['obraId']) : 0,
    obras: p.tabla === 'autores' ? usan('obras', ['autorId', 'promulgadoPorId']) : 0,
    ediciones: p.tabla === 'obras' ? usan('ediciones', ['obraId']) : 0,
    aPapelera: p.otros.length,
  }
  const malos = Object.entries(debe).filter(([k, n]) => informe[k as keyof typeof debe] !== n).map(([k, n]) => `dice ${k}: ${informe[k as keyof typeof debe]}, y son ${n}`)
  if (informe.completados.length > 0 !== cambian.length > 0) malos.push(`dice que recibe ${informe.completados.join(', ') || 'nada'}, y recibe ${cambian.join(', ') || 'nada'}`)
  return malos
}
