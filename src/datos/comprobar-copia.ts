/**
 * «Comprobar la copia»: si un archivo lleva EXACTAMENTE lo que hay guardado ahora y, si no, por qué, en una frase para el dueño. La app
 * no puede saber si lo que se descarga llega a guardarse: el archivo lo elige él, y aquí se lee con el lector de siempre y se compara
 * cosa a cosa. Que se pueda leer no basta, y su huella solo dice que nadie lo ha cambiado desde que se hizo.
 *
 * Aquí solo se mira. Quien anota que esa copia está comprobada es el repositorio (`comprobarCopia`).
 */
import { buscarLibro } from '../dominio/biblia/libros'
import { hoyISO } from '../dominio/fechas'
import type { Id, Listas, Tabla } from '../dominio/tipos'
import { diferencias, type CambiosDeTabla, type TablaGuardada } from './cambios'
import { FORMATO, leerCopia, VERSION_ESQUEMA } from './formato2'
import type { CopiaLeida } from './importacion'
import { nombreDe, QUE } from './nucleo/avisos'
import { iguales, mismoCrudo, TABLAS_DEL_CRUDO } from './nucleo/crudo'
import { fusionarCrudo } from './nucleo/fusion'
import type { Crudo } from './nucleo/tipos'
import { hayCambiosSinCopiar } from './recordatorio'

/** Lo que lleva una copia. `listas`: null si se usan las de serie. */
export interface LoGuardado {
  readonly crudo: Crudo
  readonly listas: Listas | null
}

/** Lo que hay en este aparato, para compararlo con una copia. */
export interface LoDeAqui extends LoGuardado {
  /** Cuándo se hizo aquí la última copia, si se sabe. Una con esa fecha es esa, y no de otro sitio, aunque lo pareciera. */
  readonly ultimaCopia?: number | null
}

/** Exactamente lo mismo, hasta el orden de los tipos: para volver a leer lo que se acaba de escribir. */
export const esLoMismo = (a: LoGuardado, b: LoGuardado): boolean => mismoCrudo(a.crudo, b.crudo) && iguales(a.listas, b.listas)

/** Los mismos tipos, en el orden que sea: al juntar dos aparatos, cada uno pone delante los suyos. */
function mismosTipos(a: Listas | null, b: Listas | null): boolean {
  const enOrden = (listas: Listas | null) => listas && { tiposAutor: [...listas.tiposAutor].sort(), tiposDocumento: [...listas.tiposDocumento].sort() }
  return iguales(enOrden(a), enOrden(b))
}

export const estaVacio = (crudo: Crudo): boolean => TABLAS_DEL_CRUDO.every((tabla) => crudo[tabla].size === 0)

/**
 * Por qué no es lo que hay ahora:
 * - «otro-archivo»: no es una copia del glosario;
 * - «danada»: está cortada, estropeada o cambiada a mano;
 * - «version-nueva»: la hizo una versión de la app que esta no conoce;
 * - «vacia»: no lleva nada, y aquí sí hay algo;
 * - «de-antes»: después de hacerla se cambió algo aquí;
 * - «distinta»: es de otro aparato o de otro momento;
 * - «tipos»: solo se distinguen en las listas de tipos.
 */
export type PorQueNo = 'otro-archivo' | 'danada' | 'version-nueva' | 'vacia' | 'de-antes' | 'distinta' | 'tipos'

export interface No {
  igual: false
  porque: PorQueNo
  /** Lo que hay que decirle al dueño. */
  frase: string
}

/** Un archivo elegido por el dueño, ya leído. */
export type Archivo = { copia: CopiaLeida } | { copia: null; no: No }

export type Comparada = { igual: true; frase: string } | No

const HAZ_OTRA = 'Haz otra.'
const SE_LEE = 'Esta copia se lee bien, pero'

const no = (porque: PorQueNo, frase: string): No => ({ igual: false, porque, frase })

export async function leerArchivo(texto: string): Promise<Archivo> {
  const lectura = await leerCopia(texto)
  if (!lectura.ok) return { copia: null, no: porQueNoSeLee(texto) }
  // Aunque se pueda leer: si se estropeó o se tocó, no es de fiar, y hacer otra no cuesta nada.
  if (lectura.huella === 'no-coincide') return { copia: null, no: no('danada', `Esta copia está dañada, o alguien la cambió después de hacerla. ${HAZ_OTRA}`) }
  return { copia: lectura }
}

function porQueNoSeLee(texto: string): No {
  if (texto.trim() === '') return no('danada', `Este archivo está vacío: la copia no llegó a guardarse. ${HAZ_OTRA}`)
  const estropeada = no('danada', `Esta copia está incompleta o dañada, y no se puede leer. ${HAZ_OTRA}`)
  const deOtraCosa = no('otro-archivo', 'Este archivo no es una copia del glosario. El nombre de las copias empieza por «glosario-».')
  try {
    const doc = JSON.parse(texto.replace(/^\uFEFF/, '')) as { formato?: unknown; schemaVersion?: unknown } | null
    if (doc?.formato !== FORMATO) return deOtraCosa
    if (typeof doc.schemaVersion !== 'number' || doc.schemaVersion <= VERSION_ESQUEMA) return estropeada
    return no('version-nueva', 'Esta copia se hizo con una versión más nueva de la app, y esta no la sabe leer. Actualiza la app y vuelve a comprobarla.')
  } catch {
    // Una copia cortada conserva el principio, que es donde dice lo que es.
    return texto.includes(`"${FORMATO}"`) ? estropeada : deOtraCosa
  }
}

