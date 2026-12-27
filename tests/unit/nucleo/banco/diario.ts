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
import { cambiosDe, comoEsta } from './guardado'
import type { Paso } from './mundo'
import { retrato, seVe, situacion } from './retrato'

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
}
type Hoja = Map<string, Apunte[]>

export interface Diario {
  /** «terminos:t1», «definiciones:d1», «enlaces:d1~t1», «versiculos:…»… */
  readonly hojas: Hoja
  /** De cada ficha que alguien vació viéndola en la papelera, con qué existencia la vio. */
  readonly vaciadas: Map<string, number>
  /** Lo que se vació en un aparato con la versión 1: no sabe de listas ni de palabras compartidas. */
  readonly vaciadasEnV1: Set<string>
  /** Lo que ha escrito la versión 1 sin que el dueño lo tocara. */
  readonly escribioLaV1: Set<string>
}
export const diarioVacio = (): Diario => ({ hojas: new Map(), vaciadas: new Map(), vaciadasEnV1: new Set(), escribioLaV1: new Set() })

function apuntar(hojas: Hoja, clave: string, apunte: Apunte): void {
  hojas.set(clave, [...(hojas.get(clave) ?? []), apunte])
}

/** Apunta lo que el dueño ha hecho en este paso. Lo que se escribe de rebote no es un gesto suyo. */
export function apuntarPaso(d: Diario, paso: Paso): void {
  if (paso.que === 'gesto') apuntarGesto(d, paso)
  if (paso.que === 'gestoV1') apuntarEnV1(d, paso)
  // Al importar, la versión 1 repara: escribe fichas que el dueño no ha tocado, y con fecha de ahora.
  if (paso.que === 'importarEnV1') for (const tabla of TABLAS) for (const [id, f] of paso.despues[tabla]) if (paso.antes[tabla].get(id) !== f) d.escribioLaV1.add(`${tabla}:${id}`)
}

