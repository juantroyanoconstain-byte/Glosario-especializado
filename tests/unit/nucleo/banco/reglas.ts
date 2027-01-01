/**
 * Lo que dice el diseño de cada gesto (apartado 3 de DATOS-v2.md), dicho otra vez aquí para compararlo con lo que hace el núcleo: qué
 * puede escribir (P4) y cómo tiene que verse después lo que toca (P5). No mira la escritura que declara el gesto ni el efecto que
 * anuncia: solo lo guardado y lo que se ve, antes y después.
 */
import { clave } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Contenido } from '../../../../src/datos/nucleo/escritura'
import type { Calculo, Crudo, Edicion, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import type { TablaUnible } from '../../../../src/datos/nucleo/unir'
import { vista } from '../../../../src/datos/nucleo/vista'
import { cambiosDe, comoEsta, seVacioConLoSuyo, texto, type Cambio } from './guardado'
import type { Paso } from './mundo'
import { LA_USAN, NO_ESTA, SOBRE_LO_QUE_NO_SE_VE, type Pedido } from './pedidos'
import { comparados, definicionesDe, distintas, loVivo, retrato, seVe, situacion, terminosDe, type Retrato } from './retrato'
import { grupoDe, loQueSeVaciaSolo, loQueSeVaConLoSuyo, marcadasGuardadas, seCuentaConElla, type Marcada } from './segun-las-reglas'
import type { Momento } from './sorpresas'
import { dondeAcaba, unionesSegunLasReglas } from './uniones-segun-las-reglas'

type Gesto = Extract<Paso, { que: 'gesto' }>
const partirEnlace = (id: string): [Id, Id] => [id.slice(0, id.lastIndexOf('~')), id.slice(id.lastIndexOf('~') + 1)]

/** ¿Hay guardado algún enlace de esa definición, puesto o quitado? Si no hay ninguno, se le supone uno. */
const tieneEnlaces = (crudo: Crudo, definicion: Id): boolean => [...crudo.enlaces.values()].some((l) => l.definicionId === definicion)

/** Las fichas de una tabla que no estaban guardadas antes del gesto. */
const nuevas = ({ antes, ensayo }: Gesto, tabla: Tabla): Id[] => [...ensayo.crudo[tabla].keys()].filter((id) => !antes.crudo[tabla].has(id))

/**
 * Si el identificador que propone un formulario nuevo ya está guardado, y vivo, es que ese mismo formulario ya se guardó: se guarda sobre
 * lo que creó, y es corregirlo. Si está en la papelera, tapado o vaciado, se crea otra ficha, con otro identificador. «Vivo» es vivo en lo
 * guardado y no vaciado con su término o su documento (apartado 3).
 */
const seGuardaSobreElla = (crudo: Crudo, tabla: Tabla, id: Id): boolean => comoEsta(crudo, tabla, id) === 'viva' && !seVacioConLoSuyo(crudo, tabla, id)
const yaSeGuardo = ({ pedido: p, antes }: Gesto): boolean => p.op === 'crear' && seGuardaSobreElla(antes.crudo, p.tabla, p.id)
const comoSeDice = (paso: Gesto): Gesto => (paso.pedido.op === 'crear' && yaSeGuardo(paso) ? { ...paso, pedido: { ...paso.pedido, op: 'corregir' } } : paso)

// ---------------------------------------------------------------------------
// P4. Solo se escribe lo declarado
// ---------------------------------------------------------------------------

/** Los registros que un gesto ha escrito sin que le toque, o con una fecha que no es la suya. */
export function loQueNoLeToca(elPaso: Gesto): string[] {
  const paso = comoSeDice(elPaso)
  return cambiosDe(paso.antes.crudo, paso.ensayo.crudo).flatMap((x) => {
    const motivo = porQueNo(paso, x)
    return motivo === null ? [] : [`${x.tabla}:${x.id} (${x.parte}) ${motivo}: ${texto(x.antes)} → ${texto(x.despues)}`]
  })
}

/**
 * Y lo declarado que falta: un gesto que cambia algo escribe lo suyo entero y con su fecha. Aquí se vería igual sin ello, pero al juntarlo
 * con otra copia mandaría lo que otro aparato hubiera hecho antes.
 */
export function loQueLeFalta(elPaso: Gesto): string[] {
  const paso = comoSeDice(elPaso)
  const { T, pedido: p, antes, ensayo } = paso
  if (ensayo.crudo === antes.crudo) return []
  const malos: string[] = []
  const seVeia = retrato(antes.calculo)
  const ficha = (tabla: Tabla, id: Id, borrada = false, unidoA?: Id): void => {
    const f = ensayo.crudo[tabla].get(id) as (Registro & { unidoA?: Id }) | undefined
    if (f?.existeEn !== T || f.borradoEn !== (borrada ? T : null) || f.unidoA !== unidoA) malos.push(`${tabla}:${id} no queda ${borrada ? 'en la papelera' : 'viva'} con la fecha del gesto`)
  }
  const enlace = (d: Id, t: Id, quitado = false): void => {
    const l = ensayo.crudo.enlaces.get(`${d}~${t}`)
    if (l?.actualizadoEn !== T || l.borradoEn !== (quitado ? T : null)) malos.push(`el enlace ${d}~${t} no queda ${quitado ? 'quitado' : 'puesto'} con la fecha del gesto`)
  }
  switch (p.op) {
    case 'crear':
      ficha(p.tabla, nuevas(paso, p.tabla)[0]!)
      break
    case 'corregir':
    case 'restaurar':
    case 'recuperar':
      ficha(p.tabla, p.id)
      break
    case 'mandar':
      ficha(p.tabla, p.id, true)
      break
    case 'terminos':
      ficha('definiciones', p.id)
      for (const t of p.poner) if (!seVeia.has(`en:${p.id}~${t}`)) enlace(p.id, t)
      for (const t of p.quitar) if (seVeia.has(`en:${p.id}~${t}`)) enlace(p.id, t, true)
      break
    case 'preferida':
      // Si ya se veía así, lo que escribe es de otras: las que estaban marcadas a la vez, que dejan de estarlo.
      if (seVeia.get(`en:${p.id}~${p.termino}`) === (p.si ? 'preferida' : 'sí')) break
      ficha('definiciones', p.id)
      enlace(p.id, p.termino)
      if (ensayo.crudo.enlaces.get(`${p.id}~${p.termino}`)?.preferidaEn !== T) malos.push('la marca de preferida no lleva la fecha del gesto')
      break
    case 'unir':
      ficha(p.tabla, p.queda)
      for (const otro of p.otros) ficha(p.tabla, otro, true, p.tabla === 'terminos' ? p.queda : undefined)
  }
  return [...malos, ...lasQueSiguenMarcadas(paso)]
}

/**
 * En lo guardado no queda otra marcada donde el gesto deja a la suya, se vea o no (apartado 3): la que marca, la que cambia de acepción o,
 * al unir, la que vale. Al unir se quedan las que otro aparato había marcado a la vez que ella, en su mismo término: elige el dueño. Y donde
 * ya había una, no queda marcada la que estaba vaciada: ni la que se recupera, ni la que vuelve con su término.
 */
function lasQueSiguenMarcadas(paso: Gesto): string[] {
  const { pedido: p, antes, ensayo } = paso
  const grupos = new Map<string, Marcada[]>()
  for (const m of marcadasGuardadas(ensayo.crudo)) grupos.set(m.grupo, [...(grupos.get(m.grupo) ?? []), m])
  return [...grupos].flatMap(([grupo, marcadas]) => {
    const suyas = new Set(marcadas.map((m) => m.definicion))
    if (suyas.size < 2) return []
    const juntas = `en ${grupo} siguen marcadas a la vez ${[...suyas].sort().join(' y ')}`
    if (p.op === 'unir') {
      if (p.tabla !== 'terminos' || !grupo.startsWith(`${p.queda} `)) return []
      const detrasDe = (vale: Id): boolean => [...suyas].every((x) => x === vale || [p.queda, ...p.otros].some((t) => antes.calculo.derivado.apagadas.get(`${x}~${t}`) === `${vale}~${t}`))
      return [...suyas].some(detrasDe) ? [] : [juntas]
    }
    const suya = laDelGesto(paso)
    if (suya !== undefined && suyas.has(suya) && (p.op === 'recuperar' || laDejaMarcada(paso, suya, grupo))) return [juntas]
    const estabanVaciadas = marcadas.filter((m) => estabaVaciada(paso, m))
    return estabanVaciadas.length > 0 && estabanVaciadas.length < marcadas.length ? [juntas] : []
  })
}

/** ¿Estaba vaciada y no se contaba con ella ahí? Mientras no se cuenta con ella, nadie puede quitarle la marca al marcar otra (apartado 3). */
const estabaVaciada = ({ antes: { crudo } }: Gesto, { definicion, termino }: Pick<Marcada, 'definicion' | 'termino'>): boolean =>
  crudo.definiciones.has(definicion) && !seCuentaConElla(crudo, definicion, termino)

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
  // Un término sin ficha, al restaurarlo, al añadirlo o al mandarlo otra vez a la papelera, se guarda con lo que se recordaba de él.
  const recreado = x.tabla === 'terminos' && !antes.crudo.terminos.has(x.id) && antes.calculo.visto.terminos.has(x.id)
  if (recreado && (p.op === 'restaurar' || p.op === 'crearTerminos' || p.op === 'mandar')) return null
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
    case 'recuperar':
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
  if (p.op === 'corregir') return tabla === p.tabla && id === p.id ? [...Object.keys(p.campos), ...deRebote(p.campos, antes.calculo.visto[tabla].get(id)!)] : null
  if (p.op !== 'unir') return null
  const guardada = antes.crudo[tabla].get(id) as { autorId?: Id; promulgadoPorId?: Id; obraId?: Id; url?: string; fecha?: unknown } | undefined
  const usaba = (que: Id | null | undefined): boolean => typeof que === 'string' && p.otros.includes(que)
  if (tabla === p.tabla) return id === p.queda ? loQueRecibe(p.tabla, antes.calculo.visto[tabla].get(id)!) : null
  if (p.tabla === 'autores' && tabla === 'obras') return [...(usaba(guardada?.autorId) ? ['autorId'] : []), ...(usaba(guardada?.promulgadoPorId) ? ['promulgadoPorId'] : [])]
  if (p.tabla !== 'obras') return null
  const laPierde = tabla === 'definiciones' && seQuedaSinEdicion(paso, id) ? ['edicionId'] : []
  if (!usaba(guardada?.obraId)) return laPierde.length > 0 ? laPierde : null
  return tabla === 'ediciones' ? ['obraId'] : ['obraId', ...laPierde, ...(guardada?.url ? [] : ['url']), ...(guardada?.fecha ? [] : ['fecha'])]
}

