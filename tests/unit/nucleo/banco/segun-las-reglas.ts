/**
 * P6. La vista, dicha otra vez: las reglas del apartado 2 de DATOS-v2.md, escritas aquí de seguido y sin mirar cómo las hace el núcleo,
 * para comparar lo que sale. Vale mientras no haya ningún término unido a otro (el punto b): de las uniones se ocupan P5 y P17.
 */
import { clave } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Crudo, Definicion, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import { comoEsta } from './guardado'
import { retrato, situacion } from './retrato'
import type { Momento } from './sorpresas'

/** De cada cosa que se ve, cómo se ve, con las claves del retrato. De las fichas, solo si están vivas, «en uso» o en la papelera. */
function loQueDicenLasReglas(crudo: Crudo): Map<string, string> {
  const se = new Map<string, string>()
  const viva = (tabla: Tabla, id: Id): boolean => comoEsta(crudo, tabla, id) === 'viva'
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

  // Dónde está puesta cada definición, y si alguien siguió con ella después de borrar el último de sus términos.
  const sitios = [...crudo.definiciones.values()].filter((d) => viva('definiciones', d.id)).map((d) => {
    const puestos = dondeEsta(crudo, d, (t) => viva('terminos', t))
    const sinVida = puestos.filter((l) => !viva('terminos', l.terminoId))
    const ultima = Math.max(...sinVida.map((l) => borrada('terminos', l.terminoId)))
    const conPrueba = sinVida.filter((l) => Math.max(l.actualizadoEn, d.existeEn) > ultima)
    if (sinVida.length === puestos.length) for (const l of conPrueba) pedir('terminos', l.terminoId)
    return { d, puestos, posibles: puestos.filter((l) => !sinVida.includes(l) || conPrueba.includes(l)), piden: sinVida.length === puestos.length ? conPrueba : [] }
  })
  // Un versículo o una expresión de después de borrar el término también lo hacen necesario.
  const deDespues = (a: Registro, t: Id): boolean => viva('terminos', t) || a.actualizadoEn > borrada('terminos', t)
  const versiculos = [...crudo.versiculos.values()].filter((v) => v.borradoEn === null && deDespues(v as unknown as Registro, v.terminoId))
  const expresiones = [...crudo.expresiones.values()].filter((x) => x.borradoEn === null && [x.expresionId, x.palabraId].every((t) => deDespues(x as unknown as Registro, t)))
  for (const t of [...versiculos.map((v) => v.terminoId), ...expresiones.flatMap((x) => [x.expresionId, x.palabraId])]) pedir('terminos', t)
  for (const v of versiculos) {
    const donde = `versiculo:${v.terminoId}~${v.libro}.${v.capitulo}.${v.versiculo}`
    if (se.get(donde) !== 'misma') se.set(donde, v.otraForma ? 'otra' : 'misma')
  }
  for (const x of expresiones) se.set(`expresion:${x.id}`, 'sí')

  // De un término «en uso» sin ficha se recuerda el nombre que le dio el último enlace que lo pide; y lo suyo de antes de borrarlo, no se ve.
  const ocultar = (t: Id, apunte: string): void => void (enUso.has(`terminos:${t}`) && se.set(`oculto:${t} ${apunte}`, 'sí'))
  for (const t of [...enUso].filter((k) => k.startsWith('terminos:')).map((k) => k.slice('terminos:'.length))) {
    const [ultimo] = sitios.flatMap((x) => x.piden.filter((l) => l.terminoId === t)).sort((x, y) => y.actualizadoEn - x.actualizadoEn || (x.definicionId < y.definicionId ? 1 : -1))
    if (!consta('terminos', t)) se.set(`nombre:${t}`, ultimo?.nombre || 'Término sin nombre (recuperado)')
  }
  for (const { d, puestos, posibles } of sitios) {
    if (posibles.some((l) => seVe('terminos', l.terminoId))) for (const l of puestos) if (!posibles.includes(l)) ocultar(l.terminoId, `enlaces:${d.id}~${l.terminoId}`)
  }
  for (const v of crudo.versiculos.values()) if (v.borradoEn === null && !versiculos.includes(v)) ocultar(v.terminoId, `versiculos:${v.id}`)
  for (const x of crudo.expresiones.values()) if (x.borradoEn === null) for (const t of [x.expresionId, x.palabraId]) if (!deDespues(x as unknown as Registro, t)) ocultar(t, `expresiones:${x.id}`)

  // Las definiciones, en los términos que se ven; y lo que usan, que tiene que verse.
  const grupos = new Map<string, { l: Enlace; donde: string }[]>()
  for (const { d, puestos, posibles } of sitios) {
    const ven = posibles.filter((l) => seVe('terminos', l.terminoId))
    if (ven.length === 0) {
      se.set(`definiciones:${d.id}`, conLoSuyo(d, puestos.map((l) => ['terminos', l.terminoId])))
      continue
    }
    se.set(`definiciones:${d.id}`, 'viva')
    for (const l of ven) {
      const [donde, grupo] = [`en:${d.id}~${l.terminoId}`, `${l.terminoId} ${clave(d.acepcion)}`]
      se.set(donde, 'sí')
      if (l.preferida) grupos.set(grupo, [...(grupos.get(grupo) ?? []), { l, donde }])
    }
    if (!consta('obras', d.obraId)) continue
    pedir('obras', d.obraId)
    if (consta('ediciones', d.edicionId) && crudo.ediciones.get(d.edicionId)!.obraId === d.obraId) pedir('ediciones', d.edicionId)
  }
  // De las preferidas de un término y una acepción, la que se marcó más tarde.
  for (const marcadas of grupos.values()) {
    const orden = ({ l }: { l: Enlace }): [number, number, Id] => [l.preferidaEn, l.segunV1 ?? 0, l.definicionId]
    const [primera] = marcadas.sort((x, y) => {
      const [a, b] = [orden(x), orden(y)]
      return b[0] - a[0] || b[1] - a[1] || (a[2] < b[2] ? 1 : -1)
    })
    se.set(primera!.donde, 'preferida')
  }

  // Los documentos: también los pide una edición que se tocó después de borrar el suyo. Los autores, los documentos que se ven.
  const ediciones = [...crudo.ediciones.values()].filter((e) => viva('ediciones', e.id))
  for (const e of ediciones) if (consta('obras', e.obraId) && e.existeEn > borrada('obras', e.obraId)) pedir('obras', e.obraId)
  for (const o of crudo.obras.values()) if (seVe('obras', o.id)) for (const id of [o.autorId, o.promulgadoPorId]) if (consta('autores', id)) pedir('autores', id)
  for (const e of ediciones) se.set(`ediciones:${e.id}`, seVe('obras', e.obraId) ? 'viva' : conLoSuyo(e, [['obras', e.obraId]]))

  for (const tabla of TABLAS) {
    for (const id of [...crudo[tabla].keys(), ...[...enUso].filter((k) => k.startsWith(`${tabla}:`)).map((k) => k.slice(tabla.length + 1))]) {
      const k = `${tabla}:${id}`
      if (!se.has(k)) se.set(k, enUso.has(k) ? 'en uso' : { viva: 'viva', papelera: 'papelera', tapada: 'no se ve', vaciada: 'no se ve', ausente: 'no se ve' }[comoEsta(crudo, tabla, id)])
    }
  }
  return se
}

