/**
 * La misma historia, hecha dos veces.
 *
 * P13. Nunca peor que la 1.0.0: hecha entera con el código de la versión 1 y hecha con aparatos que tienen la 2 desde el principio o se
 * actualizan a medias. Lo que la 1 deja a la vista, la 2 lo deja a la vista; lo que deja en la papelera, también, o vivo; y donde la 1 enseña
 * lo último que se escribió, la 2 también (lo-escrito.ts). En lo que se admite, y cuánto, manda admitidas.ts.
 *
 * P14. Vaciar la papelera, o no vaciarla nunca, da lo mismo en lo que se ve vivo.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { crudoVacio } from '../../../../src/datos/nucleo/crudo'
import { fusionarCrudo } from '../../../../src/datos/nucleo/fusion'
import { vista } from '../../../../src/datos/nucleo/vista'
import { crearAzar } from './azar'
import { apuntarPaso, crearLector, diarioVacio, seQuedoSola, type Diario } from './diario'
import { comoEsta } from './guardado'
import type { Fallo } from './inspector'
import { apuntarLoEscrito, loQueSeLeePeor, nadaEscrito, type Cuenta } from './lo-escrito'
import { crearMundo, deAntesDeActualizarse, LE_FALTAN_FILAS, suceder, type Aparato, type Historia, type Mundo, type Paso, type Suceso } from './mundo'
import { comparados, distintas, loVivo, retratoDe, seVe, situacion, terminosDe, type Retrato } from './retrato'
import { huellaDeLosQueNoVuelven, marcasPropias } from './vaciados'

/** Cuánto se ha comparado: una historia se deja a medias si una versión no deja hacer lo que la otra sí, porque ya no es la misma. */
export interface Comparado extends Cuenta {
  historias: number
  hastaElFinal: number
}
export const nadaComparado = (): Comparado => ({ historias: 0, hastaElFinal: 0, campos: 0, preferidas: 0 })

// ---------------------------------------------------------------------------
// P13
// ---------------------------------------------------------------------------

/** Una historia que la versión 1 sabe hacer entera, con cada aparato en la 2 desde el principio o desde que le toca. */
export function conActualizaciones(historia: Historia, semilla: number): Historia {
  const az = crearAzar(semilla)
  const sucesos: Suceso[] = [...historia.sucesos]
  const todosNuevos = az.prob(0.4)
  const aparatos = historia.aparatos.map((a, aparato) => {
    if (todosNuevos || az.prob(0.2)) return { ...a, version: 2 as const }
    const i = az.entero(sucesos.length)
    sucesos.splice(i, 0, { que: 'actualizar', aparato, hora: sucesos[i]!.hora })
    return a
  })
  return { titulo: `${historia.titulo}, en dos mundos`, aparatos, sucesos }
}

/**
 * Solo lo que sabe hacer la versión 1: sin crear dos veces lo mismo (salvo el mismo formulario guardado dos veces seguidas, que las dos
 * versiones guardan encima; más tarde, la 1 se niega si lo creado está en la papelera, y la 2 crea otra ficha), ni copias a las que les
 * falte algo que no tiene, ni definiciones de más de un término.
 */
export const laSabeHacerLaV1 = ({ sucesos }: Historia): boolean => {
  const pedidos = sucesos.flatMap((s) => (s.que === 'gesto' ? [s.pedido] : []))
  const creaLoMismo = (a: Suceso | undefined, b: Suceso): boolean =>
    a?.que === 'gesto' && b.que === 'gesto' && a.aparato === b.aparato && a.pedido.op === 'crear' && b.pedido.op === 'crear' && a.pedido.tabla === b.pedido.tabla && a.pedido.id === b.pedido.id
  const creadas = sucesos.flatMap((s, i) => (s.que === 'gesto' && s.pedido.op === 'crear' && !creaLoMismo(sucesos[i - 1], s) ? [s.pedido.id] : []))
  const leFalta = sucesos.flatMap((s) => (s.que === 'copiar' ? (s.sin ?? []) : []))
  if (leFalta.some(([tabla]) => tabla !== 'marcas' && !(TABLAS as readonly string[]).includes(tabla))) return false
  if (pedidos.some((p) => 'en' in p && p.en && Object.keys(p.en).length !== 1)) return false
  return new Set(creadas).size === creadas.length && pedidos.every((p) => ['crear', 'corregir', 'mandar', 'restaurar', 'vaciar', 'unir'].includes(p.op))
}

