/**
 * P13, dentro de cada ficha: lo que pone en ella, y cuál es la preferida.
 *
 * Que las dos versiones enseñen algo distinto no es malo de por sí: la 1, al mandar una definición a la papelera, vuelve a guardar la ficha
 * entera, y tapa lo que se hubiera corregido en otro aparato; la 2, no. Lo malo es que la 1 enseñe lo último que puso el dueño, y la 2 no.
 */
import { clave as plegada } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { claveDeFicha, idEnlace, partirEnlace } from '../../../../src/datos/nucleo/crudo'
import type { Enlace, Termino } from '../../../../src/datos/nucleo/tipos'
import type { Diario } from './diario'
import { texto } from './guardado'
import type { Fallo } from './inspector'
import type { Aparato, Paso } from './mundo'
import type { Pedido } from './pedidos'
import { CAMPOS } from './retrato'

/** Un gesto, y la fecha que quedó en lo que escribió. */
interface Vez {
  n: number
  version: 1 | 2
  /** Los gestos de los que tenía noticia ese aparato, con este. */
  sabia: ReadonlySet<number>
  fecha: number
}
/** Lo que puso en cada mundo. La fecha en la 1 puede ser otra: ella pone varias donde la 2 pone una. */
interface Puesto extends Vez {
  puso: readonly string[]
  fechaEnLa1: number
}
interface DeUnEnlace extends Vez {
  definicion: Id
  termino: Id
}
interface Marca extends Puesto, DeUnEnlace {
  /** La puso o la quitó el dueño en el formulario; si no, cambió de rebote. */
  pedida: boolean
  /** En la 2 ya estaba guardada así, y ella solo escribe lo que cambia. */
  yaEraAsi: boolean
}

export interface Escrito {
  /** «obras:o1:url»: las veces que se puso algo ahí. */
  campos: Map<string, Puesto[]>
  /** Las veces que se dijo de una definición que es la preferida de un término, o que ya no. */
  marcas: Marca[]
  // Lo que sigue, en el mundo de la 2.
  /** «obras:o1»: las veces que se guardó la ficha. */
  guardadas: Map<string, Vez[]>
  /** Al unir términos, la que queda como preferida del que queda. */
  alUnir: DeUnEnlace[]
  /** Las que se quedan sin la marca sin que se les viera, porque se veía la de otra y esa deja de estar. */
  apagadas: DeUnEnlace[]
}
export const nadaEscrito = (): Escrito => ({ campos: new Map(), marcas: [], guardadas: new Map(), alUnir: [], apagadas: [] })
/** Cuánto se ha comparado, para saber que se compara algo. */
export interface Cuenta {
  campos: number
  preferidas: number
}

// ---------------------------------------------------------------------------
// Lo que se escribe
// ---------------------------------------------------------------------------

type Fichas = Readonly<Record<Tabla, ReadonlyMap<Id, { actualizadoEn: number }>>>
interface EnUnMundo {
  /** «obras:o1:url», «enlaces:d1~t1:preferida»: lo que cambia el gesto, y la fecha que le queda. */
  pone: Map<string, { valor: string; fecha: number }>
  /** Lo que se veía ahí antes de hacerlo. Null, si esa ficha no estaba. */
  habia: (clave: string) => string | null
}
const campo = (ficha: object | undefined, k: string): string => texto((ficha as Record<string, unknown> | undefined)?.[k])
const claveDeMarca = (definicion: Id, termino: Id): string => `enlaces:${idEnlace(definicion, termino)}:preferida`
/** El que queda, si une términos. */
const alQueSeUnen = ({ suceso }: Paso): Id | null => (suceso.que === 'gesto' && suceso.pedido.op === 'unir' && suceso.pedido.tabla === 'terminos' ? suceso.pedido.queda : null)

