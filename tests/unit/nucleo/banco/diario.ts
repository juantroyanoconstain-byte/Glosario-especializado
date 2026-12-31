/**
 * El diario de lo que ha hecho el dueño, para saber qué tendría que verse sin mirar cómo lo decide el núcleo: de cada cosa vale lo
 * último que se hizo con ella, por la fecha que llevó el gesto. Con él se comprueba que nada resucita (P16), que nada se pierde (P17),
 * que todo lo que no se ve se vació a sabiendas (P7b) y, con un solo aparato, que nada se ve donde nadie lo puso (P21).
 *
 * Un aparato solo responde de los gestos de los que tiene noticia: los suyos y los que traían las copias que ha importado.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { partirEnlace } from '../../../../src/datos/nucleo/crudo'
import type { Apunte as Suelto, Calculo, Crudo, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import type { Definicion as DefinicionV1 } from '../../../datos/v1/codigo/dominio/tipos'
import { cambiosDe, comoEsta, partirClave } from './guardado'
import { LE_FALTAN_FILAS, type Paso } from './mundo'
import { loQueDiceDe } from './reglas'
import { retrato, seVe, situacion } from './retrato'
import { loQueEnsenaLaPapelera, loQueSeVaciaSolo } from './segun-las-reglas'

export interface Apunte {
  /** Su puesto en la historia. */
  n: number
  fecha: number
  /**
   * Lo que hizo con ella: darle vida (crearla, corregirla, restaurarla, recuperarla, ponerla) o quitarla (mandarla a la papelera, unirla a otra). Null,
   * si la versión 1 se la llevó a la papelera con su término o con su obra: puede volver con él, o quedarse ahí.
   */
  vida: boolean | null
  version: 1 | 2
  /** Un término que se unió a otro. */
  unidoA?: Id
  /** Con quién se la llevó a la papelera la versión 1: «terminos:t1», «obras:o1». */
  con?: string
  /** Un término o una obra que se restaura: lo que la versión 1 se había llevado con él, que vuelve sin escribirlo. */
  trae?: readonly Id[]
  /**
   * Se vació sola: no se había borrado, y la papelera la enseñaba con eso («terminos:t1», «obras:o1»), que estaba «en uso» y no se vacía,
   * o con un documento que no existe. Es lo último que el dueño dijo de ella: no vuelve aunque eso vuelva. Lo usa P13, para decir con quién se fue.
   */
  vaciadaCon?: readonly string[]
}
type Hoja = Map<string, Apunte[]>

export interface Diario {
  /** «terminos:t1», «definiciones:d1», «enlaces:d1~t1», «versiculos:…»… */
  readonly hojas: Hoja
  /** De cada ficha que alguien vació viéndola en la papelera, con qué existencia la vio. */
  readonly vaciadas: Map<string, number>
  /** Lo que se vació en un aparato con la versión 1: no sabe de listas ni de palabras compartidas. */
  readonly vaciadasEnV1: Set<string>
  /** Lo que ha escrito la versión 1 sin que el dueño lo tocara, y la última fecha que le puso. */
  readonly escribioLaV1: Map<string, number>
}
export const diarioVacio = (): Diario => ({ hojas: new Map(), vaciadas: new Map(), vaciadasEnV1: new Set(), escribioLaV1: new Map() })

function apuntar(hojas: Hoja, clave: string, apunte: Apunte): void {
  hojas.set(clave, [...(hojas.get(clave) ?? []), apunte])
}

/** Apunta lo que el dueño ha hecho en este paso. Lo que se escribe de rebote no es un gesto suyo. */
export function apuntarPaso(d: Diario, paso: Paso): void {
  if (paso.que === 'gesto') apuntarGesto(d, paso)
  if (paso.que === 'gestoV1') apuntarEnV1(d, paso)
  // Al importar, la versión 1 repara: escribe fichas que el dueño no ha tocado, y con fecha de ahora.
  if (paso.que === 'importarEnV1') for (const tabla of TABLAS) for (const [id, f] of paso.despues[tabla]) if (paso.antes[tabla].get(id) !== f) laEscribio(d, `${tabla}:${id}`, f.actualizadoEn)
}
const laEscribio = (d: Diario, clave: string, fecha: number): void => void d.escribioLaV1.set(clave, Math.max(fecha, d.escribioLaV1.get(clave) ?? 0))

