/**
 * El diario de lo que ha hecho el dueño, para saber qué tendría que verse sin mirar cómo lo decide el núcleo: de cada cosa vale lo
 * último que se hizo con ella, por la fecha que llevó el gesto. Con él se comprueba que nada resucita (P16), que nada se pierde (P17)
 * y que todo lo que no se ve se vació a sabiendas (P7b).
 *
 * Un aparato solo responde de los gestos de los que tiene noticia: los suyos y los que traían las copias que ha importado.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Apunte as Suelto, Calculo, Crudo, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import type { Definicion as DefinicionV1 } from '../../../datos/v1/codigo/dominio/tipos'
import { vista } from '../../../../src/datos/nucleo/vista'
import { cambiosDe, comoEsta, fechaMayor } from './guardado'
import { LE_FALTAN_FILAS, type Paso } from './mundo'
import { retrato, seVe, situacion } from './retrato'
import { loQueSeVaciaSolo } from './segun-las-reglas'

export interface Apunte {
  /** Su puesto en la historia. */
  n: number
  fecha: number
  /**
   * Lo que hizo con ella: darle vida (crearla, corregirla, restaurarla, ponerla) o quitarla (mandarla a la papelera, unirla a otra). Null,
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
   * o con un documento que no existe. Es lo último que el dueño dijo de ella: no vuelve aunque eso vuelva.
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
  /** De qué gestos tenía noticia, al hacer cada uno, el aparato que lo hizo. */
  readonly sabia: Map<number, ReadonlySet<number>>
}
export const diarioVacio = (): Diario => ({ hojas: new Map(), vaciadas: new Map(), vaciadasEnV1: new Set(), escribioLaV1: new Map(), sabia: new Map() })

function apuntar(hojas: Hoja, clave: string, apunte: Apunte): void {
  hojas.set(clave, [...(hojas.get(clave) ?? []), apunte])
}

/** Apunta lo que el dueño ha hecho en este paso. Lo que se escribe de rebote no es un gesto suyo. `sabe`: de qué tiene noticia ese aparato. */
export function apuntarPaso(d: Diario, paso: Paso, sabe?: ReadonlySet<number>): void {
  if (sabe) d.sabia.set(paso.n, sabe)
  if (paso.que === 'gesto') apuntarGesto(d, paso)
  if (paso.que === 'gestoV1') apuntarEnV1(d, paso)
  // Al importar, la versión 1 repara: escribe fichas que el dueño no ha tocado, y con fecha de ahora.
  if (paso.que === 'importarEnV1') for (const tabla of TABLAS) for (const [id, f] of paso.despues[tabla]) if (paso.antes[tabla].get(id) !== f) laEscribio(d, `${tabla}:${id}`, f.actualizadoEn)
}
const laEscribio = (d: Diario, clave: string, fecha: number): void => void d.escribioLaV1.set(clave, Math.max(fecha, d.escribioLaV1.get(clave) ?? 0))

