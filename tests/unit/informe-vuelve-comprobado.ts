/**
 * Lo que tiene que cumplir SIEMPRE lo que se le dice al dueño antes de «Recuperar» una línea del informe, mirado desde fuera: con el retrato de lo
 * que se ve ahora y de lo que se vería (nucleo/banco/retrato.ts), sin usar nada de lo que usa `loQueVolveria`. Devuelve lo que no se cumple.
 */
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import { faltantes, urlEfectiva } from '../../src/dominio/validacion'
import { fuentesDe } from '../../src/datos/estado'
import type { Linea } from '../../src/datos/informe'
import type { LoQueVuelve } from '../../src/datos/informe-recuperar'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import { retrato, seVe, situacion } from './nucleo/banco/retrato'

const LLEVA: Partial<Record<Tabla, Tabla>> = { terminos: 'definiciones', obras: 'ediciones' }
const UNA: Record<Tabla, string> = { terminos: 'un término', autores: 'un autor', obras: 'un documento', ediciones: 'una edición', definiciones: 'una definición' }
const VARIAS: Record<Tabla, string> = { terminos: 'términos', autores: 'autores', obras: 'documentos', ediciones: 'ediciones', definiciones: 'definiciones' }
const cuantas = (n: number, tabla: Tabla): string => (n === 1 ? UNA[tabla] : `${n} ${VARIAS[tabla]}`)