function apuntarGesto(d: Diario, paso: Extract<Paso, { que: 'gesto' }>): void {
  const { n, T: fecha, pedido: p, antes, ensayo } = paso
  const cambios = cambiosDe(antes.crudo, ensayo.crudo)
  if (cambios.length === 0) return
  const escritos = new Set(cambios.map((x) => `${x.tabla}:${x.id}`))
  for (const x of cambios) if (x.parte === 'apunte') apuntar(d.hojas, `${x.tabla}:${x.id}`, { n, fecha, vida: (x.despues as Suelto).borradoEn === null, version: 2 })
  const suyo = (clave: string, vida: boolean, mas: Pick<Apunte, 'unidoA' | 'trae'> = {}): void => void (escritos.has(clave) && apuntar(d.hojas, clave, { n, fecha, vida, version: 2, ...mas }))
  const nuevas = (tabla: Tabla): Id[] => [...ensayo.crudo[tabla].keys()].filter((id) => !antes.crudo[tabla].has(id))
  // Dónde está puesta una definición lo dice él, a mano: poniéndola, quitándola, marcándola o desmarcándola. Un «no» que el gesto escribe
  // sin que él lo diga no la pone en ningún sitio (apartado 3). Y si cambia uno de sus enlaces, los que se le habían devuelto quedan puestos.
  for (const { id, definicionId, terminoId, borradoEn } of ensayo.crudo.enlaces.values()) {
    const dice = loQueDiceDe(paso, definicionId, terminoId)
    if (dice) suyo(`enlaces:${id}`, dice.puesta)
    else if (antes.calculo.derivado.devueltos.has(id) && borradoEn === null) suyo(`enlaces:${id}`, true)
  }
  switch (p.op) {
    case 'crear':
    case 'corregir':
      return suyo(`${p.tabla}:${p.op === 'crear' ? (nuevas(p.tabla)[0] ?? p.id) : p.id}`, true)
    case 'mandar':
      return suyo(`${p.tabla}:${p.id}`, false)
    case 'restaurar':
    case 'recuperar': {
      const seFueEn = antes.crudo[p.tabla].get(p.id)?.existeEn
      const deEl = (tabla: Tabla): Id[] => [...antes.crudo[tabla].values()].filter((f) => f.existeEn === seFueEn && d.hojas.get(`${tabla}:${f.id}`)?.some((x) => x.fecha === seFueEn && x.con === `${p.tabla}:${p.id}`)).map((f) => f.id)
      return suyo(`${p.tabla}:${p.id}`, true, { trae: [...deEl('definiciones'), ...deEl('ediciones')] })
    }
    case 'unir':
      suyo(`${p.tabla}:${p.queda}`, true)
      for (const id of p.otros) suyo(`${p.tabla}:${id}`, false, p.tabla === 'terminos' ? { unidoA: p.queda } : {})
      return
    case 'terminos':
    case 'preferida':
      return suyo(`definiciones:${p.id}`, true)
    case 'crearTerminos': // también restaura uno que estuviera en uso, si se llama igual
      for (const clave of escritos) if (clave.startsWith('terminos:')) suyo(clave, true)
      return
    case 'vaciar': {
      // Es lo último que se hizo con cada cosa que la papelera enseñaba (apartado 12, P17), y qué enseñaba lo dicen las reglas, no la vista
      // que se comprueba. Lo que estaba «en uso» no se vacía: sigue en uso.
      const solas = loQueSeVaciaSolo(antes)
      for (const clave of loQueEnsenaLaPapelera(antes.crudo)) {
        const [tabla, id] = partirClave(clave)
        const f: Registro & { unidoA?: Id } = antes.crudo[tabla].get(id)!
        d.vaciadas.set(clave, Math.max(f.existeEn, d.vaciadas.get(clave) ?? 0))
        // Lo que se va en la lista de su término o de su documento sigue con lo suyo: no vuelve mientras eso no vuelva, y vuelve con ello
        // (apartado 4). De eso responde lo último que se hizo con lo suyo, que también estaba en la papelera. Lo demás se queda con su
        // propia marca: lo que el dueño había borrado, y lo que la papelera enseñaba junto a algo «en uso», que no vuelve aunque eso vuelva.
        const sola = solas.get(clave)
        if (!sola && comoEsta(antes.crudo, tabla, id) !== 'papelera') continue
        // Vaciar no pone fecha nueva: vale contra lo que se le había hecho hasta la existencia con la que se veía, y no contra lo de después.
        const mas = { ...(f.unidoA !== undefined && { unidoA: f.unidoA }), ...(sola && { vaciadaCon: sola.map(([suTabla, suId]) => `${suTabla}:${suId}`) }) }
        apuntar(d.hojas, clave, { n, fecha: f.existeEn, vida: false, version: 2, ...mas })
      }
    }
  }
}

