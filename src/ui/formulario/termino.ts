/** El término que se define, con la pista de si ya está registrado y en cuáles más está la definición, y su acepción. */
import { textoDefiniciones } from '../../dominio/datos-termino'
import { enumerar } from '../../dominio/enumerar'
import { limpiar } from '../../dominio/normalizar'
import { campoTexto } from '../componentes/campos'
import { avisosDe, cuentaDe } from '../consultas'
import { h } from '../h'
import { tramo, type Formulario } from './comun'
import { elDelCampo, terminoEscrito, terminosDe } from './su-termino'

const AYUDA = 'La palabra que defines, p.\u00a0ej. «testigo».'

/** `alDia`: vuelve a mirar los datos, por si cambiaron en otra pestaña. */
export function parteTermino({ repo, s, idDefinicion, cambio, registrar, texto, idListaTerminos }: Formulario): {
  seccion: () => HTMLElement
  alDia: () => void
} {
  const suyos = () => (idDefinicion ? terminosDe(repo.estado, idDefinicion) : [])

  /** Aquí se cambia un término, y la definición puede estar en más: se dicen, y que en esos sigue. */
  const ayuda = () => {
    const todos = suyos()
    const demas = todos.filter((x) => x !== elDelCampo(repo.estado, todos, s.suTermino)).map((x) => x.termino.nombre)
    return demas.length ? `${AYUDA} Esta definición también está en ${enumerar(demas)}: ahí sigue, aunque aquí cambies el término.` : AYUDA
  }

  const pistaTermino = h('p', { class: 'ayuda', 'aria-live': 'polite' })
  const pintarPista = () => {
    const nombre = limpiar(s.termino)
    const t = terminoEscrito(repo.estado, s, suyos())
    if (!t) pistaTermino.textContent = nombre && `Se creará el término nuevo «${nombre}».`
    else {
      const enLaPapelera = avisosDe('terminos', t.id, repo).filter((a) => a.clase === 'por-necesidad')
      pistaTermino.textContent = [`Ya lo tienes: «${t.nombre}» (${textoDefiniciones(cuentaDe(t, repo))}).`, ...enLaPapelera.map((a) => a.frase)].join(' ')
    }
  }

  const campoTermino = campoTexto({
    etiqueta: 'Término',
    valor: s.termino,
    obligatorio: true,
    lista: idListaTerminos,
    ayuda: ayuda(),
    nombre: 'termino',
    alCambiar: (v) => {
      s.termino = v
      pintarPista()
      cambio()
    },
  })
  const textoAyuda = campoTermino.envoltorio.querySelector('.ayuda')!
  campoTermino.envoltorio.appendChild(pistaTermino)
  pintarPista()

  return {
    alDia: () => {
      textoAyuda.textContent = ayuda()
      pintarPista()
    },
    seccion: () =>
      tramo(
        'termino',
        'Término',
        registrar('termino', campoTermino),
        texto('acepcion', 'Acepción (opcional)', { ayuda: 'Solo si es de un sentido concreto, p.\u00a0ej. «testigo en un juicio».' }),
      ),
  }
}
