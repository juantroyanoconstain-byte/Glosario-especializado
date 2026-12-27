/** Los errores al guardar: el resumen, arriba del formulario, y el de cada campo, junto a él. */
import { limpiar } from '../../dominio/normalizar'
import type { Problema } from '../../dominio/validacion'
import { h, vaciarYPoner } from '../h'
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

export function parteErrores({ repo, s, campos }: Formulario): { resumen: HTMLElement; mostrar: (problemas: Problema[], soloFaltan: boolean) => void } {
  const resumenErrores = h('div', { class: 'resumen-errores', role: 'alert', tabindex: '-1', hidden: true })

  const limpiarErrores = () => {
    for (const c of campos.values()) c.mostrarError(null)
    resumenErrores.hidden = true
    resumenErrores.replaceChildren()
  }

  // `soloFaltan`: lo único que impide guardarla es lo que falta para que esté documentada (como borrador sí se guardaría).
  const mostrarErrores = (problemas: Problema[], soloFaltan: boolean) => {
    limpiarErrores()
    const r = resolverObra(repo.estado, s)
    for (const p of problemas) {
      let destino = p.campo as string
      if (r.tipo === 'nueva' && p.campo === 'fecha') destino = 'fechaObra'
      if (r.tipo === 'existente' && (p.campo === 'autor' || p.campo === 'tipoDocumento')) destino = 'obra'
      // A la edición nueva le falta la editorial o el año: el error va junto al primero de los dos que esté vacío.
      if (p.campo === 'edicion' && s.edicion === 'nueva') {
        if (!limpiar(s.edicionNueva.editorial)) destino = 'edicion-editorial'
        else if (!limpiar(s.edicionNueva.anio)) destino = 'edicion-anio'
      }
      const c = campos.get(destino) ?? campos.get(ENFOQUE[p.campo] ?? '') ?? campos.get('obra')
      c?.mostrarError(p.mensaje)
      c?.envoltorio.closest('details')?.setAttribute('open', '')
    }
    resumenErrores.hidden = false
    vaciarYPoner(
      resumenErrores,
      h('h2', null, soloFaltan ? 'No se guardó: faltan datos para que esté documentada' : 'No se guardó: revisa estos datos'),
      h(
        'ul',
        null,
        problemas.map((p) => h('li', null, p.mensaje)),
      ),
      soloFaltan ? h('p', null, 'Si aún no los tienes, usa «Guardar como borrador»: quedará en Borradores, sin salir en la ficha.') : '',
    )
    resumenErrores.focus()
  }

  return { resumen: resumenErrores, mostrar: mostrarErrores }
}