/**
 * Al unir documentos, la definición que tenía guardada una edición de otro de ellos la vuelve a enseñar; salvo que esa edición se vaciara y
 * no se vea: entonces se queda sin ella (apartado 3), o lo vaciado volvería.
 */
export function seQuedaSinEdicion({ pedido: p, antes }: Pick<Gesto, 'pedido' | 'antes'>, id: Id): boolean {
  if (p.op !== 'unir' || p.tabla !== 'obras') return false
  const { obraId, edicionId } = antes.crudo.definiciones.get(id) ?? {}
  const edicion = antes.crudo.ediciones.get(edicionId ?? '')
  if (!obraId || !edicion || edicion.obraId === obraId || ![obraId, edicion.obraId].every((o) => [p.queda, ...p.otros].includes(o))) return false
  return comoEsta(antes.crudo, 'ediciones', edicion.id) === 'tapada' && situacion(retrato(antes.calculo), `ediciones:${edicion.id}`) === 'no se ve'
}

/** Lo que cambia en un formulario al cambiar otra cosa: la edición, con su obra; y las variantes, si una se llama como el nombre nuevo. */
function deRebote(campos: Contenido, ficha: object): string[] {
  if ('obraId' in campos) return ['edicionId']
  const { nombre } = campos as { nombre?: string }
  const { variantes = [] } = ficha as { variantes?: readonly string[] }
  return nombre !== undefined && variantes.some((v) => clave(v) === clave(nombre)) ? ['variantes'] : []
}