function enUnMundo(paso: Paso): EnUnMundo | null {
  if (paso.que !== 'gesto' && paso.que !== 'gestoV1') return null
  const [antes, despues, seVeia]: Fichas[] = paso.que === 'gesto' ? [paso.antes.crudo, paso.ensayo.crudo, paso.antes.calculo.visto] : [paso.antes, paso.despues, paso.antes]
  /** El enlace que se veía, dicho igual en las dos versiones. */
  const seVeiaEn = (d: Id, t: Id): { preferida: boolean } | undefined => {
    const suya = paso.que === 'gesto' ? undefined : paso.antes.definiciones.get(d)
    const enlace = paso.que === 'gesto' ? paso.antes.calculo.visto.enlaces.get(idEnlace(d, t)) : undefined
    return suya?.terminoId === t ? suya : enlace?.borradoEn === null ? enlace : undefined
  }
  const eraPreferida = (d: Id, t: Id): boolean => seVeiaEn(d, t)?.preferida === true
  const pone: EnUnMundo['pone'] = new Map()
  for (const tabla of TABLAS) {
    for (const [id, ficha] of despues![tabla]) {
      const era = antes![tabla].get(id)
      if (era === ficha) continue
      for (const k of CAMPOS[tabla]) if (campo(era, k) !== campo(ficha, k)) pone.set(`${tabla}:${id}:${k}`, { valor: campo(ficha, k), fecha: ficha.actualizadoEn })
    }
  }
  // Si se veía igual no se dice nada, salvo que el dueño la acabe de poner en ese término: entonces ha dicho también si es la preferida.
  const marcar = (d: Id, t: Id, si: boolean, fecha: number): void => {
    const laPone = !seVeiaEn(d, t) && loPide(paso.pedido, claveDeMarca(d, t))
    if (si !== eraPreferida(d, t) || laPone) pone.set(claveDeMarca(d, t), { valor: String(si), fecha })
  }
  // El enlace que nace sin marcar no lleva fecha en la marca («no se ha dicho nada»): si lo pone un formulario, se apunta igual que en la 1.
  if (paso.que === 'gesto') {
    for (const l of paso.ensayo.crudo.enlaces.values()) if (l.preferidaEn === paso.T || !paso.antes.crudo.enlaces.has(l.id)) marcar(l.definicionId, l.terminoId, l.preferida, paso.T)
  }
  if (paso.que === 'gestoV1') {
    // Al unir, la 1 pasa la definición al que queda; lo que se dice es de la que estaba en el otro.
    for (const d of paso.despues.definiciones.values()) marcar(d.id, (alQueSeUnen(paso) && paso.antes.definiciones.get(d.id)?.terminoId) || d.terminoId, d.preferida, d.actualizadoEn)
  }
  return {
    pone,
    habia: (clave) => {
      const [tabla, id, k] = clave.split(':') as [Tabla | 'enlaces', Id, string]
      if (tabla !== 'enlaces') return seVeia![tabla].has(id) ? campo(seVeia![tabla].get(id), k) : null
      const { definicionId, terminoId } = partirEnlace(id)
      return seVeia!.definiciones.has(definicionId) ? String(eraPreferida(definicionId, terminoId)) : null
    },
  }
}

/** Lo que el dueño ha escrito o marcado él, y no lo que cambia de rebote. */
function loPide(p: Pedido, clave: string): boolean {
  if (p.op !== 'crear' && p.op !== 'corregir') return false
  return [...Object.keys(p.campos).map((k) => `${p.tabla}:${p.id}:${k}`), ...Object.keys(p.en ?? {}).map((t) => claveDeMarca(p.id, t))].includes(clave)
}

const apuntar = <T>(donde: Map<string, T[]>, clave: string, x: T): void => void donde.set(clave, [...(donde.get(clave) ?? []), x])

