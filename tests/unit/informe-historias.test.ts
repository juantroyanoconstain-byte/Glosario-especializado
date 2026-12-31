/**
 * El informe de una importación con las historias al azar del banco del núcleo: varios aparatos que trabajan cada uno por su lado y se pasan
 * copias que llegan tarde, repetidas o dañadas. En cada importación se compara lo que dice el informe con lo que de verdad ha cambiado en lo que
 * se ve (informe-comprobado.ts): nada se pierde de vista sin decirlo, «Recuperar» lo devuelve, y ninguna línea dice algo que no ha pasado.
 */
import { describe, expect, it } from 'vitest'
import { informeDeImportar } from '../../src/datos/informe'
import { loQueElInformeDiceMal } from './informe-comprobado'
import { loQueElInformeCuentaMal } from './informe-cuentas-comprobadas'
import { conActualizaciones } from './nucleo/banco/dos-mundos'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { repetir, type Paso } from './nucleo/banco/mundo'

const TODOS = Object.keys(PERFILES) as Perfil[]
const esDeUnAparato = (perfil: Perfil): boolean => 'aparatos' in PERFILES[perfil] && PERFILES[perfil].aparatos === 1
const DE_VARIOS = TODOS.filter((p) => !esDeUnAparato(p))
/** Al menos 1 500 historias de varios aparatos entre todos los perfiles. */
const CUANTAS = Math.ceil(1500 / DE_VARIOS.length)
/** Se cuentan solo las primeras: con una basta para saber dónde mirar, y miles no se leen. */
const HASTA = 8

/** Todas las importaciones de un aparato con la versión 2 en esas historias, y lo que su informe dice mal. */
function mirar(perfil: Perfil, cuantas: number) {
  const malos: string[] = []
  const cuenta = { importaciones: 0, lineas: 0 }
  for (let i = 0; i < cuantas; i++) {
    const semilla = PERFILES[perfil].desde + i
    const alPasar = (paso: Paso) => {
      if (paso.que !== 'importar' || paso.antes.version !== 2 || paso.despues.version !== 2) return
      const informe = informeDeImportar(paso.antes, paso.despues, { gano: paso.gano, copia: paso.llega })
      cuenta.importaciones++
      cuenta.lineas += informe.lineas.length
      const donde = `${perfil} ${semilla}, paso ${paso.n}`
      if (malos.length >= HASTA) return
      const mal = [...loQueElInformeDiceMal(informe, paso.antes, paso.despues), ...loQueElInformeCuentaMal(informe, paso.antes, paso.despues, paso.llega)]
      malos.push(...mal.map((m) => `${donde}: ${m}`))
    }
    // En las que nadie se actualiza hasta el final, aquí se actualizan por el camino: con la 1.0.0 no hay informe que mirar.
    if ('sinActualizar' in PERFILES[perfil]) repetir(conActualizaciones(inventar(perfil, semilla).historia, i), alPasar)
    else inventar(perfil, semilla, alPasar)
  }
  return { malos, cuenta }
}

describe('el informe de cada importación, con historias al azar', () => {
  it.each(DE_VARIOS)('varios aparatos: %s', (perfil) => {
    const { malos, cuenta } = mirar(perfil, CUANTAS)
    expect(malos).toEqual([])
    expect(cuenta.lineas, 'en alguna ha cambiado algo').toBeGreaterThan(0)
  })

  it.each(TODOS.filter(esDeUnAparato))('un solo aparato, que solo importa copias suyas: %s', (perfil) => {
    const { malos, cuenta } = mirar(perfil, 60)
    expect(malos).toEqual([])
    expect(cuenta.importaciones, 'ha importado alguna').toBeGreaterThan(0)
    expect(cuenta.lineas, 'no se ha perdido ni ha cambiado nada').toBe(0)
  })
})
