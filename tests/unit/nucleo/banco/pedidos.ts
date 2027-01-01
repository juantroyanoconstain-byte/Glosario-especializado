/**
 * Lo que hace el dueño, como dato: se puede apuntar en una historia, repetir y quitar para encogerla. El mismo pedido lo hace un
 * aparato con la versión 1 (si ella sabe) y uno con el núcleo, con el gesto o el formulario que usarían las pantallas.
 */
import type { Ref } from '../../../../src/dominio/biblia/libros'
import type { Id, Tabla } from '../../../../src/dominio/tipos'
import { ErrorOperacion } from '../../../../src/datos/error-operacion'
import { idEnlace } from '../../../../src/datos/nucleo/crudo'
import type { Campos, Contenido, Gesto } from '../../../../src/datos/nucleo/escritura'
import { clonarVisto, escrituraDeFormulario, idParaCrear } from '../../../../src/datos/nucleo/formularios'
import {
  cambiarTerminosDe,
  crearTerminos,
  fijarPreferida,
  mandarAPapelera,
  ponerExpresion,
  ponerVersiculo,
  quitarExpresion,
  quitarVersiculo,
  reabrirCapitulo,
  recuperar,
  restaurar,
  sacarDeFamilia,
  terminarCapitulo,
  unirFamilia,
  vaciarPapelera,
  type PlanTerminos,
} from '../../../../src/datos/nucleo/gestos'
import type { Edicion, Estado, Modificable, Registro, Termino } from '../../../../src/datos/nucleo/tipos'
import { unirAutores, unirObras, unirTerminos, type TablaUnible } from '../../../../src/datos/nucleo/unir'
import { clonarEstado, type Estado as EstadoV1 } from '../../../datos/v1/codigo/datos/estado'
import * as v1 from '../../../datos/v1/codigo/datos/operaciones'
import type { Reloj } from '../../../datos/v1/codigo/datos/reloj'
import { unir as unirEnV1 } from '../../../datos/v1/codigo/datos/unir'

/** Los términos en los que un formulario deja a una definición, y si es la preferida de cada uno. */
export type Puestos = Readonly<Record<Id, boolean>>

export type Pedido =
  /** Un formulario. En una definición, `en` son todos sus términos; sin él, no se tocan. */
  | { op: 'crear' | 'corregir'; tabla: Tabla; id: Id; campos: Contenido; en?: Puestos }
  | { op: 'mandar' | 'restaurar'; tabla: Tabla; id: Id }
  | { op: 'vaciar' }
  | { op: 'unir'; tabla: TablaUnible; queda: Id; otros: readonly Id[] }
  // Lo que la versión 1 no sabe hacer.
  | { op: 'recuperar'; tabla: Tabla; id: Id }
  | { op: 'terminos'; id: Id; poner: readonly Id[]; quitar: readonly Id[] }
  | { op: 'preferida'; id: Id; termino: Id; si: boolean }
  | { op: 'versiculo'; termino: Id; ref: Ref; otraForma: boolean }
  | { op: 'sinVersiculo'; termino: Id; ref: Ref }
  | { op: 'familia'; uno: Id; otro: Id }
  | { op: 'sinFamilia'; termino: Id }
  | { op: 'expresion' | 'sinExpresion'; expresion: Id; palabra: Id }
  | { op: 'capitulo'; capitulo: number; terminado: boolean }
  | { op: 'crearTerminos'; plan: PlanTerminos; ids: readonly Id[] }
  | { op: 'vaciarGlosario' }

/** «No se puede»: lo dice cualquiera de las dos versiones con un error pensado para el dueño. Los demás errores son fallos. */
export const esNegativa = (error: unknown): error is Error =>
  error instanceof ErrorOperacion || error instanceof v1.ErrorOperacion || error instanceof v1.ErrorValidacion