/** Apunta lo que un mismo gesto ha escrito en los dos mundos. `sabe`: lo que sabía ese aparato, con el gesto incluido. */
export function apuntarLoEscrito(escrito: Escrito, conLa1: Paso, conLa2: Paso, sabe: ReadonlySet<number>): void {
  const [uno, dos] = [enUnMundo(conLa1), enUnMundo(conLa2)]
  if (!uno || !dos || conLa1.suceso.que !== 'gesto') return
  const { pedido } = conLa1.suceso
  const vez = { n: conLa1.n, version: conLa2.que === 'gesto' ? (2 as const) : (1 as const), sabia: sabe }
  const delEnlace = (l: { definicionId: Id; terminoId: Id }) => ({ definicion: l.definicionId, termino: l.terminoId })
  for (const clave of new Set([...uno.pone.keys(), ...dos.pone.keys()])) {
    const [x1, x2] = [uno.pone.get(clave), dos.pone.get(clave)]
    const [antes1, antes2] = [uno.habia(clave), dos.habia(clave)]
    const [ahora1, ahora2] = [x1?.valor ?? antes1, x2?.valor ?? antes2]
    const [fechaEnLa1, fecha] = [(x1 ?? x2)!.fecha, (x2 ?? x1)!.fecha]
    // Si en cada mundo ya se veía otra cosa, lo que cambia de rebote no dice cuál vale: desde aquí, la de cada uno.
    const pedida = loPide(pedido, clave)
    const deRebote = antes1 !== null && antes2 !== null && antes1 !== antes2 && ahora1 !== ahora2 && !pedida
    const puesto = { ...vez, fecha, fechaEnLa1, puso: (deRebote ? [ahora1, ahora2] : [x1?.valor, x2?.valor]).filter((x) => typeof x === 'string') }
    if (!clave.startsWith('enlaces:')) apuntar(escrito.campos, clave, puesto)
    else if (!deRebote) {
      const enlace = clave.split(':')[1]!
      const yaEraAsi = !x2 && conLa2.que === 'gesto' && String(conLa2.antes.crudo.enlaces.get(enlace)?.preferida) === x1!.valor
      escrito.marcas.push({ ...puesto, ...delEnlace(partirEnlace(enlace)), pedida, yaEraAsi })
    }
  }
  const [antes, despues]: Fichas[] = conLa2.que === 'gesto' ? [conLa2.antes.crudo, conLa2.ensayo.crudo] : conLa2.que === 'gestoV1' ? [conLa2.antes, conLa2.despues] : []
  for (const tabla of TABLAS) {
    for (const [id, { actualizadoEn: fecha }] of despues![tabla]) if (antes![tabla].get(id)?.actualizadoEn !== fecha) apuntar(escrito.guardadas, `${tabla}:${id}`, { ...vez, fecha })
  }
  if (conLa2.que !== 'gesto') return
  const { T: fecha, antes: era, ensayo } = conLa2
  const queda = alQueSeUnen(conLa2)
  for (const l of ensayo.calculo.visto.enlaces.values()) if (l.terminoId === queda && l.preferida) escrito.alUnir.push({ ...vez, fecha, ...delEnlace(l) })
  // Si la apagada llegaba de un término que se unió a ese, su «no» se escribe en el enlace de aquel.
  const { apagadas, destino } = era.calculo.derivado
  const estabaApagada = (l: Enlace): boolean => apagadas.has(idEnlace(l.definicionId, destino.get(l.terminoId) ?? l.terminoId))
  for (const l of ensayo.crudo.enlaces.values()) if (l.preferidaEn === fecha && !l.preferida && estabaApagada(l)) escrito.apagadas.push({ ...vez, fecha, ...delEnlace(l) })
}

// ---------------------------------------------------------------------------
// Lo que se lee
// ---------------------------------------------------------------------------

type ConLa1 = Extract<Aparato, { version: 1 }>
type ConLa2 = Extract<Aparato, { version: 2 }>
type Peor = Pick<Fallo, 'clase' | 'detalle' | 'admitida'>
/**
 * Con qué versión se guardó la ficha entera sin haber visto lo que se puso en `suyas`: la de esa fecha o, si quien la guardó ya lo había visto,
 * la que tenía delante, que es de donde salió lo que no tocó. Null, si nadie la guardó así.
 */
type LaGuardoOtro = (ficha: string, fecha: number, suyas: readonly Vez[], sabe?: ReadonlySet<number>) => 1 | 2 | null

