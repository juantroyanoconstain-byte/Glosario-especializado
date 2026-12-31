/**
 * Lo que tiene que cumplir SIEMPRE lo que el informe de una importación no nombra, sino que cuenta; y los apuntes (versículos, familias,
 * expresiones y capítulos). Mirado desde fuera, como en informe-comprobado.ts: con el retrato de lo que se veía y de lo que se ve.
 */
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import type { ClaseDeLinea, Informe, Linea, QueSeCuenta } from '../../src/datos/informe'
import type { LoQueSeQuita } from '../../src/datos/informe-quitar'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { CAMPOS, retrato, seVe, situacion, type Retrato } from './nucleo/banco/retrato'
import { dondeAcaba } from './nucleo/banco/uniones-segun-las-reglas'

type Pareja = [Id, Id]

export function loQueElInformeCuentaMal(informe: Informe, antes: Foto, ahora: Foto, copia: Crudo): string[] {
  const [a, d] = [retrato(antes.calculo), retrato(ahora.calculo)]
  const seConocia = (tabla: Tabla, id: Id): boolean => a.has(`${tabla}:${id}`) || antes.crudo[tabla].has(id) || antes.crudo.marcas.get(id)?.tabla === tabla
  const cuenta = (que: QueSeCuenta): number => informe.contado.filter((x) => x.que === que).reduce((n, x) => n + x.cuantas, 0)
  const malos: string[] = []
  const debe = (que: QueSeCuenta, n: number) => {
    if (cuenta(que) !== n) malos.push(`cuenta ${cuenta(que)} «${que}», y son ${n}`)
  }

  const contado = [...informe.contado, ...(informe.reabiertos ? [informe.reabiertos] : [])]
  for (const { frase } of contado) if (/undefined|null|NaN|«»|\s\s/.test(frase) || !/^[A-Z«\d].*\.$/.test(frase)) malos.push(`frase a medias: ${frase}`)

  // Las fichas nuevas, las que solo tienen más datos, y las de la copia que no han entrado.
  for (const tabla of TABLAS) debe(tabla, [...ahora.calculo.visto[tabla].keys()].filter((id) => seVe(d, `${tabla}:${id}`) && !seConocia(tabla, id)).length)
  const dice = (crudo: Crudo, tabla: Tabla, id: Id): string => {
    const f = crudo[tabla].get(id) as unknown as Record<string, unknown> | undefined
    return f ? JSON.stringify(CAMPOS[tabla].map((k) => f[k])) : ''
  }
  const deLaCopia = TABLAS.flatMap((tabla) => [...copia[tabla].keys()].map((id) => ({ tabla, id })))
  debe('no-han-entrado', deLaCopia.filter(({ tabla, id }) => ahora.calculo.visto[tabla].has(id) && dice(copia, tabla, id) !== dice(ahora.crudo, tabla, id)).length)

  // Los apuntes: cada cosa que se veía y ya no, si su término se sigue viendo, se nombra; y cada una que se ve y antes no, se cuenta.
  /** Los términos que se han unido a ese, o que lo estaban: lo que era de uno se ve en el otro. */
  const elMismo = (crudo: Crudo, x: Id, y: Id): boolean => dondeAcaba(crudo, x) === dondeAcaba(crudo, y)
  const sonElMismo = (x: Id, y: Id): boolean => elMismo(antes.crudo, x, y) || elMismo(ahora.crudo, x, y)
  const llegaCon = (t: Id): boolean => !seVe(a, `terminos:${t}`) && seConocia('terminos', t)
  const seguian = (t: Id): boolean => seVe(a, `terminos:${t}`) && seVe(d, `terminos:${t}`)
  const lineasDe = (clase: ClaseDeLinea, t: Id): Linea[] => informe.lineas.filter((l) => l.clase === clase && l.id === t)

  const versiculos = (r: Retrato) => clavesDe(r, 'versiculo').map((k) => k.split('~') as [Id, string])
  const enElOtro = (r: Retrato, t: Id, v: string): boolean => versiculos(r).some(([x, w]) => w === v && sonElMismo(x, t))
  const seFueron = versiculos(a).filter(([t, v]) => !d.has(`versiculo:${t}~${v}`) && seguian(t) && !enElOtro(d, t, v))
  for (const t of new Set([...seFueron.map(([t]) => t), ...informe.lineas.filter((l) => l.clase === 'versiculos').map((l) => l.id)])) {
    const suyos = seFueron.filter(([x]) => x === t).map(([, v]) => comoRef(v))
    const dichos = lineasDe('versiculos', t).flatMap((l) => (l.lista.length > 0 ? l.lista : (l.frase.replace(`«${l.nombre}»`, '').match(/Lucas \d+,\w+/g) ?? [])))
    if (!mismos(suyos, dichos)) malos.push(`de ${t} ya no están ${suyos.join(' ')}, y dice que ${dichos.join(' ')}`)
  }
  // Los de un término que ya no se ve se han ido con él: los dice su línea.
  const loDice = (t: Id, que: string): boolean => informe.lineas.some((l) => [l, ...l.con].some((f) => f.id === t) && [l.frase, ...l.lista].some((x) => x.includes(que)))
  const yaNoEsta = (t: Id): boolean => seVe(a, `terminos:${t}`) && !seVe(d, `terminos:${t}`)
  for (const [t, v] of versiculos(a)) if (yaNoEsta(t) && !enElOtro(d, t, v) && !loDice(t, comoRef(v))) malos.push(`${t} ya no se ve, y no dice que tenía ${v}`)

  const nuevos = versiculos(d).filter(([t, v]) => !a.has(`versiculo:${t}~${v}`) && !llegaCon(t) && !enElOtro(a, t, v))
  const conOtraForma = versiculos(a).filter(([t, v]) => d.has(`versiculo:${t}~${v}`) && d.get(`versiculo:${t}~${v}`) !== a.get(`versiculo:${t}~${v}`))
  debe('versiculos', nuevos.length + conOtraForma.length)

  // Las parejas de una familia, y las de una expresión con cada una de sus palabras.
  const parejas = {
    familias: (r: Retrato): Pareja[] => clavesDe(r, 'familia').flatMap((x) => (r.get(`familia:${x}`) ?? '').split(' ').flatMap((y): Pareja[] => (x < y ? [[x, y]] : []))),
    expresiones: (r: Retrato): Pareja[] => clavesDe(r, 'expresion').map((k) => k.split('~') as Pareja),
  }
  for (const clase of ['familias', 'expresiones'] as const) {
    const sonLaMisma = ([x, y]: Pareja, [v, w]: Pareja): boolean =>
      (sonElMismo(x, v) && sonElMismo(y, w)) || (clase === 'familias' && sonElMismo(x, w) && sonElMismo(y, v))
    const soloEnUna = (esta: Retrato, otra: Retrato) => parejas[clase](esta).filter((p) => !parejas[clase](otra).some((q) => sonLaMisma(p, q)))
    const dichas = informe.lineas.filter((l) => l.clase === clase).map((l) => [l.id, ...l.con.map((f) => f.id)])
    const seHanIdo = soloEnUna(a, d).filter((p) => p.every(seguian))
    for (const p of seHanIdo) if (!dichas.some((ids) => p.every((id) => ids.includes(id)))) malos.push(`no dice que ${p.join(' y ')} ya no van juntos (${clase})`)
    for (const ids of dichas) for (const id of ids) if (!seHanIdo.some((p) => p.includes(id) && p.every((x) => ids.includes(x)))) malos.push(`dice de más en ${clase}: ${id}`)
    for (const p of soloEnUna(a, d)) {
      for (const [t, otro] of [p, [p[1], p[0]] as Pareja]) {
        if (yaNoEsta(t) && !loDice(t, `«${nombreEn(antes, ahora, otro)}»`)) malos.push(`${t} ya no se ve, y no dice que iba con ${otro} (${clase})`)
      }
    }
    const conMas = soloEnUna(d, a).filter((p) => !p.some(llegaCon))
    const deCual = ([x]: Pareja): string => (clase === 'familias' ? [x, d.get(`familia:${x}`)].join(' ').split(' ').sort().join(' ') : x)
    debe(clase, new Set(conMas.map(deCual)).size)
  }

  const soloEn = (este: Retrato, otro: Retrato, de: string): string[] => clavesDe(este, de).filter((k) => !otro.has(`${de}:${k}`))
  debe('capitulos', soloEn(d, a, 'capitulo').length)
  const reabiertos = informe.reabiertos?.capitulos.map((x) => `${x.libro}.${x.capitulo}`) ?? []
  if (!mismos(soloEn(a, d, 'capitulo'), reabiertos)) malos.push(`dice que ya no están terminados ${reabiertos.join(' ')}, y son ${soloEn(a, d, 'capitulo').join(' ')}`)

  // Si ha cambiado algo de lo que se ve, algo dice; y «se ve igual» es que se ve igual.
  const iguales = JSON.stringify(loQueSeVe(a)) === JSON.stringify(loQueSeVe(d))
  if (informe.seVeIgual && !iguales) malos.push('dice que se ve igual, y no')
  if (!informe.seVeIgual && iguales && !informe.lineas.some((l) => l.donde === 'viva' || l.donde === 'en uso')) malos.push('se ve igual, y no lo dice')
  const diceAlgo = informe.lineas.length > 0 || informe.reabiertos !== null || informe.contado.some((x) => x.que !== 'no-han-entrado')
  if (!iguales && !diceAlgo) malos.push(`ha cambiado algo, y no dice nada: ${queHaCambiado(a, d)}`)
  return malos
}

