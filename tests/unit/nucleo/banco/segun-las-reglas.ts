/**
 * P6. La vista, dicha otra vez: las reglas del apartado 2 de DATOS-v2.md, escritas aquí de seguido y sin mirar cómo las hace el núcleo,
 * para comparar lo que sale. Los puntos a) y b), en uniones-segun-las-reglas.ts.
 */
import { clave } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Crudo, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import { comoEsta, conEsoTapado, unaVez } from './guardado'
import { retrato, situacion } from './retrato'
import type { Momento } from './sorpresas'
import { dondeAcaba, elMayor, llevaLaMarca, unionesSegunLasReglas, type EnSuSitio } from './uniones-segun-las-reglas'

/** Con qué se va cada ficha: una definición, con sus términos; una edición, con su documento. */
type Suyos = [Tabla, Id][]

/**
 * De cada cosa que se ve, cómo se ve, con las claves del retrato. De las fichas, solo si están vivas, «en uso» o en la papelera. Y de las
 * que no se han borrado y la papelera enseña con lo suyo, con qué.
 */
const loQueDicenLasReglas = unaVez(decirLasReglas)

function decirLasReglas(crudo: Crudo): { se: Map<string, string>; conLoSuyo: Map<string, Suyos> } {
  const se = new Map<string, string>()
  const enLaPapeleraCon = new Map<string, Suyos>()
  const uniones = unionesSegunLasReglas(crudo)
  const viva = (tabla: Tabla, id: Id): boolean => comoEsta(crudo, tabla, id) === 'viva' || (tabla === 'terminos' && uniones.cabezas.has(id))
  const consta = (tabla: Tabla, id: Id | null): id is Id => id !== null && crudo[tabla].has(id)
  /** Desde cuándo no está viva. */
  const borrada = (tabla: Tabla, id: Id): number =>
    ({ papelera: crudo[tabla].get(id)?.existeEn, tapada: crudo.marcas.get(id)?.actualizadoEn, vaciada: crudo.marcas.get(id)?.actualizadoEn, viva: undefined, ausente: undefined })[comoEsta(crudo, tabla, id)] ?? -Infinity
  const enUso = new Set<string>()
  const pedir = (tabla: Tabla, id: Id): void => void (viva(tabla, id) || enUso.add(`${tabla}:${id}`))
  const seVe = (tabla: Tabla, id: Id): boolean => viva(tabla, id) || enUso.has(`${tabla}:${id}`)
  /** Una que no se ha borrado, pero lo suyo sí: está en la papelera, a no ser que el dueño la viera allí y la vaciara con ello. */
  const conLoSuyo = (tabla: Tabla, ficha: Registro, suyos: Suyos): string => {
    const enLaPapelera = suyos.some(([suTabla, id]) => comoEsta(crudo, suTabla, id) === 'papelera')
    const vaciadaConEllo = suyos.some(([suTabla, id]) => borrada(suTabla, id) > -Infinity && (crudo.marcas.get(id)?.con?.[ficha.id] ?? -1) >= ficha.existeEn)
    if (!enLaPapelera && vaciadaConEllo) return 'no se ve'
    enLaPapeleraCon.set(`${tabla}:${ficha.id}`, suyos)
    return 'papelera'
  }

  // Dónde está puesta cada definición. Si no le queda ninguno puesto, se le devuelve el último, y vuelve sin la marca de preferida: se
  // había quitado con él.
  const sitios = [...crudo.definiciones.values()].filter((d) => comoEsta(crudo, 'definiciones', d.id) === 'viva').map((d) => {
    const suyos = uniones.enlacesDe(d).map(({ a, terminos, puesto }) => ({ l: a, t: terminos[0]!, puesto }))
    const quedan = suyos.filter((x) => x.puesto)
    const devuelto = elMayor(suyos, (x) => [Number(viva('terminos', x.t)), x.l.borradoEn ?? x.l.actualizadoEn, x.t])
    const puestos = quedan.length > 0 ? quedan : [{ ...devuelto, l: { ...devuelto.l, preferida: false } }]
    const sinVida = puestos.filter((x) => !viva('terminos', x.t))
    const tieneUnoVivo = sinVida.length < puestos.length
    const ultima = Math.max(...sinVida.map((x) => borrada('terminos', x.t)))
    // Sin ningún término vivo, hay prueba si alguien siguió con ella después de borrar el último de los suyos, y entonces los saca de la
    // papelera. Con uno vivo no saca a ninguno, y en otro que esté «en uso» solo aparece si se le puso después de borrarlo: cuenta la fecha
    // del enlace y no la suya, que cambia con solo corregirle una nota.
    // Y si tiene alguno en la papelera sin vaciar, no saca a los que se vaciaron, ni por su fecha ni por la del enlace: se ve en los otros, y
    // una palabra vaciada no vuelve «en uso» por ella (caso A1). Uno sin ficha y sin marca sí: nadie lo vació.
    const hayUnoEnLaPapelera = sinVida.some((x) => comoEsta(crudo, 'terminos', x.t) === 'papelera')
    const noLePide = (x: (typeof sinVida)[number]): boolean => hayUnoEnLaPapelera && ['tapada', 'vaciada'].includes(comoEsta(crudo, 'terminos', x.t))
    const piden = tieneUnoVivo ? [] : sinVida.filter((x) => !noLePide(x) && Math.max(x.l.actualizadoEn, d.existeEn) > ultima)
    const conPrueba = sinVida.filter((x) => (tieneUnoVivo || (piden.length > 0 && noLePide(x)) ? x.l.actualizadoEn > borrada('terminos', x.t) : piden.includes(x)))
    for (const x of piden) pedir('terminos', x.t)
    return { d, puestos, posibles: puestos.filter((x) => !sinVida.includes(x) || conPrueba.includes(x)), piden }
  })
  // Un versículo de después de borrar el término también lo hace necesario, y una expresión.
  const deDespues = (en: number, t: Id): boolean => viva('terminos', t) || en > borrada('terminos', t)
  const puestos = <A,>(suyos: ReadonlyMap<string, EnSuSitio<A>>) => [...suyos].filter(([, x]) => x.puesto).map(([k, x]) => ({ k, ...x }))
  const [losVersiculos, lasExpresiones] = [puestos(uniones.versiculos), puestos(uniones.expresiones)]
  const seVen = <X extends { a: { actualizadoEn: number }; terminos: readonly Id[] }>(suyos: X[]): X[] => suyos.filter((x) => x.terminos.every((t) => deDespues(x.a.actualizadoEn, t)))
  const versiculos = seVen(losVersiculos)
  for (const t of versiculos.flatMap((x) => x.terminos)) pedir('terminos', t)
  // A un término vaciado no lo devuelve una expresión: si a estas alturas no se ve por otra cosa, no se ven ni él ni ella, y ella no pide
  // tampoco al otro. Al que está en la papelera sin vaciar, sí.
  const niSeVeNiSeVera = (t: Id): boolean => !seVe('terminos', t) && ['tapada', 'vaciada'].includes(comoEsta(crudo, 'terminos', t))
  const expresiones = seVen(lasExpresiones).filter((x) => !x.terminos.some(niSeVeNiSeVera))
  for (const t of expresiones.flatMap((x) => x.terminos)) pedir('terminos', t)
  for (const { k, a } of versiculos) {
    const donde = `versiculo:${k.replace(/~otra$/, '')}`
    if (se.get(donde) !== 'misma') se.set(donde, a.otraForma ? 'otra' : 'misma')
  }
  for (const { k } of expresiones) se.set(`expresion:${k}`, 'sí')

  // De un término «en uso» sin ficha se recuerda el nombre que le dio el último enlace que lo pide; y lo suyo de antes de borrarlo, no se ve.
  const ocultar = (t: Id, apunte: string): void => void (enUso.has(`terminos:${t}`) && se.set(`oculto:${t} ${apunte}`, 'sí'))
  for (const t of [...enUso].filter((k) => k.startsWith('terminos:')).map((k) => k.slice('terminos:'.length))) {
    const quienes = sitios.flatMap((x) => x.piden.filter((y) => y.t === t))
    const ultimo = quienes.length > 0 ? elMayor(quienes, ({ l }) => [l.actualizadoEn, l.definicionId]) : undefined
    if (!consta('terminos', t)) se.set(`nombre:${t}`, ultimo?.l.nombre || 'Término sin nombre (recuperado)')
  }
  for (const t of uniones.cabezas) if (!consta('terminos', t)) se.set(`nombre:${t}`, 'Término sin nombre (recuperado)')
  for (const { d, puestos, posibles } of sitios) {
    if (posibles.some((x) => seVe('terminos', x.t))) for (const x of puestos) if (!posibles.includes(x)) ocultar(x.t, `enlaces:${d.id}~${x.t}`)
  }
  for (const [tabla, suyos] of [['versiculos', losVersiculos], ['expresiones', lasExpresiones]] as const) {
    for (const x of suyos) for (const t of x.terminos) if (!deDespues(x.a.actualizadoEn, t)) ocultar(t, `${tabla}:${x.k}`)
  }

  // Las definiciones, en los términos que se ven; y lo que usan, que tiene que verse.
  const grupos = new Map<string, { l: Enlace; donde: string }[]>()
  const usadas = new Set<Id>()
  for (const { d, puestos, posibles } of sitios) {
    const ven = posibles.filter((x) => seVe('terminos', x.t))
    if (ven.length === 0) {
      se.set(`definiciones:${d.id}`, conLoSuyo('definiciones', d, puestos.map((x) => ['terminos', x.t])))
      continue
    }
    se.set(`definiciones:${d.id}`, 'viva')
    for (const { l, t } of ven) {
      const [donde, grupo] = [`en:${d.id}~${t}`, `${t} ${clave(d.acepcion)}`]
      se.set(donde, 'sí')
      if (l.preferida) grupos.set(grupo, [...(grupos.get(grupo) ?? []), { l, donde }])
    }
    if (!consta('obras', d.obraId)) continue
    pedir('obras', d.obraId)
    if (!consta('ediciones', d.edicionId) || crudo.ediciones.get(d.edicionId)!.obraId !== d.obraId) continue
    pedir('ediciones', d.edicionId)
    usadas.add(d.edicionId)
  }
  // De las preferidas de un término y una acepción, la que se marcó más tarde.
  for (const marcadas of grupos.values()) se.set(elMayor(marcadas, ({ l }) => [l.preferidaEn, l.segunV1 ?? -1, l.definicionId]).donde, 'preferida')

  // Los documentos: también los pide una edición que se tocó después de borrar el suyo. Los autores, los documentos que se ven.
  const ediciones = [...crudo.ediciones.values()].filter((e) => viva('ediciones', e.id))
  const tocadasDespues = new Set(ediciones.filter((e) => consta('obras', e.obraId) && e.existeEn > borrada('obras', e.obraId)).map((e) => e.id))
  for (const e of ediciones) if (tocadasDespues.has(e.id)) pedir('obras', e.obraId)
  for (const o of crudo.obras.values()) if (seVe('obras', o.id)) for (const id of [o.autorId, o.promulgadoPorId]) if (consta('autores', id)) pedir('autores', id)
  // Con un documento que no está vivo, aunque se vea «en uso», solo se ven las ediciones que usa una definición que se ve y las de después
  // de borrarlo. Las demás siguen con él: en la papelera o, si el dueño las vació con él, en ningún sitio; y vuelven al restaurarlo.
  for (const e of ediciones) {
    const conEl = viva('obras', e.obraId) || usadas.has(e.id) || tocadasDespues.has(e.id)
    se.set(`ediciones:${e.id}`, conEl ? 'viva' : conLoSuyo('ediciones', e, [['obras', e.obraId]]))
  }

  // La familia: todos los que se alcanzan de lazo en lazo. Uno que no está vivo une a los demás, pero no sale.
  const lazos = puestos(uniones.familias).map((x) => x.terminos)
  for (const t of new Set(lazos.flat())) {
    const alcanza = new Set([t])
    for (const x of alcanza) for (const lazo of lazos) if (lazo.includes(x)) for (const y of lazo) alcanza.add(y)
    const otros = [...alcanza].filter((x) => x !== t && viva('terminos', x)).sort()
    if (viva('terminos', t) && otros.length > 0) se.set(`familia:${t}`, otros.join(' '))
  }
  for (const x of crudo.capitulos.values()) if (x.borradoEn === null) se.set(`capitulo:${x.id}`, 'sí')

  for (const t of uniones.cabezas) se.set(`terminos:${t}`, 'en uso')
  for (const tabla of TABLAS) {
    for (const id of [...crudo[tabla].keys(), ...[...enUso].filter((k) => k.startsWith(`${tabla}:`)).map((k) => k.slice(tabla.length + 1))]) {
      const k = `${tabla}:${id}`
      if (!se.has(k)) se.set(k, enUso.has(k) ? 'en uso' : { viva: 'viva', papelera: 'papelera', tapada: 'no se ve', vaciada: 'no se ve', ausente: 'no se ve' }[comoEsta(crudo, tabla, id)])
    }
  }
  return { se, conLoSuyo: enLaPapeleraCon }
}

