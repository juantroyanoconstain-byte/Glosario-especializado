/**
 * P20 y P21 del apartado 12 de DATOS-v2.md. Ninguna de las dos admite excepciones.
 *
 * P20. «Vaciar» quita exactamente lo que la papelera enseñaba, y nada más cambia a la vista.
 * P21. Con un solo aparato no sale ningún aviso de otro aparato (nada tapado, recreado, devuelto, apagado ni con letrero) y ningún gesto
 *      cambia algo que no se dijo. Tampoco hay dos preferidas guardadas en el mismo sitio, que acabarían saliendo juntas (`dosMarcadas`,
 *      en segun-las-reglas.ts), ni una definición que se vea donde el dueño no la puso (`dondeNadieLaPuso`, en diario.ts).
 *
 * Se miran en el retrato, que lee la vista por su cuenta. Qué se dijo sale del pedido, no de lo que el gesto ha escrito ni de lo que
 * anuncia su efecto (que el efecto diga lo que cambia es P15).
 */
import { clave } from '../../../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import type { Calculo, ClaseDeAviso, ClaveDeFicha, Crudo } from '../../../../src/datos/nucleo/tipos'
import { comoEsta, loVaciado } from './guardado'
import type { Paso } from './mundo'
import { seQuedaSinEdicion } from './reglas'
import { comparados, distintas, gruposDe, retrato, situacion, terminosDe, type Retrato } from './retrato'
import type { Momento } from './sorpresas'

type Gesto = Extract<Paso, { que: 'gesto' }>

// ---------------------------------------------------------------------------
// P20. «Vaciar» quita lo que la papelera enseñaba, y nada más
// ---------------------------------------------------------------------------

/** Lo que estaba en la papelera y sigue a la vista, y lo que cambia sin haber estado en ella. Lo «en uso» no está en la papelera: se queda. */
export function loQueVaciarCambiaDeMas(antes: Momento, despues: Momento): string[] {
  const [a, d] = [retrato(antes.calculo), retrato(despues.calculo)]
  const ensenaba = new Set([...a].filter(([, como]) => como.startsWith('papelera')).map(([k]) => k))
  const siguen = [...ensenaba].filter((k) => d.has(k)).map((k) => `${k} estaba en la papelera y sigue a la vista: ${situacion(d, k)}`)
  const loDemas = distintas(a, d).filter((k) => !ensenaba.has(k))
  return [...siguen, ...(loDemas.length > 0 ? [`cambia lo que la papelera no enseñaba: ${comparados(a, d, loDemas)}`] : [])]
}

// ---------------------------------------------------------------------------
// P21. Con un solo aparato
// ---------------------------------------------------------------------------

/** Los avisos que solo puede causar otro aparato, o una copia dañada: los de la lista de P21 y, además, la palabra que no consta y el círculo de uniones. */
const DE_OTRO_APARATO: readonly ClaseDeAviso[] = ['sin-palabra', 'devuelta', 'circulo', 'termino-vaciado', 'documento-vaciado', 'preferidas']

/**
 * Nada tapado que se vea, nada recreado, ningún enlace devuelto, ninguna preferida apagada y nada con el letrero de que lo suyo se vació.
 * Lo que se ve «en uso» desde la papelera sí puede salir. Y una referencia que se ve vacía, también: el dueño puede cambiar de documento
 * una edición mientras la definición que la usa está en la papelera, y al restaurarla se ve sin edición, con su aviso.
 *
 * Lo vaciado no se ve nunca, si el dueño no ha recuperado nada. Si ha recuperado algo (`haRecuperado`), lo que eso usa se ve «en uso»: una
 * definición sola hace que se vea su término (apartado 3, fila «Recuperar»). Que se vea solo por eso lo mira `loQueNadieDijo`, gesto a gesto.
 */
