import { esFechaISO, validarFecha } from './fechas'
import { urlSegura } from './normalizar'
import type { Autor, Definicion, Edicion, Fecha, Id, Obra, Termino } from './tipos'

/** Acceso de solo lectura a los registros vivos (no borrados) que necesita la validación. */
export interface Fuentes {
  autor(id: Id | null | undefined): Autor | undefined
  obra(id: Id | null | undefined): Obra | undefined
  edicion(id: Id | null | undefined): Edicion | undefined
}

export type Campo =
  | 'termino'
  | 'autor'
  | 'obra'
  | 'tipoDocumento'
  | 'cita'
  | 'localizacion'
  | 'fecha'
  | 'consulta'
  | 'pagina'
  | 'fechaConsulta'
  | 'url'
  | 'estado'
  | 'fechaVerificacion'
  | 'cotejadaCon'
  | 'tomadaDe'
  | 'fechaPropia'
  | 'titulo'
  | 'nombre'
  | 'fechaObra'
  | 'urlObra'
  | 'urlEdicion'
  | 'edicion'

export interface Problema {
  campo: Campo
  mensaje: string
}

function vivo<T extends { borradoEn: number | null }>(r: T | undefined): T | undefined {
  return r && r.borradoEn === null ? r : undefined
}

export function obraDe(def: Definicion, f: Fuentes): Obra | undefined {
  return vivo(f.obra(def.obraId))
}

export function autorDe(def: Definicion, f: Fuentes): Autor | undefined {
  const obra = obraDe(def, f)
  return obra ? vivo(f.autor(obra.autorId)) : undefined
}

export function edicionDe(def: Definicion, f: Fuentes): Edicion | undefined {
  const e = vivo(f.edicion(def.edicionId))
  return e && e.obraId === def.obraId ? e : undefined
}

/** La fecha que se muestra: la propia de la definición o, si no tiene, la de su obra. */
export function fechaEfectiva(def: Definicion, f: Fuentes): Fecha | null {
  return def.fecha ?? obraDe(def, f)?.fecha ?? null
}

/** La URL que vale: la concreta de la definición, la de la edición o la general de la obra. */
export function urlEfectiva(def: Definicion, f: Fuentes): string {
  return def.url || edicionDe(def, f)?.url || obraDe(def, f)?.url || ''
}

/**
 * Lo que le falta a una definición para estar DOCUMENTADA.
 * Si la lista no está vacía, la definición es un borrador: va a «Borradores» y no sale en la ficha.
 *
 * Su término no se mira aquí: no es un campo suyo, sino de sus enlaces, y una definición que se ve viva se ve siempre en alguno
 * (el dueño no puede guardarla sin término, y lo que se calcula de lo guardado nunca la deja sin ninguno).
 */
export function faltantes(def: Definicion, f: Fuentes): Problema[] {
  const p: Problema[] = []

  const obra = obraDe(def, f)
  if (!obra) {
    p.push({ campo: 'obra', mensaje: 'Falta el documento de donde sale la cita.' })
  } else {
    if (!autorDe(def, f)) p.push({ campo: 'autor', mensaje: 'Falta el autor (persona u organización).' })
    if (!obra.tipoDocumento.trim()) p.push({ campo: 'tipoDocumento', mensaje: 'Falta el tipo de documento.' })
  }

  if (!def.cita.trim()) p.push({ campo: 'cita', mensaje: 'Falta la cita literal.' })
  if (!def.localizacion.trim())
    p.push({ campo: 'localizacion', mensaje: 'Falta la localización exacta (número, capítulo, cuestión y artículo, canon, página…).' })

  if (!fechaEfectiva(def, f))
    p.push({
      campo: 'fecha',
      mensaje: 'Falta la fecha del texto (en la definición o en su documento). Si no se sabe, márcala como «desconocida».',
    })

  const url = urlEfectiva(def, f)
  if (url) {
    if (!esFechaISO(def.fechaConsulta)) p.push({ campo: 'fechaConsulta', mensaje: 'Falta la fecha de consulta del enlace.' })
  } else {
    const edicion = edicionDe(def, f)
    if (!edicion) {
      p.push({
        campo: 'consulta',
        mensaje:
          'Falta dónde consultarla: un enlace que lleve al texto citado (con fecha de consulta) o una edición identificada (editorial y año) con la página.',
      })
    } else {
      if (!edicion.editorial.trim() || !edicion.anio.trim())
        p.push({ campo: 'edicion', mensaje: 'La edición necesita editorial y año.' })
      if (!def.pagina.trim())
        p.push({ campo: 'pagina', mensaje: 'Falta la página (si no hay páginas fijas, el capítulo, la sección o la posición; en audio o video, el minuto).' })
    }
  }
  return p
}