/** Lo que no se ha borrado y la papelera enseña con lo suyo («definiciones:d1», «ediciones:e1»), y con qué: es lo que se vacía con ello. */
export const loQueSeVaConLoSuyo = (crudo: Crudo): ReadonlyMap<string, Suyos> => loQueDicenLasReglas(crudo).conLoSuyo

/** Las fichas que la papelera enseña, según las reglas: las borradas que nada usa y las que siguen con lo suyo. Es lo que quita «Vaciar». */
export const loQueEnsenaLaPapelera = (crudo: Crudo): string[] => [...loQueDicenLasReglas(crudo).se].filter(([, como]) => como === 'papelera').map(([k]) => k)

/**
 * De eso, lo que «Vaciar» quita con su propia marca (apartado 4): lo que la papelera enseña con algo suyo que está en ella en lo guardado y
 * se ve «en uso» (eso no se marca, y sin su marca lo suyo seguiría en la papelera), y la edición de un documento que no existe. Lo que se
 * enseña con el letrero, porque todo lo suyo ya se vació, no: va a las listas de las marcas que había, aunque algo de eso se vea «en uso».
 * Qué está «en uso» también lo dicen las reglas, y no la vista del núcleo: si él se equivocara, lo que vacía no cuadraría con esto.
 */
export function loQueSeVaciaSolo({ crudo }: Pick<Momento, 'crudo'>): Map<string, Suyos> {
  const { se, conLoSuyo } = loQueDicenLasReglas(crudo)
  const sola = (k: string, [tabla, id]: Suyos[number]): boolean => {
    const como = comoEsta(crudo, tabla, id)
    return (como === 'papelera' && se.get(`${tabla}:${id}`) === 'en uso') || (como === 'ausente' && k.startsWith('ediciones:'))
  }
  return new Map([...conLoSuyo].filter(([k, suyos]) => se.get(k) === 'papelera' && suyos.some((x) => sola(k, x))))
}