export function peorQueLaV1(historia: Historia, comparado = nadaComparado()): Fallo[] {
  comparado.historias++
  const enLa1 = crearMundo({ ...historia, aparatos: historia.aparatos.map((a) => ({ ...a, version: 1 })) })
  const enLa2 = crearMundo(historia)
  const diario = diarioVacio()
  const fallos: Fallo[] = []
  const vistas = new Set<string>()
  const escrito = nadaEscrito()
  for (const [n, suceso] of historia.sucesos.entries()) {
    const { aparato, hora } = suceso
    const [deAntes1, deAntes2] = [enLa1.aparatos[aparato]!, enLa2.aparatos[aparato]!]
    const seguiaEnLa1 = enLa2.aparatos[aparato]!.version === 1
    const conLa2 = hacerEnLa2(enLa2, suceso, n, diario)
    // Al actualizarse queda una copia de como estaba, que otro puede importar más tarde: aquí se hace a la vez, o ya no serían la misma historia.
    if (seguiaEnLa1 && enLa2.aparatos[aparato]!.version === 2) suceder(enLa1, { que: 'copiar', aparato, copia: deAntesDeActualizarse(aparato), hora }, n)
    const conLa1 = suceso.que === 'actualizar' ? null : suceder(enLa1, suceso, n)
    if ((conLa1?.que === 'negado') !== (conLa2?.que === 'negado')) {
      // Aquí se separan: ya no son la misma historia. Tiene que venir de algo que ya se viera distinto.
      if (distintas(retratoDe(deAntes1), retratoDe(deAntes2)).length > 0) return fallos
      const [cual, paso] = conLa1?.que === 'negado' ? ['la 1', conLa1] : ['la 2', conLa2]
      return [...fallos, { propiedad: 'P13', clase: `se veía lo mismo, y solo ${cual} no deja hacerlo`, detalle: paso?.que === 'negado' ? paso.motivo : '', n, admitida: false }]
    }
    if (conLa1 && conLa2) apuntarLoEscrito(escrito, conLa1, conLa2, enLa2.aparatos[aparato]!.sabe)
    const [a, b] = [enLa1.aparatos[aparato]!, enLa2.aparatos[aparato]!]
    if (b.version === 1) continue
    for (const { clase, detalle, admitida } of [...comparar(retratoDe(a), b, diario), ...loQueSeLeePeor(a, b, escrito, diario, comparado)]) {
      if (vistas.has(detalle)) continue
      vistas.add(detalle)
      fallos.push({ propiedad: 'P13', clase, detalle, n, admitida })
    }
  }
  comparado.hastaElFinal++
  return fallos
}

/**
 * Con lo que haría el dueño: si un aparato con la 1 recibe una copia de la 2, que no sabe leer, lo actualiza; y lo que se ve «en uso» lo
 * restaura antes de cambiarlo o unirlo, y antes de mandarlo a la papelera si no es un término (un término «en uso» se puede mandar otra vez).
 */
function hacerEnLa2(mundo: Mundo, suceso: Suceso, n: number, diario: Diario): Paso | null {
  const a = mundo.aparatos[suceso.aparato]!
  if (suceso.que === 'importar' && a.version === 1 && mundo.copias.get(suceso.copia)?.version === 2) suceder(mundo, { que: 'actualizar', aparato: suceso.aparato, hora: suceso.hora }, n)
  if (suceso.que === 'gesto' && a.version === 2) {
    const { pedido: p } = suceso
    const suyas = p.op === 'unir' ? [p.queda, ...p.otros] : p.op === 'corregir' || (p.op === 'mandar' && p.tabla !== 'terminos') ? [p.id] : []
    for (const id of suyas) {
      if (!('tabla' in p) || !a.calculo.derivado.porNecesidad.has(`${p.tabla}:${id}`)) continue
      const paso = suceder(mundo, { ...suceso, pedido: { op: 'restaurar', tabla: p.tabla, id } }, n)
      if (paso) apuntarPaso(diario, paso, mundo.aparatos[suceso.aparato]!.sabe)
    }
  }
  const paso = suceder(mundo, suceso, n)
  if (paso) apuntarPaso(diario, paso, mundo.aparatos[suceso.aparato]!.sabe)
  return paso
}

const NO_LLEGO = 'la copia dañada no traía ese término, y la definición ya se ve en otro'
type Diferencia = Pick<Fallo, 'clase' | 'detalle' | 'admitida'>