/**
 * En la versión 1 cada escritura es de la ficha entera, y un gesto escribe también otras: las definiciones que se van o vuelven con su
 * término, la que deja de ser la preferida, lo que repara. El dueño solo ha tocado la suya, y lo que se restaura porque la suya lo usa.
 */
function apuntarEnV1(d: Diario, { n, pedido: p, antes, despues }: Extract<Paso, { que: 'gestoV1' }>): void {
  const suyas = p.op === 'unir' ? [p.queda, ...p.otros] : 'id' in p ? [p.id, `${p.id}-otra`] : []
  for (const tabla of TABLAS) {
    for (const f of despues[tabla].values()) {
      const era = antes[tabla].get(f.id)
      if (era === f) continue
      const suya = 'tabla' in p && p.tabla === tabla && suyas.includes(f.id)
      const vida = f.borradoEn === null ? true : suya ? false : null
      const con = 'terminoId' in f ? `terminos:${f.terminoId}` : 'obraId' in f ? `obras:${f.obraId}` : ''
      const apunte: Apunte = { n, fecha: f.actualizadoEn, vida, version: 1, ...(vida === null && { con }) }
      const vaOVuelve = era !== undefined && (era.borradoEn === null) !== (f.borradoEn === null)
      if (suya || vaOVuelve || !era) apuntar(d.hojas, `${tabla}:${f.id}`, apunte)
      else laEscribio(d, `${tabla}:${f.id}`, f.actualizadoEn)
      // Cada vez que escribe una definición vuelve a decir cuál es su término.
      if (tabla === 'definiciones') apuntar(d.hojas, `enlaces:${f.id}~${(f as DefinicionV1).terminoId}`, { ...apunte, vida: true })
    }
    if (p.op !== 'vaciar') continue
    for (const f of antes[tabla].values()) {
      if (despues[tabla].has(f.id)) continue
      const clave = `${tabla}:${f.id}`
      d.vaciadasEnV1.add(clave)
      d.vaciadas.set(clave, Math.max(despues.marcas.get(f.id)?.actualizadoEn ?? 0, d.vaciadas.get(clave) ?? 0))
    }
  }
}

/**
 * Lo último que se hizo con algo, entre lo que sabe el aparato. A igual fecha vale quitarlo, antes que llevárselo con lo suyo; y si dos
 * aparatos lo mandaron a la papelera y lo unieron a otro en el mismo instante, lo que quedó guardado (`unidoA`), que solo puede ser uno. Si
 * alguna copia le llegó dañada, puede que de lo último no tenga nada: vale hasta lo que tiene guardado, y a igual fecha, eso.
 */
function ultimo(d: Diario, sabe: ReadonlySet<number>, clave: string, guardado: { en: number; vivo: boolean; unidoA?: Id | undefined }): Apunte | undefined {
  const danada = sabe.has(LE_FALTAN_FILAS)
  const peso = (x: Apunte): number => (danada && x.vida === guardado.vivo ? 4 : 0) + (x.vida ? 0 : x.vida === null ? 1 : x.unidoA === guardado.unidoA ? 3 : 2)
  return (d.hojas.get(clave) ?? [])
    .filter((x) => sabe.has(x.n) && (x.fecha <= guardado.en || !danada))
    .reduce<Apunte | undefined>((a, b) => (!a || b.fecha > a.fecha || (b.fecha === a.fecha && peso(b) > peso(a)) ? b : a), undefined)
}

/** Lo último que se hizo con cada cosa, hasta donde sabe un aparato. */
export interface Lector {
  ficha(tabla: Tabla, id: Id): Apunte | undefined
  enlace(l: Enlace): Apunte | undefined
}
export function crearLector(d: Diario, sabe: ReadonlySet<number>, crudo: Crudo): Lector {
  return {
    ficha(tabla, id) {
      const guardada = crudo[tabla].get(id) as (Registro & { unidoA?: Id }) | undefined
      // Lo que se vació solo sigue guardado como estaba, con su marca encima (apartado 4): viva es la que además no está tapada.
      return ultimo(d, sabe, `${tabla}:${id}`, { en: existenciaEn(crudo, tabla, id), vivo: comoEsta(crudo, tabla, id) === 'viva', unidoA: (guardada ?? crudo.marcas.get(id))?.unidoA })
    },
    enlace: delEnlace(d, sabe, crudo),
  }
}