/** De lo que se ve en los dos mundos, lo que la 1 enseña como lo dejó el dueño la última vez, hasta donde sabe el aparato, y la 2 no. */
export function loQueSeLeePeor(a: Aparato, b: Aparato, escrito: Escrito, diario: Diario, cuenta: Cuenta): Peor[] {
  if (a.version === 2 || b.version === 1) return []
  const laGuardoOtro: LaGuardoOtro = (ficha, fecha, suyas, sabe = b.sabe) => {
    const veces = (escrito.guardadas.get(ficha) ?? []).filter((x) => sabe.has(x.n))
    // Si la fecha es anterior, tenía que haber ganado lo que se puso.
    if (veces.some((x) => x.fecha > fecha && suyas.some((u) => u.n === x.n))) return null
    const esas = veces.filter((x) => x.fecha === fecha)
    const sinVerlo = esas.find((x) => suyas.every((u) => !x.sabia.has(u.n)))
    if (sinVerlo) return sinVerlo.version
    if (diario.escribioLaV1.get(ficha) === fecha) return 1
    const [esta] = esas
    const anteriores = veces.filter((x) => x.n !== esta?.n && esta?.sabia.has(x.n))
    if (!esta || anteriores.length === 0 || suyas.some((u) => u.n === esta.n)) return null
    return laGuardoOtro(ficha, Math.max(...anteriores.map((x) => x.fecha)), suyas, esta.sabia)
  }
  return [...enLasFichas(a, b, escrito, laGuardoOtro, cuenta), ...enLasPreferidas(a, b, escrito, laGuardoOtro, cuenta)]
}

/** Lo que puso el último gesto del que tiene noticia el aparato, por la fecha que le quedó. Son varios si llevan la misma, o si en cada mundo es otro. */
function loUltimo<T extends Puesto>(veces: readonly T[], b: Aparato): T[] {
  const suyas = veces.filter((x) => b.sabe.has(x.n))
  const conLaUltima = (fechaDe: (x: T) => number): number[] => {
    const ultima = Math.max(...suyas.map(fechaDe))
    return suyas.filter((x) => fechaDe(x) === ultima).map((x) => x.n)
  }
  const gestos = new Set([...conLaUltima((x) => x.fecha), ...conLaUltima((x) => x.fechaEnLa1)])
  return suyas.filter((x) => gestos.has(x.n))
}
const enQuePaso = (suyas: readonly Vez[]): string => `se puso en el paso ${suyas.map((x) => x.n + 1).join(', ')}`

/** La dirección que se enseña en una definición: la suya, la de su edición o la de su obra. */
type ConUrl = { url: string }
const urlQueSeVe = (e: { obras: ReadonlyMap<Id, ConUrl>; ediciones: ReadonlyMap<Id, ConUrl> }, d: ConUrl & { obraId: Id | null; edicionId: Id | null }): string =>
  d.url || e.ediciones.get(d.edicionId ?? '')?.url || e.obras.get(d.obraId ?? '')?.url || ''
/** Unas variantes, sin la que se llame como el término: el formulario la quita. */
const sinElNombre = (variantes: string, nombre: string): string => texto((JSON.parse(variantes) as string[]).filter((v) => plegada(v) !== plegada(nombre)))