function comparar(conLa1: Retrato, b: Aparato, diario: Diario): Diferencia[] {
  if (b.version === 1) return []
  const conLa2 = retratoDe(b)
  const { conSuTermino, conTerminoVaciado, vaciadasConSuTermino, conSuDocumento, conDocumentoVaciado, vaciadasConSuDocumento } = b.calculo.derivado
  const lector = crearLector(diario, b.sabe, b.crudo)
  /** Lo último que hizo el dueño con ella, hasta donde sabe el aparato, fue quitarla. */
  const seQuito = (tabla: Tabla, id: Id): boolean => lector.ficha(tabla, id)?.vida === false
  /** Se puso en un término que se unió a este, él o el siguiente, y después se ha separado: en la 2 recupera lo suyo; en la 1 se quedaba aquí. */
  const vinoDe = (termino: Id, otro: Id, vistos: readonly Id[] = []): boolean =>
    termino === otro || (!vistos.includes(termino) && (diario.hojas.get(`terminos:${termino}`) ?? []).some((x) => x.unidoA !== undefined && vinoDe(x.unidoA, otro, [...vistos, termino])))
  const seSeparo = (definicion: Id, otro: Id): boolean => [...b.crudo.enlaces.values()].some((l) => l.definicionId === definicion && l.terminoId !== otro && vinoDe(l.terminoId, otro))
  const laVacioLaV1 = (tabla: Tabla, id: Id): boolean => diario.vaciadasEnV1.has(`${tabla}:${id}`) && ['tapada', 'vaciada'].includes(comoEsta(b.crudo, tabla, id))
  const noLlego = (t: Id): boolean => comoEsta(b.crudo, 'terminos', t) === 'ausente'
  const diferencias: Diferencia[] = []
  const anotar = (admitida: boolean, clase: string, k: string): void => void diferencias.push({ admitida, clase, detalle: `${k}: en la 1 ${conLa1.get(k)}, en la 2 ${conLa2.get(k) ?? '(nada)'}` })

  for (const [k, como] of conLa1) {
    const [clase, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]
    if (clase === 'en') {
      const [definicion, termino] = [id.slice(0, id.lastIndexOf('~')), id.slice(id.lastIndexOf('~') + 1)]
      if (conLa2.has(k) || !seVe(conLa2, `definiciones:${definicion}`)) continue
      const l = b.crudo.enlaces.get(id)
      if (seQuito('terminos', termino)) anotar(true, 'se ve en otro término: de ese, lo último fue quitarlo', k)
      else if (seSeparo(definicion, termino)) anotar(true, 'se ve en otro término: en el suyo, que se había unido a ese y se ha restaurado', k)
      else if (l && (l.borradoEn !== null || lector.enlace(l)?.vida === false)) anotar(true, 'se ve en otro término: de ese se quitó', k)
      else if (noLlego(termino)) anotar(true, NO_LLEGO, k)
      else anotar(false, `se ve, pero no en su término (${terminosDe(conLa2, definicion).length > 0 ? 'en otro' : 'en ninguno'})`, k)
      continue
    }
    const tabla = clase as Tabla
    if (!TABLAS.includes(tabla) || seVe(conLa2, k)) continue
    if (como.startsWith('papelera')) {
      if (situacion(conLa2, k) === 'no se ve' && !diario.vaciadas.has(k)) anotar(false, `en la 1, en la papelera; en la 2, en ningún sitio (${tabla})`, k)
      continue
    }
    // La clase admitida de antemano, en una definición; y en lo demás, que aquí no vuelve solo porque algo de otro aparato lo use.
    const ultima = lector.ficha(tabla, id)
    if (ultima?.vida === false && !ultima.vaciadaCon) {
      anotar(true, `volvía sola: lo último fue mandarla a la papelera (${tabla})`, k)
      continue
    }
    if (laVacioLaV1(tabla, id)) {
      anotar(true, `la vació un aparato que seguía en la versión 1 (${tabla})`, k)
      continue
    }
    if (ultima && seQuedoSola(diario, b.sabe, ultima)) {
      anotar(true, `la versión 1 se la llevó con lo suyo, y lo recuperó sin ella (${tabla})`, k)
      continue
    }
    // Con su misma fecha, pero sin él en la copia: no se puede saber que se fue con él, y queda en la papelera por su cuenta.
    if (ultima?.con !== undefined && b.sabe.has(LE_FALTAN_FILAS) && b.crudo[tabla].get(id)?.borradoEn === ultima.fecha) {
      anotar(true, `se fue con lo suyo, y la copia dañada no lo traía (${tabla})`, k)
      continue
    }
    if (tabla === 'terminos' && noLlego(id)) {
      anotar(true, NO_LLEGO, k)
      continue
    }
    // Con quién se fue. La que se vació sola (la papelera la enseñaba con algo «en uso»), con eso: lo dice el diario, porque ya no cuelga de ello.
    const conLoSuyo = tabla === 'definiciones' ? (conSuTermino.get(id) ?? conTerminoVaciado.get(id) ?? vaciadasConSuTermino.get(id)) : tabla === 'ediciones' ? [conSuDocumento.get(id) ?? conDocumentoVaciado.get(id) ?? vaciadasConSuDocumento.get(id)] : undefined
    const conQuien = ultima?.vaciadaCon?.map((x) => x.slice(x.indexOf(':') + 1)) ?? conLoSuyo
    const deQue = tabla === 'definiciones' ? 'terminos' : 'obras'
    if (conQuien?.every((x) => x !== undefined && seQuito(deQue, x))) anotar(true, `volvía con lo suyo: se fue con él, y lo último de él fue mandarlo a la papelera (${tabla})`, k)
    else anotar(false, `peor que en la 1 (${tabla}): en la 2, ${situacion(conLa2, k)}`, k)
  }
  return diferencias
}