/** Lo que unir puede escribir en la que queda: los nombres o los tipos de las otras, y los datos que ella enseñaba vacíos. Nunca otro. */
function loQueRecibe(tabla: Tabla, queda: object): string[] {
  const vacios = (...campos: string[]): string[] => campos.filter((k) => !String((queda as Record<string, unknown>)[k] ?? '').trim())
  if (tabla === 'terminos') return ['variantes']
  if (tabla === 'autores') return ['tipos', ...vacios('notaFechas')]
  return vacios('tipoDocumento', 'fecha', 'notaFecha', 'idiomaOriginal', 'url', 'promulgadoPorId')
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

/** La definición de la que habla el gesto. Un formulario nuevo la crea o, si ya se guardó, se guarda sobre ella. */
function laDelGesto(paso: Gesto): Id | undefined {
  const { pedido: p } = paso
  if (!('id' in p) || ('tabla' in p && p.tabla !== 'definiciones')) return undefined
  return p.op === 'crear' ? (nuevas(paso, 'definiciones')[0] ?? p.id) : p.id
}

/** Lo que el dueño dice a mano de una definición en un término: si la deja puesta y, si habla de eso, si es la preferida. Null, si no dice nada. */
export function loQueDiceDe(paso: Gesto, definicion: Id, termino: Id): { puesta: boolean; marca?: boolean } | null {
  const { pedido: p, antes } = paso
  if (definicion !== laDelGesto(paso)) return null
  if (p.op === 'terminos') return [...p.poner, ...p.quitar].includes(termino) ? { puesta: p.poner.includes(termino) } : null
  if (p.op === 'preferida') return termino === p.termino ? { puesta: true, marca: p.si } : null
  if ((p.op !== 'crear' && p.op !== 'corregir') || !p.en) return null
  const [era, queda] = [retrato(antes.calculo).get(`en:${definicion}~${termino}`), p.en[termino]]
  if (era === (queda === undefined ? undefined : queda ? 'preferida' : 'sí')) return null
  return { puesta: queda !== undefined, ...((queda || (queda === false && era === 'preferida')) && { marca: queda }) }
}

const cambiaDeAcepcion = ({ antes, ensayo }: Gesto, definicion: Id): boolean => {
  const [era, es] = [antes, ensayo].map((m) => m.calculo.visto.definiciones.get(definicion)?.acepcion)
  return era !== undefined && es !== undefined && clave(era) !== clave(es)
}
/** ¿Deja el gesto marcada ahí a la suya? Porque la marca, porque ya lo estaba y cambia de acepción, o porque vuelve y es la única que vale. */
const laDejaMarcada = (paso: Gesto, suya: Id, grupo: string): boolean =>
  cambiaDeAcepcion(paso, suya) || vuelveConLaDeLaV1(paso, suya, grupo) || [...paso.ensayo.crudo.enlaces.values()].some((l) => l.definicionId === suya && grupoDe(paso.ensayo.crudo, suya, l.terminoId) === grupo && loQueDiceDe(paso, suya, l.terminoId)?.marca)

/**
 * ¿Vuelve sola, y se queda siendo ahí la preferida, donde no se veía ninguna y todas las marcas las traía la versión 1? La 1.0.0, al marcar
 * otra, no se la quitaba a la que estaba en la papelera: al actualizarse puede haber dos, y no las ha puesto ningún otro aparato.
 */
function vuelveConLaDeLaV1({ pedido: p, antes, ensayo }: Gesto, suya: Id, grupo: string): boolean {
  if (p.op !== 'restaurar') return false
  const termino = grupo.slice(0, grupo.indexOf(' «'))
  const habia = marcadasGuardadas(antes.crudo).filter((m) => m.grupo === grupo)
  const preferida = (m: Momento, d: Id): boolean => retrato(m.calculo).get(`en:${d}~${termino}`) === 'preferida'
  return habia.every((m) => m.soloEnLaV1 && !preferida(antes, m.definicion)) && preferida(ensayo, suya)
}

/**
 * Un enlace son dos registros (apartado 3). Que esté puesto o quitado solo lo escribe lo que el dueño dice a mano de él, con la fecha del
 * gesto; y si llega de un término unido se escribe entero, con lo que no ha dicho tal como se veía, o como uno nuevo si lo que hace es
 * ponerlo: no trae la marca que llevara allí. La marca la quitan además, sin que él lo diga, los gestos que dejan a otra en su sitio: esos
 * «no» son solo la mitad, y van en el enlace guardado que la llevaba.
 */
function porQueNoEseEnlace(paso: Gesto, x: Cambio, d: Partial<Registro & Enlace>): string | null {
  const { T, pedido: p, antes, ensayo } = paso
  const [definicion, termino] = partirEnlace(x.id)
  const [guardado, seVeia] = [antes.crudo.enlaces.get(x.id), antes.calculo.visto.enlaces.get(x.id)]
  const dice = loQueDiceDe(paso, definicion, termino)

  if (x.parte === 'existencia') {
    if (d.actualizadoEn !== T) return 'no lleva la fecha del gesto'
    // Al cambiar a mano un enlace de una definición, los que se le habían devuelto a la vista quedan puestos.
    const cambiaOtro = [...ensayo.crudo.enlaces.values()].some((l) => l.definicionId === definicion && l.actualizadoEn === T && loQueDiceDe(paso, definicion, l.terminoId))
    return dice || (antes.calculo.derivado.devueltos.has(x.id) && cambiaOtro) ? null : 'lo pone o lo quita, y de él no se ha dicho nada'
  }

  // Mandar un término a la papelera no dice nada de ninguna preferida: sus grupos se van enteros y vuelven igual. El de otro, que se ve «en
  // uso», puede quedarse sin la que mandaba, si se va con este: ahí vale lo mismo que con cualquier gesto.
  if (p.op === 'mandar' && p.tabla === 'terminos' && dondeAcaba(antes.crudo, termino) === p.id) return 'mandar un término a la papelera no escribe ninguna marca suya de preferida'
  const aMano = ensayo.crudo.enlaces.get(x.id)!.actualizadoEn === T
  const llegaba = seVeia !== undefined && (!guardado || (guardado.borradoEn !== null && texto(seVeia) !== texto(guardado)))
  if (d.preferidaEn !== T) {
    const nace = !guardado && !d.preferida && d.preferidaEn === 0 && !saldriaMarcada(paso, x.id)
    const comoSeVeia = llegaba && d.preferida === seVeia.preferida && d.preferidaEn === Math.max(seVeia.preferidaEn, guardado ? guardado.preferidaEn + Number(guardado.preferida !== seVeia.preferida) : 0)
    return aMano && (nace || comoSeVeia) ? null : 'la marca no lleva la fecha del gesto'
  }
  if (d.preferida) {
    // Al unir, la que ya se veía preferida en uno de ellos se vuelve a marcar, donde está, si al juntarse no fuera a serlo.
    const sigueSiendolo = p.op === 'unir' && guardado?.preferida && retrato(antes.calculo).get(`en:${definicion}~${dondeAcaba(antes.crudo, termino)}`) === 'preferida'
    return dice?.marca || sigueSiendolo ? null : 'la marca sin que nadie lo pida'
  }
  if (dice?.marca === false) return null
  // El «no» con fecha solo lo escribe quien de verdad la quita: donde se pone, solo si al quedar como queda la tendría, o si lo guardado
  // la llevaba de cuando estuvo ahí, aunque hoy la tape un «no» dicho en un término unido. Si la trae de uno unido y ahí ya hay otra, se
  // escribe en los dos: ninguno de los dos «no» está de más porque esté el otro.
  if (aMano) {
    if ((guardado?.preferida && !retrato(antes.calculo).has(`en:${x.id}`)) || saldriaMarcada(paso, x.id, ...losQueLlegan(ensayo.crudo, x.id))) return null
    return guardado || llegaba ? 'le escribe que no es la preferida, y no hacía falta' : 'nace con un «no» con fecha, y de su marca nadie ha dicho nada'
  }
  if (!guardado?.preferida || guardado.borradoEn !== null) return 'le escribe un «no» y no llevaba la marca'
  return pierdeLaMarca(paso, definicion, termino) ? null : 'le quita la marca sin que nadie lo pida'
}

/**
 * ¿Pierde esa definición la marca sin que el dueño lo diga? Sí, si ahí queda otra que deja el gesto; si es ella la que llega, vuelve o se
 * recupera donde ya hay una, o la que estaba vaciada y vuelve con su término; si al unir ahí queda la que vale, o fuera a salir una que no
 * se veía marcada; y si la tapaba otra que ya no es la preferida.
 */
function pierdeLaMarca(paso: Gesto, definicion: Id, termino: Id): boolean {
  const { pedido: p, antes, ensayo } = paso
  const grupo = grupoDe(ensayo.crudo, definicion, termino)
  const lasOtras = marcadasGuardadas(ensayo.crudo).filter((m) => m.grupo === grupo && m.definicion !== definicion)
  const otras = new Set(lasOtras.map((m) => m.definicion))
  const [seVeiaEn, queda] = [dondeAcaba(antes.crudo, termino), dondeAcaba(ensayo.crudo, termino)]
  if (p.op === 'unir' && p.tabla === 'terminos' && queda === p.queda) {
    const { a, puesto } = unionesSegunLasReglas(antes.crudo).enlacesDe(antes.crudo.definiciones.get(definicion)!).find((l) => l.terminos[0] === seVeiaEn)!
    return otras.size > 0 || (!(puesto && a.preferida) && saldriaMarcada(paso, `${definicion}~${termino}`))
  }
  const suya = laDelGesto(paso)
  if (suya !== undefined && otras.has(suya) && laDejaMarcada(paso, suya, grupo)) return true
  const [seVeia, seVe] = [antes, ensayo].map((m) => retrato(m.calculo)) as [Retrato, Retrato]
  if (definicion === suya && otras.size > 0 && (cambiaDeAcepcion(paso, definicion) || !seVeia.has(`en:${definicion}~${seVeiaEn}`))) return true
  if (estabaVaciada(paso, { definicion, termino }) && lasOtras.some((m) => !estabaVaciada(paso, m))) return true
  const laTapaba = antes.calculo.derivado.apagadas.get(`${definicion}~${seVeiaEn}`)
  return laTapaba !== undefined && (seVe.get(`en:${laTapaba}`) !== 'preferida' || cambiaDeAcepcion(paso, definicion) || cambiaDeAcepcion(paso, partirEnlace(laTapaba)[0]))
}

/** Los otros enlaces guardados de esa definición que se ven donde ese: los de los términos que se le han unido, o al que se ha unido el suyo. */
function losQueLlegan(crudo: Crudo, id: string): string[] {
  const [definicion, termino] = partirEnlace(id)
  const alMismo = (otro: Id): boolean => otro !== termino && dondeAcaba(crudo, otro) === dondeAcaba(crudo, termino)
  return [...crudo.enlaces.values()].filter((l) => l.definicionId === definicion && alMismo(l.terminoId)).map((l) => l.id)
}

/**
 * Si el gesto no dijera nada de su marca (la de ese enlace y, si se dicen, la de otros de la misma definición), ¿la tendría donde acaba al
 * quedar todo como queda? También cuenta si otra se la tapa: saldría el aviso de que hay dos.
 */
function saldriaMarcada({ antes, ensayo, T }: Gesto, id: string, ...otros: readonly string[]): boolean {
  const [definicion, termino] = partirEnlace(id)
  const donde = `${definicion}~${dondeAcaba(ensayo.crudo, termino)}`
  const enlaces = new Map(ensayo.crudo.enlaces)
  for (const uno of [id, ...otros]) {
    const [era, ahora] = [antes.crudo.enlaces.get(uno), enlaces.get(uno)!]
    if (ahora.actualizadoEn === T) enlaces.set(uno, { ...ahora, preferida: era?.preferida ?? false, preferidaEn: era?.preferidaEn ?? 0 })
    else if (era) enlaces.set(uno, era)
    else enlaces.delete(uno)
  }
  const { visto, derivado } = vista({ ...ensayo.crudo, enlaces })
  return Boolean(visto.enlaces.get(donde)?.preferida) || derivado.apagadas.has(donde)
}

// ---------------------------------------------------------------------------
// P5. Lo que tocas queda como lo dejaste
// ---------------------------------------------------------------------------

/** Lo que se lee en una ficha, sin sus referencias ni su existencia: al volver, pueden pasar a verse, o a verse vacías; lo demás, igual. */
const sinReferencias = (x: unknown): string => texto({ ...(x as object), obraId: 0, edicionId: 0, autorId: 0, promulgadoPorId: 0, existeEn: 0, borradoEn: 0, unidoA: 0 })

/** Lo que se vació con esa ficha y sigue siendo suyo: las definiciones puestas en un término, y las ediciones de un documento (apartado 4). */
function loQueSeVacioConEsa(crudo: Crudo, tabla: Tabla, id: Id): string[] {
  const m = crudo.marcas.get(id)
  const suya = tabla === 'terminos' ? 'definiciones' : tabla === 'obras' ? 'ediciones' : null
  if (!suya || m?.tabla !== tabla) return []
  const esSuya = (x: Id): boolean => (suya === 'definiciones' ? crudo.enlaces.get(`${x}~${id}`)?.borradoEn === null : crudo.ediciones.get(x)?.obraId === id)
  return Object.entries(m.con ?? {}).filter(([x, fecha]) => comoEsta(crudo, suya, x) === 'viva' && fecha >= crudo[suya].get(x)!.existeEn && esSuya(x)).map(([x]) => `${suya}:${x}`)
}

/** Lo que tendría que verse después del gesto y no se ve. */
export function loQueNoQuedo(elPaso: Gesto): string[] {
  const paso = comoSeDice(elPaso)
  const { pedido: p, antes, ensayo } = paso
  const [a, d] = [retrato(antes.calculo), retrato(ensayo.calculo)]
  const malos: string[] = []
  const exigir = (bien: boolean, que: string): void => void (bien || malos.push(que))
  if (p.op === 'corregir' && yaSeGuardo(elPaso)) {
    exigir(nuevas(paso, p.tabla).length === 0, `${p.tabla}:${p.id} ya se había guardado con ese formulario y sigue viva, y crea otra: ${nuevas(paso, p.tabla).join(', ')}`)
    // Si se ve en la papelera porque se fue con lo suyo, es la misma ficha: sin cambios no se escribe nada, y con cambios no se deja.
    const enLaPapelera = situacion(a, `${p.tabla}:${p.id}`).startsWith('papelera')
    exigir(!enLaPapelera || ensayo.crudo === antes.crudo, `${p.tabla}:${p.id} se ve en la papelera con lo suyo, y guardar otra vez su formulario escribe`)
  }
  /**
   * En un término «en uso» se ven solo las definiciones con prueba, y tocarla puede dársela: ahí puede aparecer. Y si se veía por ella y
   * ahora tiene uno vivo, ese término ya no hace falta y vuelve a la papelera (apartado 2, c 1).
   */
  const quedaEn = (id: Id, losQueTenia: readonly Id[], pedidos: readonly Id[] = []): void => {
    // El enlace supuesto nunca se guarda (apartado 2, a): con el primero de verdad deja de existir, aunque el dueño hubiera restaurado su
    // término. Solo sigue en él si el gesto habla de ese mismo término: entonces el enlace de verdad es ese.
    const yaNoSeSupone = !tieneEnlaces(antes.crudo, id) && tieneEnlaces(ensayo.crudo, id)
    const terminos = losQueTenia.filter((t) => !(yaNoSeSupone && t === `p-${id}` && !pedidos.includes(t)))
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
      // Si cambia de documento, la edición se guarda como quedó en el formulario: la que hubiera debajo era del otro.
      const [era, suya] = [antes.calculo.visto.definiciones.get(id), ensayo.crudo.definiciones.get(id)]
      if (era && 'obraId' in p.campos && p.campos.obraId !== era.obraId && !('edicionId' in p.campos)) exigir(suya?.edicionId === era.edicionId, `guarda la edición ${suya?.edicionId}, y se veía ${era.edicionId}`)
      // Un formulario guardado otra vez más tarde puede traer un término que ya está en la papelera, y ella sigue con él sin verse ahí:
      // eso no es ponérselo, y se queda como está. (En uno «en uso», lo que no se ve en él la vista lo da por quitado: ahí sí se pone.)
      const siguenConEl = [...antes.calculo.visto.enlaces.values()].filter((l) => l.definicionId === id && l.borradoEn === null && !a.has(`en:${l.id}`)).map((l) => l.terminoId)
      const dichos = Object.keys(p.en ?? {}).filter((t) => !siguenConEl.includes(t))
      const queSePonen = dichos.filter((t) => !a.has(`en:${id}~${t}`))
      quedaEn(id, p.en ? dichos : terminosDe(a, id), queSePonen)
      for (const [t, si] of Object.entries(p.en ?? {})) {
        if (siguenConEl.includes(t)) continue
        const como = d.get(`en:${id}~${t}`)
        exigir(como === (si ? 'preferida' : 'sí') || (como === undefined && !queSePonen.includes(t)), `en ${t} tenía que quedar ${si ? 'preferida' : 'sin marca'}`)
      }
      break
    }
    case 'mandar': {
      exigir(situacion(d, `${p.tabla}:${p.id}`) === 'papelera', `queda ${situacion(d, `${p.tabla}:${p.id}`)}`)
      // Si era un término «en uso» que otro aparato había vaciado, cae su marca, y lo que se vació con él vuelve a verse en la papelera, con
      // él: se puede vaciar otra vez (apartado 4, caso A5).
      const marca = p.tabla === 'terminos' && comoEsta(antes.crudo, 'terminos', p.id) !== 'papelera' ? antes.crudo.marcas.get(p.id) : undefined
      if (!marca) break
      exigir(comoEsta(ensayo.crudo, 'terminos', p.id) === 'papelera', `su marca no cae: está ${comoEsta(ensayo.crudo, 'terminos', p.id)}`)
      for (const [x, fecha] of Object.entries(marca.con ?? {})) {
        const suya = ensayo.crudo.definiciones.get(x)
        const seVacioConEl = suya !== undefined && comoEsta(ensayo.crudo, 'definiciones', x) === 'viva' && fecha >= suya.existeEn && ensayo.crudo.enlaces.get(`${x}~${p.id}`)?.borradoEn === null
        if (seVacioConEl && !a.has(`definiciones:${x}`)) exigir(situacion(d, `definiciones:${x}`).startsWith('papelera'), `la definición ${x} se vació con él y no vuelve a verse en la papelera: ${situacion(d, `definiciones:${x}`)}`)
      }
      break
    }
    case 'restaurar': {
      const ficha = `${p.tabla}:${p.id}`
      exigir(situacion(d, ficha) === 'viva', `queda ${situacion(d, ficha)}`)
      if (p.tabla === 'definiciones') exigir(terminosDe(d, p.id).length > 0, 'queda sin términos')
      exigir(sinReferencias(antes.calculo.visto[p.tabla].get(p.id)) === sinReferencias(ensayo.calculo.visto[p.tabla].get(p.id)), 'no vuelve con lo que enseñaba la papelera')
      break
    }
    case 'recuperar': {
      const ficha = `${p.tabla}:${p.id}`
      exigir(situacion(a, ficha) === 'no se ve', `se recupera algo que se veía: ${situacion(a, ficha)}`)
      exigir(situacion(d, ficha) === 'viva', `queda ${situacion(d, ficha)}`)
      if (p.tabla === 'definiciones') exigir(terminosDe(d, p.id).length > 0, 'queda sin términos')
      exigir(sinReferencias(antes.crudo[p.tabla].get(p.id)) === sinReferencias(ensayo.calculo.visto[p.tabla].get(p.id)), 'no vuelve con lo que había guardado')
      for (const k of loQueSeVacioConEsa(antes.crudo, p.tabla, p.id)) exigir(seVe(d, k), `${k} se vació con ${ficha} y no vuelve con ${p.tabla === 'terminos' ? 'él' : 'ella'}`)
      break
    }
    case 'vaciar':
      exigir([...d.values()].every((como) => !como.startsWith('papelera')), 'queda algo en la papelera')
      malos.push(...loQueNoSeVacio(paso, a))
      break
    case 'terminos':
      quedaEn(p.id, [...new Set([...terminosDe(a, p.id).filter((t) => !p.quitar.includes(t)), ...p.poner])], [...p.poner, ...p.quitar])
      break
    case 'preferida':
      exigir(d.get(`en:${p.id}~${p.termino}`) === (p.si ? 'preferida' : 'sí'), `en ${p.termino} queda ${d.get(`en:${p.id}~${p.termino}`) ?? 'fuera'}`)
      // Marcarla, también si ya era la que se veía, deja sin marca a las que lo estaban a la vez: así se quita el aviso de que hay dos.
      for (const [otra, gana] of ensayo.calculo.derivado.apagadas) exigir(!p.si || gana !== `${p.id}~${p.termino}`, `${otra} sigue marcada a la vez que ella`)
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
  malos.push(...preferidasQueNadieCambia(paso, a, d))
  return malos
}

/**
 * Ninguna definición pasa a ser la preferida de un término, ni deja de serlo, si no se dice: marcándola, o marcando a otra de su misma
 * acepción. No cuenta lo que vuelve a verse, con su marca, porque se restaura o se va un término; ni lo que gana el que se queda con lo de
 * otro (de ese se ocupa `loQueNoSeUnio`) o pierde al separarse.
 */
function preferidasQueNadieCambia({ pedido: p, antes, ensayo }: Gesto, a: Retrato, d: Retrato): string[] {
  const seMueven = new Set([...antes.calculo.derivado.destino, ...ensayo.calculo.derivado.destino].filter(([unido]) => situacion(a, `terminos:${unido}`) !== situacion(d, `terminos:${unido}`)).map(([, queda]) => queda))
  const seMueve = (t: Id): boolean => seMueven.has(t) || situacion(a, `terminos:${t}`) !== situacion(d, `terminos:${t}`)
  const enFormulario = (p.op === 'crear' || p.op === 'corregir') && p.tabla === 'definiciones'
  const id = p.op === 'crear' ? [...ensayo.crudo.definiciones.keys()].find((x) => !antes.crudo.definiciones.has(x)) : 'id' in p ? p.id : undefined
  /** Lo que se ha dicho de ese enlace: si es la preferida, o nada. */
  const dicho = (definicion: Id, t: Id): boolean | undefined => (definicion !== id ? undefined : p.op === 'preferida' && p.termino === t ? p.si : enFormulario ? p.en?.[t] : undefined)
  const acepcionDe = (x: Id): string => clave(ensayo.calculo.visto.definiciones.get(x)?.acepcion ?? '')
  const deUnTermino = 'tabla' in p ? p.tabla === 'terminos' : p.op === 'crearTerminos'
  const malos: string[] = []
  for (const [k, como] of a) {
    if (!k.startsWith('en:') || !d.has(k) || d.get(k) === como) continue
    const [definicion, t] = partirEnlace(k.slice('en:'.length))
    if (seMueve(t) || dicho(definicion, t) === (d.get(k) === 'preferida')) continue
    // La que lo es ahora en su lugar es la del gesto: la acaba de marcar, o ya lo era y ha cambiado de acepción. Puede no verse ahí: si su
    // formulario la pone además en otro término, el que está «en uso» ya no la enseña.
    const suGrupo = grupoDe(ensayo.crudo, definicion, t)
    const quedaMarcada = (x: Id): boolean => marcadasGuardadas(ensayo.crudo).some((m) => m.definicion === x && m.grupo === suGrupo)
    const otra = id !== undefined && (dicho(id, t) === true || a.get(`en:${id}~${t}`) === 'preferida') && quedaMarcada(id)
    // O una que no se veía en él, y vuelve con la marca que tenía porque vuelve o se va otro término suyo: de eso solo se escribe el término.
    const vuelve = deUnTermino && definicionesDe(d, t).some((x) => !a.has(`en:${x}~${t}`) && d.get(`en:${x}~${t}`) === 'preferida' && acepcionDe(x) === acepcionDe(definicion))
    if (como !== 'preferida' || !(otra || vuelve)) malos.push(`${definicion} ${como === 'preferida' ? 'deja de ser' : 'pasa a ser'} la preferida de ${t}, y nadie lo ha dicho`)
  }
  // Y no quedan dos marcadas donde no las había; salvo que una vuelva así, con su marca.
  for (const [x, gana] of ensayo.calculo.derivado.apagadas) {
    const vuelve = deUnTermino && !(a.has(`en:${x}`) && a.has(`en:${gana}`))
    if (!antes.calculo.derivado.apagadas.has(x) && !vuelve && !seMueve(partirEnlace(x)[1])) malos.push(`${x} y ${gana} quedan marcadas las dos como preferidas`)
  }
  return malos
}

/**
 * «Vaciar» quita lo que la papelera enseña, y nada más (apartado 4). Una marca, con la fecha de su existencia y a quién se unió, por cada
 * ficha que está en la papelera en lo guardado y se ve en ella. Lo que no se ha borrado y la papelera enseñaba con ella, en la lista de esa
 * marca; lo que enseñaba con algo «en uso», o con un documento que no existe, con su propia marca; y lo que enseñaba con el letrero (todo lo
 * suyo ya vaciado), en las listas de las marcas que había, sin cambiarles la fecha. Lo que está «en uso» no se marca.
 */
function loQueNoSeVacio({ antes, ensayo }: Gesto, a: Retrato): string[] {
  const [eran, son] = [antes.crudo.marcas, ensayo.crudo.marcas]
  const [conLoSuyo, solas] = [loQueSeVaConLoSuyo(antes.crudo), loQueSeVaciaSolo(antes)]
  const malos: string[] = []
  const exigir = (bien: boolean, que: string): void => void (bien || malos.push(que))
  /** Las marcas nuevas que tocan, y lo que puede entrar en la lista de cada una. */
  const [tocan, puedeEntrar] = [new Set<Id>(), new Set<string>()]
  for (const tabla of TABLAS) {
    for (const f of (antes.crudo[tabla] as ReadonlyMap<Id, Registro & { unidoA?: Id }>).values()) {
      const k = `${tabla}:${f.id}`
      const [como, m] = [comoEsta(antes.crudo, tabla, f.id), son.get(f.id)]
      if (situacion(a, k) !== 'papelera') continue
      if (como === 'papelera') {
        tocan.add(f.id)
        exigir(m?.tabla === tabla && m.actualizadoEn === f.existeEn && m.borradoEn === f.borradoEn && m.unidoA === f.unidoA, `la marca de ${k} es ${texto(m)}, y la ficha ${texto(f)}`)
      }
      if (como !== 'viva') continue
      const suyos = (conLoSuyo.get(k) ?? []).map(([suTabla, id]) => ({ id, como: comoEsta(antes.crudo, suTabla, id) }))
      for (const x of suyos) if (x.como !== 'ausente') puedeEntrar.add(`${x.id} ${f.id}`)
      if (solas.has(k)) {
        tocan.add(f.id)
        const propia = m?.tabla === tabla && m.actualizadoEn === f.existeEn && m.unidoA === undefined && m.con === undefined
        exigir(propia, `${k} se veía en la papelera con algo «en uso», o sin su documento, y no recibe su propia marca: ${texto(m)}`)
        continue
      }
      // Con algo en la papelera, basta la lista de su marca: quien la mire después, la encuentra en ella (apartado 2, c 4: «alguna»).
      const conAlgoEnLaPapelera = suyos.some((x) => x.como === 'papelera')
      for (const x of suyos) {
        if (x.como === 'ausente' || (conAlgoEnLaPapelera && x.como !== 'papelera')) continue
        exigir(son.get(x.id)?.con?.[f.id] === f.existeEn, `${k} se veía en la papelera con ${x.id} y no entra en la lista de su marca: ${texto(son.get(x.id))}`)
      }
    }
  }
  for (const [id, era] of eran) {
    const es = son.get(id)
    if (tocan.has(id)) continue
    const lista = Object.entries(era.con ?? {}).every(([x, fecha]) => (es?.con?.[x] ?? -1) >= fecha)
    exigir(es?.tabla === era.tabla && es.actualizadoEn === era.actualizadoEn && es.borradoEn === era.borradoEn && es.unidoA === era.unidoA && lista, `la marca de ${era.tabla}:${id}, que ya estaba, cambia: ${texto(era)} → ${texto(es)}`)
  }
  for (const [id, m] of son) {
    const seVeia = situacion(a, `${m.tabla}:${id}`)
    if (!eran.has(id)) exigir(tocan.has(id), seVeia === 'papelera' ? `marca ${m.tabla}:${id}, que se iba con lo suyo: va en su lista` : `marca ${m.tabla}:${id}, que la papelera no enseñaba (${seVeia})`)
    for (const [x, fecha] of Object.entries(m.con ?? {})) {
      exigir(eran.get(id)?.con?.[x] === fecha || puedeEntrar.has(`${id} ${x}`), `en la lista de ${m.tabla}:${id} entra ${x}, que la papelera no enseñaba con ello`)
    }
  }
  return malos
}

/** Unir: el que queda, vivo y con lo de todos; los otros, en la papelera; y las preferidas del que queda, las que tenía. */
function loQueNoSeUnio({ antes, ensayo }: Gesto, p: Extract<Pedido, { op: 'unir' }>, a: Retrato, d: Retrato): string[] {
  const malos: string[] = []
  const exigir = (bien: boolean, que: string): void => void (bien || malos.push(que))
  // Lo que está en la papelera y se ve porque algo lo usa no se une: el error dice que se restaure antes (`loQueSeNiegaMal`).
  for (const id of [p.queda, ...p.otros]) exigir(situacion(a, `${p.tabla}:${id}`) !== 'en uso', `une ${id}, que estaba «en uso», sin pedir que se restaure antes`)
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
    // Ninguna definición cambia la URL ni la fecha que muestra: ni las suyas, ni las que toma de su edición o de su obra. Solo si vuelve a
    // enseñar la edición que tenía guardada, que era de otra de las que se unen, muestra la de esa edición.
    for (const f of antes.calculo.visto.definiciones.values()) {
      const [era, es] = [loQueMuestra(antes.calculo, f.id), loQueMuestra(ensayo.calculo, f.id)]
      const vuelve = era.edicion ? undefined : es.edicion
      exigir(es.url === (f.url || vuelve?.url || era.url), `definiciones:${f.id} mostraba la URL «${era.url}» y ahora «${es.url}»`)
      exigir(era.fecha === 'null' || era.fecha === es.fecha, `definiciones:${f.id} mostraba la fecha ${era.fecha} y ahora ${es.fecha}`)
    }
    return malos
  }

  const todos = [p.queda, ...p.otros]
  const aLaQueQueda = (x: Id): Id => (p.otros.includes(x) ? p.queda : x)
  // Una que se quitó de dos términos en el mismo instante se le devuelve a uno, y al unir ese puede tocarle al otro: no está puesta en ninguno.
  const seQuitoALaVez = (x: Id): boolean => {
    const quitados = [...antes.crudo.enlaces.values()].filter((l) => l.definicionId === x).map((l) => l.borradoEn)
    return !quitados.includes(null) && new Set(quitados).size < quitados.length
  }
  const definiciones = [...new Set(todos.flatMap((t) => definicionesDe(a, t)))].filter((x) => !seQuitoALaVez(x)).sort()
  const quedan = definicionesDe(d, p.queda).filter((x) => !seQuitoALaVez(x)).sort()
  exigir(texto(definiciones) === texto(quedan), `en el que queda se ven ${quedan.join(', ')} y tenían que verse ${definiciones.join(', ')}`)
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
  const lasSuyas = preferidas(d, p.queda, visto)
  exigir(texto([...esperadas].sort()) === texto([...lasSuyas].sort()), `las preferidas del que queda son ${texto([...lasSuyas])} y tenían que ser ${texto([...esperadas])}`)
  return malos
}