/**
 * Lo que se ve como se ve solo por esas fichas (apartado 12, P14): con ellas vaciadas, las reglas ya no lo enseñan, o lo enseñan de otra
 * manera. Es lo «en uso» que solo piden ellas, la edición de un documento que no está vivo que solo usa una de ellas, y la definición que
 * no es la preferida porque lo es una de ellas. Lo que ni con ellas ni sin ellas se ve vivo no cuenta: sigue donde estaba.
 */
export function loQueSoloSeVePor(crudo: Crudo, esas: ReadonlySet<string>): Set<string> {
  const [con, sin] = [loQueDicenLasReglas(crudo).se, decirLasReglas(conEsoTapado(crudo, esas)).se]
  const vivo = (como: string | undefined): boolean => como !== undefined && !['papelera', 'no se ve'].includes(como)
  return new Set([...con.keys(), ...sin.keys()].filter((k) => con.get(k) !== sin.get(k) && (vivo(con.get(k)) || vivo(sin.get(k)))))
}

/** Donde solo puede haber una preferida: el término en el que se ve lo de ese (el que queda, si se unió a otro) y la acepción. */
export const grupoDe = (crudo: Crudo, definicion: Id, termino: Id): string => `${dondeAcaba(crudo, termino)} «${clave(crudo.definiciones.get(definicion)?.acepcion ?? '')}»`

