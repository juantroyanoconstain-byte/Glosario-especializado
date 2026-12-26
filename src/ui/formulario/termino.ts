/** El término que se define, con la pista de si ya está registrado, y su acepción. */
import { limpiar } from '../../dominio/normalizar'
import { campoTexto } from '../componentes/campos'
import { indice } from '../consultas'
import { h } from '../h'
import type { Formulario } from './comun'
import { terminoPorNombre } from './guardar'

export function parteTermino({ repo, s, cambio, registrar, texto, idListaTerminos }: Formulario): { seccion: () => HTMLElement } {
  const pistaTermino = h('p', { class: 'ayuda', 'aria-live': 'polite' })
  const pintarPistaTermino = () => {
    const t = terminoPorNombre(repo.estado, s.termino)
    if (!limpiar(s.termino)) pistaTermino.textContent = ''
    else if (t) {
      const n = indice(repo).documentadasPor.get(t.id)?.length ?? 0
      pistaTermino.textContent = `Término registrado: «${t.nombre}» (${n} ${n === 1 ? 'definición documentada' : 'definiciones documentadas'}).`
    } else pistaTermino.textContent = `Se creará el término nuevo «${limpiar(s.termino)}».`
  }
  const campoTermino = campoTexto({
    etiqueta: 'Término',
    valor: s.termino,
    obligatorio: true,
    lista: idListaTerminos,
    ayuda: 'Por ejemplo: testigo. Si ya existe, se usa el registrado.',
    nombre: 'termino',
    alCambiar: (v) => {
      s.termino = v
      pintarPistaTermino()
      cambio()
    },
  })
  campoTermino.envoltorio.appendChild(pistaTermino)
  pintarPistaTermino()

  return {
    seccion: () =>
      h(
        'fieldset',
        { class: 'seccion' },
        h('legend', null, 'Término'),
        registrar('termino', campoTermino),
        texto('acepcion', 'Acepción (opcional)', { ayuda: 'Si la definición se refiere a un sentido concreto, p. ej. «testigo en un juicio».' }),
      ),
  }
}
