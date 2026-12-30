/**
 * P6. La vista, dicha otra vez: las reglas del apartado 2 de DATOS-v2.md, escritas aquí de seguido y sin mirar cómo las hace el núcleo,
 * para comparar lo que sale. Los puntos a) y b), en uniones-segun-las-reglas.ts.
 */
import { clave } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Crudo, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import { comoEsta } from './guardado'
import { retrato, situacion } from './retrato'
import type { Momento } from './sorpresas'
import { elMayor, unionesSegunLasReglas, type EnSuSitio } from './uniones-segun-las-reglas'

/** De cada cosa que se ve, cómo se ve, con las claves del retrato. De las fichas, solo si están vivas, «en uso» o en la papelera. */
function loQueDicenLasReglas(crudo: Crudo): Map<string, string> {
  const se = new Map<string, string>()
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
  const conLoSuyo = (ficha: Registro, suyos: [Tabla, Id][]): string => {
    if (suyos.some(([tabla, id]) => comoEsta(crudo, tabla, id) === 'papelera')) return 'papelera'
    return suyos.some(([tabla, id]) => borrada(tabla, id) > -Infinity && (crudo.marcas.get(id)?.con?.[ficha.id] ?? -1) >= ficha.existeEn) ? 'no se ve' : 'papelera'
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
    const conPrueba = sinVida.filter((x) => (tieneUnoVivo ? x.l.actualizadoEn > borrada('terminos', x.t) : Math.max(x.l.actualizadoEn, d.existeEn) > ultima))
    const piden = tieneUnoVivo ? [] : conPrueba
    for (const x of piden) pedir('terminos', x.t)
    return { d, puestos, posibles: puestos.filter((x) => !sinVida.includes(x) || conPrueba.includes(x)), piden }
  })
  // Un versículo o una expresión de después de borrar el término también lo hacen necesario.
  const deDespues = (en: number, t: Id): boolean => viva('terminos', t) || en > borrada('terminos', t)
  const puestos = <A,>(suyos: ReadonlyMap<string, EnSuSitio<A>>) => [...suyos].filter(([, x]) => x.puesto).map(([k, x]) => ({ k, ...x }))
  const [losVersiculos, lasExpresiones] = [puestos(uniones.versiculos), puestos(uniones.expresiones)]
  const seVen = <X extends { a: { actualizadoEn: number }; terminos: readonly Id[] }>(suyos: X[]): X[] => suyos.filter((x) => x.terminos.every((t) => deDespues(x.a.actualizadoEn, t)))
  const [versiculos, expresiones] = [seVen(losVersiculos), seVen(lasExpresiones)]
  for (const t of [...versiculos, ...expresiones].flatMap((x) => x.terminos)) pedir('terminos', t)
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
      se.set(`definiciones:${d.id}`, conLoSuyo(d, puestos.map((x) => ['terminos', x.t])))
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
    se.set(`ediciones:${e.id}`, conEl ? 'viva' : conLoSuyo(e, [['obras', e.obraId]]))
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
  return se
}

/** Lo que se ve de otra manera que como dicen las reglas. */
export function loQueNoSigueLasReglas({ crudo, calculo }: Momento): string[] {
  const [debe, r] = [loQueDicenLasReglas(crudo), new Map(retrato(calculo))]
  const { visto, derivado } = calculo
  for (const t of visto.terminos.values()) if (!crudo.terminos.has(t.id)) r.set(`nombre:${t.id}`, t.nombre)
  for (const [t, suyos] of derivado.ocultos) for (const apunte of suyos) r.set(`oculto:${t} ${apunte}`, 'sí')
  const deFicha = (k: string): boolean => TABLAS.some((t) => k.startsWith(`${t}:`))
  const como = (k: string): string | undefined => (deFicha(k) ? situacion(r, k) : r.get(k))
  const claves = new Set([...debe.keys(), ...r.keys()])
  return [...claves].flatMap((k) => ((debe.get(k) ?? 'no se ve') === (como(k) ?? 'no se ve') ? [] : [`${k}: según las reglas, ${debe.get(k) ?? 'no se ve'}; y se ve ${como(k) ?? '(nada)'}`]))
}
