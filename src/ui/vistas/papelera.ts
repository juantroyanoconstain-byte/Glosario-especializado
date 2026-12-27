import { enPapelera } from '../../datos/estado'
import { nombreRegistro } from '../../datos/integridad'
import type { Registro, Tabla } from '../../dominio/tipos'
import { avisar, confirmar } from '../avisos'
import { barraDeMas } from '../componentes/barra'
import { h } from '../h'
import type { Contexto, Vista } from './tipos'

const TITULOS: Record<Tabla, string> = {
  terminos: 'Términos',
  definiciones: 'Definiciones',
  obras: 'Obras',
  ediciones: 'Ediciones',
  autores: 'Autores y organizaciones',
}

function fecha(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`
}

export function vistaPapelera(ctx: Contexto): Vista {
  const { repo } = ctx
  const e = repo.estado
  const orden: Tabla[] = ['terminos', 'definiciones', 'obras', 'ediciones', 'autores']
  const grupos = orden
    .map((t) => ({ tabla: t, items: (enPapelera(e, t) as Registro[]).sort((a, b) => (b.borradoEn ?? 0) - (a.borradoEn ?? 0)) }))
    .filter((g) => g.items.length > 0)
  const total = grupos.reduce((n, g) => n + g.items.length, 0)

  const restaurar = async (tabla: Tabla, id: string) => {
    try {
      const { avisos } = await repo.restaurar(tabla, id)
      avisar(['Restaurado.', ...avisos].join(' '), 'exito')
    } catch (err) {
      avisar(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const vaciar = async () => {
    const ok = await confirmar({
      titulo: '¿Vaciar la papelera?',
      texto: `Se borrarán definitivamente ${total} ${total === 1 ? 'elemento' : 'elementos'}. Esto no se puede deshacer (salvo importando una copia anterior con «Reemplazar»).`,
      aceptar: 'Vaciar la papelera',
      peligro: true,
    })
    if (!ok) return
    try {
      const { borrados, avisos } = await repo.vaciarPapelera()
      avisar([`Papelera vaciada: ${borrados} ${borrados === 1 ? 'elemento borrado' : 'elementos borrados'} definitivamente.`, ...avisos].join(' '), 'exito')
    } catch (err) {
      avisar(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const descripcion = (tabla: Tabla, r: Registro): string => {
    if (tabla === 'definiciones') {
      const d = e.definiciones.get(r.id)
      const t = d ? e.terminos.get(d.terminoId) : undefined
      return `${t ? `${t.nombre}: ` : ''}«${nombreRegistro(tabla, r) || 'sin cita'}»`
    }
    return nombreRegistro(tabla, r) || '(sin nombre)'
  }

  return {
    titulo: 'Papelera',
    el: h(
      'section',
      { class: 'vista-papelera' },
      barraDeMas(),
      h('h1', { tabindex: '-1' }, 'Papelera'),
      h(
        'p',
        { class: 'ayuda' },
        'Lo que borras queda aquí hasta que vacías la papelera. Al restaurar algo, vuelve también lo que necesita (su término, su obra…).',
      ),
      total === 0
        ? h('p', { class: 'vacio' }, 'La papelera está vacía.')
        : [
            grupos.map((g) =>
              h(
                'section',
                { class: 'bloque' },
                h('h2', null, TITULOS[g.tabla]),
                h(
                  'ul',
                  { class: 'lista-papelera' },
                  g.items.map((r) =>
                    h(
                      'li',
                      null,
                      h('span', null, descripcion(g.tabla, r)),
                      h('span', { class: 'ayuda' }, ` — borrado el ${fecha(r.borradoEn ?? 0)} `),
                      h('button', { type: 'button', class: 'boton', onclick: () => void restaurar(g.tabla, r.id) }, 'Restaurar'),
                    ),
                  ),
                ),
              ),
            ),
            h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton peligro', onclick: () => void vaciar() }, 'Vaciar la papelera')),
          ],
    ),
  }
}