/** Los enlaces puestos de una definición. Lo que dijo la versión 1 vale una vez; y si no queda ninguno, se le devuelve el último. */
function dondeEsta(crudo: Crudo, d: Definicion, vivo: (t: Id) => boolean): Enlace[] {
  const suyos = [...crudo.enlaces.values()].filter((l) => l.definicionId === d.id)
  if (suyos.length === 0) return [{ id: `${d.id}~p-${d.id}`, definicionId: d.id, terminoId: `p-${d.id}`, actualizadoEn: 0, borradoEn: null, nombre: '', preferida: false, preferidaEn: 0 }]
  const deLaV1 = suyos.filter((l) => l.segunV1 !== undefined).sort((x, y) => y.segunV1! - x.segunV1! || (x.terminoId < y.terminoId ? 1 : -1))
  const cuenta = (l: Enlace): boolean => l.segunV1 === undefined || l.actualizadoEn !== d.creadoEn || l === deLaV1[0]
  const puestos = suyos.filter((l) => l.borradoEn === null && cuenta(l))
  if (puestos.length > 0) return puestos
  const quitadoEn = (l: Enlace): number => l.borradoEn ?? l.actualizadoEn
  return suyos.sort((x, y) => Number(vivo(y.terminoId)) - Number(vivo(x.terminoId)) || quitadoEn(y) - quitadoEn(x) || (x.terminoId < y.terminoId ? 1 : -1)).slice(0, 1)
}

/** Lo que se ve de otra manera que como dicen las reglas. */
export function loQueNoSigueLasReglas({ crudo, calculo }: Momento): string[] {
  if ([...crudo.terminos.values(), ...crudo.marcas.values()].some((x) => x.unidoA !== undefined)) return []
  const [debe, r] = [loQueDicenLasReglas(crudo), new Map(retrato(calculo))]
  const { visto, derivado } = calculo
  for (const t of visto.terminos.values()) if (!crudo.terminos.has(t.id)) r.set(`nombre:${t.id}`, t.nombre)
  for (const [t, suyos] of derivado.ocultos) for (const apunte of suyos) r.set(`oculto:${t} ${apunte}`, 'sí')
  const deFicha = (k: string): boolean => TABLAS.some((t) => k.startsWith(`${t}:`))
  const como = (k: string): string | undefined => (deFicha(k) ? situacion(r, k) : r.get(k))
  const claves = new Set([...debe.keys(), ...[...r.keys()].filter((k) => !/^(familia|capitulo):/.test(k))])
  return [...claves].flatMap((k) => ((debe.get(k) ?? 'no se ve') === (como(k) ?? 'no se ve') ? [] : [`${k}: según las reglas, ${debe.get(k) ?? 'no se ve'}; y se ve ${como(k) ?? '(nada)'}`]))
}
