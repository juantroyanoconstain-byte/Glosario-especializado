/**
 * Libros inventados para las pruebas de la Biblia. Ninguno existe y se nota: ni sus nombres ni sus números salen de
 * una Biblia. El de verdad (Lucas) lo toman las pruebas de la tabla de la app.
 */
import type { Libro } from '../../src/dominio/biblia/libros'

/** Con letras y con saltos: tras el 3 van 3a, 3b y 3c, no hay 10, y el capítulo 2 empieza por letras. */
export const FICTICIO_A: Libro = {
  id: 'ficticio-a',
  nombre: 'Libro Ficticio A',
  orden: 101,
  capitulos: ['1-3,3a-3c,4-9,11-20', '1a-1b,1-5'],
  web: { url: 'https://biblia.invalid/ficticios/', ancla: 'pagina', aviso: 'En esa página, busca «Libro Ficticio A».' },
}

/** Sin números todavía y sin dirección comprobada. */
export const FICTICIO_B: Libro = { id: 'ficticio-b', nombre: 'Libro Ficticio B', orden: 102, capitulos: null, web: null }

/** Con un número delante del nombre y un solo capítulo. */
export const FICTICIO_C: Libro = { id: '2-ficticio-c', nombre: '2 Ficticio C', orden: 103, capitulos: ['1-13'], web: null }

export const FICTICIOS: readonly Libro[] = [FICTICIO_A, FICTICIO_B, FICTICIO_C]
