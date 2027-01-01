/**
 * El informe a tamaño de diseño: 5 000 términos, 5 000 definiciones y 20 000 versículos, y en cada caso una línea por término, que es lo más que
 * puede dar que decir. Está para que nada tarde el cuadrado de lo que haya: con estos casos se vio uno que tardaba 9 segundos. Datos inventados.
 */
import { expect, it } from 'vitest'
import { informeDeImportar, informeDesdeLaInstantanea, loDicho } from '../../src/datos/informe'
import { loQuePasariaABorradores } from '../../src/datos/informe-borradores'
import { loQueSeQuitaria } from '../../src/datos/informe-quitar'
import { loQueVolveria } from '../../src/datos/informe-recuperar'
import { idFamilia, idVersiculo } from '../../src/datos/nucleo/crudo'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { foto, planDe } from './ayudas-informe'
import { autor, crudoCon, definicion, enlace, obra, termino } from './nucleo/ayudas'

const N = 5000
/** Aquí, solo que no se dispare: las medidas de verdad están en el informe (MEDIR=1 las enseña). */
const TIEMPO_MAXIMO_MS = 2000
/** De procesador, no de reloj: con la máquina ocupada en otras cosas, el reloj cuenta también lo que hacen las demás. */
const milisegundos = (): number => {
  const { user, system } = process.cpuUsage()
  return (user + system) / 1000
}

/** `de`: para que dos glosarios no tengan nada en común. */
function glosario(de: string): Crudo {
  const [t, d] = [(i: number) => `${de}-t${i}`, (i: number) => `${de}-d${i}`]
  const cadaUno = Array.from({ length: N }, (_, i) => i)
  const documentada = { obraId: `${de}-o`, localizacion: 'n. 3', fechaConsulta: '2026-12-01', url: 'https://fuentes.invalid/cita' }
  return crudoCon({
    terminos: cadaUno.map((i) => termino(t(i), { nombre: `palabra inventada ${i}` })),
    autores: [autor(`${de}-a`)],
    obras: [obra(`${de}-o`, { autorId: `${de}-a`, tipoDocumento: 'Documento de prueba', fecha: { precision: 'anio', anio: 1901 } })],
    definiciones: cadaUno.map((i) => definicion(d(i), { ...documentada, cita: `Cita ficticia ${i}. ${'Texto inventado de relleno. '.repeat(20)}` })),
    enlaces: cadaUno.map((i) => enlace(d(i), t(i))),
    familias: cadaUno.filter((i) => i % 5 === 1).map((i) => ({ id: idFamilia(t(i - 1), t(i)), a: t(i - 1), b: t(i), actualizadoEn: 10, borradoEn: null })),
    versiculos: cadaUno.flatMap((i) =>
      [0, 1, 2, 3].map((v) => {
        const ref = { libro: 'lucas' as const, capitulo: 1 + ((i + v) % 24), versiculo: String(1 + ((i * 7 + v * 13) % 50)) }
        return { id: idVersiculo(t(i), ref, false), terminoId: t(i), ...ref, otraForma: false, actualizadoEn: 10, borradoEn: null }
      }),
    ),
  })
}

const BORRADO = { existeEn: 20, borradoEn: 20 }
const cambiarlos = <F extends { id: string }>(tabla: ReadonlyMap<string, F>, cambio: (f: F) => F): ReadonlyMap<string, F> => new Map([...tabla.values()].map((f) => [f.id, cambio(f)]))

const CASOS: Record<string, (aqui: Crudo) => Crudo> = {
  'se han borrado todos los términos': (aqui) => ({ ...aqui, terminos: cambiarlos(aqui.terminos, (t) => ({ ...t, ...BORRADO })) }),
  'todos se han unido a uno, y ese se ha borrado': (aqui) => ({ ...aqui, terminos: cambiarlos(aqui.terminos, (t) => ({ ...t, ...BORRADO, ...(t.id !== 'x-t0' && { unidoA: 'x-t0' }) })) }),
  'han cambiado todas las citas': (aqui) => ({ ...aqui, definiciones: cambiarlos(aqui.definiciones, (d) => ({ ...d, cita: `${d.cita} Corregida.`, actualizadoEn: 20 })) }),
  'es otro glosario': () => glosario('y'),
}

it.each(Object.entries(CASOS))('%s: el informe sale en un momento', { timeout: 60_000 }, (_, cambiar) => {
  const antes = foto(glosario('x'))
  const copia = foto(cambiar(antes.crudo))
  const { crudo, gano } = fusionarCrudo(antes.crudo, copia.crudo)
  const despues = foto(crudo)
  const medidas: Record<string, number> = {}
  const medir = <R>(que: string, hacer: () => R): R => {
    const empieza = milisegundos()
    const hecho = hacer()
    medidas[que] = Math.round(milisegundos() - empieza)
    return hecho
  }

  const informe = medir('al fusionar', () => informeDeImportar(antes, despues, { gano, copia: copia.crudo }))
  medir('repetido', () => informeDesdeLaInstantanea(antes, despues, { dicho: loDicho(informe, crudo), cambiosDespues: true }))
  const alReemplazar = medir('al reemplazar', () => informeDeImportar(antes, copia, null))
  medir('antes de reemplazar', () => loQueSeQuitaria(antes.calculo, copia.calculo, 'copia'))
  medir('antes de unir', () => loQuePasariaABorradores({ antes, despues }))
  const linea = informe.lineas.find((l) => l.recuperar)
  if (linea?.recuperar) {
    const plan = planDe(despues, linea.recuperar)
    medir('qué volvería', () => loQueVolveria(plan, linea, antes))
  }

  if (process.env['MEDIR']) throw new Error(`MEDIDAS, en milisegundos de procesador: ${JSON.stringify(medidas)}`)
  expect(Math.max(informe.lineas.length, alReemplazar.lineas.length)).toBeGreaterThanOrEqual(N)
  for (const [que, tarda] of Object.entries(medidas)) expect(tarda, que).toBeLessThan(TIEMPO_MAXIMO_MS)
})