export function loQueVolveriaDiceMal(vuelve: LoQueVuelve, linea: Linea, { ahora, despues, deAntes }: { ahora: Foto; despues: Foto; deAntes: Foto }): string[] {
  const [a, d] = [retrato(ahora.calculo), retrato(despues.calculo)]
  const malos: string[] = []
  const texto = vuelve.frases.join(' ')
  const debe = (se: boolean, frase: string, que: string) => {
    if (texto.includes(frase) !== se) malos.push(`${se ? 'calla' : 'dice, y no pasa'}: ${que}`)
  }

  // Lo que vuelve a verse, y nada más.
  const vuelven = [...d.keys()].filter((k) => TABLAS.some((t) => k.startsWith(`${t}:`)) && seVe(d, k) && !seVe(a, k)).sort()
  const dichas = vuelve.fichas.map((f) => `${f.tabla}:${f.id}`).sort()
  if (vuelven.join() !== dichas.join()) malos.push(`dice que vuelven ${dichas.join(' ')}, y vuelven ${vuelven.join(' ')}`)
  for (const f of vuelve.fichas) if (f.donde !== situacion(d, `${f.tabla}:${f.id}`)) malos.push(`dice que ${f.id} estará «${f.donde}»`)

  // Las frases: enteras, sin repetirse, y con las cuentas bien.
  if (vuelve.frases.length === 0 || !vuelve.frases[0]?.includes(linea.nombre)) malos.push(`no dice de quién habla, «${linea.nombre}»: ${texto}`)
  if (/undefined|null|NaN|«»|\s\s|\.\./.test(texto)) malos.push(`una frase está a medias: ${texto}`)
  const seLlamara = vuelve.fichas.find((f) => f.id === linea.id)?.nombre ?? linea.nombre
  debe(seLlamara !== linea.nombre, 'que tiene ahora.', `volverá como «${seLlamara}»`)
  if (new Set(vuelve.frases).size !== vuelve.frases.length) malos.push(`dice algo dos veces: ${texto}`)
  const lleva = LLEVA[linea.tabla]
  const suyas = vuelven.filter((k) => lleva !== undefined && k.startsWith(`${lleva}:`)).length
  if (lleva && suyas > 0 && !vuelve.frases[0]?.includes(`${cuantas(suyas, lleva)} suya`)) malos.push(`no dice que vuelven ${suyas}: ${vuelve.frases[0]}`)
  if (suyas === 0 && / suyas? (y |volver)| volver\S* a verse (una|\d+) /.test(vuelve.frases[0] ?? '')) malos.push(`dice que vuelve algo suyo: ${vuelve.frases[0]}`)
  const demas = vuelven.filter((k) => k !== `${linea.tabla}:${linea.id}` && !(lleva && k.startsWith(`${lleva}:`))).length
  debe(demas > 0, 'También volver', `vuelven ${demas} cosas más`)

  // Las definiciones que vuelven distintas de como se veían antes de importar.
  const definiciones = vuelven.filter((k) => k.startsWith('definiciones:')).map((k) => k.slice('definiciones:'.length))
  const enlaceDe = ({ calculo: { visto } }: Foto, id: Id): string | null => {
    const x = visto.definiciones.get(id)
    return x ? urlEfectiva(x, fuentesDe(visto)) : null
  }
  const conOtroEnlace = definiciones.filter((id) => enlaceDe(deAntes, id) !== null && enlaceDe(despues, id) !== '' && enlaceDe(despues, id) !== enlaceDe(deAntes, id))
  debe(conOtroEnlace.length > 0, ', que antes no enseñaba', `se verían con otro enlace ${conOtroEnlace.join(' ')}`)
  const documentada = ({ calculo: { visto } }: Foto, id: Id): boolean => {
    const x = visto.definiciones.get(id)
    return x?.borradoEn === null && faltantes(x, fuentesDe(visto)).length === 0
  }
  const aBorradores = definiciones.filter((id) => documentada(deAntes, id) && !documentada(despues, id))
  debe(aBorradores.length > 0, 'a Borradores.', `volverían a Borradores ${aBorradores.join(' ')}`)

  // Las que se ven, y se verán otra vez en el término.
  const enlaces = (r: typeof a) => [...r.keys()].filter((k) => k.startsWith('en:'))
  const seMudan = enlaces(d).filter((k) => !a.has(k) && k.endsWith(`~${linea.id}`) && linea.tabla === 'terminos' && seVe(a, `definiciones:${k.slice(3, k.indexOf('~'))}`))
  debe(seMudan.length > 0, 'otra vez en «', `se verían otra vez en él ${seMudan.join(' ')}`)
  if (seMudan.length > 0 && !texto.includes(`${cuantas(seMudan.length, 'definiciones').replace(/^u/, 'U')} suya`)) malos.push(`no dice que se verán en él ${seMudan.length}: ${texto}`)

  // Lo que era de un documento o de un autor, y se quedaría en otro.
  const deCadaUna = ({ calculo: { visto } }: Foto): Map<string, (Id | null)[]> =>
    new Map(
      (linea.tabla === 'obras' ? [...visto.definiciones.values(), ...visto.ediciones.values()] : linea.tabla === 'autores' ? [...visto.obras.values()] : [])
        .filter((x) => x.borradoEn === null)
        .map((x) => [x.id, 'autorId' in x ? [x.autorId, x.promulgadoPorId] : [x.obraId]]),
    )
  const seran = deCadaUna(despues)
  const seQuedan = [...deCadaUna(deAntes)].filter(([x, era]) => {
    const es = seran.get(x) ?? []
    return era.includes(linea.id) && es.length > 0 && !es.includes(linea.id) && es[era.indexOf(linea.id)] !== null
  })
  debe(seQuedan.length > 0, ' con él ', `no vuelven a ser suyas ${seQuedan.map(([x]) => x).join(' ')}`)

  // Los avisos que habría y ahora no hay.
  const habia = new Set(ahora.calculo.derivado.avisos.map((x) => `${x.id} ${x.frase}`))
  for (const x of despues.calculo.derivado.avisos) {
    const mismaClase = ahora.calculo.derivado.avisos.some((y) => y.clase === x.clase && y.id === x.id && y.con.join() === x.con.join())
    if (!habia.has(`${x.id} ${x.frase}`) && !mismaClase && !texto.includes(x.frase)) malos.push(`calla el aviso: ${x.frase}`)
  }
  return malos
}