function enLasFichas(a: ConLa1, b: ConLa2, { campos }: Escrito, laGuardoOtro: LaGuardoOtro, cuenta: Cuenta): Peor[] {
  const { visto, derivado } = b.calculo
  const mismaUrl = (d: Id): boolean => urlQueSeVe(a.datos, a.datos.definiciones.get(d)!) === urlQueSeVe(visto, visto.definiciones.get(d)!)
  /** Al unir obras, la que queda no recibe la dirección de la otra si alguna de sus definiciones no enseña ninguna: parecería que se consultó ahí. */
  const conUnaSinUrl = (obra: Id): boolean => [...b.crudo.definiciones.values()].some((d) => d.obraId === obra && urlQueSeVe(b.crudo, d) === '')
  const peores: Peor[] = []
  for (const tabla of TABLAS) {
    for (const [id, una] of a.datos[tabla]) {
      const [clave, otra, guardada] = [claveDeFicha(tabla, id), visto[tabla].get(id), b.crudo[tabla].get(id)]
      if (!otra || !guardada || (una.borradoEn === null) !== (otra.borradoEn === null)) continue
      for (const k of CAMPOS[tabla]) {
        cuenta.campos++
        const [enLa1, enLa2] = [campo(una, k), campo(otra, k)]
        if (enLa1 === enLa2 || (tabla === 'definiciones' && k === 'url' && mismaUrl(id))) continue
        const suyas = loUltimo(campos.get(`${clave}:${k}`) ?? [], b)
        const loDicen = (valor: string, ficha: object): boolean => suyas.some((x) => x.puso.some((y) => y === valor || (k === 'variantes' && sinElNombre(y, (ficha as Termino).nombre) === valor)))
        if (!loDicen(enLa1, una) || loDicen(enLa2, otra)) continue
        const otro = laGuardoOtro(clave, guardada.actualizadoEn, suyas)
        let porque: string | null = null
        if (campo(guardada, k) === enLa1 && derivado.referenciasVacias.has(clave) && derivado.avisos.some((x) => x.id === id)) porque = 'lo guardado es lo mismo, pero esa referencia se ve vacía, con su aviso'
        else if (otro === 2) porque = 'otro aparato, sin haber visto eso, guardó la ficha después o con la misma fecha'
        else if (otro === 1) porque = 'un aparato con la versión 1, que guarda la ficha entera, la guardó después o con la misma fecha'
        else if (tabla === 'obras' && k === 'url' && conUnaSinUrl(id)) porque = 'no recibe la dirección de la obra que se le une, porque una definición suya no tiene ninguna'
        peores.push({
          admitida: porque !== null,
          clase: porque ? `no pone lo último: ${porque}` : `en la 1 se lee lo último, y en la 2 no (${tabla}, ${k})`,
          detalle: `${clave}, ${k}: en la 1 ${enLa1}, en la 2 ${enLa2}; ${enQuePaso(suyas)}`,
        })
      }
    }
  }
  return peores
}

/** Un término y una acepción: sus definiciones, y si son la preferida. */
interface Grupo {
  termino: Id
  acepcion: string
  son: Map<Id, boolean>
}
function enGrupos(puestas: Iterable<{ termino: Id; acepcion: string; id: Id; preferida: boolean }>): Map<string, Grupo> {
  const grupos = new Map<string, Grupo>()
  for (const { termino, acepcion, id, preferida } of puestas) {
    const cual = `${termino} ${plegada(acepcion)}`
    const grupo = grupos.get(cual) ?? { termino, acepcion: plegada(acepcion), son: new Map() }
    grupo.son.set(id, preferida)
    grupos.set(cual, grupo)
  }
  return grupos
}
const laPreferida = ({ son }: Grupo): Id | null => [...son].find(([, si]) => si)?.[0] ?? null

