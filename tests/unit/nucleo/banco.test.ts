/**
 * El banco de historias del apartado 12 de DATOS-v2.md: tres o cuatro aparatos, unos con la versión 1 (el código de la 1.0.0) y otros
 * con el núcleo, que trabajan por separado, se pasan copias que llegan tarde, repetidas o dañadas y se actualizan cuando les toca.
 * Después de cada paso se comprueba lo que el diseño promete (P1 a P18, P7b, P14c, PM, PV y PO); está en banco/inspector.ts.
 *
 * Aquí van unos cientos de historias, siempre las mismas. Si una falla, el error trae su semilla y la historia en español, encogida
 * hasta dejar lo justo para que siga fallando.
 *
 * Las tandas largas, a mano y antes de un pull request, con variables de entorno (sin ellas no se hacen). En ellas se comprueba todo en
 * todos los pasos; aquí, lo que más tarda, solo en algunos:
 *
 *   HISTORIAS=1000 npx vitest run tests/unit/nucleo/banco.test.ts                  1 000 de cada perfil
 *   PERFIL=uniones HISTORIAS=1000 npx vitest run tests/unit/nucleo/banco.test.ts   solo de uno (o de varios, separados por comas)
 *   PERFIL=uniones HISTORIAS=1 DESDE=27 npx vitest run …                           una suelta: la semilla 27 de ese perfil
 *
 * DESDE se cuenta desde la primera semilla del perfil (`PERFILES`, en banco/generador.ts), empezando en 0.
 */
import { describe, expect, it } from 'vitest'
import { inventar, PERFILES, type Perfil } from './banco/generador'
import { textoDe } from './banco/guardado'
import { PROPIEDADES } from './banco/inspector'
import { crudoDe, repetir, type Mundo } from './banco/mundo'
import { contar, nadaHecho, probar } from './banco/tandas'

const { HISTORIAS, DESDE = '0', PERFIL } = process.env
const cuantas = Number(HISTORIAS ?? 12)
const desde = Number(DESDE)
const perfiles = (PERFIL ? PERFIL.split(',') : Object.keys(PERFILES)) as Perfil[]
const cuanto = HISTORIAS ? Infinity : 1
const LIMITE = HISTORIAS ? 3_600_000 : 30_000
const hecho = nadaHecho()

describe('el banco de historias', () => {
  it.each(perfiles)('perfil «%s»: se cumple todo lo prometido', (perfil) => {
    const vistos = new Set<string>()
    const contados: string[] = []
    for (let i = 0; i < cuantas; i++) {
      for (const fallo of probar(perfil, PERFILES[perfil].desde + desde + i, cuanto, hecho).filter((f) => !f.admitida)) {
        const clase = `${fallo.propiedad} ${fallo.clase}`
        if (vistos.has(clase) || vistos.size > 5) continue
        vistos.add(clase)
        contados.push(contar(fallo))
      }
    }
    expect(contados.join('\n\n')).toBe('')
  }, LIMITE)

  it.skipIf(HISTORIAS || PERFIL)('ninguna propiedad se queda sin comprobar', () => {
    expect(PROPIEDADES.filter((p) => (hecho.veces.get(p) ?? 0) < 20)).toEqual([])
    // Una historia hecha en dos mundos se deja a medias si uno no deja hacer lo que el otro sí: si fueran casi todas, no se compararía nada.
    expect(hecho.conLaV1.hastaElFinal).toBeGreaterThan(25)
    expect(hecho.conLaV1.campos).toBeGreaterThan(50_000)
    expect(hecho.conLaV1.preferidas).toBeGreaterThan(500)
    expect(hecho.sinVaciar.hastaElFinal).toBeGreaterThan(80)
  })

  it('la misma semilla da siempre la misma historia, y hacerla otra vez, lo mismo', () => {
    const loGuardado = (m: Mundo): string[] => m.aparatos.map((a) => textoDe(crudoDe(a)))
    for (const perfil of Object.keys(PERFILES) as Perfil[]) {
      const { historia, mundo } = inventar(perfil, PERFILES[perfil].desde)
      expect(inventar(perfil, PERFILES[perfil].desde).historia).toEqual(historia)
      expect(loGuardado(repetir(historia, () => {}))).toEqual(loGuardado(mundo))
    }
  })
})
