/**
 * El informe de una importación con las historias al azar del banco del núcleo: varios aparatos que trabajan cada uno por su lado y se pasan
 * copias que llegan tarde, repetidas o dañadas. En cada importación se compara lo que dice el informe con lo que de verdad ha cambiado en lo que
 * se ve (informe-comprobado.ts): nada se pierde de vista sin decirlo, «Recuperar» lo devuelve, y ninguna línea dice algo que no ha pasado.
 */
import { describe, expect, it } from 'vitest'
import { informeDeImportar, informeDeRestaurar, informeDesdeLaInstantanea, loDicho, type Informe } from '../../src/datos/informe'
import { loQueSeQuitaria } from '../../src/datos/informe-quitar'
import { loQueVolveria } from '../../src/datos/informe-recuperar'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import { foto, planDe } from './ayudas-informe'
import { loQueElInformeDiceMal, loQueRepiteMal } from './informe-comprobado'
import { loQueDiceMalQueSeQuitaria, loQueElInformeCuentaMal } from './informe-cuentas-comprobadas'
import { loQueVolveriaDiceMal } from './informe-vuelve-comprobado'
import { conActualizaciones } from './nucleo/banco/dos-mundos'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { repetir, type Paso } from './nucleo/banco/mundo'
import { retrato, seVe } from './nucleo/banco/retrato'

const TODOS = Object.keys(PERFILES) as Perfil[]
const esDeUnAparato = (perfil: Perfil): boolean => 'aparatos' in PERFILES[perfil] && PERFILES[perfil].aparatos === 1
const DE_VARIOS = TODOS.filter((p) => !esDeUnAparato(p))
/** Al menos 1 500 historias de varios aparatos entre todos los perfiles. */
const CUANTAS = Math.ceil(1500 / DE_VARIOS.length)
/** Se cuentan solo las primeras: con una basta para saber dónde mirar, y miles no se leen. */
const HASTA = 8

/** Las historias de ese perfil, paso a paso. */
function pasarPor(perfil: Perfil, cuantas: number, alPasar: (paso: Paso, donde: string) => void, alAcabar: (donde: string) => void = () => {}): void {
  for (let i = 0; i < cuantas; i++) {
    const semilla = PERFILES[perfil].desde + i
    const mirar = (paso: Paso) => alPasar(paso, `${perfil} ${semilla}, paso ${paso.n}`)
    // En las que nadie se actualiza hasta el final, aquí se actualizan por el camino: con la 1.0.0 no hay informe que mirar.
    if ('sinActualizar' in PERFILES[perfil]) repetir(conActualizaciones(inventar(perfil, semilla).historia, i), mirar)
    else inventar(perfil, semilla, mirar)
    alAcabar(`${perfil} ${semilla}, al final`)
  }
}

