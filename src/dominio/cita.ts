import { fechaCorta, fechaLarga, isoADma } from './fechas'
import { autorDe, edicionDe, fechaEfectiva, obraDe, urlEfectiva, type Fuentes } from './validacion'
import type { Definicion, Edicion } from './tipos'

/** Pone la cita entre comillas latinas, salvo que ya venga entera entre ellas. */
export function entrecomillar(cita: string): string {
  const t = cita.trim()
  if (/^«[^«»]*»$/u.test(t)) return t
  return `«${t}»`
}

function unir(partes: (string | undefined | null | false)[], sep = ', '): string {
  return partes.filter((p): p is string => typeof p === 'string' && p.trim() !== '').join(sep)
}

/** «Autor, Obra, localización (fecha)» */
export function referenciaBreve(def: Definicion, f: Fuentes): string {
  const autor = autorDe(def, f)?.nombre
  const obra = obraDe(def, f)?.titulo
  const fecha = fechaCorta(fechaEfectiva(def, f))
  const base = unir([autor, obra, def.localizacion])
  return fecha ? `${base} (${fecha})` : base
}

/** Formato breve: «cita» — Autor, Obra, localización (fecha). */
export function citaBreve(def: Definicion, f: Fuentes): string {
  return `${entrecomillar(def.cita)} — ${referenciaBreve(def, f)}.`
}

export function describirEdicion(e: Edicion): string {
  const titulo = e.titulo.trim()
  const trad = e.traductor.trim() ? `trad. ${e.traductor.trim()}` : ''
  const pie = unir([e.editorial, e.lugar, e.anio])
  return unir([titulo, trad, pie, e.detalles])
}

/**
 * Formato completo, con edición, página, URL y fecha de consulta.
 * «Mi nota» NUNCA se incluye.
 */
export function citaCompleta(def: Definicion, f: Fuentes): string {
  const obra = obraDe(def, f)
  const autor = autorDe(def, f)
  const edicion = edicionDe(def, f)
  const promulgador = obra?.promulgadoPorId ? f.autor(obra.promulgadoPorId) : undefined
  const fecha = fechaLarga(fechaEfectiva(def, f))

  const detalleObra = unir([obra?.tipoDocumento, fecha], '; ')
  const obraTexto = obra ? (detalleObra ? `${obra.titulo} (${detalleObra})` : obra.titulo) : ''
  const lineas: string[] = []
  lineas.push(entrecomillar(def.cita))
  lineas.push(`— ${unir([autor?.nombre, obraTexto, def.localizacion, def.pagina ? `p. ${def.pagina}` : ''])}.`)
  if (def.acepcion.trim()) lineas.push(`Acepción: ${def.acepcion.trim()}.`)
  if (promulgador && promulgador.borradoEn === null) lineas.push(`Promulgado por: ${promulgador.nombre}.`)
  if (edicion) lineas.push(`Edición: ${describirEdicion(edicion)}.`)
  if (def.tomadaDe.trim()) lineas.push(`Tomada de: ${def.tomadaDe.trim()}.`)
  const url = urlEfectiva(def, f)
  if (url) lineas.push(def.fechaConsulta ? `${url} (consultado el ${isoADma(def.fechaConsulta)}).` : url)
  return lineas.join('\n')
}
