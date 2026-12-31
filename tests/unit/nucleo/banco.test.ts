/**
 * El banco de historias del apartado 12 de DATOS-v2.md: tres o cuatro aparatos, unos con la versión 1 (el código de la 1.0.0) y otros
 * con el núcleo, que trabajan por separado, se pasan copias que llegan tarde, repetidas o dañadas y se actualizan cuando les toca.
 * Después de cada paso se comprueba lo que el diseño promete (P1 a P18, P20, P21, P7b, P14c, PM, PV y PO); está en banco/inspector.ts. Lo
 * que se admite que no se cumpla, casi siempre por un aparato que sigue con la 1, y en cuántas historias, en banco/admitidas.ts. Hay además
 * un perfil con un solo aparato: ahí nadie más puede causar nada, y P20 y P21 (banco/un-aparato.ts) no admiten ninguna excepción.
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
import { contarAdmitidas, salenDeMas, seAdmite } from './banco/admitidas'
import { CASOS_DE_UN_APARATO } from './banco/casos-de-un-aparato'
import { inventar, PERFILES, type Perfil } from './banco/generador'
import { textoDe } from './banco/guardado'
import { PROPIEDADES } from './banco/inspector'
import { contarHistoria, crudoDe, repetir, type Mundo } from './banco/mundo'
import { ELEGIDAS, SITUACIONES } from './banco/raras'
import { comprobar, conLaV1, contar, nadaHecho, probar, type Encontrado } from './banco/tandas'

const { HISTORIAS, DESDE = '0', PERFIL } = process.env
const cuantas = Number(HISTORIAS ?? 12)
const desde = Number(DESDE)
const perfiles = (PERFIL ? PERFIL.split(',') : Object.keys(PERFILES)) as Perfil[]
const cuanto = HISTORIAS ? Infinity : 1
const LIMITE = HISTORIAS ? 3_600_000 : 30_000
const hecho = nadaHecho()
const admitidas = new Map<string, number>()
let historias = 0
const enteras = (perfil: Perfil, semilla: number): Encontrado[] => {
  historias++
  return probar(perfil, semilla, cuanto, hecho)
}

type Cual = readonly [Perfil, number]
const seguidas = (perfil: Perfil, primera: number, n: number): Cual[] => Array.from({ length: n }, (_, i) => [perfil, primera + i])

/** Hace esas historias y cuenta en español lo que no se admite: una de cada clase, y como mucho seis. */
function loQueFalla(cuales: readonly Cual[], hacer: (perfil: Perfil, semilla: number) => Encontrado[]): string {
  const contados = new Map<string, string>()
  for (const [perfil, semilla] of cuales) {
    const fallos = hacer(perfil, semilla)
    contarAdmitidas(admitidas, fallos)
    for (const fallo of fallos.filter((f) => !seAdmite(f))) {
      const clase = `${fallo.propiedad} ${fallo.clase}`
      if (!contados.has(clase) && contados.size < 6) contados.set(clase, contar(fallo))
    }
  }
  return [...contados.values()].join('\n\n')
}

describe('el banco de historias', () => {
  it.each(perfiles)('perfil «%s»: se cumple todo lo prometido', (perfil) => {
    expect(loQueFalla(seguidas(perfil, PERFILES[perfil].desde + desde, cuantas), enteras)).toBe('')
  }, LIMITE)

  it.skipIf(HISTORIAS || PERFIL)('y en unas elegidas, que pasan por lo más raro', () => {
    expect(loQueFalla(ELEGIDAS, enteras)).toBe('')
    expect(SITUACIONES.filter((s) => (hecho.situaciones.get(s) ?? 0) < 3)).toEqual([])
  }, LIMITE)

  it.skipIf(HISTORIAS || PERFIL)('y en otras 40 de un solo aparato, largas: ni un aviso de otro aparato, ni un cambio que no se dijo', () => {
    expect(loQueFalla(seguidas('un-aparato', PERFILES['un-aparato'].desde + 12, 40), enteras)).toBe('')
  }, LIMITE)

  // Lo mínimo para llegar, con un solo aparato, a lo que P21 dice que no sale nunca (banco/casos-de-un-aparato.ts). La P13 no se mira:
  // la 1.0.0 no sabe hacer casi ninguna de estas historias.
  it.skipIf(HISTORIAS || PERFIL).each(CASOS_DE_UN_APARATO.map((h) => [h.titulo, h] as const))('con un solo aparato, %s: se cumple todo lo prometido', (_titulo, historia) => {
    const fallos = PROPIEDADES.filter((p) => p !== 'P13').flatMap((p) => comprobar(historia, p)).filter((f) => !seAdmite(f))
    const donde = (n: number | null): string => (n === null ? 'al final' : `en el paso ${n + 1}`)
    expect(fallos.length === 0 ? '' : `${fallos.map((f) => `${f.propiedad}, ${f.clase} (${donde(f.n)}): ${f.detalle}`).join('\n')}\n${contarHistoria(historia)}`).toBe('')
  })

  // De las de arriba, la 1.0.0 solo sabe hacer una de cada seis.
  it.skipIf(HISTORIAS || PERFIL)('y en otras 150, nunca se ve peor que en la 1.0.0', () => {
    expect(loQueFalla(seguidas('migracion', 900_001, 150), (perfil, semilla) => conLaV1(inventar(perfil, semilla).historia, semilla, hecho))).toBe('')
  }, LIMITE)

  it.skipIf(PERFIL)('lo que se admite no sale más de la cuenta', () => {
    expect(salenDeMas(admitidas, historias, hecho.conLaV1.historias)).toEqual([])
  })

  it.skipIf(HISTORIAS || PERFIL)('ninguna propiedad se queda sin comprobar', () => {
    expect(PROPIEDADES.filter((p) => (hecho.veces.get(p) ?? 0) < 20)).toEqual([])
    // Una historia hecha en dos mundos se deja a medias si uno no deja hacer lo que el otro sí: si fueran casi todas, no se compararía nada.
    expect(hecho.conLaV1.hastaElFinal).toBeGreaterThan(110)
    expect(hecho.conLaV1.campos).toBeGreaterThan(300_000)
    expect(hecho.conLaV1.preferidas).toBeGreaterThan(5_000)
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
