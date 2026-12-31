/**
 * Del formulario de «Añadir definición» y «Editar definición» a los datos: qué término, qué autor y qué obra son los
 * escritos (los ya registrados o unos nuevos) y cómo se guarda la definición con todo lo nuevo que lleve.
 */
import { clave, limpiar } from '../../dominio/normalizar'
import type { Autor, Definicion, Id, Obra, RegistroPorTabla, Tabla, Termino } from '../../dominio/tipos'
import { faltantes, type Problema } from '../../dominio/validacion'
import { clonarEstado, diferencias, fuentesDe, hayCambios, mapa, vivos, type Estado } from '../../datos/estado'
import {
  ErrorValidacion,
  guardarAutorEn,
  guardarDefinicionEn,
  guardarEdicionEn,
  guardarObraEn,
  guardarTerminoEn,
  type Destino,
  type EntradaAutor,
} from '../../datos/operaciones'
import { crearReloj, type Reloj } from '../../datos/reloj'
import { fechaDeEstado } from '../componentes/campos'
import type { EstadoFormulario } from './estado'

// ---------------------------------------------------------------------------
// Búsquedas por nombre (sin mayúsculas ni tildes)
// ---------------------------------------------------------------------------

export function terminoPorNombre(e: Estado, nombre: string): Termino | undefined {
  const k = clave(nombre)
  return k ? vivos(e, 'terminos').find((t) => clave(t.nombre) === k) : undefined
}

/** Un autor ya registrado con ese nombre, sin contar el que tenga el identificador `salvo`. */
export function autorPorNombre(e: Estado, nombre: string, salvo?: Id): Autor | undefined {
  const k = clave(nombre)
  return k ? vivos(e, 'autores').find((a) => a.id !== salvo && clave(a.nombre) === k) : undefined
}

function obrasPorTitulo(e: Estado, titulo: string): Obra[] {
  const k = clave(titulo)
  return k ? vivos(e, 'obras').filter((o) => clave(o.titulo) === k) : []
}

/** Lo nuevo de este formulario (ver EstadoFormulario.ids) que ya se guardó, si sigue en los datos (fuera de la papelera). */
export function yaGuardadoDe<T extends Tabla>(e: Estado, tabla: T, id: Id): RegistroPorTabla[T] | undefined {
  const r = mapa(e, tabla).get(id)
  return r && r.borradoEn === null ? r : undefined
}

type ResolucionObra =
  | { tipo: 'vacia' }
  | { tipo: 'existente'; obra: Obra; hayOtras: boolean }
  | { tipo: 'varias'; obras: Obra[] }
  | { tipo: 'nueva'; hayParecidas: boolean }

/**
 * Qué obra es la del título escrito. La ya elegida (o reconocida por su título) se sigue reconociendo por su
 * identificador, aunque después se le corrija el título (con «Editar los datos del documento», en otra pestaña o al
 * importar): así no se pide crearla otra vez con el título de antes. La obra nueva de este formulario, si ya se
 * guardó (p. ej., se cortó la conexión justo después), no es otra «ya registrada» con ese título: sigue siendo la
 * nueva, y al guardar se le guarda lo que haya escrito en sus datos (también lo que se corrigió después). Si
 * entretanto se registró otra con el mismo título, no se toma esa sin más: se pregunta («Ninguno: es otro documento» es la
 * nueva de este formulario).
 */
export function resolverObra(e: Estado, s: EstadoFormulario): ResolucionObra {
  if (!limpiar(s.obra)) return { tipo: 'vacia' }
  const todas = obrasPorTitulo(e, s.obra)
  const candidatas = todas.filter((o) => o.id !== s.ids.obra)
  const propiaGuardada = candidatas.length < todas.length
  if (s.obraElegida === 'nueva') return { tipo: 'nueva', hayParecidas: candidatas.length > 0 }
  const elegida = s.obraElegida && s.obraElegida !== s.ids.obra ? e.obras.get(s.obraElegida) : undefined
  if (elegida && elegida.borradoEn === null) return { tipo: 'existente', obra: elegida, hayOtras: candidatas.some((o) => o.id !== elegida.id) }
  if (candidatas.length === 1 && !propiaGuardada) return { tipo: 'existente', obra: candidatas[0]!, hayOtras: false }
  if (candidatas.length > 0) return { tipo: 'varias', obras: candidatas }
  return { tipo: 'nueva', hayParecidas: false }
}

function conCampo(err: unknown, mapa: Record<string, string>): never {
  if (err instanceof ErrorValidacion) {
    throw new ErrorValidacion(err.problemas.map((p) => ({ ...p, campo: (mapa[p.campo] ?? p.campo) as Problema['campo'] })))
  }
  throw err
}

/**
 * El autor (o quien la promulgó) de la obra nueva: uno ya registrado con ese nombre o, si no lo hay, el nuevo de este
 * formulario, con el identificador `id` (ver EstadoFormulario.ids). Si ese ya se guardó antes, no cuenta como «ya
 * registrado»: se le guarda lo escrito (también el nombre, si se corrigió). `resto`: sus demás datos, según cómo esté
 * guardado (`previo`, si ya lo está).
 */
function autorDeLaObra(e: Estado, reloj: Reloj, id: Id, nombre: string, resto: (previo: Autor | undefined) => Omit<EntradaAutor, 'nombre'>): Id {
  const registrado = autorPorNombre(e, nombre, id)
  return registrado ? registrado.id : guardarAutorEn(e, { nuevo: id }, { nombre, ...resto(e.autores.get(id)) }, reloj).id
}

/**
 * Lo que falta para que la definición quede documentada (`faltantes`): con «Guardar como borrador» sí se guardaría.
 * Los demás errores de validación (sin término, o una URL o una fecha no válidas, o una «tomada de» marcada como
 * verificada…) impiden guardarla también como borrador: esos llegan como ErrorValidacion a secas.
 */