/** Todas las importaciones de un aparato con la versión 2 en esas historias, y lo que su informe dice mal. */
function mirar(perfil: Perfil, cuantas: number) {
  const malos: string[] = []
  const cuenta = { importaciones: 0, lineas: 0 }
  pasarPor(perfil, cuantas, (paso, donde) => {
    if (paso.que !== 'importar' || paso.antes.version !== 2 || paso.despues.version !== 2) return
    const informe = informeDeImportar(paso.antes, paso.despues, { gano: paso.gano, copia: paso.llega })
    cuenta.importaciones++
    cuenta.lineas += informe.lineas.length
    if (malos.length >= HASTA) return
    const mal = [...loQueElInformeDiceMal(informe, paso.antes, paso.despues), ...loQueElInformeCuentaMal(informe, paso.antes, paso.despues, paso.llega)]
    malos.push(...mal.map((m) => `${donde}: ${m}`))
  })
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

/** Cada importación se mira aquí de seis maneras: con menos historias basta, que cada una tiene su caso a mano. */
const MENOS = 12

const nombraLaCopia = (x: Pick<Informe, 'lineas' | 'contado'>): string[] =>
  [...x.lineas, ...x.contado].filter((l) => /\bcopia\b/.test(l.frase)).map((l) => `le echa la culpa a la copia: ${l.frase}`)

/** Lo que se le dice al dueño al pulsar «Recuperar» en cada línea de ese informe. */
function loQueVuelveMal({ lineas }: Informe, deAntes: Foto, ahora: Foto): string[] {
  return lineas.flatMap((l) => {
    if (!l.recuperar) return []
    const plan = planDe(ahora, l.recuperar)
    return loQueVolveriaDiceMal(loQueVolveria(plan, l, deAntes), l, { ahora, despues: plan.despues, deAntes }).map((m) => `al recuperar ${l.id}: ${m}`)
  })
}

interface Ultima {
  antes: Foto
  alImportar: Foto
  primero: Informe
  ahora: Foto
  /** Lo que se fue al importar y no ha vuelto a verse nunca. */
  sinVolver: Set<string>
}

describe('lo demás que sale del mismo cálculo, con historias al azar', () => {
  it.each(DE_VARIOS)('repetirlo más tarde, recuperar, reemplazar y restaurar: %s', (perfil) => {
    const malos: string[] = []
    let repetidos = 0
    const ultimas = new Map<number, Ultima>()
    const apuntar = (donde: string, mal: readonly string[]) => malos.length < HASTA && malos.push(...mal.map((m) => `${donde}: ${m}`))

    /** Al volver a abrir la app, después de lo que haya hecho el dueño desde que importó. */
    const alRepetir = (donde: string, { antes, alImportar, primero, ahora, sinVolver }: Ultima) => {
      repetidos++
      const dicho = structuredClone(loDicho(primero, alImportar.crudo))
      const repetido = informeDesdeLaInstantanea(antes, ahora, { dicho, cambiosDespues: true })
      apuntar(donde, loQueRepiteMal(repetido, primero, { antes, alImportar, ahora, haVuelto: (k) => !sinVolver.has(k) }))
      apuntar(donde, loQueVuelveMal(repetido, antes, ahora))
      const sinNadaApuntado = informeDesdeLaInstantanea(antes, ahora, { dicho: undefined, cambiosDespues: true })
      apuntar(donde, [...loQueElInformeDiceMal(sinNadaApuntado, antes, ahora), ...nombraLaCopia(sinNadaApuntado)])
    }

    const alPasar = (paso: Paso, donde: string) => {
      if (paso.que === 'importar' && paso.antes.version === 2 && paso.despues.version === 2) {
        const [anterior, { antes, despues, llega }] = [ultimas.get(paso.aparato), paso]
        if (anterior && anterior.ahora !== anterior.alImportar) alRepetir(donde, anterior)
        const primero = informeDeImportar(antes, despues, { gano: paso.gano, copia: llega })
        const queda = retrato(despues.calculo)
        const sinVolver = new Set([...retrato(antes.calculo).keys()].filter((k) => !seVe(queda, k)))
        ultimas.set(paso.aparato, { antes, alImportar: despues, primero, ahora: despues, sinVolver })
        apuntar(donde, loQueVuelveMal(primero, antes, despues))

        const deRestaurar = informeDeRestaurar(antes, despues)
        apuntar(donde, [...loQueElInformeDiceMal(deRestaurar, antes, despues), ...nombraLaCopia(deRestaurar)])

        const comoLaCopia = foto(llega)
        const alReemplazar = informeDeImportar(antes, comoLaCopia, null)
        apuntar(donde, [...loQueElInformeDiceMal(alReemplazar, antes, comoLaCopia), ...loQueElInformeCuentaMal(alReemplazar, antes, comoLaCopia, llega)])
        apuntar(donde, loQueDiceMalQueSeQuitaria(loQueSeQuitaria(antes.calculo, comoLaCopia.calculo, 'copia'), antes, comoLaCopia))
        return
      }
      const [ultima, ahora] = [ultimas.get(paso.aparato), paso.que === 'gesto' ? paso.ensayo : paso.que === 'vaciarGlosario' ? paso.despues : undefined]
      if (!ultima || !ahora) return
      ultima.ahora = ahora
      if (ultima.sinVolver.size === 0) return
      const r = retrato(ahora.calculo)
      for (const k of ultima.sinVolver) if (seVe(r, k)) ultima.sinVolver.delete(k)
    }
    pasarPor(perfil, MENOS, alPasar, (donde) => {
      for (const ultima of ultimas.values()) if (ultima.ahora !== ultima.alImportar) alRepetir(donde, ultima)
      ultimas.clear()
    })
    expect(malos).toEqual([])
    expect(repetidos, 'se ha repetido alguno').toBeGreaterThan(0)
  })
})