export function avisosDeOtroAparato({ crudo, calculo: { visto, derivado } }: Momento, haRecuperado = false): string[] {
  const malos: string[] = []
  for (const tabla of TABLAS) {
    for (const id of visto[tabla].keys()) {
      const esta = comoEsta(crudo, tabla, id)
      if ((esta === 'tapada' && !haRecuperado) || esta === 'vaciada') malos.push(`${tabla}:${id} se vació, y se ve`)
      if (esta === 'ausente') malos.push(`${tabla}:${id} se ve recreada: no tiene ficha`)
    }
  }
  for (const [ficha, { desde }] of derivado.porNecesidad) {
    if (desde !== 'papelera' && !(desde === 'tapada' && haRecuperado)) malos.push(`${ficha} se ve «en uso», y no sale de la papelera: ${desde}`)
  }
  for (const id of derivado.devueltos) malos.push(`el enlace ${id} se ve devuelto`)
  for (const [id, gana] of derivado.apagadas) malos.push(`${id} está marcada a la vez que ${gana}, y se ve sin marca`)
  for (const id of derivado.conTerminoVaciado.keys()) malos.push(`la definición ${id} lleva el letrero de que su palabra se vació`)
  for (const id of derivado.conDocumentoVaciado.keys()) malos.push(`la edición ${id} lleva el letrero de que su documento se vació`)
  for (const a of derivado.avisos) if (DE_OTRO_APARATO.includes(a.clase)) malos.push(`sale el aviso (${a.clase}): ${a.frase}`)
  return [...new Set(malos)]
}

/** Importar una copia que hizo este mismo aparato no trae nada que no tenga: a la vista no cambia nada. */
export function loQueCambiaSuPropiaCopia(antes: Momento, despues: Momento): string[] {
  const [a, d] = [retrato(antes.calculo), retrato(despues.calculo)]
  return distintas(a, d).length > 0 ? [comparados(a, d)] : []
}

const contenidoDe = (r: Retrato, ficha: string): string | undefined => r.get(ficha)?.replace(/^(viva|en uso|papelera) /, '')
const partirEnlace = (id: string): [Id, Id] => [id.slice(0, id.lastIndexOf('~')), id.slice(id.lastIndexOf('~') + 1)]
const DE_TERMINO = /^(versiculo|expresion|familia):/
const de = (tabla: Tabla, ...ids: readonly Id[]): string[] => ids.map((id) => `${tabla}:${id}`)

/**
 * Las fichas de las que habla el gesto: la que nombra y, en un formulario o al poner y quitar, los términos que dice. Con un término va
 * aquel al que se unió: lo suyo se ve en él, y al restaurarlo vuelve.
 */
function nombradas(paso: Gesto, a: Retrato): Set<string> {
  const dichas = lasQueNombra(paso, a)
  for (const { derivado } of [paso.antes.calculo, paso.ensayo.calculo]) {
    for (const [unido, queda] of derivado.destino) if (dichas.has(`terminos:${unido}`)) dichas.add(`terminos:${queda}`)
  }
  return dichas
}

function lasQueNombra({ pedido: p, antes, ensayo }: Gesto, a: Retrato): Set<string> {
  const nuevas = (tabla: Tabla): Id[] => [...ensayo.crudo[tabla].keys()].filter((id) => !antes.crudo[tabla].has(id))
  switch (p.op) {
    case 'crear':
    case 'corregir': {
      // El formulario de una definición dice todos sus términos: los que pone y, por no decirlos, los que le quita.
      const suyas = [...new Set([p.id, ...nuevas(p.tabla)])]
      return new Set([...de(p.tabla, ...suyas), ...(p.en ? de('terminos', ...Object.keys(p.en), ...suyas.flatMap((id) => terminosDe(a, id))) : [])])
    }
    case 'mandar':
    case 'restaurar':
    case 'recuperar':
      return new Set(de(p.tabla, p.id))
    case 'unir':
      return new Set(de(p.tabla, p.queda, ...p.otros))
    case 'terminos':
      return new Set([...de('definiciones', p.id), ...de('terminos', ...p.poner, ...p.quitar)])
    case 'preferida':
      return new Set([...de('definiciones', p.id), ...de('terminos', p.termino)])
    case 'versiculo':
    case 'sinVersiculo':
    case 'sinFamilia':
      return new Set(de('terminos', p.termino))
    case 'familia':
      return new Set(de('terminos', p.uno, p.otro))
    case 'expresion':
    case 'sinExpresion':
      return new Set(de('terminos', p.expresion, p.palabra))
    case 'crearTerminos': {
      // Los que crea, los que ya había y elige, y los que ya se llamaban así: no se crea otro con el mismo nombre.
      const nombres = p.plan.terminos.map((t) => clave(t.nombre))
      const yaEstaban = [...antes.calculo.visto.terminos.values()].filter((t) => t.borradoEn === null && nombres.includes(clave(t.nombre))).map((t) => t.id)
      return new Set(de('terminos', ...nuevas('terminos'), ...p.plan.terminos.flatMap((t) => t.existente ?? []), ...yaEstaban))
    }
    default:
      return new Set()
  }
}