/** Lo que se dice antes de dejarlo todo como en `trae`: cuánto se dejaría de ver, y por qué. */
export function loQueDiceMalQueSeQuitaria(quita: LoQueSeQuita | null, hoy: Foto, trae: Foto): string[] {
  const [a, d] = [retrato(hoy.calculo), retrato(trae.calculo)]
  const todos = [...new Set([hoy, trae].flatMap(({ crudo }) => [...crudo.terminos.keys(), ...crudo.marcas.keys()]))]
  const parejas = new Set(todos.map((t) => `${dondeAcaba(hoy.crudo, t)} ${dondeAcaba(trae.crudo, t)}`))
  /** Hay algo que hoy se ve en uno, y allí en el otro. */
  const seVeEn = (deHoy: Id, deAlli: Id): boolean => deHoy === deAlli || parejas.has(`${deHoy} ${deAlli}`)
  const sonElMismo = (x: Id, y: Id): boolean => dondeAcaba(trae.crudo, x) === dondeAcaba(trae.crudo, y)
  const seVeAlli = (t: Id): boolean => seVe(d, `terminos:${t}`)
  const faltan = (clase: 'familia' | 'expresion' | 'versiculo'): string[][] => {
    const alli = clavesDe(d, clase).flatMap((k) => sueltas(d, clase, k))
    const iguales = (y: string, w: string): boolean => (clase === 'versiculo' ? y === w : seVeEn(y, w))
    // De dos palabras que ahora son la misma no se puede perder que vayan juntas.
    const deHoy = clavesDe(a, clase).flatMap((k) => sueltas(a, clase, k)).filter(([x = '', y = '']) => clase === 'versiculo' || !sonElMismo(x, y))
    return deHoy.filter(([x = '', y = '']) => !alli.some(([v = '', w = '']) => seVeEn(x, v) && iguales(y, w)))
  }
  const fichas = TABLAS.flatMap((tabla) => clavesDe(a, tabla).filter((id) => seVe(a, `${tabla}:${id}`) && !seVe(d, `${tabla}:${id}`)).map((id) => ({ tabla, id })))
  const grupos = [...new Set(clavesDe(a, 'familia').map((x) => [x, ...(a.get(`familia:${x}`) ?? '').split(' ')].sort().join(' ')))].map((g) => g.split(' '))
  const sinPareja = faltan('familia')
  const familias = grupos.filter((g) => {
    const suyas = sinPareja.filter(([x = '']) => g.includes(x))
    const todas = g.flatMap((x) => g.filter((y) => !sonElMismo(x, y)))
    return suyas.length > 0 && (suyas.length === todas.length || suyas.some((p) => p.every(seVeAlli)))
  })
  const son = {
    ...Object.fromEntries(TABLAS.map((tabla) => [tabla, fichas.filter((f) => f.tabla === tabla).length])),
    versiculos: faltan('versiculo').length,
    familias: familias.length,
    expresiones: new Set(faltan('expresion').map(([e]) => e)).size,
    capitulos: clavesDe(a, 'capitulo').filter((k) => !d.has(`capitulo:${k}`)).length,
  }
  const queHay = Object.entries(son).filter(([, n]) => n > 0)
  const malos = Object.entries(son).flatMap(([que, n]) => ((quita?.cuantas[que as Tabla] ?? 0) === n ? [] : [`dice que se quitarían ${quita?.cuantas[que as Tabla] ?? 0} de «${que}», y son ${n}`]))
  if ((quita === null) !== (queHay.length === 0)) malos.push(`dice «${quita?.frase}», y son ${JSON.stringify(queHay)}`)
  if (!quita) return malos

  if (!/^Se quitar(á|án) de este aparato .* que esa copia (no )?tiene.*\.$/.test(quita.frase) || /undefined|null|NaN/.test(quita.frase)) malos.push(`frase a medias: ${quita.frase}`)
  const unido = (f: { tabla: Tabla; id: Id }): boolean => f.tabla === 'terminos' && dondeAcaba(trae.crudo, f.id) !== f.id
  const enLaPapelera = fichas.some((f) => !unido(f) && situacion(d, `${f.tabla}:${f.id}`) === 'papelera')
  if (quita.frase.includes('en la papelera') !== enLaPapelera) malos.push(`no acierta con la papelera: ${quita.frase}`)
  if (/ tiene unidos? a otros?/.test(quita.frase) !== fichas.some(unido)) malos.push(`no acierta con los unidos: ${quita.frase}`)
  return malos
}

