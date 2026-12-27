/** El término que se define, con la pista de si ya está registrado, y su acepción. */
import { limpiar } from '../../dominio/normalizar'
import { campoTexto } from '../componentes/campos'
import { indice } from '../consultas'
import { h } from '../h'
import { cuentaDefiniciones } from '../texto'
import { tramo, type Formulario } from './comun'
import { terminoPorNombre } from './guardar'

export function parteTermino({ repo, s, cambio, registrar, texto, idListaTerminos }: Formulario): { seccion: () => HTMLElement } {
  const pistaTermino = h('p', { class: 'ayuda', 'aria-live': 'polite' })
  const pintarPistaTermino = () => {
    const t = terminoPorNombre(repo.estado, s.termino)
    if (!limpiar(s.termino)) pistaTermino.textContent = ''
    else if (t) {
      const n = indice(repo).documentadasPor.get(t.id)?.length ?? 0
      pistaTermino.textContent = `Ya lo tienes: «${t.nombre}», ${n ? `con ${cuentaDefiniciones(n)}` : 'todavía sin definiciones en su ficha'}.`
    } else pistaTermino.textContent = `Se creará el término nuevo «${limpiar(s.termino)}».`
  }
  const campoTermino = campoTexto({
    etiqueta: 'Término',
    valor: s.termino,
    obligatorio: true,
    lista: idListaTerminos,
    ayuda: 'La palabra que defines, p.\u00a0ej. «testigo».',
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
      tramo(
        'termino',
        'Término',
        registrar('termino', campoTermino),
        texto('acepcion', 'Acepción (opcional)', { ayuda: 'Solo si es de un sentido concreto, p.\u00a0ej. «testigo en un juicio».' }),
      ),
  }
}
