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

/** Cierra una frase con punto, sin duplicarlo («3.ª ed.» no pasa a «3.ª ed..»). */
function conPunto(texto: string): string {
  const t = texto.trimEnd()
  return /[.!?…]$/u.test(t) ? t : `${t}.`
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
  return `${entrecomillar(def.cita)} — ${conPunto(referenciaBreve(def, f))}`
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

  // El tipo no se repite cuando coincide con el título (la «Regla», tipo «Regla»).
  const tipo = obra && obra.tipoDocumento.trim().toLocaleLowerCase('es') !== obra.titulo.trim().toLocaleLowerCase('es') ? obra.tipoDocumento : ''
  const detalleObra = unir([tipo, fecha], '; ')
  const obraTexto = obra ? (detalleObra ? `${obra.titulo} (${detalleObra})` : obra.titulo) : ''
  const lineas: string[] = []
  lineas.push(entrecomillar(def.cita))
  lineas.push(conPunto(`— ${unir([autor?.nombre, obraTexto, def.localizacion, def.pagina ? `p. ${def.pagina}` : ''])}`))
  if (def.acepcion.trim()) lineas.push(conPunto(`Acepción: ${def.acepcion.trim()}`))
  if (promulgador && promulgador.borradoEn === null) lineas.push(conPunto(`Promulgado por: ${promulgador.nombre}`))
  if (edicion) lineas.push(conPunto(`Edición: ${describirEdicion(edicion)}`))
  if (def.tomadaDe.trim()) lineas.push(conPunto(`Tomada de: ${def.tomadaDe.trim()}`))
  const url = urlEfectiva(def, f)
  if (url) lineas.push(def.fechaConsulta ? `${url} (consultado el ${isoADma(def.fechaConsulta)}).` : url)
  return lineas.join('\n')
}