/**
 * Las fichas que se ven, en cualquiera de los dos momentos, y usan esa: sin ellas no estaría «en uso». A un término lo usan sus definiciones
 * y el otro término de cada expresión en la que está (apartado 2, c: mientras ese otro esté vivo).
 */
function lasQueLaUsan(momentos: readonly Calculo[], tabla: Tabla, id: Id): string[] {
  return momentos.flatMap(({ visto }) => {
    const obras = [...visto.obras.values()]
    const definiciones = [...visto.definiciones.values()]
    const ediciones = [...visto.ediciones.values()]
    if (tabla === 'autores') return de('obras', ...obras.filter((o) => o.autorId === id || o.promulgadoPorId === id).map((o) => o.id))
    if (tabla === 'obras') return [...de('definiciones', ...definiciones.filter((x) => x.obraId === id).map((x) => x.id)), ...de('ediciones', ...ediciones.filter((e) => e.obraId === id).map((e) => e.id))]
    if (tabla === 'ediciones') return de('definiciones', ...definiciones.filter((x) => x.edicionId === id).map((x) => x.id))
    if (tabla === 'terminos') {
      const conOtro = [...visto.expresiones.values()].filter((x) => x.expresionId === id || x.palabraId === id)
      return [
        ...de('definiciones', ...[...visto.enlaces.values()].filter((l) => l.terminoId === id).map((l) => l.definicionId)),
        ...de('terminos', ...conOtro.map((x) => (x.expresionId === id ? x.palabraId : x.expresionId))),
      ]
    }
    return []
  })
}

/**
 * Lo que un gesto cambia a la vista sin haberlo dicho. Con un solo aparato, cada cosa que cambia es una de estas:
 * - una ficha de las que el gesto nombra (cómo queda lo dice P5);
 * - lo que va y vuelve con ellas, sin cambiar por dentro: las definiciones de un término y las ediciones de un documento, entre vivas y
 *   en la papelera; y lo que usa algo que el gesto nombra o mueve (`lasQueLaUsan`), entre la papelera y «en uso»;
 * - al unir autores o documentos, la referencia de las fichas que usaban al absorbido;
 * - un enlace, un versículo, una expresión o una familia de una ficha nombrada, o de una que ha cambiado de sitio con ellas (una
 *   definición deja de verse en un término «en uso» cuando otro de los suyos vuelve a estar vivo; una familia cambia para todos los
 *   suyos cuando cambia uno, aunque ese no se vea); y la marca de preferida, solo en un término que el gesto nombra o en uno de la
 *   definición que nombra.
 * Nada que no se veía aparece si el gesto no lo crea, y nada deja de verse: eso solo lo hace «Vaciar» (P20). Y una definición que se ve
 * en algún término vivo no aparece ni desaparece de ningún otro que el gesto no nombre (apartado 2, c: cuenta la fecha del enlace; si
 * no, corregirle una nota la haría aparecer donde el dueño no la espera).
 *
 * `haRecuperado`: el dueño ha recuperado algo, ahora o antes. Entonces lo vaciado aparece si el gesto cambia algo que lo usa, o con lo que se
 * vació; y mientras siga vaciado, y se vea solo porque algo lo usa, deja de verse cuando eso cambia.
 */
