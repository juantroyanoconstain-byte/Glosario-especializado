/**
 * Lo que dice el diseño de cada gesto (apartado 3 de DATOS-v2.md), dicho otra vez aquí para compararlo con lo que hace el núcleo: qué
 * puede escribir (P4) y cómo tiene que verse después lo que toca (P5). No mira la escritura que declara el gesto ni el efecto que
 * anuncia: solo lo guardado y lo que se ve, antes y después.
 */
import { clave } from '../../../../src/dominio/normalizar'
import type { Id, Tabla } from '../../../../src/dominio/tipos'
import type { Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import { cambiosDe, texto, type Cambio } from './guardado'
import type { Paso } from './mundo'
import type { Pedido } from './pedidos'
import { comparados, definicionesDe, distintas, loVivo, retrato, situacion, terminosDe, type Retrato } from './retrato'

type Gesto = Extract<Paso, { que: 'gesto' }>
const partirEnlace = (id: string): [Id, Id] => [id.slice(0, id.lastIndexOf('~')), id.slice(id.lastIndexOf('~') + 1)]

/** Las fichas de una tabla que no estaban guardadas antes del gesto. */
const nuevas = ({ antes, ensayo }: Gesto, tabla: Tabla): Id[] => [...ensayo.crudo[tabla].keys()].filter((id) => !antes.crudo[tabla].has(id))

// ---------------------------------------------------------------------------
// P4. Solo se escribe lo declarado
// ---------------------------------------------------------------------------

/** Los registros que un gesto ha escrito sin que le toque, o con una fecha que no es la suya. */
export function loQueNoLeToca(paso: Gesto): string[] {
  return cambiosDe(paso.antes.crudo, paso.ensayo.crudo).flatMap((x) => {
    const motivo = porQueNo(paso, x)
    return motivo === null ? [] : [`${x.tabla}:${x.id} (${x.parte}) ${motivo}: ${texto(x.antes)} → ${texto(x.despues)}`]
  })
}

function porQueNo(paso: Gesto, x: Cambio): string | null {
  const { T, pedido: p, antes } = paso
  if (!x.despues) {
    const vuelve = x.parte === 'marca' && (paso.ensayo.crudo[(x.antes as { tabla: Tabla }).tabla].get(x.id) as Registro | undefined)?.existeEn === T
    return vuelve ? null : 'desaparece'
  }
  const d = x.despues as Partial<Registro & Enlace>
  if (x.parte === 'marca') return p.op === 'vaciar' ? null : 'solo las escribe «Vaciar la papelera»'
  if (p.op === 'vaciar') return 'vaciar solo pone marcas'
  if (x.tabla === 'enlaces') return porQueNoEseEnlace(paso, x, d)
  if (x.parte === 'apunte') return !apuntesDe(paso).has(`${x.tabla}:${x.id}`) ? 'no es suyo' : d.actualizadoEn === T ? null : 'no lleva la fecha del gesto'

  const ficha = `${x.tabla}:${x.id}`
  if (x.parte === 'existencia') return !existenciasDe(paso).has(ficha) ? 'no le toca la existencia' : d.existeEn === T ? null : 'no lleva la fecha del gesto'
  if (p.op === 'restaurar' && ficha === `${p.tabla}:${p.id}` && !antes.crudo[p.tabla].has(p.id)) return null // recreada: con lo que se recordaba
  const campos = Object.keys(d).filter((k) => !['id', 'creadoEn', 'actualizadoEn', 'contenidoEn'].includes(k) && texto((x.antes as Record<string, unknown> | undefined)?.[k]) !== texto((d as Record<string, unknown>)[k]))
  const suyos = camposDe(paso, x.tabla as Tabla, x.id)
  if (!suyos) return 'no le toca el contenido'
  const deMas = campos.filter((k) => suyos !== 'todos' && !suyos.includes(k))
  if (deMas.length > 0) return `le cambia ${deMas.join(' y ')}`
  return d.actualizadoEn === T ? null : 'no lleva la fecha del gesto'
}

/** Las fichas cuya existencia escribe el gesto. */
function existenciasDe(paso: Gesto): Set<string> {
  const { pedido: p, antes } = paso
  switch (p.op) {
    case 'crear':
      return new Set(nuevas(paso, p.tabla).map((id) => `${p.tabla}:${id}`))
    case 'corregir':
    case 'mandar':
    case 'restaurar':
      return new Set([`${p.tabla}:${p.id}`])
    case 'terminos':
    case 'preferida':
      return new Set([`definiciones:${p.id}`])
    case 'unir':
      return new Set([p.queda, ...p.otros].map((id) => `${p.tabla}:${id}`))
    case 'crearTerminos': {
      const r = retrato(antes.calculo)
      const elegidos = p.plan.terminos.flatMap(({ existente, nombre }) => existente ?? conEseNombre(paso, nombre))
      return new Set([...nuevas(paso, 'terminos'), ...elegidos.filter((id) => situacion(r, `terminos:${id}`) !== 'viva')].map((id) => `terminos:${id}`))
    }
    default:
      return new Set()
  }
}

/** Los campos de contenido que el gesto puede cambiar en una ficha; null, ninguno. */
function camposDe(paso: Gesto, tabla: Tabla, id: Id): 'todos' | string[] | null {
  const { pedido: p, antes } = paso
  const esNueva = !antes.crudo[tabla].has(id)
  if (p.op === 'crear') return esNueva && tabla === p.tabla ? 'todos' : null
  if (p.op === 'crearTerminos') return esNueva && tabla === 'terminos' ? 'todos' : null
  if (p.op === 'corregir') return tabla === p.tabla && id === p.id ? [...Object.keys(p.campos), ...('obraId' in p.campos ? ['edicionId'] : [])] : null
  if (p.op !== 'unir') return null
  const guardada = antes.crudo[tabla].get(id) as { autorId?: Id; promulgadoPorId?: Id; obraId?: Id; url?: string; fecha?: unknown } | undefined
  const usaba = (que: Id | null | undefined): boolean => typeof que === 'string' && p.otros.includes(que)
  if (tabla === p.tabla) return id !== p.queda ? null : p.tabla === 'terminos' ? ['variantes'] : 'todos'
  if (p.tabla === 'autores' && tabla === 'obras') return [...(usaba(guardada?.autorId) ? ['autorId'] : []), ...(usaba(guardada?.promulgadoPorId) ? ['promulgadoPorId'] : [])]
  if (p.tabla !== 'obras' || !usaba(guardada?.obraId)) return null
  return tabla === 'ediciones' ? ['obraId'] : ['obraId', ...(guardada?.url ? [] : ['url']), ...(guardada?.fecha ? [] : ['fecha'])]
}

/** Los apuntes sueltos (todos menos los enlaces) que escribe el gesto. */
function apuntesDe(paso: Gesto): Set<string> {
  const { pedido: p, antes, ensayo } = paso
  const deVersiculo = (t: Id, { libro, capitulo, versiculo }: { libro: string; capitulo: number; versiculo: string }): string[] =>
    ['', '~otra'].map((forma) => `versiculos:${t}~${libro}.${capitulo}.${versiculo}${forma}`)
  const lazo = (x: Id, y: Id): string => `familias:${[x, y].sort().join('~')}`
  switch (p.op) {
    case 'versiculo':
    case 'sinVersiculo':
      return new Set(deVersiculo(p.termino, p.ref))
    case 'familia':
      return new Set([lazo(p.uno, p.otro)])
    case 'sinFamilia': {
      // Sus lazos se quitan y, para que los demás sigan juntos, sus vecinos se unen en cadena.
      const suyos = [...antes.calculo.visto.familias.values()].filter((x) => x.borradoEn === null && [x.a, x.b].includes(p.termino)).map((x) => (x.a === p.termino ? x.b : x.a))
      return new Set([...suyos.map((x) => lazo(p.termino, x)), ...suyos.flatMap((x) => suyos.map((y) => lazo(x, y)))])
    }
    case 'expresion':
    case 'sinExpresion':
      return new Set([`expresiones:${p.expresion}~${p.palabra}`])
    case 'capitulo':
      return new Set([`capitulos:lucas.${p.capitulo}`])
    case 'crearTerminos': {
      const ids = p.plan.terminos.flatMap(({ existente, nombre }) => existente ?? [...ensayo.crudo.terminos.keys()].filter((id) => !antes.crudo.terminos.has(id)).concat(conEseNombre(paso, nombre)))
      return new Set([...(p.plan.ref ? ids.flatMap((id) => deVersiculo(id, p.plan.ref!)) : []), ...ids.flatMap((x) => ids.flatMap((y) => [lazo(x, y), `expresiones:${x}~${y}`]))])
    }
    default:
      return new Set()
  }
}

const conEseNombre = ({ antes }: Gesto, nombre: string): Id[] =>
  [...antes.calculo.visto.terminos.values()].filter((t) => t.borradoEn === null && clave(t.nombre) === clave(nombre)).map((t) => t.id)

function porQueNoEseEnlace(paso: Gesto, x: Cambio, d: Partial<Registro & Enlace>): string | null {
  const { T, pedido: p, antes, ensayo } = paso
  const { visto, derivado } = antes.calculo
  const [definicion, termino] = partirEnlace(x.id)
  const seVeia = visto.enlaces.get(x.id)
  const guardado = antes.crudo.enlaces.get(x.id)
  /** Lo que se veía ahí venía de un término unido: al escribirlo, se escribe entero, con las fechas con que se veía o más uno. */
  const llegaba = seVeia !== undefined && (!guardado || (guardado.borradoEn !== null && texto(seVeia) !== texto(guardado)))
  const suya = 'id' in p && (p.op === 'crear' ? nuevas(paso, 'definiciones').includes(definicion) : p.id === definicion && (!('tabla' in p) || p.tabla === 'definiciones'))

  if (x.parte === 'existencia') {
    if (d.actualizadoEn !== T) return llegaba && d.actualizadoEn === Math.max(seVeia.actualizadoEn, (guardado?.actualizadoEn ?? 0) + (guardado ? 1 : 0)) ? null : 'no lleva la fecha del gesto'
    // Al cambiar un enlace de una definición, los que se le habían devuelto a la vista quedan puestos: también si solo pierde la marca.
    const pierdeLaMarca = cambiosDe(antes.crudo, ensayo.crudo).some((y) => y.tabla === 'enlaces' && y.parte === 'preferida' && partirEnlace(y.id)[0] === definicion)
    if (derivado.devueltos.has(x.id) && pierdeLaMarca) return null
    if (!suya || p.op === 'mandar' || p.op === 'restaurar') return 'no le toca ese enlace'
    if (derivado.devueltos.has(x.id)) return null
    if (p.op === 'terminos') return [...p.poner, ...p.quitar].includes(termino) ? null : 'no es de los términos que pone o quita'
    if (p.op === 'preferida') return termino === p.termino ? null : 'no es el término en el que la marca'
    if (p.op === 'crear' || p.op === 'corregir') return p.en ? null : 'el formulario no cambiaba sus términos'
    return 'no le toca ese enlace'
  }

  const laPidio = (p.op === 'preferida' && suya && termino === p.termino && p.si) || ((p.op === 'crear' || p.op === 'corregir') && suya && p.en?.[termino] === true)
  if (d.preferida) {
    if (laPidio) return d.preferidaEn === T ? null : 'no lleva la fecha del gesto'
    if (llegaba && seVeia.preferida) return null
    return p.op === 'unir' && p.tabla === 'terminos' && [p.queda, ...p.otros].includes(termino) && d.preferidaEn === T ? null : 'la marca sin que nadie lo pida'
  }
  if (suya || derivado.apagadas.has(x.id) || (llegaba && !seVeia.preferida)) return null
  if (p.op === 'unir' && p.tabla === 'terminos' && [p.queda, ...p.otros].includes(termino)) return null
  // Le quita la marca la del gesto, si la deja marcada en ese mismo término y acepción: porque lo pide, o porque ya lo estaba y cambia de acepción.
  if (!('id' in p) || p.op === 'mandar') return 'le quita la marca sin que nadie lo pida'
  const laDelGesto = p.op === 'crear' ? nuevas(paso, 'definiciones')[0]! : p.id
  const { visto: queda } = ensayo.calculo
  const acepcionDe = (id: Id): string => clave(queda.definiciones.get(id)?.acepcion ?? '')
  return queda.enlaces.get(`${laDelGesto}~${termino}`)?.preferida && acepcionDe(laDelGesto) === acepcionDe(definicion) ? null : 'le quita la marca sin que nadie lo pida'
}

// ---------------------------------------------------------------------------
// P5. Lo que tocas queda como lo dejaste
// ---------------------------------------------------------------------------

/** Lo que tendría que verse después del gesto y no se ve. */
export function loQueNoQuedo(paso: Gesto): string[] {
  const { pedido: p, antes, ensayo } = paso
  const [a, d] = [retrato(antes.calculo), retrato(ensayo.calculo)]
  const malos: string[] = []
  const exigir = (bien: boolean, que: string): void => void (bien || malos.push(que))
  /**
   * En un término «en uso» se ven solo las definiciones con prueba, y tocarla puede dársela: ahí puede aparecer. Y si se veía por ella y
   * ahora tiene uno vivo, ese término ya no hace falta y vuelve a la papelera (apartado 2, c 1).
   */
  const quedaEn = (id: Id, terminos: readonly Id[], pedidos: readonly Id[] = []): void => {
    const fijos = (ts: readonly Id[]): Id[] => ts.filter((t) => pedidos.includes(t) || ![a, d].some((r) => situacion(r, `terminos:${t}`) === 'en uso')).sort()
    exigir(texto(fijos(terminosDe(d, id))) === texto(fijos(terminos)), `la definición ${id} tenía que quedar en ${terminos.join(', ')} y está en ${terminosDe(d, id).join(', ')}`)
  }

  switch (p.op) {
    case 'crear':
    case 'corregir': {
      const id = p.op === 'crear' ? nuevas(paso, p.tabla)[0]! : p.id
      const ficha = ensayo.calculo.visto[p.tabla].get(id) as unknown as Record<string, unknown> | undefined
      // Guardar sin haber cambiado nada algo que está «en uso» no lo restaura.
      const comoEstaba = ensayo.crudo === antes.crudo ? situacion(a, `${p.tabla}:${id}`) : 'viva'
      exigir(situacion(d, `${p.tabla}:${id}`) === comoEstaba, `${p.tabla}:${id} queda ${situacion(d, `${p.tabla}:${id}`)}`)
      for (const [k, v] of Object.entries(p.campos)) exigir(texto(ficha?.[k]) === texto(v), `${k} tenía que quedar ${texto(v)} y es ${texto(ficha?.[k])}`)
      if (p.tabla !== 'definiciones') break
      const queSePonen = Object.keys(p.en ?? {}).filter((t) => !a.has(`en:${id}~${t}`))
      quedaEn(id, p.en ? Object.keys(p.en) : terminosDe(a, id), queSePonen)
      for (const [t, si] of Object.entries(p.en ?? {})) {
        const como = d.get(`en:${id}~${t}`)
        exigir(como === (si ? 'preferida' : 'sí') || (como === undefined && !queSePonen.includes(t)), `en ${t} tenía que quedar ${si ? 'preferida' : 'sin marca'}`)
      }
      break
    }
    case 'mandar':
      exigir(situacion(d, `${p.tabla}:${p.id}`) === 'papelera', `queda ${situacion(d, `${p.tabla}:${p.id}`)}`)
      break
    case 'restaurar': {
      const ficha = `${p.tabla}:${p.id}`
      exigir(situacion(d, ficha) === 'viva', `queda ${situacion(d, ficha)}`)
      if (p.tabla === 'definiciones') exigir(terminosDe(d, p.id).length > 0, 'queda sin términos')
      // Las referencias pueden pasar a verse, o a verse vacías; lo demás, igual.
      const sinReferencias = (x: unknown): string => texto({ ...(x as object), obraId: 0, edicionId: 0, autorId: 0, promulgadoPorId: 0, existeEn: 0, borradoEn: 0, unidoA: 0 })
      exigir(sinReferencias(antes.calculo.visto[p.tabla].get(p.id)) === sinReferencias(ensayo.calculo.visto[p.tabla].get(p.id)), 'no vuelve con lo que enseñaba la papelera')
      break
    }
    case 'vaciar':
      exigir([...d.values()].every((como) => !como.startsWith('papelera')), 'queda algo en la papelera')
      break
    case 'terminos':
      quedaEn(p.id, [...new Set([...terminosDe(a, p.id).filter((t) => !p.quitar.includes(t)), ...p.poner])], [...p.poner, ...p.quitar])
      break
    case 'preferida':
      exigir(d.get(`en:${p.id}~${p.termino}`) === (p.si ? 'preferida' : 'sí'), `en ${p.termino} queda ${d.get(`en:${p.id}~${p.termino}`) ?? 'fuera'}`)
      quedaEn(p.id, terminosDe(a, p.id), [p.termino])
      break
    case 'versiculo':
    case 'sinVersiculo': {
      const queda = d.get(`versiculo:${p.termino}~${p.ref.libro}.${p.ref.capitulo}.${p.ref.versiculo}`)
      exigir(queda === (p.op === 'sinVersiculo' ? undefined : p.otraForma ? 'otra' : 'misma'), `el versículo queda ${queda ?? 'sin él'}`)
      break
    }
    case 'familia': {
      const enteros = [p.uno, p.otro].every((t) => situacion(a, `terminos:${t}`) === 'viva')
      exigir(!enteros || Boolean(d.get(`familia:${p.uno}`)?.split(' ').includes(p.otro)), 'no quedan en la misma familia')
      break
    }
    case 'sinFamilia': {
      exigir(!d.has(`familia:${p.termino}`), 'sigue en una familia')
      const demas = a.get(`familia:${p.termino}`)?.split(' ') ?? []
      if (demas.length > 1) exigir(demas.every((t) => texto(d.get(`familia:${t}`)?.split(' ')) === texto(demas.filter((x) => x !== t))), 'los demás ya no están juntos')
      break
    }
    case 'expresion':
    case 'sinExpresion':
      exigir(d.has(`expresion:${p.expresion}~${p.palabra}`) === (p.op === 'expresion'), 'la expresión no queda como se dijo')
      break
    case 'capitulo':
      exigir(d.has(`capitulo:lucas.${p.capitulo}`) === p.terminado, 'el capítulo no queda como se dijo')
      break
    case 'unir':
      malos.push(...loQueNoSeUnio(paso, p, a, d))
      break
    case 'crearTerminos': {
      const ids = p.plan.terminos.map((t) => t.existente ?? [...ensayo.calculo.visto.terminos.values()].filter((x) => x.borradoEn === null && clave(x.nombre) === clave(t.nombre)).map((x) => x.id).sort()[0] ?? '')
      for (const id of ids) exigir(situacion(d, `terminos:${id}`) === 'viva', `el término ${id} queda ${situacion(d, `terminos:${id}`)}`)
      const { ref, familias, expresiones } = p.plan
      if (ref) for (const id of ids) exigir(d.has(`versiculo:${id}~${ref.libro}.${ref.capitulo}.${ref.versiculo}`), `${id} no queda en su versículo`)
      for (const [x, y] of familias) exigir(ids[x] === ids[y] || Boolean(d.get(`familia:${ids[x]}`)?.split(' ').includes(ids[y]!)), 'no quedan en la misma familia')
      for (const { expresion, palabra } of expresiones) exigir(ids[expresion] === ids[palabra] || d.has(`expresion:${ids[expresion]}~${ids[palabra]}`), 'no queda la expresión')
    }
  }
  return malos
}

/** Unir: el que queda, vivo y con lo de todos; los otros, en la papelera; y las preferidas del que queda, las que tenía. */
function loQueNoSeUnio({ antes, ensayo }: Gesto, p: Extract<Pedido, { op: 'unir' }>, a: Retrato, d: Retrato): string[] {
  const malos: string[] = []
  const exigir = (bien: boolean, que: string): void => void (bien || malos.push(que))
  exigir(situacion(d, `${p.tabla}:${p.queda}`) === 'viva', `el que queda está ${situacion(d, `${p.tabla}:${p.queda}`)}`)
  for (const id of p.otros) exigir(situacion(d, `${p.tabla}:${id}`) === 'papelera', `${id} queda ${situacion(d, `${p.tabla}:${id}`)}`)
  const { visto } = ensayo.calculo
  const seLlamaba = (x: Id | null): boolean => x !== null && p.otros.includes(x)
  if (p.tabla !== 'terminos') {
    const campos = p.tabla === 'autores' ? (['autorId', 'promulgadoPorId'] as const) : (['obraId'] as const)
    for (const tabla of ['obras', 'ediciones', 'definiciones'] as const) {
      for (const ficha of ensayo.crudo[tabla].values()) {
        for (const k of campos) if (k in ficha) exigir(!seLlamaba(ficha[k as keyof typeof ficha] as Id | null), `${tabla}:${ficha.id} sigue apuntando a una que ya no está`)
      }
      for (const ficha of antes.calculo.visto[tabla].values()) {
        const ahora = visto[tabla].get(ficha.id)
        for (const k of campos) {
          const era = (ficha as unknown as Record<string, Id | null>)[k]
          if (era && [p.queda, ...p.otros].includes(era)) exigir((ahora as unknown as Record<string, Id | null>)[k] === p.queda, `${tabla}:${ficha.id} ya no enseña la que queda`)
        }
      }
    }
    return malos
  }

  const todos = [p.queda, ...p.otros]
  const aLaQueQueda = (x: Id): Id => (p.otros.includes(x) ? p.queda : x)
  const definiciones = new Set(todos.flatMap((t) => definicionesDe(a, t)))
  exigir(texto([...definiciones].sort()) === texto(definicionesDe(d, p.queda).sort()), `en el que queda se ven ${definicionesDe(d, p.queda).join(', ')} y tenían que verse ${[...definiciones].join(', ')}`)
  for (const t of todos) {
    for (const k of a.keys()) {
      if (k.startsWith(`versiculo:${t}~`)) exigir(d.has(`versiculo:${p.queda}${k.slice(`versiculo:${t}`.length)}`), `falta ${k} en el que queda`)
      if (k.startsWith(`expresion:`)) {
        const [e, w] = partirEnlace(k.slice('expresion:'.length)).map(aLaQueQueda) as [Id, Id]
        if ([e, w].includes(p.queda)) exigir(e === w || d.has(`expresion:${e}~${w}`), `falta ${k} en el que queda`)
      }
    }
    for (const x of a.get(`familia:${t}`)?.split(' ') ?? []) exigir(todos.includes(x) || Boolean(d.get(`familia:${p.queda}`)?.split(' ').includes(x)), `${x} ya no es de la familia del que queda`)
  }
  // Por acepción, la preferida del que queda; si no tenía, la del primero de los otros que la tuviera.
  const preferidas = (r: Retrato, t: Id, tablas: typeof visto): Map<string, Id> =>
    new Map(definicionesDe(r, t).filter((x) => r.get(`en:${x}~${t}`) === 'preferida').map((x) => [clave(tablas.definiciones.get(x)!.acepcion), x]))
  const esperadas = new Map(preferidas(a, p.queda, antes.calculo.visto))
  for (const t of p.otros) for (const [ac, x] of preferidas(a, t, antes.calculo.visto)) if (!esperadas.has(ac)) esperadas.set(ac, x)
  const quedan = preferidas(d, p.queda, visto)
  exigir(texto([...esperadas].sort()) === texto([...quedan].sort()), `las preferidas del que queda son ${texto([...quedan])} y tenían que ser ${texto([...esperadas])}`)
  return malos
}

/** P14. Vaciar no cambia nada de lo que se ve vivo. */
export function loQueCambiaAlVaciar({ pedido, antes, ensayo }: Gesto): string[] {
  if (pedido.op !== 'vaciar') return []
  const [a, d] = [loVivo(retrato(antes.calculo)), loVivo(retrato(ensayo.calculo))]
  return distintas(a, d).length > 0 ? [comparados(a, d)] : []
}