/** Una definición marcada como preferida en lo guardado, y dónde. */
export interface Marcada {
  definicion: Id
  /** En el que lleva la marca: lo suyo puede verse en otro, al que se unió. */
  termino: Id
  grupo: string
  /** La marcó la versión 1, y en la 2 no se ha dicho nada de esa marca. */
  soloEnLaV1: boolean
}

/**
 * ¿Se cuenta con esa definición en ese término? Si se ve, aunque sea en la papelera; o si se vació con él y él se sigue viendo, porque lo usa
 * otra: volvería con él al restaurarlo. De lo demás que está vaciado, que no se ve de ninguna manera, no se sabe nada (apartado 3).
 */
export function seCuentaConElla(crudo: Crudo, definicion: Id, termino: Id): boolean {
  const { se } = loQueDicenLasReglas(crudo)
  if ((se.get(`definiciones:${definicion}`) ?? 'no se ve') !== 'no se ve') return true
  return comoEsta(crudo, 'definiciones', definicion) === 'viva' && ['viva', 'en uso'].includes(se.get(`terminos:${dondeAcaba(crudo, termino)}`) ?? 'no se ve')
}

/**
 * Las marcadas con las que se cuenta, se vea su marca o no: la de una que se fue con su término, la que él tiene sin enseñar porque está «en
 * uso», la que se vació con él y volvería con él, la que otra le tapa (apartado 3).
 */
