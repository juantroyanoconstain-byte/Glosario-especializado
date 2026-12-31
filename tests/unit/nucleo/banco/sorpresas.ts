/**
 * P15: el efecto que se anuncia es exactamente lo que cambia a la vista, ni más ni menos, y cada cosa con su nombre.
 * P12: lo que cambia sin que nadie lo haya escrito tiene una explicación de las que da el diseño.
 */
import type { Id, Tabla } from '../../../../src/dominio/tipos'
import type { Efecto } from '../../../../src/datos/nucleo/efecto'
import type { Calculo, ClaveDeFicha, Crudo } from '../../../../src/datos/nucleo/tipos'
import { distintas, retrato, situacion, type Retrato } from './retrato'

/** Dos momentos de un aparato: antes y después de un gesto o de juntar una copia. */
export interface Momento {
  crudo: Crudo
  calculo: Calculo
}

const contenidoDe = (r: Retrato, clave: string): string | undefined => r.get(clave)?.replace(/^(viva|en uso|papelera) /, '')

/** Lo que cambia y no se anuncia, lo que se anuncia y no cambia, y lo que se anuncia mal. */
export function loQueElEfectoDiceMal(antes: Momento, despues: Momento, efecto: Efecto): string[] {
  const [a, d] = [retrato(antes.calculo), retrato(despues.calculo)]
  const malos: string[] = []
  const anunciadas = new Set<string>()
  for (const f of efecto.fichas) {
    const k = `${f.tabla}:${f.id}`
    anunciadas.add(k)
    if (f.antes !== situacion(a, k) || f.despues !== situacion(d, k)) malos.push(`de ${k} dice ${f.antes} → ${f.despues}, y es ${situacion(a, k)} → ${situacion(d, k)}`)
    if (!f.nombre) malos.push(`${k} no tiene nombre`)
    const cambiaPorDentro = a.has(k) && d.has(k) && contenidoDe(a, k) !== contenidoDe(d, k)
    if (cambiaPorDentro !== f.campos.length > 0) malos.push(`de ${k} dice que cambia ${f.campos.join(', ') || 'nada por dentro'}`)
    const conocida = antes.crudo[f.tabla].has(f.id) || antes.crudo.marcas.get(f.id)?.tabla === f.tabla || a.has(k)
    if (f.nueva === conocida) malos.push(`de ${k} dice que ${f.nueva ? '' : 'no '}es nueva`)
  }
  for (const x of efecto.enlaces) {
    const k = `en:${x.definicionId}~${x.terminoId}`
    anunciadas.add(k)
    if (a.has(k) === x.aparece || d.has(k) !== x.aparece) malos.push(`de ${k} dice que ${x.aparece ? 'aparece' : 'desaparece'}`)
  }
  for (const { terminoId, antes: era, despues: es } of efecto.preferidas) {
    for (const [r, x, otro] of [[a, era, d], [d, es, a]] as const) {
      if (x === null) continue
      const k = `en:${x}~${terminoId}`
      anunciadas.add(k)
      if (r.get(k) !== 'preferida') malos.push(`dice que ${x} es la preferida de ${terminoId}, y no lo es`)
      // Si la marca sigue ahí, es que ha cambiado de acepción.
      if (otro.get(k) === 'preferida' && contenidoDe(a, `definiciones:${x}`) === contenidoDe(d, `definiciones:${x}`)) malos.push(`${x} sigue siendo la preferida de ${terminoId}`)
    }
  }
  for (const v of efecto.versiculos) {
    const k = `versiculo:${v.terminoId}~${v.libro}.${v.capitulo}.${v.versiculo}`
    anunciadas.add(k)
    if ((a.get(k) ?? null) !== v.antes || (d.get(k) ?? null) !== v.despues) malos.push(`de ${k} dice ${v.antes} → ${v.despues}`)
  }
  for (const f of efecto.familias) {
    const k = `familia:${f.terminoId}`
    anunciadas.add(k)
    if ((a.get(k) ?? '') !== f.antes.join(' ') || (d.get(k) ?? '') !== f.despues.join(' ')) malos.push(`de ${k} dice ${f.antes.join(' ')} → ${f.despues.join(' ')}`)
  }
  for (const x of efecto.expresiones) {
    const k = `expresion:${x.expresionId}~${x.palabraId}`
    anunciadas.add(k)
    if (d.has(k) !== x.aparece) malos.push(`de ${k} dice que ${x.aparece ? 'aparece' : 'desaparece'}`)
  }
  for (const x of efecto.capitulos) {
    const k = `capitulo:${x.libro}.${x.capitulo}`
    anunciadas.add(k)
    if (d.has(k) !== x.terminado) malos.push(`de ${k} dice que ${x.terminado ? 'se termina' : 'se reabre'}`)
  }
  const cambian = new Set(distintas(a, d))
  for (const k of cambian) if (!anunciadas.has(k)) malos.push(`no anuncia que cambia ${k}: ${a.get(k) ?? '(nada)'} → ${d.get(k) ?? '(nada)'}`)
  const conOtraAcepcion = (k: string): boolean => k.startsWith('en:') && cambian.has(`definiciones:${k.slice(3, k.lastIndexOf('~'))}`)
  for (const k of anunciadas) if (!cambian.has(k) && !conOtraAcepcion(k)) malos.push(`anuncia que cambia ${k}, y no cambia`)
  return malos
}