/** Donde las dos versiones enseñan las mismas definiciones, cuál es la preferida. */
function enLasPreferidas(a: ConLa1, b: ConLa2, { marcas, alUnir, apagadas }: Escrito, laGuardoOtro: LaGuardoOtro, cuenta: Cuenta): Peor[] {
  const { visto, derivado } = b.calculo
  const conLa1 = enGrupos([...a.datos.definiciones.values()].filter((d) => d.borradoEn === null).map((d) => ({ termino: d.terminoId, acepcion: d.acepcion, id: d.id, preferida: d.preferida })))
  const conLa2 = enGrupos(
    [...visto.enlaces.values()].flatMap((l) => {
      const d = visto.definiciones.get(l.definicionId)
      return l.borradoEn === null && d?.borradoEn === null && visto.terminos.get(l.terminoId)?.borradoEn === null ? [{ termino: l.terminoId, acepcion: d.acepcion, id: d.id, preferida: l.preferida }] : []
    }),
  )
  const peores: Peor[] = []
  for (const [cual, enLa1] of conLa1) {
    const enLa2 = conLa2.get(cual)
    if (enLa2?.son.size !== enLa1.son.size || ![...enLa1.son.keys()].every((id) => enLa2.son.has(id))) continue
    cuenta.preferidas++
    const [una, otra] = [laPreferida(enLa1), laPreferida(enLa2)]
    if (una === otra) continue
    /** De ese término, o de uno que se le ha unido, y de esa acepción; también las definiciones que ya no se ven en él. */
    const aqui = (x: DeUnEnlace): boolean => (derivado.destino.get(x.termino) ?? x.termino) === enLa1.termino && plegada(b.crudo.definiciones.get(x.definicion)?.acepcion ?? '') === enLa1.acepcion
    const deAqui = marcas.filter(aqui)
    // Quitarle la marca a una no dice nada de las demás; ponérsela, que ninguna otra lo es.
    const suyas = loUltimo(deAqui.filter((x) => (una === null ? x.definicion === otra : x.definicion === una || x.puso.includes('true'))), b)
    /** ¿Dicen que la preferida es la que se ve en ese mundo? Si en él no lo es ninguna, que la que se ve en el otro no lo es. */
    const loDicen = (veces: readonly Marca[], id: Id | null, laDelOtro: Id | null): boolean =>
      veces.some((x) => (id === null ? x.definicion === laDelOtro && !x.puso.includes('true') : x.definicion === id && x.puso.includes('true')))
    if (!loDicen(suyas, una, otra) || loDicen(suyas, otra, una)) continue
    /** Se dijo de otro término, que se ha unido a este, y en aquel la definición ya no está. */
    const yaQuitada = (x: Marca): boolean => x.termino !== enLa1.termino && typeof b.crudo.enlaces.get(idEnlace(x.definicion, x.termino))?.borradoEn === 'number'
    /** Lo último que marcó o desmarcó él, y no de rebote. */
    const pedidas = loUltimo(deAqui.filter((x) => x.pedida && (x.puso.includes('true') || x.definicion === una || x.definicion === otra)), b)
    const despues = (veces: readonly DeUnEnlace[], id: Id | null): boolean => veces.some((x) => x.definicion === id && aqui(x) && b.sabe.has(x.n) && suyas.every((u) => x.n === u.n || x.fecha >= u.fecha))
    // Las marcas que vienen de la versión 1 no llevan fecha: valen menos que cualquiera de la 2 y, entre ellas, la de la ficha más reciente.
    const [suya, laOtra] = [una, otra].map((id) => visto.enlaces.get(idEnlace(id ?? '', enLa1.termino)))
    const conLaV1 = suyas.every((x) => x.version === 1)
    let porque: string | null = null
    if (despues(alUnir, otra)) porque = 'al unir términos, la 2 dejó la del que queda o la del primero que la traía'
    else if (otra === null && despues(apagadas, una)) porque = 'se veía otra y, al dejar de estar esa, la 2 no saca la de antes'
    else if (suyas.every(yaQuitada)) porque = 'lo último se dijo en un término que se ha unido a ese, y de aquel se había quitado en otro aparato'
    else if (suyas.every((x) => x.yaEraAsi)) porque = 'en la 2 ya estaba guardada así, y al guardarla igual no se vuelve a escribir la marca'
    else if (conLaV1 && [suya, laOtra].some((l) => l && l.preferidaEn > 0)) porque = 'se marcó con la versión 1, y en la 2 se dijo otra cosa'
    else if (conLaV1 && [suya, laOtra].some((l) => l && laGuardoOtro(`definiciones:${l.definicionId}`, l.segunV1 ?? -1, suyas) === 1)) porque = 'se marcó con la versión 1, y otro aparato con ella guardó la ficha después'
    else if (loDicen(pedidas, otra, una)) porque = 'lo último cambió de rebote, y en la 2 se ve lo último que marcó el dueño'
    peores.push({
      admitida: porque !== null,
      clase: porque ? `no es la última preferida: ${porque}` : 'en la 1 es la preferida la última que se marcó, y en la 2 no',
      detalle: `${cual}: en la 1 ${una ?? 'ninguna'}, en la 2 ${otra ?? 'ninguna'}; ${enQuePaso(suyas)}`,
    })
  }
  return peores
}