// ---------------------------------------------------------------------------
// P14
// ---------------------------------------------------------------------------

/**
 * La historia, hecha entera otra vez sin vaciar la papelera. Solo si todos los aparatos son nuevos, porque la 1 vacía de otra manera,
 * y no hay copias dañadas: a una que perdió la ficha y conserva su marca, sin vaciar no le quedaría nada que dijera que se borró.
 *
 * Lo vaciado no vuelve, tampoco con un solo aparato, y eso sí cambia lo que se ve vivo más tarde (apartados 2 y 4): lo que se vació solo,
 * porque la papelera lo enseñaba con algo «en uso», no vuelve al restaurar eso; y un término vaciado no vuelve «en uso» por la fecha de
 * una definición que tiene otra palabra en la papelera. Por eso el otro mundo lleva las marcas propias de lo que se vació solo, y nada
 * más; y de lo segundo no se mira su huella: ese término y lo que se vería en él. Un gesto hecho donde ya se ve esa huella puede escribir
 * otra cosa en cada mundo (un «no» a una preferida que en uno se ve y en otro no): desde ahí ya no son la misma historia.
 */
export function cambiaPorVaciar(historia: Historia, comparado = nadaComparado()): Fallo[] {
  const vacia = (s: Suceso): boolean => s.que === 'gesto' && s.pedido.op === 'vaciar'
  const danada = (s: Suceso): boolean => s.que === 'copiar' && s.sin !== undefined
  if (historia.aparatos.some((a) => a.version === 1) || !historia.sucesos.some(vacia) || historia.sucesos.some(danada)) return []
  comparado.historias++
  const [vaciando, sinVaciar] = [crearMundo(historia), crearMundo(historia)]
  const conHuella = new Set<number>()
  for (const [n, suceso] of historia.sucesos.entries()) {
    if (suceso.que === 'gesto' && conHuella.has(suceso.aparato)) return []
    const uno = suceder(vaciando, suceso, n)
    const otro = vacia(suceso) ? uno : suceder(sinVaciar, suceso, n)
    if (uno?.que === 'gesto' && vacia(suceso)) soloLoQueSeVaciaSolo(sinVaciar, suceso.aparato, uno)
    // Una definición sin URL que sigue en la papelera puede impedir unir dos obras, o que la que queda se lleve la URL de la otra; vaciada, no.
    if ((uno?.que === 'negado') !== (otro?.que === 'negado')) return []
    const [con, sin] = [vaciando.aparatos[suceso.aparato]!, sinVaciar.aparatos[suceso.aparato]!]
    const [a, b] = [loVivo(retratoDe(con)), loVivo(retratoDe(sin))]
    const noVuelve = con.version === 2 ? huellaDeLosQueNoVuelven(con) : () => false
    const todas = distintas(a, b)
    const cambian = todas.filter((k) => !noVuelve(k))
    if (cambian.length < todas.length) conHuella.add(suceso.aparato)
    else conHuella.delete(suceso.aparato)
    if (cambian.length === 0) continue
    if (suceso.que === 'gesto' && suceso.pedido.op === 'unir' && suceso.pedido.tabla === 'obras' && cambian.every((k) => /^(obras|definiciones):/.test(k))) return []
    return [{ propiedad: 'P14', clase: 'haber vaciado cambia lo que se ve vivo', detalle: comparados(a, b, cambian), n, admitida: false }]
  }
  comparado.hastaElFinal++
  return []
}

/** En el mundo en que no se vacía, ese aparato se queda con las marcas propias que acaba de dejar el vaciado en el otro, y con ninguna más. */
function soloLoQueSeVaciaSolo(sinVaciar: Mundo, aparato: number, { antes, ensayo }: Extract<Paso, { que: 'gesto' }>): void {
  const a = sinVaciar.aparatos[aparato]!
  const propias = marcasPropias(antes, ensayo.crudo)
  if (a.version !== 2 || propias.length === 0) return
  const { crudo } = fusionarCrudo(a.crudo, { ...crudoVacio(), marcas: new Map(propias.map((id) => [id, ensayo.crudo.marcas.get(id)!])) })
  sinVaciar.aparatos[aparato] = { ...a, crudo, calculo: vista(crudo) }
}