export function estaDocumentada(def: Definicion, f: Fuentes): boolean {
  return def.borradoEn === null && faltantes(def, f).length === 0
}

/** Errores que impiden guardar la definición, incluso como borrador. */
export function erroresDefinicion(
  def: Pick<Definicion, 'url' | 'fechaConsulta' | 'fecha' | 'estado' | 'fechaVerificacion' | 'cotejadaCon' | 'tomadaDe'>,
): Problema[] {
  const p: Problema[] = []
  if (!urlSegura(def.url)) p.push({ campo: 'url', mensaje: 'El enlace debe empezar por http:// o https://.' })
  if (def.fechaConsulta && !esFechaISO(def.fechaConsulta))
    p.push({ campo: 'fechaConsulta', mensaje: 'La fecha de consulta no es válida.' })
  const errorFecha = validarFecha(def.fecha)
  if (errorFecha) p.push({ campo: 'fechaPropia', mensaje: errorFecha })
  if (def.estado === 'verificada') {
    if (!esFechaISO(def.fechaVerificacion))
      p.push({ campo: 'fechaVerificacion', mensaje: 'Para marcarla como verificada, indica la fecha del cotejo.' })
    if (!def.cotejadaCon.trim())
      p.push({ campo: 'cotejadaCon', mensaje: 'Para marcarla como verificada, indica con qué la cotejaste.' })
    if (def.tomadaDe.trim())
      p.push({
        campo: 'tomadaDe',
        mensaje: 'Una cita tomada de segunda mano no puede marcarse como verificada hasta cotejarla en el original.',
      })
  } else if (def.fechaVerificacion && !esFechaISO(def.fechaVerificacion)) {
    p.push({ campo: 'fechaVerificacion', mensaje: 'La fecha de verificación no es válida.' })
  }
  return p
}

export function erroresTermino(t: Pick<Termino, 'nombre'>): Problema[] {
  return t.nombre.trim() ? [] : [{ campo: 'nombre', mensaje: 'Escribe el término.' }]
}

export function erroresAutor(a: Pick<Autor, 'nombre'>): Problema[] {
  return a.nombre.trim() ? [] : [{ campo: 'nombre', mensaje: 'Escribe el nombre del autor u organización.' }]
}

export function erroresObra(o: Pick<Obra, 'titulo' | 'url' | 'fecha'>): Problema[] {
  const p: Problema[] = []
  if (!o.titulo.trim()) p.push({ campo: 'titulo', mensaje: 'Escribe el título del documento.' })
  if (!urlSegura(o.url)) p.push({ campo: 'urlObra', mensaje: 'El enlace debe empezar por http:// o https://.' })
  const e = validarFecha(o.fecha)
  if (e) p.push({ campo: 'fechaObra', mensaje: e })
  return p
}

export function erroresEdicion(e: Pick<Edicion, 'titulo' | 'traductor' | 'editorial' | 'url'>): Problema[] {
  const p: Problema[] = []
  if (!e.titulo.trim() && !e.traductor.trim() && !e.editorial.trim())
    p.push({ campo: 'edicion', mensaje: 'Indica al menos el título, el traductor o la editorial de la edición.' })
  if (!urlSegura(e.url)) p.push({ campo: 'urlEdicion', mensaje: 'El enlace debe empezar por http:// o https://.' })
  return p
}
