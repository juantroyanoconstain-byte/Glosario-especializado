/**
 * «Deshacer la última importación» deshace la importación que nombró el diálogo, o nada: la orden espera su turno
 * (p. ej., tras otra importación que aún no ha terminado), y mientras el diálogo está abierto otra pestaña o ventana
 * puede importar o cambiar algo. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { ImportacionEsperada, Repositorio } from '../../src/datos/repositorio'
import { textoSiFalla } from '../../src/ui/textos-ajustes'
import { abrir, conDatos, copiaDeOtro, limpiarTrasPrueba, nombreNuevo, nombres } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** El error con el que falla la operación (si no falla, la prueba falla). */
async function errorDe(operacion: Promise<unknown>): Promise<unknown> {
  try {
    await operacion
  } catch (err) {
    return err
  }
  throw new Error('La operación tenía que fallar y no falló.')
}

/** Lo que enseña el diálogo al abrirlo, como en Ajustes: la última importación y el «último cambio» de ese momento. */
async function loQueSeVe(repo: Repositorio): Promise<ImportacionEsperada & { archivo: string; cambiosDespues: boolean }> {
  const ultima = (await repo.ultimaImportacion())!
  return { instantanea: ultima.instantanea, ultimoCambio: repo.ultimoCambio, archivo: ultima.archivo, cambiosDespues: repo.cambiosDespuesDe(ultima) }
}

describe('«Deshacer la última importación» con lo que enseñó el diálogo', () => {
  it('si mientras espera su turno termina otra importación, no deshace esa: no deshace nada y dice por qué', async () => {
    const repo = await abrir(nombreNuevo('deshacer-otra-en-cola'))
    await conDatos(repo, 'término original ficticio')
    await repo.importar(await copiaDeOtro('término de a ficticio'), 'fusionar', 'a.json')
    const copiaB = await copiaDeOtro('término de b ficticio')
    const dialogo = await loQueSeVe(repo)
    expect(dialogo).toMatchObject({ archivo: 'a.json', cambiosDespues: false })
    // «Importando…» b.json y, mientras, se confirma deshacer la de a.json: espera a que termine la de b.json.
    const importandoB = repo.importar(copiaB, 'fusionar', 'b.json')
    const error = errorDe(repo.deshacerUltimaImportacion(dialogo))
    await importandoB
    expect(textoSiFalla('deshacer', await error)).toBe(
      'No se deshizo nada. Mientras tanto se importó otra copia, así que la última importación ya es otra: mírala más arriba y, si quieres deshacerla, vuelve a pulsar «Deshacer la última importación».',
    )
    expect(nombres(repo)).toEqual(['término de a ficticio', 'término de b ficticio', 'término original ficticio'])
    expect((await repo.instantaneas()).map((i) => i.detalle)).toEqual([
      'Antes de importar «b.json» (Fusionar)',
      'Antes de importar «a.json» (Fusionar)',
    ])
    // Con lo que se ve ahora (b.json), sí se deshace, y solo esa.
    const ahora = await loQueSeVe(repo)
    expect(ahora.archivo).toBe('b.json')
    await repo.deshacerUltimaImportacion(ahora)
    expect(nombres(repo)).toEqual(['término de a ficticio', 'término original ficticio'])
  })

  it('si otra pestaña o ventana importa otra copia con el diálogo abierto, no deshace ninguna', async () => {
    const nombre = nombreNuevo('deshacer-otra-pestana-importa')
    const esta = await abrir(nombre)
    await conDatos(esta, 'término original ficticio')
    await esta.importar(await copiaDeOtro('término de a ficticio'), 'fusionar', 'a.json')
    const dialogo = await loQueSeVe(esta)
    const otra = await abrir(nombre)
    await otra.importar(await copiaDeOtro('término de b ficticio'), 'fusionar', 'b.json')
    // Esta pestaña se entera (detrás del diálogo ya se ve b.json), pero el diálogo nombra a.json.
    await esta.recargar('otra-pestana')
    expect(textoSiFalla('deshacer', await errorDe(esta.deshacerUltimaImportacion(dialogo)))).toBe(
      'No se deshizo nada. Mientras tanto se importó otra copia, así que la última importación ya es otra: mírala más arriba y, si quieres deshacerla, vuelve a pulsar «Deshacer la última importación».',
    )
    expect(nombres(esta)).toEqual(['término de a ficticio', 'término de b ficticio', 'término original ficticio'])
  })

  it('si los datos cambian con el diálogo abierto (sin su «Ojo»), no deshace nada: no se avisó de esos cambios', async () => {
    const repo = await abrir(nombreNuevo('deshacer-cambios-despues'))
    await repo.importar(await copiaDeOtro('término de a ficticio'), 'fusionar', 'a.json')
    const dialogo = await loQueSeVe(repo)
    expect(dialogo.cambiosDespues).toBe(false)
    // Como si otra pestaña guardara algo mientras el diálogo sigue abierto (aquí, la misma, para no depender de cuándo se entera).
    await repo.guardar('terminos', null, { nombre: 'término escrito después ficticio', variantes: [] })
    expect(textoSiFalla('deshacer', await errorDe(repo.deshacerUltimaImportacion(dialogo)))).toBe(
      'No se deshizo nada. Mientras tanto cambiaron tus datos (quizá en otra pestaña o ventana), y deshacer la importación también desharía esos cambios. Si aun así quieres hacerlo, vuelve a pulsar «Deshacer la última importación».',
    )
    expect(nombres(repo)).toEqual(['término de a ficticio', 'término escrito después ficticio'])
    expect((await repo.ultimaImportacion())?.archivo).toBe('a.json')
  })

  it('si el diálogo ya avisó de los cambios hechos después de importar («Ojo») y no hay más, la deshace (también esos cambios)', async () => {
    const repo = await abrir(nombreNuevo('deshacer-con-ojo'))
    await conDatos(repo, 'término original ficticio')
    await repo.importar(await copiaDeOtro('término de a ficticio'), 'fusionar', 'a.json')
    await repo.guardar('terminos', null, { nombre: 'término escrito después ficticio', variantes: [] })
    const dialogo = await loQueSeVe(repo)
    expect(dialogo.cambiosDespues).toBe(true)
    await repo.deshacerUltimaImportacion(dialogo)
    expect(nombres(repo)).toEqual(['término original ficticio'])
  })

  it('sin nada de por medio, deshace la que enseñó', async () => {
    const repo = await abrir(nombreNuevo('deshacer-la-que-se-ve'))
    await conDatos(repo, 'término original ficticio')
    await repo.importar(await copiaDeOtro('término de a ficticio'), 'fusionar', 'a.json')
    const informe = await repo.deshacerUltimaImportacion(await loQueSeVe(repo))
    expect(informe.cambios).toBe(true)
    expect(nombres(repo)).toEqual(['término original ficticio'])
    expect(await repo.ultimaImportacion()).toBeNull()
  })
})
