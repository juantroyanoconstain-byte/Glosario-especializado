/**
 * Cuánto se ve se cuenta en un solo sitio (`resumenDe`): de ahí salen los números de la copia que se trae, de la que se comprueba, de las
 * instantáneas y de lo que se quita al vaciar. Son los mismos que se ven en la Biblia y en las fichas, y los que dice «Reemplazar» que se
 * quitarían si la copia no trajera nada. Datos inventados.
 */
import { describe, expect, it } from 'vitest'
import { loQueSeQuitaria } from '../../src/datos/informe-quitar'
import { resumenDe } from '../../src/datos/instantaneas'
import { crudoVacio } from '../../src/datos/nucleo/crudo'
import type { Calculo } from '../../src/datos/nucleo/tipos'
import { vista } from '../../src/datos/nucleo/vista'
import { TABLAS } from '../../src/dominio/tipos'
import { crudoCon, expresion, familia, termino, versiculo } from './nucleo/ayudas'
import { ver } from './nucleo/ayudas-vista'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { crudoDe } from './nucleo/banco/mundo'
import { retrato } from './nucleo/banco/retrato'

/** Lo que se ve, contado cosa a cosa sin las consultas de la app. De una familia, todas sus palabras dicen lo mismo: se cuenta una vez. */
function contado(calculo: Calculo) {
  const de = (clase: string) => [...retrato(calculo)].flatMap(([k, como]) => (k.startsWith(`${clase}:`) ? [{ cual: k.slice(clase.length + 1), como }] : []))
  const fichas = TABLAS.map((tabla) => [tabla, de(tabla)] as const)
  const enLaPapelera = ({ como }: { como: string }) => como.startsWith('papelera')
  return {
    ...Object.fromEntries(fichas.map(([tabla, suyas]) => [tabla, suyas.filter((f) => !enLaPapelera(f)).length])),
    papelera: fichas.flatMap(([, suyas]) => suyas).filter(enLaPapelera).length,
    versiculos: de('versiculo').length,
    familias: new Set(de('familia').map(({ cual, como }) => [cual, ...como.split(' ')].sort().join(' '))).size,
    expresiones: new Set(de('expresion').map(({ cual }) => cual.split('~')[0])).size,
    capitulos: de('capitulo').length,
  }
}

/** Lo que dice «Reemplazar» que se quitaría con una copia vacía. */
const loQueSeIria = (calculo: Calculo) => loQueSeQuitaria(calculo, vista(crudoVacio()), 'copia')?.cuantas ?? {}
/** Lo que está en la papelera no se ve: no se dice que se quitaría. */
const sinCeros = ({ papelera: _, ...seVe }: ReturnType<typeof resumenDe>) => Object.fromEntries(Object.entries(seVe).filter(([, n]) => n > 0))

describe('cuánto se ve', () => {
  it('de una palabra que está en la papelera y se ve solo por un versículo, ese versículo: ni los de antes ni su familia', () => {
    const borrada = termino('t1', { borradoEn: 50, existeEn: 50, actualizadoEn: 50 })
    const c = ver(
      crudoCon({
        terminos: [borrada, termino('t2'), termino('t3'), termino('t4')],
        versiculos: [versiculo('t1', '1'), versiculo('t1', '2', { actualizadoEn: 60 }), versiculo('t2', '1')],
        familias: [familia('t1', 't2'), familia('t3', 't4')],
        expresiones: [expresion('t3', 't1'), expresion('t4', 't2')],
      }),
    )
    // En ninguna ficha se ve la familia de esas dos: la primera hace de puente, y no sale.
    expect(resumenDe(c)).toMatchObject({ terminos: 4, papelera: 0, versiculos: 2, familias: 1, expresiones: 1 })
  })

  it('es lo que se ve, y lo que dejaría de verse con una copia sin nada, después de cualquier historia', () => {
    const cuantos = { versiculos: 0, familias: 0, expresiones: 0, capitulos: 0 }
    for (const perfil of Object.keys(PERFILES) as Perfil[]) {
      for (let i = 0; i < 25; i++) {
        const semilla = PERFILES[perfil].desde + i
        for (const [n, aparato] of inventar(perfil, semilla).mundo.aparatos.entries()) {
          const calculo = vista(crudoDe(aparato))
          const donde = `${perfil} ${semilla}, aparato ${n}`
          const resumen = resumenDe(calculo)
          expect(resumen, donde).toEqual(contado(calculo))
          expect(loQueSeIria(calculo), donde).toEqual(sinCeros(resumen))
          for (const que of Object.keys(cuantos) as (keyof typeof cuantos)[]) cuantos[que] += resumen[que]
        }
      }
    }
    expect(Math.min(...Object.values(cuantos)), 'hay de todo que contar').toBeGreaterThan(50)
  })
})