/** La última existencia que consta de una ficha: la suya o, si se vació, la de su marca. */
const existenciaEn = (crudo: Crudo, tabla: Tabla, id: Id): number => {
  const m = crudo.marcas.get(id)
  return Math.max(crudo[tabla].get(id)?.existeEn ?? 0, m?.tabla === tabla ? m.actualizadoEn : 0)
}

/**
 * Lo último que se hizo con un enlace. En la versión 1 una definición tiene un solo término: lo último que dijo de ella, en el aparato que
 * fuera, retira lo que hubiera dicho antes de otros.
 */
function delEnlace(d: Diario, sabe: ReadonlySet<number>, crudo: Crudo): (l: Enlace) => Apunte | undefined {
  const deLaV1 = new Map<Id, { termino: Id; en: number }>()
  for (const l of crudo.enlaces.values()) {
    const [era, en] = [deLaV1.get(l.definicionId), l.segunV1 ?? -1]
    if (en >= 0 && (!era || en > era.en || (en === era.en && l.terminoId > era.termino))) deLaV1.set(l.definicionId, { termino: l.terminoId, en })
  }
  return (l) => {
    const suyo = deLaV1.get(l.definicionId)
    const u = ultimo(d, sabe, `enlaces:${l.id}`, { en: Math.max(l.actualizadoEn, suyo?.en ?? 0), vivo: l.borradoEn === null })
    return u?.version === 1 && suyo && suyo.termino !== l.terminoId ? { ...u, vida: false } : u
  }
}

export interface Hallazgo {
  propiedad: 'P7b' | 'P16' | 'P17'
  clase: string
  detalle: string
  /**
   * Las cosas que hace un aparato con la versión 1 y que el diseño admite (apartado 14), porque ella las hace igual: escribir una ficha
   * entera sin que el dueño la haya tocado (al unir, al reparar), vaciar lo que en otro aparato ya era también de otra palabra, y decir
   * de qué palabra es una definición sin saber que la versión 2 se la había puesto o quitado.
   */
  admitida: boolean
}
const YA_LA_ESCRIBIO = ', porque la versión 1 escribió la ficha después'
const LA_VACIO = ', porque la vació la versión 1'
const LA_QUITO = ', porque la versión 2 la había quitado de ahí y la 1 la volvió a guardar'
const SE_QUEDO_SOLA = ', porque la versión 1 recuperó lo suyo sin ella'
const EMPATE = ', por un empate exacto de fechas en la versión 1'

/**
 * Al restaurar una definición, o al importar una que lo usa, la versión 1 recupera también su término, y las demás que se fueron con él se
 * quedan en la papelera (lo mismo, una obra y sus ediciones). Quien se había actualizado antes, y restauró el término con todas, las ve irse
 * al importar esa copia: las dos dicen lo suyo con la misma fecha, la del borrado, y vale la papelera.
 */
export const seQuedoSola = (d: Diario, sabe: ReadonlySet<number>, u: Apunte): boolean =>
  u.con !== undefined && (d.escribioLaV1.has(u.con) || (d.hojas.get(u.con) ?? []).some((x) => sabe.has(x.n) && x.version === 1 && x.vida === true && x.fecha > u.fecha))