export const VACIAS: { [T in Tabla]: Campos<T> } = {
  terminos: { nombre: '', variantes: [] },
  autores: { nombre: '', clase: 'persona', tipos: [], notaFechas: '' },
  obras: { titulo: '', autorId: null, promulgadoPorId: null, tipoDocumento: '', fecha: null, notaFecha: '', idiomaOriginal: '', url: '' },
  ediciones: { obraId: '', titulo: '', traductor: '', editorial: 'Editorial Ficticia', lugar: '', anio: '1901', detalles: '', url: '' },
  definiciones: {
    acepcion: '',
    obraId: null,
    edicionId: null,
    cita: '',
    textoOriginal: '',
    localizacion: '',
    pagina: '',
    fecha: null,
    clase: 'sin',
    url: '',
    fechaConsulta: '',
    tomadaDe: '',
    estado: 'sin-verificar',
    fechaVerificacion: '',
    cotejadaCon: '',
    notaVerificacion: '',
    miNota: '',
  },
}

// ---------------------------------------------------------------------------
// Con el núcleo
// ---------------------------------------------------------------------------

export function gestoDe(p: Exclude<Pedido, { op: 'vaciarGlosario' }>): Gesto {
  switch (p.op) {
    case 'crear':
    case 'corregir':
      return formulario(p)
    case 'mandar':
      return mandarAPapelera(p.tabla, p.id)
    case 'restaurar':
      return restaurar(p.tabla, p.id)
    case 'recuperar':
      return recuperar(p.tabla, p.id)
    case 'vaciar':
      return vaciarPapelera()
    case 'unir':
      return { terminos: unirTerminos, autores: unirAutores, obras: unirObras }[p.tabla](p.queda, p.otros)
    case 'terminos':
      return cambiarTerminosDe(p.id, p)
    case 'preferida':
      return fijarPreferida(p.id, p.termino, p.si)
    case 'versiculo':
      return ponerVersiculo(p.termino, p.ref, p.otraForma)
    case 'sinVersiculo':
      return quitarVersiculo(p.termino, p.ref)
    case 'familia':
      return unirFamilia(p.uno, p.otro)
    case 'sinFamilia':
      return sacarDeFamilia(p.termino)
    case 'expresion':
      return ponerExpresion(p.expresion, p.palabra)
    case 'sinExpresion':
      return quitarExpresion(p.expresion, p.palabra)
    case 'capitulo':
      return (p.terminado ? terminarCapitulo : reabrirCapitulo)('lucas', p.capitulo)
    case 'crearTerminos':
      return crearTerminos(p.plan)
  }
}

/** Al encoger una historia puede quedar un formulario sobre algo que ya no se crea, o que apunta a ello: una pantalla no lo dejaría. */
export const NO_ESTA = 'Esta prueba usa algo que este aparato no tiene a la vista.'
export const LA_USAN = 'Esta edición la usan definiciones de su obra.'
/** El núcleo da por guardado un formulario nuevo sobre una ficha que no se ve: no hay sobre qué poner los campos (`loQueSeNiegaMal`). */
export const SOBRE_LO_QUE_NO_SE_VE = 'Esta prueba guarda un formulario nuevo sobre una ficha que no se ve.'
const losTiene = (e: { [T in Tabla]: ReadonlyMap<Id, { borradoEn: number | null }> }, campos: Contenido): boolean => {
  const { obraId = null, edicionId = null } = campos as { obraId?: Id | null; edicionId?: Id | null }
  // Un formulario guardado otra vez más tarde puede traer una edición que ya es de otra obra (se unieron): tampoco se podría elegir.
  if (obraId !== null && edicionId !== null && (e.ediciones.get(edicionId) as { obraId?: Id } | undefined)?.obraId !== obraId) return false
  return ([['autorId', 'autores'], ['promulgadoPorId', 'autores'], ['obraId', 'obras'], ['edicionId', 'ediciones']] as const).every(([campo, tabla]) => {
    const id = (campos as Record<string, Id | null | undefined>)[campo] ?? null
    return id === null || e[tabla].get(id)?.borradoEn === null
  })
}