function apuntarGesto(d: Diario, { n, T: fecha, pedido: p, antes, ensayo }: Extract<Paso, { que: 'gesto' }>): void {
  const cambios = cambiosDe(antes.crudo, ensayo.crudo)
  if (cambios.length === 0) return
  const escritos = new Set(cambios.map((x) => `${x.tabla}:${x.id}`))
  for (const x of cambios) if (x.parte === 'apunte') apuntar(d.hojas, `${x.tabla}:${x.id}`, { n, fecha, vida: (x.despues as Suelto).borradoEn === null, version: 2 })
  const suyo = (clave: string, vida: boolean, mas: Pick<Apunte, 'unidoA' | 'trae'> = {}): void => void (escritos.has(clave) && apuntar(d.hojas, clave, { n, fecha, vida, version: 2, ...mas }))
  const nuevas = (tabla: Tabla): Id[] => [...ensayo.crudo[tabla].keys()].filter((id) => !antes.crudo[tabla].has(id))
  // Una definición que se veía en un término sin estar puesta en él (devuelta, o llegada de otro que se le unió) puede quedar puesta. Y la
  // que llegaba de otro y seguía con el suyo sin verse, porque está «en uso»: si se le quita la marca, se escribe entera igual (apartado 3).
  // También la que llega de otro y está en la papelera: al restaurarla, si en el que queda ya se ve otra preferida, su «no» se escribe entero.
  const llegaba = (l: Enlace): boolean =>
    [...antes.crudo.enlaces.values()].some((o) => o.definicionId === l.definicionId && o.borradoEn === null && antes.calculo.derivado.destino.get(o.terminoId) === l.terminoId)
  for (const x of cambios) {
    const l = x.despues as Enlace | undefined
    if (x.tabla !== 'enlaces' || x.parte !== 'existencia' || l?.borradoEn !== null) continue
    if (retrato(antes.calculo).has(`en:${x.id}`) || seguiaConElSinVerse(antes, l) || llegaba(l)) apuntar(d.hojas, `enlaces:${x.id}`, { n, fecha: l.actualizadoEn, vida: true, version: 2 })
  }
  switch (p.op) {
    case 'crear':
    case 'corregir': {
      const id = p.op === 'crear' ? (nuevas(p.tabla)[0] ?? p.id) : p.id
      suyo(`${p.tabla}:${id}`, true)
      if (!p.en) return
      for (const l of ensayo.crudo.enlaces.values()) if (l.definicionId === id && l.actualizadoEn === fecha) suyo(`enlaces:${l.id}`, l.terminoId in p.en)
      return
    }
    case 'mandar':
      return suyo(`${p.tabla}:${p.id}`, false)
    case 'restaurar': {
      const seFueEn = antes.crudo[p.tabla].get(p.id)?.existeEn
      const deEl = (tabla: Tabla): Id[] => [...antes.crudo[tabla].values()].filter((f) => f.existeEn === seFueEn && d.hojas.get(`${tabla}:${f.id}`)?.some((x) => x.fecha === seFueEn && x.con === `${p.tabla}:${p.id}`)).map((f) => f.id)
      return suyo(`${p.tabla}:${p.id}`, true, { trae: [...deEl('definiciones'), ...deEl('ediciones')] })
    }
    case 'unir':
      suyo(`${p.tabla}:${p.queda}`, true)
      for (const id of p.otros) suyo(`${p.tabla}:${id}`, false, p.tabla === 'terminos' ? { unidoA: p.queda } : {})
      return
    case 'terminos':
      suyo(`definiciones:${p.id}`, true)
      for (const t of p.poner) suyo(`enlaces:${p.id}~${t}`, true)
      for (const t of p.quitar) suyo(`enlaces:${p.id}~${t}`, false)
      return
    case 'preferida':
      suyo(`definiciones:${p.id}`, true)
      return suyo(`enlaces:${p.id}~${p.termino}`, true)
    case 'crearTerminos': // también restaura uno que estuviera en uso, si se llama igual
      for (const clave of escritos) if (clave.startsWith('terminos:')) suyo(clave, true)
      return
    case 'vaciar': {
      // Lo que la papelera enseñaba, con la existencia con la que lo enseñaba. Lo que estaba «en uso» no se vacía: sigue en uso.
      const solas = loQueSeVaciaSolo(antes)
      for (const tabla of TABLAS) for (const f of (antes.crudo[tabla] as ReadonlyMap<Id, Registro>).values()) {
        const clave = `${tabla}:${f.id}`
        if (!antes.calculo.visto[tabla].get(f.id)?.borradoEn) continue
        d.vaciadas.set(clave, Math.max(f.existeEn, d.vaciadas.get(clave) ?? 0))
        // Vaciar no pone fecha nueva: vale contra lo que se le había hecho hasta la existencia con la que se veía, y no contra lo de después.
        const con = solas.get(clave)
        if (con) apuntar(d.hojas, clave, { n, fecha: f.existeEn, vida: false, version: 2, vaciadaCon: con.map(([suTabla, id]) => `${suTabla}:${id}`) })
      }
    }
  }
}

