import type { Repositorio } from '../../datos/repositorio'
import { avisar } from '../avisos'
import { h } from '../h'
import { plural } from '../texto'

export const TEXTO_EJEMPLOS =
  'Carga 4 definiciones reales de «obediencia» (san Benito, santo Tomás, el Catecismo y san Juan Pablo II), cotejadas con su fuente. Solo añade las que no tengas: nunca cambia, sobrescribe ni restaura nada.'

/** «Cargar ejemplos»: añade lo que falte y explica qué pasó. */
export async function cargarEjemplos(repo: Repositorio): Promise<void> {
  try {
    const inf = await repo.cargarEjemplos()
    const partes: string[] = []
    if (inf.definicionesAnadidas > 0) {
      partes.push(`Ejemplos cargados: ${plural(inf.definicionesAnadidas, 'definición nueva', 'definiciones nuevas')} de «obediencia».`)
    } else if (inf.anadidos > 0) {
      partes.push(`Se añadieron ${plural(inf.anadidos, 'dato que faltaba', 'datos que faltaban')} de los ejemplos.`)
    } else if (inf.enPapelera.length === 0) {
      partes.push('Ya tenías todos los ejemplos: no se cambió nada.')
    }
    if (inf.enPapelera.length) {
      partes.push(
        `No se cargó lo que está en la papelera (ni lo que depende de ello): ${inf.enPapelera.map((n) => `«${n}»`).join(', ')}. Si lo quieres, restáuralo desde la papelera.`,
      )
    }
    if (inf.duplicados) {
      partes.push(`Hay ${plural(inf.duplicados, 'grupo', 'grupos')} de posibles duplicados: revísalos en Ajustes.`)
    }
    avisar(partes.join(' '), inf.enPapelera.length || inf.duplicados ? 'info' : 'exito', { minimo: 12000 })
  } catch (err) {
    avisar(err instanceof Error ? err.message : String(err), 'error')
  }
}

export function botonCargarEjemplos(repo: Repositorio, clase = 'boton'): HTMLButtonElement {
  const boton = h(
    'button',
    {
      type: 'button',
      class: `${clase} cargar-ejemplos`,
      onclick: async () => {
        boton.disabled = true
        try {
          await cargarEjemplos(repo)
        } finally {
          boton.disabled = false
        }
      },
    },
    'Cargar ejemplos',
  )
  return boton
}
