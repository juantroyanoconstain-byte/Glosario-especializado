import { recuentos } from '../../datos/estado'
import { filaEnlace } from '../componentes/fila-enlace'
import { cuentaPendientes, indice } from '../consultas'
import { h } from '../h'
import { enUso } from '../textos-papelera'
import type { Contexto, Vista } from './tipos'

/**
 * «Más»: en el teléfono, la puerta a lo que en el computador está ya en la navegación. Solo lo que funciona: las
 * pantallas que aún no existen no se anuncian.
 */
export function vistaMas({ repo }: Contexto): Vista {
  const enPapelera = recuentos(repo.estado).enPapelera
  // Está en la papelera, pero se sigue viendo: no se suma a lo demás, que es lo que se va al vaciarla.
  const usados = enUso(repo.foto.calculo).length
  return {
    titulo: 'Más',
    el: h(
      'section',
      { class: 'vista-mas' },
      h('h1', { tabindex: '-1' }, 'Más'),
      h(
        'ul',
        { class: 'lista' },
        filaEnlace({ ruta: { vista: 'copias' }, icono: 'copia', texto: 'Copias', detalle: 'Guarda tu glosario en un archivo o trae el de otro aparato' }),
        filaEnlace({
          ruta: { vista: 'borradores' },
          icono: 'lapiz',
          texto: 'Borradores',
          detalle: 'Lo que dejaste a medias, con lo que le falta',
          cuenta: cuentaPendientes(indice(repo)),
        }),
        filaEnlace({
          ruta: { vista: 'papelera' },
          icono: 'papelera',
          texto: 'Papelera',
          detalle: 'Lo que has borrado, por si lo quieres de vuelta',
          cuenta: enPapelera,
          aparte: usados > 0 ? `${enPapelera > 0 ? 'y ' : ''}${usados} en uso` : '',
        }),
        filaEnlace({ ruta: { vista: 'ajustes' }, icono: 'ajustes', texto: 'Ajustes', detalle: 'El aspecto, la letra y cómo instalar la app' }),
      ),
    ),
  }
}