/** P16 y P17: lo que se ve en un aparato es lo último que hizo el dueño, hasta donde sabe el aparato. */
export function contraElDiario(d: Diario, sabe: ReadonlySet<number>, crudo: Crudo, calculo: Calculo): Hallazgo[] {
  const r = retrato(calculo)
  const hallazgos: Hallazgo[] = []
  const { ficha: deLaFicha, enlace } = crearLector(d, sabe, crudo)
  const vaciadaEnV1 = (tabla: Tabla, id: Id): boolean => d.vaciadasEnV1.has(`${tabla}:${id}`) && ['tapada', 'vaciada'].includes(comoEsta(crudo, tabla, id))
  /** Lo guardado es posterior al último gesto con ella, o del mismo instante: eso solo lo escribe la versión 1, al unir, al reparar o al llevársela con otra. */
  const laEscribioLaV1 = (tabla: Tabla, id: Id, u: Apunte): boolean => Math.min(d.escribioLaV1.get(`${tabla}:${id}`) ?? 0, existenciaEn(crudo, tabla, id)) >= u.fecha
  /** Un aparato con la versión 1 la mandó a la papelera en el mismo instante en que otro mandó a su término o a su obra: consta como que se fue con él. */
  const seFueALaVez = (ficha: Registro, u: Apunte): boolean => {
    const duenos = 'obraId' in ficha && !('cita' in ficha) ? [`obras:${(ficha as { obraId: Id }).obraId}`] : [...crudo.enlaces.values()].filter((l) => l.definicionId === ficha.id).map((l) => `terminos:${l.terminoId}`)
    return u.version === 1 && duenos.some((k) => d.hojas.get(k)?.some((x) => x.version === 1 && x.vida === false && x.fecha === u.fecha))
  }
  const porQue = (fichas: [Tabla, Id, Apunte][]): string =>
    fichas.some(([tabla, id]) => vaciadaEnV1(tabla, id)) ? LA_VACIO : fichas.some(([tabla, id, u]) => laEscribioLaV1(tabla, id, u)) ? YA_LA_ESCRIBIO : ''

  // P16. Lo último fue quitarla: no se ve viva. «En uso» no es viva, pero una definición no puede estarlo.
  for (const tabla of TABLAS) {
    for (const ficha of crudo[tabla].values()) {
      const u = deLaFicha(tabla, ficha.id)
      if (u?.vida !== false || situacion(r, `${tabla}:${ficha.id}`) !== 'viva') continue
      const motivo = laEscribioLaV1(tabla, ficha.id, u) ? YA_LA_ESCRIBIO : seFueALaVez(ficha, u) ? EMPATE : ''
      hallazgos.push({ propiedad: 'P16', clase: `resucita (${tabla})${motivo}`, detalle: `${tabla}:${ficha.id}: lo último fue quitarla (paso ${u.n + 1}) y se ve viva`, admitida: motivo !== '' })
    }
  }

  // P17. La definición, el enlace y el término: lo último de cada uno fue de vida, y se ve en él. Si el término se unió a otro, en ese otro.
  // Lo que se vació no se espera: vaciarlo fue lo último que se hizo con ello, aunque después vuelva la palabra con la que se enseñaba.
  for (const l of crudo.enlaces.values()) {
    const def = deLaFicha('definiciones', l.definicionId)
    const puesta = enlace(l)
    let t = deLaFicha('terminos', l.terminoId)
    if (!def || !(def.vida ?? t?.trae?.includes(l.definicionId)) || !puesta?.vida) continue
    const camino = [l.terminoId]
    const apuntes = [def, puesta, t]
    while (t && t.vida === false && t.unidoA !== undefined && !camino.includes(t.unidoA)) {
      // De una copia dañada pudo no llegar la ficha del unido: si queda la de antes, manda ella, y aquí no consta a quién se unió.
      const suya = crudo.terminos.get(camino[camino.length - 1]!)
      if (sabe.has(LE_FALTAN_FILAS) && suya && suya.unidoA !== t.unidoA) break
      camino.push(t.unidoA)
      t = deLaFicha('terminos', t.unidoA)
      apuntes.push(t)
    }
    if (!t?.vida) continue
    const donde = camino[camino.length - 1]!
    // Si alguna vez se quitó de alguno de los siguientes, puede que lo quitado tape a lo que llega: no se mira aquí.
    if (camino.slice(1).some((x) => (d.hojas.get(`enlaces:${l.definicionId}~${x}`) ?? []).some((y) => y.vida === false))) continue
    if (r.has(`en:${l.definicionId}~${donde}`)) continue
    const terminos = camino.map((x): [Tabla, Id, Apunte] => ['terminos', x, deLaFicha('terminos', x)!])
    const motivo = l.borradoEn !== null && puesta.version === 1 ? LA_QUITO : seQuedoSola(d, sabe, def) ? SE_QUEDO_SOLA : porQue([['definiciones', l.definicionId, def], ...terminos])
    hallazgos.push({
      propiedad: 'P17',
      clase: `${camino.length > 1 ? 'se pierde al unir' : 'se pierde'}${motivo}`,
      detalle: `${l.definicionId} tenía que verse en ${donde} (pasos ${apuntes.map((x) => x!.n + 1).join(', ')}): la definición ${situacion(r, `definiciones:${l.definicionId}`)}, el término ${situacion(r, `terminos:${donde}`)}`,
      admitida: motivo !== '',
    })
  }
  // Lo mismo, de documentos, ediciones y autores: si lo último fue de vida, se ve. Una edición, si lo último de su obra también lo fue.
  for (const tabla of ['terminos', 'autores', 'obras', 'ediciones'] as const) {
    for (const ficha of crudo[tabla].values()) {
      const u = deLaFicha(tabla, ficha.id)
      const obra = 'obraId' in ficha ? deLaFicha('obras', ficha.obraId) : undefined
      if (!u || !(u.vida ?? obra?.trae?.includes(ficha.id)) || seVe(r, `${tabla}:${ficha.id}`)) continue
      if (tabla === 'ediciones' && !obra?.vida) continue
      const motivo = seQuedoSola(d, sabe, u) ? SE_QUEDO_SOLA : porQue([[tabla, ficha.id, u], ...('obraId' in ficha && obra ? [['obras', ficha.obraId, obra] as [Tabla, Id, Apunte]] : [])])
      hallazgos.push({ propiedad: 'P17', clase: `se pierde (${tabla})${motivo}`, detalle: `${tabla}:${ficha.id}: lo último fue de vida (paso ${u.n + 1}) y ${situacion(r, `${tabla}:${ficha.id}`)}`, admitida: motivo !== '' })
    }
  }
  return hallazgos
}