/**
 * La URL y la fecha con las que se ve una definición: las suyas o, si no tiene, las de su edición o las de su obra. Una de la papelera puede
 * nombrar todavía una edición que ha pasado a otra obra: no cuenta, porque al restaurarla se vería sin ella.
 */
function loQueMuestra({ visto }: Calculo, id: Id): { url: string; fecha: string; edicion: Edicion | undefined } {
  const f = visto.definiciones.get(id)!
  const [suya, obra] = [visto.ediciones.get(f.edicionId ?? ''), visto.obras.get(f.obraId ?? '')]
  const edicion = suya?.obraId === f.obraId ? suya : undefined
  return { url: f.url || edicion?.url || obra?.url || '', fecha: texto(f.fecha ?? obra?.fecha ?? null), edicion }
}

// ---------------------------------------------------------------------------
// P5. Lo que no se deja hacer
// ---------------------------------------------------------------------------

const AL_UNIR: Record<TablaUnible, readonly [el: string, o: 'o' | 'a']> = { terminos: ['El término', 'o'], autores: ['El autor', 'o'], obras: ['El documento', 'o'] }

/**
 * Una negativa que no toca, o que no dice qué hacer (apartado 3). Lo que se ve se puede mandar a la papelera: un término, también si está
 * «en uso»; un autor, un documento o una edición, si no los usa nada visible, y si ya están en la papelera y se ven «en uso», se dice que se
 * restauren. Y a quien une algo «en uso» se le dice que lo restaure antes.
 */