function apuntarGesto(d: Diario, { n, T: fecha, pedido: p, antes, ensayo }: Extract<Paso, { que: 'gesto' }>): void {
  const cambios = cambiosDe(antes.crudo, ensayo.crudo)
  if (cambios.length === 0) return
  const escritos = new Set(cambios.map((x) => `${x.tabla}:${x.id}`))
  for (const x of cambios) if (x.parte === 'apunte') apuntar(d.hojas, `${x.tabla}:${x.id}`, { n, fecha, vida: (x.despues as Suelto).borradoEn === null, version: 2 })
  const suyo = (clave: string, vida: boolean, mas: { unidoA?: Id } = {}): void => void (escritos.has(clave) && apuntar(d.hojas, clave, { n, fecha, vida, version: 2, ...mas }))
  const nuevas = (tabla: Tabla): Id[] => [...ensayo.crudo[tabla].keys()].filter((id) => !antes.crudo[tabla].has(id))
  // Una definición que se veía en un término sin estar puesta en él (devuelta, o llegada de otro que se le unió) puede quedar puesta.
  for (const x of cambios) {
    const l = x.despues as Enlace | undefined
    if (x.tabla === 'enlaces' && x.parte === 'existencia' && l?.borradoEn === null && retrato(antes.calculo).has(`en:${x.id}`)) apuntar(d.hojas, `enlaces:${x.id}`, { n, fecha: l.actualizadoEn, vida: true, version: 2 })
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
    case 'restaurar':
      return suyo(`${p.tabla}:${p.id}`, p.op === 'restaurar')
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
      // Lo que la papelera enseñaba, también lo que estaba en ella «en uso», con la existencia con la que lo enseñaba.
      for (const tabla of TABLAS) for (const f of (antes.crudo[tabla] as ReadonlyMap<Id, Registro>).values()) {
        const enUso = f.borradoEn !== null && antes.calculo.visto[tabla].has(f.id)
        if (enUso || antes.calculo.visto[tabla].get(f.id)?.borradoEn) d.vaciadas.set(`${tabla}:${f.id}`, Math.max(f.existeEn, d.vaciadas.get(`${tabla}:${f.id}`) ?? 0))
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
      const apunte: Apunte = { n, fecha: f.actualizadoEn, vida: f.borradoEn === null ? true : suya ? false : null, version: 1 }
      const vaOVuelve = era !== undefined && (era.borradoEn === null) !== (f.borradoEn === null)
      if (suya || vaOVuelve || !era) apuntar(d.hojas, `${tabla}:${f.id}`, apunte)
      else d.escribioLaV1.add(`${tabla}:${f.id}`)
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
 * Lo último que se hizo con algo, entre lo que sabe el aparato y ha llegado entero. A igual fecha vale quitarla; y si dos aparatos la
 * mandaron a la papelera y la unieron a otra en el mismo instante, lo que quedó guardado (`unidoA`), que solo puede ser uno.
 */
function ultimo(d: Diario, sabe: ReadonlySet<number>, clave: string, guardadoEn: number, unidoA?: Id): Apunte | undefined {
  const peso = (x: Apunte): number => (x.vida ? 0 : x.unidoA === unidoA ? 2 : 1)
  return (d.hojas.get(clave) ?? [])
    .filter((x) => sabe.has(x.n) && x.fecha <= guardadoEn)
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
      const guardada = crudo[tabla].get(id) as { unidoA?: Id } | undefined
      return ultimo(d, sabe, `${tabla}:${id}`, existenciaEn(crudo, tabla, id), (guardada ?? crudo.marcas.get(id))?.unidoA)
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
    const u = ultimo(d, sabe, `enlaces:${l.id}`, Math.max(l.actualizadoEn, suyo?.en ?? 0))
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

/** P16 y P17: lo que se ve en un aparato es lo último que hizo el dueño, hasta donde sabe el aparato. */
export function contraElDiario(d: Diario, sabe: ReadonlySet<number>, crudo: Crudo, calculo: Calculo): Hallazgo[] {
  const r = retrato(calculo)
  const hallazgos: Hallazgo[] = []
  const { ficha: deLaFicha, enlace } = crearLector(d, sabe, crudo)
  const vaciadaEnV1 = (tabla: Tabla, id: Id): boolean => d.vaciadasEnV1.has(`${tabla}:${id}`) && ['tapada', 'vaciada'].includes(comoEsta(crudo, tabla, id))
  /** Lo guardado es posterior al último gesto con ella: solo lo escribe la versión 1, al unir, al reparar o al llevársela con otra. */
  const laEscribioLaV1 = (tabla: Tabla, id: Id, u: Apunte): boolean => d.escribioLaV1.has(`${tabla}:${id}`) && existenciaEn(crudo, tabla, id) > u.fecha
  const porQue = (fichas: [Tabla, Id, Apunte][]): string =>
    fichas.some(([tabla, id]) => vaciadaEnV1(tabla, id)) ? LA_VACIO : fichas.some(([tabla, id, u]) => laEscribioLaV1(tabla, id, u)) ? YA_LA_ESCRIBIO : ''

  // P16. Lo último fue quitarla: no se ve viva. «En uso» no es viva, pero una definición no puede estarlo.
  for (const tabla of TABLAS) {
    for (const ficha of crudo[tabla].values()) {
      const u = deLaFicha(tabla, ficha.id)
      if (u?.vida !== false || situacion(r, `${tabla}:${ficha.id}`) !== 'viva') continue
      const reescrita = laEscribioLaV1(tabla, ficha.id, u)
      hallazgos.push({ propiedad: 'P16', clase: `resucita (${tabla})${reescrita ? YA_LA_ESCRIBIO : ''}`, detalle: `${tabla}:${ficha.id}: lo último fue quitarla (paso ${u.n + 1}) y se ve viva`, admitida: reescrita })
    }
  }

  // P17. La definición, el enlace y el término: lo último de cada uno fue de vida, y se ve en él. Si el término se unió a otro, en ese otro.
  for (const l of crudo.enlaces.values()) {
    const def = deLaFicha('definiciones', l.definicionId)
    const puesta = enlace(l)
    if (!def?.vida || !puesta?.vida) continue
    const camino = [l.terminoId]
    let t = deLaFicha('terminos', l.terminoId)
    const apuntes = [def, puesta, t]
    while (t && t.vida === false && t.unidoA !== undefined && !camino.includes(t.unidoA)) {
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
    const motivo = l.borradoEn !== null && puesta.version === 1 ? LA_QUITO : porQue([['definiciones', l.definicionId, def], ...terminos])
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
      if (!u?.vida || seVe(r, `${tabla}:${ficha.id}`)) continue
      const obra = 'obraId' in ficha ? deLaFicha('obras', ficha.obraId) : undefined
      if (tabla === 'ediciones' && !obra?.vida) continue
      const motivo = porQue([[tabla, ficha.id, u], ...('obraId' in ficha && obra ? [['obras', ficha.obraId, obra] as [Tabla, Id, Apunte]] : [])])
      hallazgos.push({ propiedad: 'P17', clase: `se pierde (${tabla})${motivo}`, detalle: `${tabla}:${ficha.id}: lo último fue de vida (paso ${u.n + 1}) y ${situacion(r, `${tabla}:${ficha.id}`)}`, admitida: motivo !== '' })
    }
  }
  return hallazgos
}

/** P16 y P17 de lo que se pone y se quita: enlaces, versículos, familias, expresiones y capítulos. */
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
    const u = ultimo(d, sabe, `${tabla}:${x.id}`, x.actualizadoEn)
    if (!u || !terminos.every(vivo)) continue
    // Las dos formas de un versículo, puestas en dos aparatos: se ve «misma».
    if (u.vida && r.get(se) !== como && !(como === 'otra' && r.get(se) === 'misma')) anotar('P17', `se pierde (${tabla})`, `${se}: lo último fue ponerlo (paso ${u.n + 1}) y se ve ${r.get(se) ?? 'sin él'}`)
    if (!u.vida && r.get(se) === como && !terminos.some((t) => recibe.has(t))) anotar('P16', `resucita (${tabla})`, `${se}: lo último fue quitarlo (paso ${u.n + 1}) y se ve`)
  }
  for (const x of crudo.familias.values()) {
    const u = ultimo(d, sabe, `familias:${x.id}`, x.actualizadoEn)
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