export function loQueNadieDijo(paso: Gesto, haRecuperado = paso.pedido.op === 'recuperar'): string[] {
  const { pedido: p, antes, ensayo } = paso
  if (p.op === 'vaciar' || p.op === 'vaciarGlosario') return []
  const [a, d] = [retrato(antes.calculo), retrato(ensayo.calculo)]
  const momentos = [antes.calculo, ensayo.calculo]
  const dichas = nombradas(paso, a)
  const cambian = distintas(a, d)
  const seMueven = new Set(cambian.filter((k) => !k.includes('~')))
  const tocada = (ficha: string): boolean => dichas.has(ficha) || seMueven.has(ficha)
  const malos: string[] = []
  const mal = (k: string, que: string): void => void malos.push(`${que}: ${comparados(a, d, [k])}`)

  /**
   * Con qué va cada ficha, en cualquiera de los dos momentos: una definición, con sus términos; una edición, con su documento y, si él
   * está en la papelera y se ve «en uso», con las definiciones que la usan (apartado 2, d: solo se ven con él las que usa una visible).
   */
  const loSuyo = (tabla: Tabla, id: Id): string[] =>
    momentos.flatMap(({ visto, derivado }) => {
      if (tabla === 'ediciones') return [`obras:${visto.ediciones.get(id)?.obraId}`, ...lasQueLaUsan(momentos, tabla, id)]
      if (tabla !== 'definiciones') return []
      return [...visto.enlaces.values()].filter((l) => l.definicionId === id).flatMap((l) => [`terminos:${l.terminoId}`, `terminos:${derivado.destino.get(l.terminoId)}`])
    })
  const usabaAlAbsorbido = (tabla: Tabla, id: Id): boolean => {
    if (p.op !== 'unir' || p.tabla === 'terminos') return false
    const { autorId, promulgadoPorId, obraId } = antes.calculo.visto[tabla].get(id) as { autorId?: Id | null; promulgadoPorId?: Id | null; obraId?: Id | null }
    return [autorId, promulgadoPorId, obraId].some((x) => typeof x === 'string' && p.otros.includes(x))
  }
  /** Una definición deja de necesitar un término, o lo necesita, también cuando cambia otro de los suyos (apartado 2, c: si tiene uno vivo, no saca a nadie). */
  const cambiaLoSuyo = (ficha: string, menos?: string): boolean =>
    tocada(ficha) || (ficha.startsWith('definiciones:') && loSuyo('definiciones', ficha.slice('definiciones:'.length)).some((x) => x !== menos && tocada(x)))
  /** Una referencia que se ve vacía (la edición es de otro documento) se ve como está guardada en la papelera, y vuelve a verse si deja de serlo. */
  const conReferenciaVacia = (ficha: string): boolean => momentos.some((c) => c.derivado.referenciasVacias.has(ficha as ClaveDeFicha))
  /**
   * La familia entera de un término, antes o después, también los que no se ven: por uno que está en la papelera sigue pasando la familia,
   * y al restaurar un término que se había unido a ese, sus lazos vuelven con él y los demás dejan de ser de la misma.
   */
  const deSuFamilia = (termino: Id): Id[] =>
    momentos.flatMap(({ visto }) => gruposDe([...visto.familias.values()].filter((x) => x.borradoEn === null)).filter((grupo) => grupo.includes(termino)).flat())
  /** Las definiciones que el gesto nombra se ven, antes o después, en ese término: su grupo es de los que el gesto toca. */
  const esDeUnaDicha = (termino: Id): boolean => [...dichas].some((f) => f.startsWith('definiciones:') && [a, d].some((r) => r.has(`en:${f.slice('definiciones:'.length)}~${termino}`)))

  /** ¿Cambia con el gesto algo que usa a esa ficha, o algo con lo que va? Que cambie ella misma no lo explica. */
  const cambiaAlgoSuyo = (tabla: Tabla, id: Id): boolean => [...lasQueLaUsan(momentos, tabla, id), ...loSuyo(tabla, id)].some((x) => cambiaLoSuyo(x, `${tabla}:${id}`))
  /** Está vaciada, y solo se ve mientras algo de lo recuperado la use. */
  const seVePorLoRecuperado = (crudo: Crudo, tabla: Tabla, id: Id): boolean => haRecuperado && loVaciado(crudo).has(`${tabla}:${id}`) && cambiaAlgoSuyo(tabla, id)

  for (const k of cambian) {
    if (k.startsWith('capitulo:')) {
      if (p.op !== 'capitulo') mal(k, 'cambia un capítulo')
      continue
    }
    if (k.startsWith('en:')) {
      const [definicion, termino] = partirEnlace(k.slice('en:'.length))
      if (a.has(k) !== d.has(k)) {
        if (!cambiaLoSuyo(`definiciones:${definicion}`) && !tocada(`terminos:${termino}`)) mal(k, 'el gesto no habla de esa definición, ni de ese término ni de otro de los suyos')
      } else if (!dichas.has(`definiciones:${definicion}`) && !dichas.has(`terminos:${termino}`) && !esDeUnaDicha(termino)) mal(k, 'cambia la preferida de un término del que el gesto no habla')
      continue
    }
    if (DE_TERMINO.test(k)) {
      const suyos = k.startsWith('familia:') ? [k.slice('familia:'.length), ...deSuFamilia(k.slice('familia:'.length))] : partirEnlace(k.slice(k.indexOf(':') + 1))
      if (!suyos.some((t) => tocada(`terminos:${t}`))) mal(k, 'el gesto no habla de ese término')
      continue
    }
    if (dichas.has(k)) continue
    const [tabla, id] = [k.slice(0, k.indexOf(':')) as Tabla, k.slice(k.indexOf(':') + 1)]
    const [era, es] = [situacion(a, k), situacion(d, k)]
    if (era === 'no se ve') {
      if (!seVePorLoRecuperado(antes.crudo, tabla, id)) mal(k, 'aparece sin que el gesto la cree')
    } else if (es === 'no se ve') {
      if (!seVePorLoRecuperado(ensayo.crudo, tabla, id)) mal(k, 'deja de verse, y no se ha vaciado la papelera')
    } else if (contenidoDe(a, k) !== contenidoDe(d, k)) {
      if (!usabaAlAbsorbido(tabla, id) && !conReferenciaVacia(k) && !(tabla === 'definiciones' && seQuedaSinEdicion(paso, id))) mal(k, 'cambia por dentro sin que el gesto la nombre')
    } else if ([era, es].includes('en uso')) {
      if (!cambiaAlgoSuyo(tabla, id)) mal(k, 'pasa a «en uso», o deja de estarlo, sin que cambie nada que la use')
    } else if (!loSuyo(tabla, id).some(tocada)) mal(k, 'pasa de viva a la papelera, o al revés, sin que cambie nada suyo')
  }

  // Una definición de las que el gesto nombra, si tiene un término vivo antes y después, se ve en los mismos términos, salvo en los que el gesto nombra.
  const vivos = (r: Retrato, definicion: Id): Id[] => terminosDe(r, definicion).filter((t) => situacion(r, `terminos:${t}`) === 'viva')
  for (const definicion of new Set(cambian.filter((k) => k.startsWith('en:')).map((k) => partirEnlace(k.slice('en:'.length))[0]))) {
    if (!dichas.has(`definiciones:${definicion}`) || vivos(a, definicion).length === 0 || vivos(d, definicion).length === 0) continue
    for (const t of new Set([...terminosDe(a, definicion), ...terminosDe(d, definicion)])) {
      const k = `en:${definicion}~${t}`
      if (a.has(k) !== d.has(k) && !dichas.has(`terminos:${t}`)) mal(k, 'tiene un término vivo, y aparece o desaparece de otro que el gesto no nombra')
    }
  }
  return malos
}
