/**
 * El banco de historias del apartado 12 de DATOS-v2.md: tres o cuatro aparatos, unos con la versión 1 (el código de la 1.0.0) y otros
 * con el núcleo, que trabajan por separado, se pasan copias que llegan tarde, repetidas o dañadas y se actualizan cuando les toca.
 * Después de cada paso se comprueba lo que el diseño promete (P1 a P18, P20 a P22, P7b, P14c, PM, PV y PO); está en banco/inspector.ts. Lo
 * que se admite que no se cumpla, casi siempre por un aparato que sigue con la 1, y en cuántas historias, en banco/admitidas.ts. Hay además
 * dos perfiles con un solo aparato: ahí nadie más puede causar nada, y P20 y P21 (banco/un-aparato.ts) no admiten ninguna excepción.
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
import { CASOS_DE_UN_APARATO, LO_QUE_SE_RECUPERA } from './banco/casos-de-un-aparato'
import { CASOS_DE_LO_VACIADO, EL_CIRCULO_DE_UNIONES, EL_CIRCULO_DESHECHO, EXPRESION_CON_UNA_PALABRA_VACIADA, SE_VA_LA_PREFERIDA_DE_OTRO, VACIADA_CON_SU_TERMINO_EN_USO, VACIADA_QUE_SE_SIGUE_VIENDO } from './banco/casos-de-varios-aparatos'
import { cambiaPorVaciar, conActualizaciones, nadaComparado } from './banco/dos-mundos'
import { inventar, PERFILES, type Perfil } from './banco/generador'
import { textoDe } from './banco/guardado'
import { PROPIEDADES, type Fallo } from './banco/inspector'
import { lasQueDejanDeVerse } from './banco/lo-que-se-recupera'
import { contarHistoria, crudoDe, repetir, type Historia, type Mundo, type Paso } from './banco/mundo'
import { ELEGIDAS, SITUACIONES } from './banco/raras'
import { retrato, retratoDe, situacion } from './banco/retrato'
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

/** Lo que falla en una historia escrita a mano, con ella detrás; o nada. */
function contados(fallos: readonly Fallo[], historia: Historia): string {
  const donde = (n: number | null): string => (n === null ? 'al final' : `en el paso ${n + 1}`)
  return fallos.length === 0 ? '' : `${fallos.map((f) => `${f.propiedad}, ${f.clase} (${donde(f.n)}): ${f.detalle}`).join('\n')}\n${contarHistoria(historia)}`
}
const todoMenosLaP13 = (historia: Historia): Fallo[] => PROPIEDADES.filter((p) => p !== 'P13').flatMap((p) => comprobar(historia, p))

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
    expect(contados(todoMenosLaP13(historia).filter((f) => !seAdmite(f)), historia)).toBe('')
  })

  // Las reglas [31-12 b] del apartado 12, con sus casos fijos (banco/casos-de-varios-aparatos.ts). Lo que el dueño vació no vuelve, y por
  // eso la historia no se ve igual que sin vaciar nunca: P14 y P17 se miden sin contarlo, y ahí no fallan ni admiten nada.
  it.skipIf(HISTORIAS || PERFIL).each(CASOS_DE_LO_VACIADO.map((h) => [h.titulo, h] as const))('habiendo vaciado, %s: P14 y P17 no fallan ni admiten nada, y se cumple lo demás', (_titulo, historia) => {
    expect(contados(todoMenosLaP13(historia).filter((f) => !seAdmite(f) || ['P14', 'P17'].includes(f.propiedad)), historia)).toBe('')
  })

  it.skipIf(HISTORIAS || PERFIL)('lo que se vació viéndolo con algo «en uso» no vuelve donde la 1.0.0 lo devolvía: con varios aparatos se admite, y nada más', () => {
    const fallos = comprobar(VACIADA_CON_SU_TERMINO_EN_USO, 'P13')
    expect(fallos.map((f) => `${f.clase}: ${f.detalle.split(': ')[0]}`)).toEqual(['volvía sola: lo último fue vaciarla, viéndola en la papelera con algo «en uso» (definiciones): definiciones:d1'])
    expect(fallos.filter((f) => !seAdmite(f))).toEqual([])
  })

  // Eso mismo, dicho desde quien importa (P22, banco/lo-que-se-recupera.ts): lo que aquí se veía y otro aparato vació deja de verse, se dice por
  // su nombre y «Recuperar» lo devuelve. Las tres últimas son las historias en las que salió al compararlas con la 1.0.0, enteras.
  const deLaMigracion = (semilla: number): Historia => conActualizaciones(inventar('migracion-dias', semilla).historia, semilla)
  it.skipIf(HISTORIAS || PERFIL).each([
    ['una definición que se vació viéndola con su palabra «en uso»', VACIADA_CON_SU_TERMINO_EN_USO, ['definiciones:d1']],
    ['una palabra vaciada que aquí se puso en una expresión, con su definición', EXPRESION_CON_UNA_PALABRA_VACIADA, ['terminos:t1', 'definiciones:d1']],
    ['migracion-dias 807822', deLaMigracion(807_822), ['definiciones:d121']],
    ['migracion-dias 807914, dos veces', deLaMigracion(807_914), ['definiciones:d15', 'definiciones:d160', 'definiciones:d15', 'definiciones:d160', 'definiciones:d166']],
    ['migracion-dias 507172', deLaMigracion(507_172), ['terminos:t13', 'definiciones:d28', 'definiciones:d32']],
  ])('lo que deja de verse al importar se dice y se puede recuperar: %s', (_titulo, historia, cuales) => {
    const seVan: string[] = []
    repetir(historia, (paso) => {
      if (paso.que === 'importar') seVan.push(...lasQueDejanDeVerse(paso.antes.calculo, paso.despues.calculo).map((ficha) => ficha.join(':')))
    })
    expect(seVan).toEqual(cuales)
    expect(contados(comprobar(historia, 'P22'), historia)).toBe('')
  })

  // La historia vaciando y la misma sin vaciar se dejan de comparar cuando un gesto ya no es el mismo en las dos (dos-mundos.ts). Estos lo son.
  it.skipIf(HISTORIAS || PERFIL).each([
    ['lo que se hace con algo vaciado que se sigue viendo', VACIADA_QUE_SE_SIGUE_VIENDO],
    ['recuperar lo que, sin vaciar, está en la papelera', LO_QUE_SE_RECUPERA],
  ])('%s es el mismo gesto: P14 lo compara hasta el final', (_titulo, historia) => {
    const comparado = nadaComparado()
    expect(cambiaPorVaciar(historia, comparado)).toEqual([])
    expect(comparado).toMatchObject({ historias: 1, hastaElFinal: 1 })
  })

  it.skipIf(HISTORIAS || PERFIL)('mandar un término a la papelera no cambia a la vista ninguna preferida, ni donde había dos y la que mandaba se va con él', () => {
    expect(contados(todoMenosLaP13(SE_VA_LA_PREFERIDA_DE_OTRO).filter((f) => !seAdmite(f)), SE_VA_LA_PREFERIDA_DE_OTRO)).toBe('')
    const enT2: unknown[] = []
    repetir(SE_VA_LA_PREFERIDA_DE_OTRO, (paso) => {
      const calculo = paso.que === 'gesto' ? paso.ensayo.calculo : paso.que === 'importar' ? paso.despues.calculo : undefined
      if (calculo) enT2.push([...['d1', 'd2'].map((d) => retrato(calculo).get(`en:${d}~t2`)), calculo.derivado.avisos.some((a) => a.clase === 'preferidas')])
    })
    expect(enT2.slice(-3)).toEqual([['preferida', 'sí', true], [undefined, 'sí', false], ['preferida', 'sí', false]])
  })

  it.skipIf(HISTORIAS || PERFIL)('un círculo de uniones se deshace al restaurar uno de sus términos: es lo único que P14c admite, el ensayo nombra la definición que se va a la papelera, y de allí vuelve', () => {
    const delCirculo = comprobar(EL_CIRCULO_DE_UNIONES, 'P14c')
    expect([...new Set(delCirculo.map((f) => `${f.clase}: ${f.detalle}`))]).toEqual(['al deshacer un círculo de uniones, una definición se va a la papelera con otro término suyo: al restaurar terminos:t2 deja de verse definiciones:d1'])
    expect(contados([EL_CIRCULO_DE_UNIONES, EL_CIRCULO_DESHECHO].flatMap(todoMenosLaP13).filter((f) => !seAdmite(f)), EL_CIRCULO_DESHECHO)).toBe('')
    const pasos: Paso[] = []
    const mundo = repetir(EL_CIRCULO_DESHECHO, (paso) => void pasos.push(paso))
    const restaura = pasos[pasos.length - 2]!
    expect(restaura.que === 'gesto' && restaura.ensayo.efecto.fichas.map((f) => `${f.tabla}:${f.id}: ${f.antes} → ${f.despues}`).sort()).toEqual(['definiciones:d1: viva → papelera', 'terminos:t1: en uso → papelera', 'terminos:t2: papelera → viva'])
    expect(situacion(retratoDe(mundo.aparatos[2]!), 'definiciones:d1')).toBe('viva')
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