/** La definición se vería en ese término si se restaurara: él está «en uso» y enseña solo lo que lo hace necesario (apartado 2, c). */
function seguiaConElSinVerse({ crudo, calculo }: { crudo: Crudo; calculo: Calculo }, l: Enlace): boolean {
  const t = crudo.terminos.get(l.terminoId)
  if (!t || situacion(retrato(calculo), `terminos:${l.terminoId}`) !== 'en uso') return false
  const restaurado = vista({ ...crudo, terminos: new Map(crudo.terminos).set(l.terminoId, { ...t, existeEn: fechaMayor(crudo) + 1, borradoEn: null }) })
  return retrato(restaurado).has(`en:${l.id}`)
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
  /** Es una de las dos excepciones decididas el 31-12 (apartado 12): se admite solo en una historia con más de un aparato. */
  conVariosAparatos?: true
}
/** La primera de las dos excepciones decididas a P17 (apartado 12, caso A8). Solo se admite si hay más de un aparato. */
export const SE_VACIO_SOLA = ', porque se vació sola en un aparato, que la veía en la papelera con algo «en uso», y en otro, sin saberlo, eso seguía vivo'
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
  /**
   * Lo que se vació sola no vuelve con lo suyo: quien lo restaura después lo sabe, y quien la vació sabía dónde estaba puesta. Solo se
   * esperaba verla si, sin saber el uno del otro, en un aparato se vació y en otro se le dio vida a una de sus palabras, o se le puso.
   */
  const sinSaberlo = (vaciada: Apunte, otro: Apunte | undefined): boolean => otro !== undefined && !d.sabia.get(otro.n)?.has(vaciada.n) && !d.sabia.get(vaciada.n)?.has(otro.n)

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
  for (const l of crudo.enlaces.values()) {
    const def = deLaFicha('definiciones', l.definicionId)
    const puesta = enlace(l)
    let t = deLaFicha('terminos', l.terminoId)
    if (!def || !(def.vaciadaCon ?? def.vida ?? t?.trae?.includes(l.definicionId)) || !puesta?.vida) continue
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
    if (!t?.vida || (def.vaciadaCon && !apuntes.slice(1).some((x) => sinSaberlo(def, x)))) continue
    const donde = camino[camino.length - 1]!
    // Si alguna vez se quitó de alguno de los siguientes, puede que lo quitado tape a lo que llega: no se mira aquí.
    if (camino.slice(1).some((x) => (d.hojas.get(`enlaces:${l.definicionId}~${x}`) ?? []).some((y) => y.vida === false))) continue
    if (r.has(`en:${l.definicionId}~${donde}`)) continue
    const terminos = camino.map((x): [Tabla, Id, Apunte] => ['terminos', x, deLaFicha('terminos', x)!])
    const motivo = def.vaciadaCon ? SE_VACIO_SOLA : l.borradoEn !== null && puesta.version === 1 ? LA_QUITO : seQuedoSola(d, sabe, def) ? SE_QUEDO_SOLA : porQue([['definiciones', l.definicionId, def], ...terminos])
    hallazgos.push({
      propiedad: 'P17',
      clase: def.vaciadaCon ? `se pierde${motivo}` : `${camino.length > 1 ? 'se pierde al unir' : 'se pierde'}${motivo}`,
      detalle: `${l.definicionId} tenía que verse en ${donde} (pasos ${apuntes.map((x) => x!.n + 1).join(', ')}): la definición ${situacion(r, `definiciones:${l.definicionId}`)}, el término ${situacion(r, `terminos:${donde}`)}`,
      admitida: motivo !== '',
      ...(def.vaciadaCon && { conVariosAparatos: true as const }),
    })
  }
  // Lo mismo, de documentos, ediciones y autores: si lo último fue de vida, se ve. Una edición, si lo último de su obra también lo fue.
  for (const tabla of ['terminos', 'autores', 'obras', 'ediciones'] as const) {
    for (const ficha of crudo[tabla].values()) {
      const u = deLaFicha(tabla, ficha.id)
      const obra = 'obraId' in ficha ? deLaFicha('obras', ficha.obraId) : undefined
      if (!u || !(u.vaciadaCon ? sinSaberlo(u, obra) : (u.vida ?? obra?.trae?.includes(ficha.id))) || seVe(r, `${tabla}:${ficha.id}`)) continue
      if (tabla === 'ediciones' && !obra?.vida) continue
      const motivo = u.vaciadaCon ? SE_VACIO_SOLA : seQuedoSola(d, sabe, u) ? SE_QUEDO_SOLA : porQue([[tabla, ficha.id, u], ...('obraId' in ficha && obra ? [['obras', ficha.obraId, obra] as [Tabla, Id, Apunte]] : [])])
      hallazgos.push({
        propiedad: 'P17',
        clase: u.vaciadaCon ? `se pierde${motivo}` : `se pierde (${tabla})${motivo}`,
        detalle: `${tabla}:${ficha.id}: lo último fue de vida (paso ${u.n + 1}) y ${situacion(r, `${tabla}:${ficha.id}`)}`,
        admitida: motivo !== '',
        ...(u.vaciadaCon && { conVariosAparatos: true as const }),
      })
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

/** P7b. Lo guardado que no se ve en ningún sitio lo vació alguien viéndolo en la papelera, con esa misma existencia o una posterior. */
export function escondidasSinVaciar(d: Diario, crudo: Crudo, { visto }: Calculo): Hallazgo[] {
  return TABLAS.flatMap((tabla) =>
    [...crudo[tabla].values()].flatMap((f): Hallazgo[] => {
      if (visto[tabla].has(f.id) || (d.vaciadas.get(`${tabla}:${f.id}`) ?? -1) >= f.existeEn) return []
      return [{ propiedad: 'P7b', clase: `escondida sin que nadie la vaciara (${tabla})`, detalle: `${tabla}:${f.id} (${comoEsta(crudo, tabla, f.id)})`, admitida: false }]
    }),
  )
}
