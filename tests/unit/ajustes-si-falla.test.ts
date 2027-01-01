/**
 * Lo que dice Copias si falla importar, «Deshacer la última importación», «Restaurar» o «Unir»: «No se importó
 * nada» (o «deshizo», «restauró», «unió») solo cuando es seguro. Si se perdió la conexión al guardar, puede que sí
 * se guardara: se dice que no se sabe y qué hacer. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearBaseDatos, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { ErrorCambioAjeno, ErrorConexion, MENSAJE_CAMBIO_AJENO, MENSAJE_VERSION_NUEVA, MENSAJE_YA_GUARDADO } from '../../src/datos/errores'
import { guardarTerminoEn } from '../../src/datos/guardar-en'
import { AlmacenInstantaneas } from '../../src/datos/instantaneas'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import type { Repositorio } from '../../src/datos/repositorio'
import { textoSiFalla } from '../../src/ui/textos-ajustes'
import {
  abrir,
  anotarAbierto,
  conDatos,
  conexion,
  copiaDeOtro,
  cortarTrasGuardar,
  cortarTrasGuardarYMientras,
  escriturasFallan,
  guardarYQuedarseSinConexion,
  limpiarTrasPrueba,
  nombreNuevo,
  nombres,
  sinEspacio,
  tresImportaciones,
} from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** Una versión más nueva (ficticia, solo para las pruebas) de la estructura de los datos. */
const CON_V3: VersionBD[] = [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' } }]

/** Como al pulsar «Recargar»: la conexión vuelve y se abre otra vez la misma base. */
async function recargar(repo: Repositorio, nombre: string): Promise<Repositorio> {
  vi.restoreAllMocks()
  repo.cerrar()
  return abrir(nombre)
}

/** El error con el que falla la operación (si no falla, la prueba falla). */
async function errorDe(operacion: Promise<unknown>): Promise<unknown> {
  try {
    await operacion
  } catch (err) {
    return err
  }
  throw new Error('La operación tenía que fallar y no falló.')
}

describe('si se corta la conexión justo después de guardar, no se sabe si se guardó: no se dice «No se… nada»', () => {
  it.each([
    ['fusionar', ['término de la copia ficticio', 'término original ficticio']],
    ['reemplazar', ['término de la copia ficticio']],
  ] as const)('importar con «%s»: sí se importó; se dice que no se sabe, que se mire tras recargar y cómo deshacerlo', async (modo, despues) => {
    const nombre = nombreNuevo('si-falla-importar')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término original ficticio')
    const copia = await copiaDeOtro('término de la copia ficticio')
    guardarYQuedarseSinConexion(conexion(nombre))
    const error = await errorDe(repo.importar(copia, modo, 'copia.json'))
    expect(textoSiFalla('importar', error)).toBe(
      'No se sabe si se llegó a importar: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se importó y no lo querías, usa «Deshacer la última importación».',
    )
    // Sí se había importado («No se importó nada» habría sido falso), y se puede deshacer.
    const tras = await recargar(repo, nombre)
    expect(nombres(tras)).toEqual(despues)
    expect(await tras.ultimaImportacion()).toMatchObject({ archivo: 'copia.json', modo })
  })

  it('deshacer la última importación: sí se deshizo, y queda la instantánea de antes de deshacer', async () => {
    const nombre = nombreNuevo('si-falla-deshacer')
    const { repo } = await tresImportaciones(nombre)
    guardarYQuedarseSinConexion(conexion(nombre))
    const error = await errorDe(repo.deshacerUltimaImportacion())
    expect(textoSiFalla('deshacer', error)).toBe(
      'No se sabe si se llegó a deshacer la importación: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se deshizo y no lo querías, restaura la instantánea «Antes de deshacer la importación…».',
    )
    const tras = await recargar(repo, nombre)
    expect(nombres(tras)).toEqual(['término dos ficticio'])
    expect((await tras.instantaneas())[0]?.detalle).toBe('Antes de deshacer la importación de «tres.json»')
  })

  it('restaurar una instantánea: sí se restauró, y queda la instantánea de justo antes', async () => {
    const nombre = nombreNuevo('si-falla-restaurar')
    const { repo, masAntigua } = await tresImportaciones(nombre)
    guardarYQuedarseSinConexion(conexion(nombre))
    const error = await errorDe(repo.restaurarInstantanea(masAntigua.id, 'Antes de restaurar la instantánea ficticia'))
    expect(textoSiFalla('restaurar', error)).toBe(
      'No se sabe si se llegó a restaurar la instantánea: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se restauró y no lo querías, restaura la instantánea «Antes de restaurar…», que se guardó justo antes.',
    )
    const tras = await recargar(repo, nombre)
    expect(nombres(tras)).toEqual(['término original ficticio'])
    expect((await tras.instantaneas())[0]?.detalle).toBe('Antes de restaurar la instantánea ficticia')
  })

  it('unir: sí se unieron; se pide mirar los datos antes de volver a intentarlo', async () => {
    const nombre = nombreNuevo('si-falla-unir')
    const repo = await abrir(nombre)
    const dosIguales = await repo.modificar((e) => ({
      a: guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }),
      b: guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }),
    }))
    const { a, b } = dosIguales.resultado
    guardarYQuedarseSinConexion(conexion(nombre))
    const error = await errorDe(repo.hacer(unirTerminos(a, [b])))
    expect(textoSiFalla('unir', error)).toBe(
      'No se sabe si se llegaron a unir: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos antes de volver a intentarlo.',
    )
    const tras = await recargar(repo, nombre)
    expect(tras.estado.terminos.get(b)?.borradoEn).toBeGreaterThan(0)
  })

  it('importar, si además mientras tanto otra pestaña abrió una versión nueva de la app: sí se importó; se dice que no se sabe', async () => {
    const nombre = nombreNuevo('si-falla-importar-version-nueva')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término original ficticio')
    const copia = await copiaDeOtro('término de la copia ficticio')
    // La otra pestaña abre la versión nueva justo después de que se guarde lo importado y antes de reintentar.
    const nueva = crearBaseDatos(nombre, CON_V3)
    anotarAbierto({ cerrar: () => nueva.close() })
    cortarTrasGuardarYMientras(conexion(nombre), () => nueva.open())
    const error = await errorDe(repo.importar(copia, 'fusionar', 'copia.json'))
    expect(repo.incidencia).toBe('version-nueva')
    // «No se importó nada. La app se actualizó…» habría sido falso: sí se importó (ya está en la base, en la versión 2).
    expect(textoSiFalla('importar', error)).toBe(
      'No se sabe si se llegó a importar: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se importó y no lo querías, usa «Deshacer la última importación».',
    )
    const terminos = (await nueva.table('terminos').toArray()) as { nombre: string }[]
    expect(terminos.map((t) => t.nombre).sort()).toEqual(['término de la copia ficticio', 'término original ficticio'])
  })

  it('si sin recargar se vuelve a importar y lo de antes sí se había guardado, se dice tal cual, sin «No se importó nada» delante', async () => {
    const nombre = nombreNuevo('si-falla-ya-guardado')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término original ficticio')
    const copia = await copiaDeOtro('término de la copia ficticio')
    cortarTrasGuardar(conexion(nombre), 3)
    expect(textoSiFalla('importar', await errorDe(repo.importar(copia, 'fusionar', 'copia.json')))).toMatch(/^No se sabe si se llegó a importar:/)
    vi.restoreAllMocks()
    const error = await errorDe(repo.importar(copia, 'fusionar', 'copia.json'))
    expect(textoSiFalla('importar', error)).toBe(MENSAJE_YA_GUARDADO)
    expect(nombres(repo)).toEqual(['término de la copia ficticio', 'término original ficticio'])
  })
})