/** Lo que hacen las pantallas: cambiar un clon de lo que se ve y pedir la escritura que sale de ahí. */
const formulario = ({ op, tabla, id: propuesto, campos, en }: Extract<Pedido, { op: 'crear' | 'corregir' }>): Gesto => (crudo, c, nuevoId) => {
  const clon = clonarVisto(c.visto)
  const id = op === 'crear' ? idParaCrear(crudo, propuesto, nuevoId) : propuesto
  const fichas: Map<Id, Registro> = clon[tabla]
  const previa = fichas.get(id)
  if (op === 'corregir' && previa?.borradoEn !== null) throw new ErrorOperacion(NO_ESTA)
  // Guardar otra vez un formulario nuevo que ya se guardó es corregir lo que creó: los campos se ponen sobre la ficha que se ve con ese
  // identificador, también si se ve en la papelera porque se fue con lo suyo (apartado 3). Ahí decide el núcleo: sin cambios, nada.
  if (op === 'crear' && crudo[tabla].has(id) && !previa) throw new ErrorOperacion(SOBRE_LO_QUE_NO_SE_VE)
  if (!losTiene(c.visto, campos)) throw new ErrorOperacion(NO_ESTA)
  // El formulario de una edición no la pasa a otra obra si la usa alguna definición: se queda como en la versión 1.
  const cambiaDeObra = tabla === 'ediciones' && previa !== undefined && 'obraId' in campos && campos.obraId !== (previa as Edicion).obraId
  if (cambiaDeObra && [...c.visto.definiciones.values()].some((d) => d.borradoEn === null && d.edicionId === id)) throw new ErrorOperacion(LA_USAN)
  const base: Registro = previa ?? { ...VACIAS[tabla], id, creadoEn: 1, actualizadoEn: 1, existeEn: 1, borradoEn: null }
  // El formulario limpia lo que se escribe, como en la versión 1: una variante que se llama igual que el término no se guarda.
  fichas.set(id, { ...base, ...campos, ...(tabla === 'terminos' && v1.limpiarTermino({ ...base, ...campos } as Termino)) })
  if (en) dejarEn(clon, id, en)
  return escrituraDeFormulario(crudo, c, clon)
}

/** La definición, solo en esos términos. De los que no se ven, el formulario no sabe nada, y los pierde: que los conserve es cosa del núcleo. */
function dejarEn(clon: Modificable<Estado>, definicionId: Id, en: Puestos): void {
  for (const l of [...clon.enlaces.values()]) if (l.definicionId === definicionId && l.borradoEn === null && !(l.terminoId in en)) clon.enlaces.delete(l.id)
  for (const [terminoId, preferida] of Object.entries(en)) {
    const id = idEnlace(definicionId, terminoId)
    const puesto = clon.enlaces.get(id)
    if (puesto?.borradoEn !== null) clon.enlaces.set(id, { id, definicionId, terminoId, nombre: '', actualizadoEn: 1, borradoEn: null, preferida, preferidaEn: 1 })
    else if (puesto.preferida !== preferida) clon.enlaces.set(id, { ...puesto, preferida })
  }
}

// ---------------------------------------------------------------------------
// Con la versión 1
// ---------------------------------------------------------------------------

export function hacerEnV1(e: EstadoV1, p: Pedido, reloj: Reloj): EstadoV1 {
  switch (p.op) {
    case 'crear':
    case 'corregir':
      return guardarEnV1(e, p, reloj)
    case 'mandar':
      return v1.mandarAPapelera(e, p.tabla, p.id, reloj).nuevo
    case 'restaurar':
      return v1.restaurar(e, p.tabla, p.id, reloj).nuevo
    case 'vaciar':
      return v1.vaciarPapelera(e, reloj).nuevo
    case 'unir':
      return unirEnV1(e, p.tabla, p.queda, [...p.otros], reloj).nuevo
    default:
      throw new v1.ErrorOperacion('La versión 1 no sabe hacer eso.')
  }
}

