/** Los errores al guardar: el resumen, arriba del formulario, y el de cada campo, junto a él. */
import { limpiar } from '../../dominio/normalizar'
import type { Problema } from '../../dominio/validacion'
import { resumenErrores, type Campo } from '../componentes/campos'
import type { Formulario } from './comun'
import { resolverObra } from './guardar'

/** A qué campo va un error si no hay ninguno con su nombre. */
const ENFOQUE: Record<string, string> = {
  autor: 'autor',
  tipoDocumento: 'tipoDocumento',
  fecha: 'fechaPropia',
  consulta: 'url',
  titulo: 'obra',
}

/**
 * El campo donde se pone un dato (los nombres son los de Problema). Depende de lo escrito: la fecha del texto, por ejemplo,
 * es la de la obra nueva o, si la obra ya está registrada, la propia de la cita.
 */
export function campoDe({ repo, s, campos }: Formulario, dato: Problema['campo']): Campo | undefined {
  const r = resolverObra(repo.estado, s)
  let destino = dato as string
  if (r.tipo === 'nueva' && dato === 'fecha') destino = 'fechaObra'
  if (r.tipo === 'existente' && (dato === 'autor' || dato === 'tipoDocumento')) destino = 'obra'
  // A la edición nueva le falta la editorial o el año: se ponen en el primero de los dos que esté vacío.
  if (dato === 'edicion' && s.edicion === 'nueva') {
    if (!limpiar(s.edicionNueva.editorial)) destino = 'edicion-editorial'
    else if (!limpiar(s.edicionNueva.anio)) destino = 'edicion-anio'
  }
  return campos.get(destino) ?? campos.get(ENFOQUE[dato] ?? '') ?? campos.get('obra')
}

export function parteErrores(f: Formulario): { resumen: HTMLElement; mostrar: (problemas: Problema[], soloFaltan: boolean) => void } {
  const resumen = resumenErrores()

  return {
    resumen: resumen.el,
    // `soloFaltan`: lo único que impide guardarla es lo que falta para que esté documentada (como borrador sí se guardaría).
    mostrar: (problemas, soloFaltan) => {
      resumen.quitar()
      for (const c of f.campos.values()) c.mostrarError(null)
      const errores = problemas.map((p) => ({ mensaje: p.mensaje, campo: campoDe(f, p.campo) }))
      for (const { mensaje, campo } of errores) {
        campo?.mostrarError(mensaje)
        campo?.envoltorio.closest('details')?.setAttribute('open', '')
      }
      resumen.mostrar(
        soloFaltan ? 'No se guardó: faltan datos para que esté documentada' : 'No se guardó: revisa estos datos',
        errores,
        soloFaltan ? 'Si aún no los tienes, usa «Guardar como borrador»: quedará en Borradores, sin salir en la ficha.' : '',
      )
    },
  }
}