export function comparar(archivo: Archivo, aqui: LoDeAqui): Comparada {
  if (!archivo.copia) return archivo.no
  const { copia } = archivo
  if (mismoCrudo(copia.crudo, aqui.crudo)) {
    if (mismosTipos(copia.listas, aqui.listas)) return { igual: true, frase: 'Esta copia está bien: lleva exactamente lo que hay ahora en este aparato.' }
    return no('tipos', `${SE_LEE} las listas de tipos (de autor y de documento) no son las de ahora. Lo demás es igual. ${HAZ_OTRA}`)
  }
  if (estaVacio(copia.crudo)) return no('vacia', `Esta copia está vacía: no lleva nada de lo que hay ahora en este aparato. ${HAZ_OTRA}`)
  if (estaVacio(aqui.crudo)) return no('distinta', `${SE_LEE} no hay con qué compararla: ahora el glosario de este aparato está vacío.`)

  const esLaUltima = copia.hechaEn !== null && copia.hechaEn === aqui.ultimaCopia
  const esDeAntes = `${SE_LEE} es de antes de tus últimos cambios`
  const trae = diferencias(aqui.crudo, fusionarCrudo(aqui.crudo, copia.crudo).crudo)
  if (trae.length > 0) {
    const algo = loMasReciente(trae)
    const que = algo ? `lleva cosas que aquí no están o son distintas, como ${nombrar(copia.crudo, algo.tabla, algo.id)}` : 'en ella se vació la papelera, y aquí no'
    // Aquí se volvió después a algo más antiguo. No se pide otra: lo que lleva esta ya no está aquí, y puede hacer falta.
    if (esLaUltima) return no('de-antes', `${esDeAntes}: ${que}.`)
    return no('distinta', `${SE_LEE} no es de lo que hay ahora en este aparato: ${que}. Quizá es de otro aparato o de otro momento.`)
  }
  // No trae nada: aquí está todo lo suyo, igual o más reciente. Y si lo único que le falta es lo que deja «Vaciar la papelera»…
  const falta = loMasReciente(diferencias(copia.crudo, aqui.crudo))
  if (!falta) return no('de-antes', `${SE_LEE} es de antes de vaciar la papelera. ${HAZ_OTRA}`)
  const algo = nombrar(aqui.crudo, falta.tabla, falta.id)
  // Lo que falta puede ser más viejo que ella: si se trajo después de otro aparato, o si se hizo con la hora adelantada.
  if (esLaUltima || copia.hechaEn === null || falta.cuando >= copia.hechaEn) {
    return no('de-antes', `${esDeAntes} (el último, en ${algo}). ${HAZ_OTRA}`)
  }
  return no('distinta', `${SE_LEE} le faltan cosas que hay en este aparato, como ${algo}. Quizá es de otro aparato. ${HAZ_OTRA}`)
}

/** Algo guardado, y la fecha de su último cambio. */
interface Cambio {
  tabla: TablaGuardada
  id: string
  cuando: number
}

/** Lo que se escribe de una vez lleva la misma fecha (una definición nueva, con su término y su autor): se nombra lo que el dueño reconoce antes. */
const PRIMERO = ['terminos', 'definiciones', 'obras', 'autores', 'ediciones', 'enlaces', 'versiculos', 'expresiones', 'familias', 'capitulos'] as const

/** Sin las marcas de «Vaciar la papelera», que no dicen cuándo se vació. */
function loMasReciente(cambios: readonly CambiosDeTabla[]): Cambio | null {
  let ultimo: Cambio | null = null
  for (const tabla of PRIMERO) {
    for (const registro of cambios.find((c) => c.tabla === tabla)?.poner ?? []) {
      const cuando = fechaDe(registro)
      if (!ultimo || cuando > ultimo.cuando) ultimo = { tabla, id: registro.id, cuando }
    }
  }
  return ultimo
}

/** La de su último cambio, sea del contenido, de la existencia o de si es la preferida. */
function fechaDe(registro: { id: string; actualizadoEn?: number; existeEn?: number; preferidaEn?: number }): number {
  return Math.max(registro.actualizadoEn ?? 0, registro.existeEn ?? 0, registro.preferidaEn ?? 0)
}