export function loQueSeNiegaMal(p: Pedido, motivo: string, { crudo, calculo }: { crudo: Crudo; calculo: Calculo }): string[] {
  const r = retrato(calculo)
  const { visto } = calculo
  if (p.op === 'crear') return elFormularioQueSeNiegaMal(p, motivo, { crudo, calculo })
  if (p.op === 'mandar') {
    const se = situacion(r, `${p.tabla}:${p.id}`)
    const definiciones = [...visto.definiciones.values()].filter((x) => x.borradoEn === null)
    const laUsan =
      p.tabla === 'autores' ? [...visto.obras.values()].some((o) => o.borradoEn === null && [o.autorId, o.promulgadoPorId].includes(p.id))
      : p.tabla === 'obras' ? definiciones.some((x) => x.obraId === p.id)
      : p.tabla === 'ediciones' && definiciones.some((x) => x.edicionId === p.id)
    const sePuede = p.tabla === 'terminos' || p.tabla === 'definiciones' ? seVe(r, `${p.tabla}:${p.id}`) : se === 'viva' && !laUsan
    if (sePuede) return [`${p.tabla}:${p.id} se ve ${se} y no deja mandarla a la papelera: «${motivo}»`]
    // Un autor, un documento o una edición que ya está en la papelera y se ve «en uso» no se manda otra vez: se dice que se restaure.
    const yaLoEsta = se === 'en uso' && comoEsta(crudo, p.tabla, p.id) === 'papelera'
    return yaLoEsta && motivo !== EN_LA_PAPELERA ? [`${p.tabla}:${p.id} ya está en la papelera y se ve «en uso», y el error no dice que se restaure: «${motivo}»`] : []
  }
  if (p.op === 'recuperar') return loQueNoSeRecuperaMal(p, motivo, { crudo, calculo })
  if (p.op !== 'unir') return []
  const todos = [p.queda, ...p.otros]
  const enUso = todos.filter((id) => situacion(r, `${p.tabla}:${id}`) === 'en uso')
  // Si además falta alguno, o está repetido, el error puede ser de eso.
  if (enUso.length === 0 || new Set(todos).size < todos.length || !todos.every((id) => seVe(r, `${p.tabla}:${id}`))) return []
  const [el, o] = AL_UNIR[p.tabla]
  const loDice = enUso.some((id) => {
    const { nombre, titulo } = visto[p.tabla].get(id) as { nombre?: string; titulo?: string }
    const [principio, final] = [`${el} «${nombre ?? titulo}» `, `Restáural${o} antes de unirl${o}.`]
    // De lo que se vació, o no consta, el diseño no da otro texto: ahí vale lo que diga en medio.
    if (comoEsta(crudo, p.tabla, id) !== 'papelera') return motivo.startsWith(principio) && motivo.endsWith(final)
    return motivo === `${principio}está en la papelera, y se ve porque algo l${o} usa. ${final}`
  })
  return loDice ? [] : [`une ${enUso.join(' y ')}, que se ve «en uso», y el error no dice que se restaure antes: «${motivo}»`]
}

