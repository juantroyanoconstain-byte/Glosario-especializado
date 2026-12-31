/**
 * Lo que la app da por guardado tiene que estar en el disco, y no a medio camino: se le pide al navegador en cada escritura, en la base del
 * glosario y en la de las instantáneas (EN_FIRME, en src/datos/bd.ts). Que un Chromium de verdad hace caso, en tests/e2e. Datos ficticios.
 */
import { afterEach, expect, it, vi } from 'vitest'
import { formularios } from '../../src/datos/formularios'
import { nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { abrir, conDatos, conexion, copiaDeOtro, limpiarTrasPrueba, nombreNuevo, nombres } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

type Transaccion = typeof IDBDatabase.prototype.transaction
const deVerdad: Transaccion = IDBDatabase.prototype.transaction

/** Lo que hace el dueño en una tarde: guardar, dejar algo a medias, importar, vaciar el glosario y volver atrás. */
async function unaTarde(nombre: string) {
  const repo = await abrir(nombre)
  await conDatos(repo, 'palabra ficticia')
  await formularios.anotar('nueva', '{"cita":"Cita inventada a medias"}')
  await repo.importar(await copiaDeOtro('palabra que llega'), 'fusionar', 'de-otro.json')
  const preparado = await repo.prepararVaciado()
  const comprobacion = await repo.comprobarCopia(preparado.copia.texto)
  if (!comprobacion.igual) throw new Error(comprobacion.frase)
  await repo.restaurarInstantanea(await repo.vaciar(preparado, comprobacion.prueba))
  return repo
}

it('todas las escrituras se piden en firme, en las dos bases', async () => {
  const nombre = nombreNuevo('en-firme')
  const escrituras: { base: string; como: string }[] = []
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...que: Parameters<Transaccion>) {
    const transaccion = deVerdad.apply(this, que)
    if (transaccion.mode === 'readwrite' && this.name.startsWith(nombre)) escrituras.push({ base: this.name, como: transaccion.durability })
    return transaccion
  })
  await unaTarde(nombre)
  for (const base of [nombre, nombreBaseInstantaneas(nombre)]) {
    const suyas = escrituras.filter((e) => e.base === base)
    expect(suyas.length, base).toBeGreaterThan(3)
    expect(suyas.filter((e) => e.como !== 'strict'), base).toEqual([])
  }
})

it('en un navegador que no conoce esa opción todo va igual', async () => {
  // Como los de antes: pide el resto, y de lo que le sobra ni se entera.
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, almacenes, modo) {
    return deVerdad.call(this, almacenes, modo)
  })
  const nombre = nombreNuevo('sin-la-opcion')
  const repo = await unaTarde(nombre)
  expect(nombres(repo)).toEqual(['palabra ficticia', 'palabra que llega'])
  repo.cerrar()
  const otroDia = await abrir(nombre)
  expect(nombres(otroDia)).toEqual(['palabra ficticia', 'palabra que llega'])
  expect(await otroDia.instantaneas()).toHaveLength(3)
  expect(await conexion(nombre).table('formularios').get('nueva')).toMatchObject({ texto: '{"cita":"Cita inventada a medias"}' })
})