function guardarEnV1(antes: EstadoV1, { op, tabla, id, campos, en }: Extract<Pedido, { op: 'crear' | 'corregir' }>, reloj: Reloj): EstadoV1 {
  const e = clonarEstado(antes)
  // Si ese identificador se vació, la 1.0.0 crea la ficha con uno al azar: aquí, con uno que se pueda repetir.
  const destino: v1.Destino = op === 'corregir' ? id : { nuevo: e.marcas.has(id) ? `${id}-otra` : id }
  const previa = e[tabla].get(typeof destino === 'string' ? destino : destino.nuevo)
  if ((op === 'corregir' && previa?.borradoEn !== null) || !losTiene(e, campos)) throw new v1.ErrorOperacion(NO_ESTA)
  const entrada = { ...VACIAS[tabla], ...previa, ...campos }
  if (tabla === 'definiciones') {
    const puestos = en && Object.entries(en)
    if (puestos && puestos.length !== 1) throw new v1.ErrorOperacion('En la versión 1 una definición tiene un solo término.')
    v1.guardarDefinicionEn(e, destino, { ...entrada, ...(puestos && { terminoId: puestos[0]![0], preferida: puestos[0]![1] }) } as v1.EntradaDefinicion, reloj)
  } else {
    // La entrada es de su tabla porque salen de la misma clave: el compilador no lo ve.
    const guardar = { terminos: v1.guardarTerminoEn, autores: v1.guardarAutorEn, obras: v1.guardarObraEn, ediciones: v1.guardarEdicionEn }[tabla]
    ;(guardar as (e: EstadoV1, destino: v1.Destino, entrada: unknown, reloj: Reloj) => unknown)(e, destino, entrada, reloj)
  }
  return e
}

// ---------------------------------------------------------------------------
// En español
// ---------------------------------------------------------------------------

const QUE: Record<Tabla, string> = { terminos: 'el término', autores: 'el autor', obras: 'la obra', ediciones: 'la edición', definiciones: 'la definición' }
const enCuales = (en: Puestos | undefined): string =>
  en ? `, en ${Object.entries(en).map(([t, si]) => (si ? `${t} (preferida)` : t)).join(' y ') || 'ningún término'}` : ''
const versiculo = ({ libro, capitulo, versiculo }: Ref): string => `${libro} ${capitulo},${versiculo}`

export function enEspanol(p: Pedido): string {
  switch (p.op) {
    case 'crear':
    case 'corregir':
      return `${p.op === 'crear' ? 'crea' : 'corrige'} ${QUE[p.tabla]} ${p.id} (${Object.entries(p.campos).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ') || 'nada'})${enCuales(p.en)}`
    case 'mandar':
      return `manda a la papelera ${QUE[p.tabla]} ${p.id}`
    case 'restaurar':
      return `restaura ${QUE[p.tabla]} ${p.id}`
    case 'recuperar':
      return `recupera ${QUE[p.tabla]} ${p.id}`
    case 'vaciar':
      return 'vacía la papelera'
    case 'unir':
      return `une ${QUE[p.tabla]} ${p.otros.join(' y ')} a ${p.queda}, que se queda`
    case 'terminos':
      return `cambia los términos de la definición ${p.id}:${p.poner.length ? ` pone ${p.poner.join(' y ')}` : ''}${p.quitar.length ? ` quita ${p.quitar.join(' y ')}` : ''}`
    case 'preferida':
      return `${p.si ? 'marca' : 'desmarca'} la definición ${p.id} como preferida de ${p.termino}`
    case 'versiculo':
      return `pone el término ${p.termino} en ${versiculo(p.ref)}${p.otraForma ? ', con otra forma' : ''}`
    case 'sinVersiculo':
      return `quita el término ${p.termino} de ${versiculo(p.ref)}`
    case 'familia':
      return `junta en una familia ${p.uno} y ${p.otro}`
    case 'sinFamilia':
      return `saca de su familia a ${p.termino}`
    case 'expresion':
    case 'sinExpresion':
      return `${p.op === 'expresion' ? 'dice' : 'deja de decir'} que ${p.palabra} es parte de la expresión ${p.expresion}`
    case 'capitulo':
      return `${p.terminado ? 'da por terminado' : 'reabre'} lucas ${p.capitulo}`
    case 'crearTerminos':
      return `añade ${p.plan.terminos.map((t) => t.existente ?? `«${t.nombre}»`).join(' y ')}${p.plan.ref ? ` en ${versiculo(p.plan.ref)}` : ''}${p.plan.familias.length ? ', de la misma familia' : ''}${p.plan.expresiones.length ? ', como expresión y palabra' : ''} (${p.ids.join(', ')})`
    case 'vaciarGlosario':
      return 'vacía el glosario entero'
  }
}
