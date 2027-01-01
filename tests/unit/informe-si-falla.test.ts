/**
 * El informe es un añadido: aunque hacerlo fallara, por un fallo de la app, el dueño tiene que poder importar, deshacer y restaurar como siempre.
 * Todos los datos son ficticios.
 */
import { afterEach, expect, it, vi } from 'vitest'
import type * as DelInforme from '../../src/datos/informe'
import { abrir, copiaDeOtro, limpiarTrasPrueba, nombres } from './ayudas-repositorio'

const roto = vi.hoisted(() => ({ si: false }))
vi.mock('../../src/datos/informe', async (importarElDeVerdad) => {
  const { informeDeImportar, informeDeRestaurar, informeDesdeLaInstantanea, ...lodemas } = await importarElDeVerdad<typeof DelInforme>()
  const siNoEstaRoto =
    <A extends unknown[], R>(hacer: (...con: A) => R) =>
    (...con: A): R => {
      if (roto.si) throw new Error('Un fallo de la app.')
      return hacer(...con)
    }
  return {
    ...lodemas,
    informeDeImportar: siNoEstaRoto(informeDeImportar),
    informeDeRestaurar: siNoEstaRoto(informeDeRestaurar),
    informeDesdeLaInstantanea: siNoEstaRoto(informeDesdeLaInstantanea),
  }
})

afterEach(() => {
  roto.si = false
  limpiarTrasPrueba()
})

it('se importa, se deshace y se restaura igual, sin informe', async () => {
  const repo = await abrir()
  await repo.guardar('terminos', null, { nombre: 'lago', variantes: [] })

  roto.si = true
  expect(await repo.importar(await copiaDeOtro('isla'), 'fusionar', 'isla.json')).toMatchObject({ cambios: true, anadidos: 4, informe: null })
  expect(nombres(repo)).toEqual(['isla', 'lago'])
  expect(await repo.informeDeLaUltimaImportacion()).toBeNull()
  // La importación consta, y se puede deshacer.
  expect(await repo.ultimaImportacion()).toMatchObject({ archivo: 'isla.json' })
  expect(await repo.deshacerUltimaImportacion()).toMatchObject({ cambios: true, borrados: 4, informe: null })
  expect(nombres(repo)).toEqual(['lago'])
  expect(await repo.restaurarInstantanea((await repo.instantaneas())[0]!.id)).toMatchObject({ cambios: true, informe: null })
  expect(nombres(repo)).toEqual(['isla', 'lago'])
})

it('si solo falló al importar, después se puede hacer: lo dice todo, sin nombrar la copia', async () => {
  const repo = await abrir()
  roto.si = true
  await repo.importar(await copiaDeOtro('isla'), 'fusionar')
  roto.si = false
  const repetido = await repo.informeDeLaUltimaImportacion()
  expect(repetido?.informe.contado.map((x) => x.frase)).toEqual(['Un término nuevo: «isla».', 'Una definición nueva.', 'Un documento nuevo.', 'Un autor nuevo.'])
})