/**
 * «Recuperar» vale para todo lo que no se ve y consta en lo guardado, salvo la edición de un documento que no existe (de ella se dice lo
 * mismo que al restaurarla). Sobre lo que se ve, el error dice cómo se ve y, si no está vivo, que para eso está «Restaurar».
 */
function loQueNoSeRecuperaMal(p: Extract<Pedido, { op: 'recuperar' }>, motivo: string, { crudo, calculo }: Momento): string[] {
  const se = situacion(retrato(calculo), `${p.tabla}:${p.id}`)
  const sinDocumento = p.tabla === 'ediciones' && comoEsta(crudo, 'obras', crudo.ediciones.get(p.id)?.obraId ?? '') === 'ausente'
  const esperado = {
    viva: ['ya se ve'],
    'en uso': ['se sigue viendo', 'Restáuralo'],
    papelera: ['está en la papelera', 'Restáuralo'],
    'no se ve': crudo[p.tabla].has(p.id) ? (sinDocumento ? ['su documento ya no existe'] : null) : ['no queda nada guardado'],
  }[se as 'viva' | 'en uso' | 'papelera' | 'no se ve']
  if (esperado === null) return [`${p.tabla}:${p.id} no se ve, sigue en lo guardado y no se deja recuperar: «${motivo}»`]
  return esperado.every((x) => motivo.includes(x)) ? [] : [`${p.tabla}:${p.id} ${se === 'no se ve' ? 'no se ve' : `se ve ${se}`}, y el error de «Recuperar» no lo dice: «${motivo}»`]
}