/**
 * P16 y P17 de lo que se pone y se quita: enlaces, versículos, expresiones y capítulos. De las familias, solo la P17: que dos sigan juntos
 * después de quitar un lazo no dice nada, porque los pueden unir otros. Que la familia es la que sale de los lazos lo dice P6.
 */
export function apuntesContraElDiario(d: Diario, sabe: ReadonlySet<number>, crudo: Crudo, calculo: Calculo): Hallazgo[] {
  const r = retrato(calculo)
  const { destino, devueltos } = calculo.derivado
  const hallazgos: Hallazgo[] = []
  const anotar = (propiedad: Hallazgo['propiedad'], clase: string, detalle: string, admitida = false): void => void hallazgos.push({ propiedad, clase, detalle, admitida })
  /** Lo último que se hizo con el término fue darle vida: nada suyo se ve en otro. */
  const { ficha: deLaFicha, enlace } = crearLector(d, sabe, crudo)
  const vivo = (t: Id): boolean => deLaFicha('terminos', t)?.vida === true && situacion(r, `terminos:${t}`) === 'viva'
  const recibe = new Set(destino.values())

  for (const l of crudo.enlaces.values()) {
    const u = enlace(l)
    if (u?.vida !== false || !r.has(`en:${l.id}`) || devueltos.has(l.id) || recibe.has(l.terminoId)) continue
    const laCambioLaV1 = u.version === 1 && (d.hojas.get(`enlaces:${l.id}`) ?? []).some((x) => x.version === 2 && x.vida)
    anotar('P16', `vuelve a un término del que se quitó${laCambioLaV1 ? ', que se le había puesto en la versión 2' : ''}`, `${l.definicionId} se ve en ${l.terminoId}, y lo último fue quitarla de ahí (paso ${u.n + 1})`, laCambioLaV1)
  }
  const sueltos = [
    ...[...crudo.versiculos.values()].map((x) => ({ x, tabla: 'versiculos', terminos: [x.terminoId], se: `versiculo:${x.terminoId}~${x.libro}.${x.capitulo}.${x.versiculo}`, como: x.otraForma ? 'otra' : 'misma' })),
    ...[...crudo.expresiones.values()].map((x) => ({ x, tabla: 'expresiones', terminos: [x.expresionId, x.palabraId], se: `expresion:${x.id}`, como: 'sí' })),
    ...[...crudo.capitulos.values()].map((x) => ({ x, tabla: 'capitulos', terminos: [], se: `capitulo:${x.id}`, como: 'sí' })),
  ]
  for (const { x, tabla, terminos, se, como } of sueltos) {
    const u = ultimo(d, sabe, `${tabla}:${x.id}`, { en: x.actualizadoEn, vivo: x.borradoEn === null })
    if (!u || !terminos.every(vivo)) continue
    // Las dos formas de un versículo, puestas en dos aparatos: se ve «misma».
    if (u.vida && r.get(se) !== como && !(como === 'otra' && r.get(se) === 'misma')) anotar('P17', `se pierde (${tabla})`, `${se}: lo último fue ponerlo (paso ${u.n + 1}) y se ve ${r.get(se) ?? 'sin él'}`)
    if (!u.vida && r.get(se) === como && !terminos.some((t) => recibe.has(t))) anotar('P16', `resucita (${tabla})`, `${se}: lo último fue quitarlo (paso ${u.n + 1}) y se ve`)
  }
  for (const x of crudo.familias.values()) {
    const u = ultimo(d, sabe, `familias:${x.id}`, { en: x.actualizadoEn, vivo: x.borradoEn === null })
    if (u?.vida && vivo(x.a) && vivo(x.b) && !r.get(`familia:${x.a}`)?.split(' ').includes(x.b)) anotar('P17', 'se pierde (familias)', `${x.a} y ${x.b} ya no son de la misma familia, y lo último fue juntarlos (paso ${u.n + 1})`)
  }
  return hallazgos
}