/** Como se llama ahora o, si ya no se ve, como se llamaba. */
const nombreEn = (antes: Foto, ahora: Foto, t: Id): string => (ahora.calculo.visto.terminos.get(t) ?? antes.calculo.visto.terminos.get(t))?.nombre ?? ''

/** De una familia, sus parejas; lo demás ya va de uno en uno. */
const sueltas = (r: Retrato, clase: string, k: string): string[][] =>
  clase === 'familia' ? (r.get(`familia:${k}`) ?? '').split(' ').map((otra) => [k, otra]) : [k.split('~')]

const mismos = (a: readonly string[], b: readonly string[]): boolean => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
const clavesDe = (r: Retrato, de: string): string[] => [...r.keys()].filter((k) => k.startsWith(`${de}:`)).map((k) => k.slice(de.length + 1))
const loQueSeVe = (r: Retrato): string[] => [...r].filter(([, v]) => !v.startsWith('papelera')).map(([k, v]) => `${k} ${v}`).sort()
/** «lucas.1.2» → «Lucas 1,2» */
const comoRef = (v: string): string => v.replace(/^(.)(.*)\.(\w+)\.(\w+)$/, (_, inicial: string, resto: string, capitulo: string, n: string) => `${inicial.toUpperCase()}${resto} ${capitulo},${n}`)

function queHaCambiado(a: Retrato, d: Retrato): string {
  const [era, es] = [loQueSeVe(a), loQueSeVe(d)]
  return [...era.filter((x) => !es.includes(x)).map((x) => `− ${x}`), ...es.filter((x) => !era.includes(x)).map((x) => `+ ${x}`)].join('; ').slice(0, 400)
}