describe('«No se… nada» solo cuando es seguro, y sin hablar de «lo escrito» (en Copias no se escribe nada)', () => {
  it('si no queda espacio, no se importó nada', async () => {
    const nombre = nombreNuevo('si-falla-sin-espacio')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término original ficticio')
    const copia = await copiaDeOtro('término de la copia ficticio')
    escriturasFallan(nombre, sinEspacio)
    const error = await errorDe(repo.importar(copia, 'fusionar', 'copia.json'))
    expect(textoSiFalla('importar', error)).toBe(
      'No se importó nada. No queda espacio en este dispositivo para guardar. Libera espacio y vuelve a intentarlo.',
    )
    expect(nombres(await recargar(repo, nombre))).toEqual(['término original ficticio'])
  })

  it('si no se puede leer la instantánea, no se deshace ni se restaura nada (no es una duda)', async () => {
    const nombre = nombreNuevo('si-falla-leer-instantanea')
    const { repo, masAntigua } = await tresImportaciones(nombre)
    vi.spyOn(AlmacenInstantaneas.prototype, 'contenido').mockRejectedValue(new ErrorConexion())
    expect(textoSiFalla('deshacer', await errorDe(repo.deshacerUltimaImportacion()))).toBe(
      'No se deshizo nada. No se pudo leer la instantánea. La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar».',
    )
    expect(textoSiFalla('restaurar', await errorDe(repo.restaurarInstantanea(masAntigua.id)))).toBe(
      'No se restauró nada. No se pudo leer la instantánea. La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar».',
    )
    expect(nombres(await recargar(repo, nombre))).toEqual(['término tres ficticio'])
  })

  it('si la instantánea no se puede leer por otro motivo (no la conexión), se dice con su detalle, sin «No se pudo guardar» (solo se leía)', async () => {
    const nombre = nombreNuevo('si-falla-leer-instantanea-otro')
    const { repo, masAntigua } = await tresImportaciones(nombre)
    // Un error al leer que no es de falta de espacio ni de conexión: p. ej., el que da Dexie si no puede abrir la base.
    vi.spyOn(AlmacenInstantaneas.prototype, 'contenido').mockRejectedValue(
      Object.assign(new Error('fallo ficticio al abrir la base de instantáneas'), { name: 'OpenFailedError' }),
    )
    expect(textoSiFalla('deshacer', await errorDe(repo.deshacerUltimaImportacion()))).toBe(
      'No se deshizo nada. No se pudo leer la instantánea: fallo ficticio al abrir la base de instantáneas',
    )
    expect(textoSiFalla('restaurar', await errorDe(repo.restaurarInstantanea(masAntigua.id)))).toBe(
      'No se restauró nada. No se pudo leer la instantánea: fallo ficticio al abrir la base de instantáneas',
    )
    expect(nombres(await recargar(repo, nombre))).toEqual(['término tres ficticio'])
  })

  it('si otra pestaña actualizó la app o guardó antes, no se hizo nada', () => {
    expect(textoSiFalla('importar', new ErrorConexion(MENSAJE_VERSION_NUEVA))).toBe(
      'No se importó nada. La app se actualizó en otra pestaña o ventana. Recarga esta para seguir.',
    )
    expect(textoSiFalla('unir', new ErrorCambioAjeno())).toBe(`No se unió nada. ${MENSAJE_CAMBIO_AJENO}`)
  })
})