/**
 * Guardar otra vez un formulario nuevo (apartado 3, `idParaCrear`). Si lo que creó está en la papelera, tapado o vaciado, también con lo
 * suyo, se crea otra ficha: no se niega por estar en la papelera. Si sigue vivo y se ve en la papelera porque se fue con lo suyo, es la
 * misma ficha: sin cambios no se niega, y con cambios se dice que se restaure.
 */
function elFormularioQueSeNiegaMal(p: Extract<Pedido, { op: 'crear' | 'corregir' }>, motivo: string, { crudo, calculo }: Momento): string[] {
  const ficha = `${p.tabla}:${p.id}`
  if (motivo === SOBRE_LO_QUE_NO_SE_VE) return [`${ficha} ya no cuenta como viva (${comoEsta(crudo, p.tabla, p.id)}${seVacioConLoSuyo(crudo, p.tabla, p.id) ? ', vaciada con lo suyo' : ''}), y el formulario nuevo se guarda sobre ella`]
  if (motivo === NO_ESTA || motivo === LA_USAN) return []
  const se = situacion(retrato(calculo), ficha)
  if (!seGuardaSobreElla(crudo, p.tabla, p.id)) return comoEsta(crudo, p.tabla, p.id) !== 'ausente' && motivo === EN_LA_PAPELERA ? [`${ficha} ya no cuenta como viva, y en vez de crear otra se niega: «${motivo}»`] : []
  if (!se.startsWith('papelera')) return []
  const vista = calculo.visto[p.tabla].get(p.id) as unknown as Record<string, unknown>
  const suyos = [...calculo.visto.enlaces.values()].filter((l) => l.definicionId === p.id && l.borradoEn === null).map((l) => [l.terminoId, l.preferida] as const)
  const cambiaCampos = Object.entries(p.campos).some(([k, v]) => texto(vista[k]) !== texto(v))
  const cambiaTerminos = p.en !== undefined && texto([...suyos].sort()) !== texto(Object.entries(p.en).sort())
  if (!cambiaCampos && !cambiaTerminos) return [`${ficha} se ve en la papelera con lo suyo, y guardar otra vez su formulario sin cambios se niega: «${motivo}»`]
  // Si además pone un término que no se ve, o cambia ahí la marca, el error puede ser de eso.
  const ponePerdido = Object.entries(p.en ?? {}).some((uno) => !suyos.some((suyo) => texto(suyo) === texto(uno)) && !seVe(retrato(calculo), `terminos:${uno[0]}`))
  return motivo === EN_LA_PAPELERA || ponePerdido ? [] : [`${ficha} se ve en la papelera con lo suyo, y al cambiarla no dice que se restaure: «${motivo}»`]
}
const EN_LA_PAPELERA = 'Está en la papelera. Restáuralo para cambiarlo.'

/** P14. Vaciar no cambia nada de lo que se ve vivo. */
export function loQueCambiaAlVaciar({ pedido, antes, ensayo }: Gesto): string[] {
  if (pedido.op !== 'vaciar') return []
  const [a, d] = [loVivo(retrato(antes.calculo)), loVivo(retrato(ensayo.calculo))]
  return distintas(a, d).length > 0 ? [comparados(a, d)] : []
}