export const marcadasGuardadas = (crudo: Crudo): Marcada[] =>
  [...crudo.enlaces.values()]
    .filter((l) => l.borradoEn === null && llevaLaMarca(crudo, l) && crudo.definiciones.has(l.definicionId) && seCuentaConElla(crudo, l.definicionId, l.terminoId))
    .map((l) => ({ definicion: l.definicionId, termino: l.terminoId, grupo: grupoDe(crudo, l.definicionId, l.terminoId), soloEnLaV1: l.preferidaEn === 0 }))

/**
 * P21. Con un solo aparato, en lo guardado no hay dos marcadas en un término y una acepción, se vean o no (apartado 3). Se mira donde acaban:
 * dos con la misma clave guardada acaban también en el mismo sitio. No cuentan dos que solo marcó la versión 1, que al marcar otra no le
 * quitaba la marca a la que estaba en la papelera: en cuanto la 2 deja ahí una, no queda otra.
 */
export function dosMarcadas(crudo: Crudo): string[] {
  const grupos = new Map<string, Marcada[]>()
  for (const m of marcadasGuardadas(crudo)) grupos.set(m.grupo, [...(grupos.get(m.grupo) ?? []), m])
  return [...grupos].flatMap(([grupo, suyas]) => {
    const distintas = [...new Set(suyas.map((m) => m.definicion))].sort()
    return distintas.length > 1 && !suyas.every((m) => m.soloEnLaV1) ? [`en ${grupo} están marcadas ${distintas.join(' y ')}`] : []
  })
}

/** Lo que se ve de otra manera que como dicen las reglas. */
export function loQueNoSigueLasReglas({ crudo, calculo }: Momento): string[] {
  const [debe, r] = [loQueDicenLasReglas(crudo).se, new Map(retrato(calculo))]
  const { visto, derivado } = calculo
  for (const t of visto.terminos.values()) if (!crudo.terminos.has(t.id)) r.set(`nombre:${t.id}`, t.nombre)
  for (const [t, suyos] of derivado.ocultos) for (const apunte of suyos) r.set(`oculto:${t} ${apunte}`, 'sí')
  const deFicha = (k: string): boolean => TABLAS.some((t) => k.startsWith(`${t}:`))
  const como = (k: string): string | undefined => (deFicha(k) ? situacion(r, k) : r.get(k))
  const claves = new Set([...debe.keys(), ...r.keys()])
  return [...claves].flatMap((k) => ((debe.get(k) ?? 'no se ve') === (como(k) ?? 'no se ve') ? [] : [`${k}: según las reglas, ${debe.get(k) ?? 'no se ve'}; y se ve ${como(k) ?? '(nada)'}`]))
}