/**
 * P21. Con un solo aparato, una definición se ve solo donde el dueño la puso o la tocó a mano: en ese término, o en el que se quedó con lo
 * suyo al unirlos; y no, si la quitó después de un sitio en el que ya se veía. Devuelve las que se ven donde nadie las puso, o vuelven a
 * uno del que él las quitó. No mira lo guardado: solo lo que se ve y el diario.
 */
export function dondeNadieLaPuso(d: Diario, calculo: Calculo): string[] {
  const loUltimo = (clave: string): Apunte | undefined => d.hojas.get(clave)?.at(-1)
  const puestaEn = new Map<Id, Map<Id, Apunte>>()
  for (const clave of d.hojas.keys()) {
    if (!clave.startsWith('enlaces:')) continue
    const { definicionId, terminoId } = partirEnlace(clave.slice('enlaces:'.length))
    puestaEn.set(definicionId, (puestaEn.get(definicionId) ?? new Map<Id, Apunte>()).set(terminoId, loUltimo(clave)!))
  }
  /** Lo que se puso en `de` se ve en `en`, siguiendo a quién se unió cada uno. */
  const llega = (suyos: ReadonlyMap<Id, Apunte>, puesta: Apunte, de: Id, en: Id): boolean => {
    let [t, seVeDesde] = [de, puesta.fecha]
    for (;;) {
      const quitada = suyos.get(t)
      if (quitada?.vida === false && quitada.fecha >= seVeDesde) return false
      if (t === en) return true
      const union = loUltimo(`terminos:${t}`)
      if (union?.unidoA === undefined) return false
      ;[t, seVeDesde] = [union.unidoA, Math.max(seVeDesde, union.fecha)]
    }
  }
  return [...retrato(calculo).keys()].filter((k) => k.startsWith('en:')).flatMap((k) => {
    const { definicionId, terminoId } = partirEnlace(k.slice('en:'.length))
    const suyos = puestaEn.get(definicionId) ?? new Map<Id, Apunte>()
    // En la versión 1 tenía un solo término: de lo que ella dijo vale lo último.
    const enV1 = Math.max(...[...suyos.values()].map((x) => (x.version === 1 ? x.n : -1)))
    const laPuso = [...suyos].some(([t, x]) => x.vida === true && (x.version === 2 || x.n === enV1) && llega(suyos, x, t, terminoId))
    return laPuso ? [] : [`${definicionId} se ve en ${terminoId}, y nadie la puso ahí`]
  })
}

/** P7b. Lo guardado que no se ve en ningún sitio lo vació alguien viéndolo en la papelera, con esa misma existencia o una posterior. */
export function escondidasSinVaciar(d: Diario, crudo: Crudo, { visto }: Calculo): Hallazgo[] {
  return TABLAS.flatMap((tabla) =>
    [...crudo[tabla].values()].flatMap((f): Hallazgo[] => {
      if (visto[tabla].has(f.id) || (d.vaciadas.get(`${tabla}:${f.id}`) ?? -1) >= f.existeEn) return []
      return [{ propiedad: 'P7b', clase: `escondida sin que nadie la vaciara (${tabla})`, detalle: `${tabla}:${f.id} (${comoEsta(crudo, tabla, f.id)})`, admitida: false }]
    }),
  )
}