/** Los de su familia, también los que no se ven y hacen de puente entre otros dos. */
function suFamilia({ visto }: Calculo, id: Id): Set<Id> {
  const suyos = new Set([id])
  const lazos = [...visto.familias.values()].filter((x) => x.borradoEn === null)
  for (const t of suyos) for (const { a, b } of lazos) if (a === t || b === t) suyos.add(a).add(b)
  return suyos
}

/**
 * Por qué cambia lo que cambia: porque se ha escrito, o por una de las reglas de la vista. `escritos`: los registros que han cambiado en
 * lo guardado. Null, si no hay ninguna que lo explique.
 */
export function porQueCambia(k: string, antes: Momento, despues: Momento, escritos: ReadonlySet<string>): string | null {
  const momentos = [antes, despues]
  const [a, d] = momentos.map((m) => retrato(m.calculo)) as [Retrato, Retrato]
  const enAlguno = (mirar: (c: Calculo) => boolean): boolean => momentos.some((m) => mirar(m.calculo))
  const [clase, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]
  const seMueve = (ficha: string): boolean => situacion(a, ficha) !== situacion(d, ficha)
  /** Lo suyo se ve, o se veía, en ese término porque el suyo se unió a él. */
  const vieneDeUnido = (t: Id, de: (unido: Id) => boolean): boolean => enAlguno((c) => [...c.derivado.destino].some(([unido, destino]) => destino === t && de(unido)))
  const tocado = (t: Id): boolean => escritos.has(`terminos:${t}`) || escritos.has(`marcas:${t}`)
  /** De un término «en uso» se ve solo lo de después de borrarlo; y se puede borrar otra vez, más tarde, en otro aparato. */
  const seBorroOtraVez = (t: Id): boolean => tocado(t) && enAlguno((c) => c.derivado.porNecesidad.has(`terminos:${t}`))

  if (['terminos', 'autores', 'obras', 'ediciones', 'definiciones'].includes(clase)) {
    if (escritos.has(k) || escritos.has(`marcas:${id}`)) return 'se ha escrito'
    const tabla = clase as Tabla
    const enUso = enAlguno((c) => c.derivado.porNecesidad.has(`${tabla}:${id}` as ClaveDeFicha))
    if (enUso) return 'algo a la vista lo usa, o ha dejado de usarlo'
    if (tabla === 'definiciones' && enAlguno(({ derivado: x }) => x.conSuTermino.has(id) || x.conTerminoVaciado.has(id) || x.vaciadasConSuTermino.has(id))) return 'se va o vuelve con su término'
    if (tabla === 'ediciones' && enAlguno(({ derivado: x }) => x.conSuDocumento.has(id) || x.conDocumentoVaciado.has(id) || x.vaciadasConSuDocumento.has(id))) return 'se va o vuelve con su documento'
    return enAlguno((c) => c.derivado.referenciasVacias.has(`${tabla}:${id}` as ClaveDeFicha)) ? 'lo que usa se ve, o ha dejado de verse' : null
  }
  if (clase === 'capitulo') return escritos.has(`capitulos:${id}`) ? 'se ha escrito' : null
  if (clase === 'familia') {
    if ([...escritos].some((x) => x.startsWith('familias:'))) return 'se ha escrito'
    return [...suFamilia(antes.calculo, id), ...suFamilia(despues.calculo, id)].some((t) => seMueve(`terminos:${t}`) || tocado(t) || vieneDeUnido(t, tocado)) ? 'uno de su familia se ve, se une o deja de verse' : null
  }
  const corte = id.lastIndexOf('~')
  const [uno, otro] = [id.slice(0, corte), id.slice(corte + 1)]
  if (clase === 'versiculo') {
    if (escritos.has(`versiculos:${id}`) || escritos.has(`versiculos:${id}~otra`)) return 'se ha escrito'
    if (seMueve(`terminos:${uno}`)) return 'su término se ve o deja de verse'
    if (seBorroOtraVez(uno)) return 'su término está en uso'
    return vieneDeUnido(uno, (unido) => tocado(unido) || escritos.has(`versiculos:${unido}~${otro}`) || escritos.has(`versiculos:${unido}~${otro}~otra`)) ? 'viene de un término unido' : null
  }
  if (clase === 'expresion') {
    if (escritos.has(`expresiones:${id}`)) return 'se ha escrito'
    if (seMueve(`terminos:${uno}`) || seMueve(`terminos:${otro}`)) return 'uno de los dos se ve o deja de verse'
    if (seBorroOtraVez(uno) || seBorroOtraVez(otro)) return 'uno de los dos está en uso'
    return [uno, otro].some((t) => vieneDeUnido(t, (unido) => tocado(unido) || [...escritos].some((x) => x.startsWith('expresiones:') && x.includes(unido)))) ? 'viene de un término unido' : null
  }
  // «en:d~t»: la definición `uno` en el término `otro`
  if (escritos.has(`enlaces:${id}`)) return 'se ha escrito'
  if (seMueve(`definiciones:${uno}`) || seMueve(`terminos:${otro}`)) return 'uno de los dos se ve o deja de verse'
  if (enAlguno((c) => c.derivado.devueltos.has(id))) return 'se quedaba sin ningún término'
  if (otro === `p-${uno}` && [...escritos].some((x) => x.startsWith(`enlaces:${uno}~`))) return 'no constaba su término, y ya consta'
  if (enAlguno((c) => c.derivado.apagadas.has(id))) return 'hay dos preferidas'
  if (vieneDeUnido(otro, (unido) => tocado(unido) || escritos.has(`enlaces:${uno}~${unido}`))) return 'viene de un término unido'
  // En un término «en uso» se ve o no según tenga prueba: cuándo se tocó la definición y cuándo se borró el último de sus términos.
  const susTerminos = momentos.flatMap((m) => [...m.crudo.enlaces.values()].filter((l) => l.definicionId === uno).flatMap((l) => [l.terminoId, m.calculo.derivado.destino.get(l.terminoId) ?? l.terminoId]))
  const cambiaSuPrueba = escritos.has(`definiciones:${uno}`) || susTerminos.some((t) => tocado(t) || escritos.has(`enlaces:${uno}~${t}`))
  if (cambiaSuPrueba && enAlguno((c) => c.derivado.porNecesidad.has(`terminos:${otro}`))) return 'su término está en uso'
  // Dos copias de la versión 1 la ponen en términos distintos: vale lo último que dijo, también si el de antes se unió a este.
  const lleva = (m: Momento, t: Id): boolean => t === otro || m.calculo.derivado.destino.get(t) === otro
  const loDijoLaV1 = momentos.some((m) => [...m.crudo.enlaces.values()].some((l) => l.definicionId === uno && l.segunV1 !== undefined && lleva(m, l.terminoId)))
  return loDijoLaV1 && [...escritos].some((x) => x.startsWith(`enlaces:${uno}~`)) ? 'vale lo último de la versión 1' : null
}
