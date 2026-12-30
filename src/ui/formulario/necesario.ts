/**
 * En el computador, al lado del formulario: qué hace falta para que la definición salga en la ficha, y un enlace a cada cosa.
 * (En el teléfono y en la tableta no cabe: allí lo dice la frase de debajo del título.)
 */
import type { Problema } from '../../dominio/validacion'
import { enlaceACampo, type Campo } from '../componentes/campos'
import { h, idUnico } from '../h'
import type { Formulario } from './comun'
import { campoDe } from './errores'
import { resolverObra } from './guardar'

const NECESARIO: [dato: Problema['campo'], texto: string][] = [
  ['termino', 'Término'],
  ['obra', 'Obra, con su autor y su tipo de documento'],
  ['fecha', 'Fecha del texto'],
  ['cita', 'Cita literal'],
  ['localizacion', 'Localización exacta'],
  ['consulta', 'Dónde consultarla'],
]

/** Dónde se pone un dato, según lo que se haya escrito hasta ahora. */
function dondeVa(f: Formulario, dato: Problema['campo']): Campo | undefined {
  const r = resolverObra(f.repo.estado, f.s)
  // La fecha es un dato de la obra: se escribe con ella (si es nueva) o ya la tiene. Solo si está registrada sin fecha se
  // pone la propia de la cita.
  const enLaObra = r.tipo === 'vacia' || r.tipo === 'varias' || (r.tipo === 'existente' && r.obra.fecha !== null)
  return campoDe(f, dato === 'fecha' && enLaObra ? 'obra' : dato)
}

export function panelNecesario(f: Formulario): HTMLElement {
  const idTitulo = idUnico('necesario')
  return h(
    'aside',
    { class: 'panel con-margen necesario', 'aria-labelledby': idTitulo },
    h('h2', { id: idTitulo }, 'Para que salga en la ficha'),
    h('ul', { class: 'faltan' }, NECESARIO.map(([dato, texto]) => h('li', null, enlaceACampo(texto, () => dondeVa(f, dato))))),
    h('p', { class: 'ayuda' }, 'Lo demás es opcional. Si aún te falta algo, usa «Guardar como borrador»: quedará en Borradores, sin salir en la ficha.'),
  )
}