/** Algo de lo guardado, para una frase: «el término «…»», «la definición «…»». De un apunte, lo que une. */
export function nombrar(crudo: Crudo, tabla: TablaGuardada, id: string): string {
  const ficha = (suya: Tabla, suyo: Id = '') => `${QUE[suya].que.toLowerCase()} «${nombreDe(crudo, suya, suyo)}»`
  switch (tabla) {
    case 'enlaces':
      return ficha('definiciones', crudo.enlaces.get(id)?.definicionId)
    case 'versiculos':
      return ficha('terminos', crudo.versiculos.get(id)?.terminoId)
    case 'expresiones':
      return ficha('terminos', crudo.expresiones.get(id)?.expresionId)
    case 'familias':
      return ficha('terminos', crudo.familias.get(id)?.a)
    case 'capitulos': {
      const { libro = '', capitulo = '' } = crudo.capitulos.get(id) ?? {}
      return `el capítulo ${buscarLibro(libro)?.nombre ?? libro} ${capitulo}`
    }
    case 'marcas':
      return 'la papelera'
    default:
      return ficha(tabla, id)
  }
}

// ---------------------------------------------------------------------------
// De cuándo son las copias
// ---------------------------------------------------------------------------

/** La última copia que el dueño ha comprobado. Se guarda en los ajustes de este aparato. */
export interface CopiaComprobada {
  /** Cuándo se hizo (ms). */
  hecha: number
  /** Cuándo se comprobó (ms). */
  comprobada: number
  /** El «último cambio» que lleva. */
  ultimoCambio: number
}

/** Lo que se sabe de las copias de este aparato. Los nombres son los de los ajustes en los que se guarda (AJUSTE). */
export interface CopiasAnotadas {
  ultimaCopia: number | null
  ultimoCambioCopiado: number | null
  copiaComprobada: CopiaComprobada | null
  ultimoCambio: number | null
}

/**
 * Lo que se anota al comprobar una copia; null si nada:
 * - si lleva exactamente lo que hay ahora, es una copia de ahora y está comprobada;
 * - si no, pero es la última que se hizo aquí (lo dice su fecha, al milisegundo), también queda comprobada: hay cambios que no lleva,
 *   y eso ya se sabe.
 * De las demás no: ni son lo de ahora ni se sabe si llevaban todo lo que había en este aparato.
 */
export function loQueSeAnota(
  copia: Pick<CopiaLeida, 'hechaEn' | 'huella'>,
  igual: boolean,
  { ultimaCopia, ultimoCambioCopiado, ultimoCambio }: CopiasAnotadas,
  ahora: number,
): Partial<CopiasAnotadas> | null {
  if (igual) {
    // Si su fecha está por delante de la hora, una de las dos está mal: como muy tarde, se hizo ahora.
    const hecha = Math.min(copia.hechaEn ?? ahora, ahora)
    const lleva = ultimoCambio ?? 0
    const ultima = ultimaCopia !== null && ultimaCopia <= ahora ? Math.max(ultimaCopia, hecha) : hecha
    return { ultimaCopia: ultima, ultimoCambioCopiado: lleva, copiaComprobada: { hecha, comprobada: ahora, ultimoCambio: lleva } }
  }
  if (ultimaCopia === null || ultimoCambioCopiado === null || copia.hechaEn !== ultimaCopia || copia.huella !== 'coincide') return null
  return { copiaComprobada: { hecha: ultimaCopia, comprobada: ahora, ultimoCambio: ultimoCambioCopiado } }
}

export interface DeCuandoEs {
  /** Cuándo se hizo (ms). */
  cuando: number
  /** Cuántos días del calendario hace: 0, hoy. null si la fecha está por venir (la hora iba mal): entonces se enseña la fecha. */
  dias: number | null
  /** Lleva todos los cambios. */
  alDia: boolean
}

export interface SituacionDeLasCopias {
  /** La última que se hizo; null si ninguna. */
  ultima: DeCuandoEs | null
  /** La última que se comprobó; null si ninguna. */
  comprobada: DeCuandoEs | null
  /** La última está comprobada. */
  ultimaComprobada: boolean
}

export function situacionDeLasCopias(anotadas: CopiasAnotadas, ahora: number): SituacionDeLasCopias {
  const { ultimaCopia, copiaComprobada, ultimoCambio } = anotadas
  const ultima = ultimaCopia === null ? null : { cuando: ultimaCopia, dias: diasDesde(ultimaCopia, ahora), alDia: !hayCambiosSinCopiar({ ...anotadas, ahora }) }
  const comprobada = copiaComprobada && {
    cuando: copiaComprobada.hecha,
    dias: diasDesde(copiaComprobada.hecha, ahora),
    alDia: (ultimoCambio ?? 0) <= copiaComprobada.ultimoCambio,
  }
  return { ultima, comprobada, ultimaComprobada: comprobada !== null && comprobada.cuando === ultimaCopia }
}

/** Días del calendario, no de 24 horas: a las nueve de la mañana, lo de anoche fue ayer. */
function diasDesde(cuando: number, ahora: number): number | null {
  const dia = (ms: number) => Date.parse(hoyISO(new Date(ms))) / 86_400_000
  const dias = dia(ahora) - dia(cuando)
  return dias >= 0 ? dias : null
}
