/** Lo que el banco comprueba del reloj (apartado 1 de DATOS-v2.md, «El reloj»). */
import { fusionarCrudo } from '../../../../src/datos/nucleo/fusion'
import type { Crudo, Marca, Registro } from '../../../../src/datos/nucleo/tipos'
import { cambiosDe, textoDe, type Parte } from './guardado'

// ---------------------------------------------------------------------------
// P5. Cada registro que escribe un gesto queda por delante del que había
// ---------------------------------------------------------------------------

/**
 * Lo que un gesto deja escrito sin que quede por delante de lo que sustituye: con una fecha que no es posterior, o de forma que al
 * juntarlo con una copia de antes volvería lo de antes. No hace falta que pase de lo que no toca.
 */
export function loQueNoVaPorDelante(antes: Crudo, despues: Crudo): string[] {
  const malos: string[] = []
  for (const { tabla, id, parte, antes: a, despues: d } of cambiosDe(antes, despues)) {
    if (!a) continue
    const que = `${tabla}:${id} (${parte})`
    if (parte === 'marca') {
      // Las marcas de «Vaciar» llevan sus propias fechas. Una se quita solo al escribir la existencia de su ficha, que tiene que ser posterior.
      const ficha: Registro | undefined = despues[(a as Marca).tabla].get(id)
      if (!d && !((ficha?.existeEn ?? 0) > (a as Marca).actualizadoEn)) malos.push(`${que} se quita, y su ficha no existe desde después`)
    } else if (!d) malos.push(`${que} desaparece`)
    else if (!(fechaDe(tabla, parte, d) > fechaDe(tabla, parte, a))) malos.push(`${que} lleva la ${fechaDe(tabla, parte, d)} y había una de ${fechaDe(tabla, parte, a)}`)
  }
  if (malos.length === 0 && textoDe(fusionarCrudo(antes, despues).crudo) !== textoDe(despues)) malos.push('al juntarlo con una copia de antes, no queda lo escrito')
  return malos
}

/** La fecha por la que se decide cada registro al juntar dos copias (apartado 1). */
function fechaDe(tabla: string, parte: Parte, registro: object): number {
  const { actualizadoEn = 0, existeEn = 0, preferidaEn = 0 } = registro as { actualizadoEn?: number; existeEn?: number; preferidaEn?: number }
  if (parte === 'preferida') return preferidaEn
  return parte === 'existencia' && tabla !== 'enlaces' ? existeEn : actualizadoEn
}