export class FaltanParaDocumentada extends ErrorValidacion {}

/**
 * Aplica el formulario sobre `e` (una copia de los datos): crea lo que haga falta (término, autor, obra, edición)
 * y guarda la definición. Con modo «documentada», si falta algo lanza FaltanParaDocumentada y no se guarda nada.
 */
export function aplicarFormulario(
  e: Estado,
  reloj: Reloj,
  s: EstadoFormulario,
  idDefinicion: Id | null,
  modo: 'documentada' | 'borrador',
): Definicion {
  const nombreTermino = limpiar(s.termino)
  if (!nombreTermino) throw new ErrorValidacion([{ campo: 'termino', mensaje: 'Escribe el término (es lo único imprescindible para guardar un borrador).' }])
  const termino = terminoPorNombre(e, nombreTermino) ?? guardarTerminoEn(e, null, { nombre: nombreTermino, variantes: [] }, reloj)

  const fechaPropia = fechaDeEstado(s.fechaPropia)
  if (fechaPropia.error) throw new ErrorValidacion([{ campo: 'fechaPropia', mensaje: fechaPropia.error }])

  let obraId: Id | null = null
  const r = resolverObra(e, s)
  if (r.tipo === 'existente') obraId = r.obra.id
  else if (r.tipo === 'varias') throw new ErrorValidacion([{ campo: 'obra', mensaje: 'Hay varios documentos con ese título: elige cuál es.' }])
  else if (r.tipo === 'nueva') {
    const fechaObra = fechaDeEstado(s.fechaObra)
    if (fechaObra.error) throw new ErrorValidacion([{ campo: 'fechaObra', mensaje: fechaObra.error }])
    const nombreAutor = limpiar(s.autor)
    // Del autor nuevo, lo que se marcó en el formulario; su nota de fechas no está en él (se deja como esté).
    const autorId = nombreAutor
      ? autorDeLaObra(e, reloj, s.ids.autor, nombreAutor, (previo) => ({ clase: s.autorClase, tipos: s.autorTipos, notaFechas: previo?.notaFechas ?? '' }))
      : null
    const nombrePromulgador = limpiar(s.promulgadoPor)
    // De quien la promulgó, el formulario solo tiene el nombre: lo demás se deja como esté.
    const promulgadoPorId = nombrePromulgador
      ? autorDeLaObra(e, reloj, s.ids.promulgador, nombrePromulgador, (previo) => ({
          clase: previo?.clase ?? 'persona',
          tipos: previo?.tipos ?? [],
          notaFechas: previo?.notaFechas ?? '',
        }))
      : null
    try {
      obraId = guardarObraEn(
        e,
        { nuevo: s.ids.obra },
        {
          titulo: s.obra,
          autorId,
          promulgadoPorId,
          tipoDocumento: s.tipoDocumento,
          fecha: fechaObra.fecha,
          notaFecha: s.notaFechaObra,
          idiomaOriginal: s.idiomaObra,
          url: s.urlObra,
        },
        reloj,
      ).id
    } catch (err) {
      conCampo(err, { titulo: 'obra' })
    }
  }

  let edicionId: Id | null = null
  if (obraId) {
    if (s.edicion === 'nueva') {
      // Con su identificador, salvo que ya se guardara antes con otra obra: entonces es otra edición.
      const previa = e.ediciones.get(s.ids.edicion)
      const destino: Destino = previa && previa.obraId !== obraId ? null : { nuevo: s.ids.edicion }
      try {
        edicionId = guardarEdicionEn(e, destino, { obraId, ...s.edicionNueva }, reloj).id
      } catch (err) {
        conCampo(err, { edicion: 'edicionNueva' })
      }
    } else if (s.edicion) {
      const ed = e.ediciones.get(s.edicion)
      if (ed && ed.borradoEn === null && ed.obraId === obraId) edicionId = ed.id
    }
  }

  const def = guardarDefinicionEn(
    e,
    idDefinicion ?? { nuevo: s.ids.definicion },
    {
      terminoId: termino.id,
      acepcion: s.acepcion,
      obraId,
      edicionId,
      cita: s.cita,
      textoOriginal: s.textoOriginal,
      localizacion: s.localizacion,
      pagina: s.pagina,
      fecha: fechaPropia.fecha,
      clase: s.clase,
      url: s.url,
      fechaConsulta: s.fechaConsulta,
      tomadaDe: s.tomadaDe,
      estado: s.estado,
      fechaVerificacion: s.fechaVerificacion,
      cotejadaCon: s.cotejadaCon,
      notaVerificacion: s.notaVerificacion,
      miNota: s.miNota,
      preferida: s.preferida,
    },
    reloj,
  )
  if (modo === 'documentada') {
    const faltan = faltantes(def, fuentesDe(e))
    if (faltan.length > 0) throw new FaltanParaDocumentada(faltan)
  }
  return def
}

/**
 * La definición que guardaría el formulario, si ya está guardada tal cual: se guardó, pero el formulario no llegó a
 * enterarse (p. ej., se cortó la conexión justo después y se recargó). Se comprueba guardándolo en una copia de los
 * datos: si no cambia nada, ya estaba. Si no, null.
 */
export function yaGuardado(e: Estado, s: EstadoFormulario, idDefinicion: Id | null): Definicion | null {
  const def = e.definiciones.get(idDefinicion ?? s.ids.definicion)
  if (!def || def.borradoEn !== null) return null
  const copia = clonarEstado(e)
  try {
    aplicarFormulario(copia, crearReloj(), s, idDefinicion, 'borrador')
  } catch {
    return null
  }
  return hayCambios(diferencias(e, copia)) ? null : def
}
