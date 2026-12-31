/**
 * Lo que tiene que cumplir SIEMPRE lo que el informe de una importación no nombra, sino que cuenta; y los apuntes (versículos, familias,
 * expresiones y capítulos). Mirado desde fuera, como en informe-comprobado.ts: con el retrato de lo que se veía y de lo que se ve.
 */
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import type { Informe, QueSeCuenta } from '../../src/datos/informe'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { CAMPOS, retrato, situacion, type Retrato } from './nucleo/banco/retrato'
import { dondeAcaba } from './nucleo/banco/uniones-segun-las-reglas'

export function loQueElInformeCuentaMal(informe: Informe, antes: Foto, ahora: Foto, copia: Crudo): string[] {
  const [a, d] = [retrato(antes.calculo), retrato(ahora.calculo)]
  const seVe = (r: Retrato, tabla: Tabla, id: Id): boolean => ['viva', 'en uso'].includes(situacion(r, `${tabla}:${id}`))
  const seConocia = (tabla: Tabla, id: Id): boolean => a.has(`${tabla}:${id}`) || antes.crudo[tabla].has(id) || antes.crudo.marcas.get(id)?.tabla === tabla
  const cuenta = (que: QueSeCuenta): number => informe.contado.filter((x) => x.que === que).reduce((n, x) => n + x.cuantas, 0)
  const malos: string[] = []
  const debe = (que: QueSeCuenta, n: number) => {
    if (cuenta(que) !== n) malos.push(`cuenta ${cuenta(que)} «${que}», y son ${n}`)
  }

  for (const { frase } of informe.contado) if (/undefined|null|NaN|«»|\s\s/.test(frase) || !/^[A-Z«\d].*\.$/.test(frase)) malos.push(`frase a medias: ${frase}`)

  // Las fichas nuevas, las que solo tienen más datos, y las de la copia que no han entrado.
  for (const tabla of TABLAS) debe(tabla, [...ahora.calculo.visto[tabla].keys()].filter((id) => seVe(d, tabla, id) && !seConocia(tabla, id)).length)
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
  const llegaCon = (t: Id): boolean => !seVe(a, 'terminos', t) && seConocia('terminos', t)
  const seguian = (t: Id): boolean => seVe(a, 'terminos', t) && seVe(d, 'terminos', t)

  const versiculos = (r: Retrato) => clavesDe(r, 'versiculo').map((k) => k.split('~') as [Id, string])
  const lineasDe = (t: Id): string[] => informe.lineas.filter((l) => l.clase === 'apuntes' && l.id === t).map((l) => l.frase)
  const enElOtro = (r: Retrato, t: Id, v: string): boolean => versiculos(r).some(([x, w]) => w === v && sonElMismo(x, t))
  for (const [t, v] of versiculos(a)) {
    if (d.has(`versiculo:${t}~${v}`) || !seguian(t) || enElOtro(d, t, v)) continue
    if (!lineasDe(t).some((f) => f.includes(comoRef(v)))) malos.push(`no dice que ${t} ya no está en ${v}`)
  }
  const nuevos = versiculos(d).filter(([t, v]) => !a.has(`versiculo:${t}~${v}`) && !llegaCon(t) && !enElOtro(a, t, v))
  const conOtraForma = versiculos(a).filter(([t, v]) => d.has(`versiculo:${t}~${v}`) && d.get(`versiculo:${t}~${v}`) !== a.get(`versiculo:${t}~${v}`))
  debe('versiculos', nuevos.length + conOtraForma.length)

  const soloEn = (este: Retrato, otro: Retrato, de: string): string[] => clavesDe(este, de).filter((k) => !otro.has(`${de}:${k}`))
  debe('capitulos', soloEn(a, d, 'capitulo').length + soloEn(d, a, 'capitulo').length)

  // Si ha cambiado algo de lo que se ve, algo dice; y «se ve igual» es que se ve igual.
  const iguales = JSON.stringify(loQueSeVe(a)) === JSON.stringify(loQueSeVe(d))
  if (informe.seVeIgual && !iguales) malos.push('dice que se ve igual, y no')
  if (!informe.seVeIgual && iguales && !informe.lineas.some((l) => l.donde === 'viva' || l.donde === 'en uso')) malos.push('se ve igual, y no lo dice')
  if (!iguales && informe.lineas.length + informe.contado.filter((x) => x.que !== 'no-han-entrado').length === 0) malos.push(`ha cambiado algo, y no dice nada: ${queHaCambiado(a, d)}`)
  return malos
}

const clavesDe = (r: Retrato, de: string): string[] => [...r.keys()].filter((k) => k.startsWith(`${de}:`)).map((k) => k.slice(de.length + 1))
const loQueSeVe = (r: Retrato): string[] => [...r].filter(([, v]) => !v.startsWith('papelera')).map(([k, v]) => `${k} ${v}`).sort()
/** «lucas.1.2» → «Lucas 1,2» */
const comoRef = (v: string): string => v.replace(/^(.)(.*)\.(\w+)\.(\w+)$/, (_, inicial: string, resto: string, capitulo: string, n: string) => `${inicial.toUpperCase()}${resto} ${capitulo},${n}`)

function queHaCambiado(a: Retrato, d: Retrato): string {
  const [era, es] = [loQueSeVe(a), loQueSeVe(d)]
  return [...era.filter((x) => !es.includes(x)).map((x) => `− ${x}`), ...es.filter((x) => !era.includes(x)).map((x) => `+ ${x}`)].join('; ').slice(0, 400)
}
