/**
 * Lo que la versión 1.0.0 dejó escrito a medias en los formularios (tests/datos/v1; ver su LEEME.md), recuperado con el código de ahora:
 * no se pierde ningún campo. Son dos fotos: «a», con tres formularios, y «b», con uno de cada pantalla, llenos. Todos los datos son
 * ficticios. (Lo guardado, en datos-v1.test.ts.)
 */
import { isDeepStrictEqual } from 'node:util'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Repositorio } from '../../src/datos/repositorio'
import { leerBorradorLocal, llevarBorradorLocal, recuperarEdicion } from '../../src/ui/componentes/borrador-local'
import { terminosDeDefinicion } from '../../src/ui/consultas'
import { formularioRecuperado, recuperarFormulario, resolverObra, type EstadoFormulario } from '../../src/ui/vistas/formulario'
import { basesV1, formulariosBV1, formulariosV1, sembrarBases, type BaseCongelada } from '../datos/v1/cargar'
import { anotarAbierto, limpiarTrasPrueba } from './ayudas-repositorio'

/** La app abierta en un navegador en el que estuvo la 1.0.0. */
async function abrirLoDeLaV1(bases: BaseCongelada[] = basesV1()): Promise<Repositorio> {
  await sembrarBases(bases)
  return anotarAbierto(await Repositorio.abrir())
}

afterEach(async () => {
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
  for (const { name } of await indexedDB.databases()) if (name) await Dexie.delete(name)
})

const PREFIJO = 'glosario-espiritual:formulario:'

/** Un localStorage con esas anotaciones (Node no lo tiene): lo justo, en memoria. */
function almacenCon(anotado: Record<string, string>): Map<string, string> {
  const almacen = new Map(Object.entries(anotado))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => almacen.get(k) ?? null,
    setItem: (k: string, v: string) => void almacen.set(k, v),
    removeItem: (k: string) => void almacen.delete(k),
  })
  return almacen
}

/** Lo que va detrás del prefijo en la clave de un formulario: «nueva», la definición que se edita o la tabla y lo que se edita. */
function claveCorta(caso: { clave: string; definicion?: string; termino?: string; autor?: string; obra?: string; edicion?: string }): string {
  if (caso.termino) return `terminos:${caso.termino}`
  if (caso.autor) return `autores:${caso.autor}`
  if (caso.obra) return `obras:${caso.obra}`
  if (caso.edicion) return `ediciones:${caso.edicion}`
  return caso.definicion ?? 'nueva'
}

/** Lo que se escribió y lo que había guardado, sin los identificadores internos (cambian al abrir el formulario). */
function sinIds(texto: string): { escrito: Record<string, unknown>; base: unknown } {
  const { ids: _ids, base, ...escrito } = JSON.parse(texto) as Record<string, unknown>
  return { escrito, base }
}

describe('Los formularios que la 1.0.0 dejó a medias', () => {
  const { casos, localStorage: anotado } = formulariosV1()
  beforeEach(() => void almacenCon(anotado))
  // Lo que no se escribe (los identificadores y de qué término es el nombre) lo pone el formulario de ahora al abrirse.
  const visible = ({ ids: _ids, suTermino: _suTermino, ...resto }: EstadoFormulario) => resto

  it.each([
    ['a', formulariosV1()],
    ['b', formulariosBV1()],
  ] as const)('en la foto «%s», sus claves conservan el prefijo de siempre: con otro, se perdería lo escrito a medias', (_foto, congelado) => {
    const almacen = almacenCon(congelado.localStorage)
    // Las claves congeladas: el prefijo y, detrás, «nueva», la definición o la tabla y lo que se edita.
    for (const caso of Object.values(congelado.casos)) expect(caso.clave).toBe(PREFIJO + claveCorta(caso))
    const claves = Object.values(congelado.casos).map((c) => c.clave)
    expect(Object.keys(congelado.localStorage).filter((k) => k.startsWith(PREFIJO)).sort()).toEqual(claves.sort())

    // La app de ahora lee, anota y borra con esas mismas claves.
    for (const clave of claves) {
      const corta = clave.slice(PREFIJO.length)
      expect(leerBorradorLocal(corta), clave).toEqual(JSON.parse(congelado.localStorage[clave]!))
      vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }))
      vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
      // Como lo abre la app: lo que había, recuperado.
      const borrador = llevarBorradorLocal(corta, () => ({ nuevo: 'texto ficticio' }), true)
      borrador.anotarYa()
      expect(almacen.get(clave)).toBe('{"nuevo":"texto ficticio"}')
      borrador.borrar()
      expect(almacen.has(clave)).toBe(false)
    }
  })

  it('la definición nueva se recupera como se dejó, con su obra ya registrada', async () => {
    const repo = await abrirLoDeLaV1()
    const { clave } = casos.definicionNueva
    const { escrito } = sinIds(anotado[clave]!)
    const recuperado = recuperarFormulario(leerBorradorLocal('nueva'), repo.estado, null)
    expect(recuperado?.cambiadoDespues).toBe(false)
    const s = recuperado!.s
    expect(visible(s)).toEqual(escrito)
    expect(s).toMatchObject({
      termino: 'término escrito a medias ficticio',
      acepcion: 'acepción a medias ficticia',
      obra: 'Tratado Inventado',
      cita: 'Cita inventada a medias: texto de relleno que se quedó sin guardar.',
      localizacion: 'cap. a medias',
    })
    expect(resolverObra(repo.estado, s)).toMatchObject({ tipo: 'existente', obra: { id: s.obraElegida, titulo: 'Tratado Inventado' } })
  })

  it('la edición de una definición se recupera como se dejó, sobre la definición guardada', async () => {
    const repo = await abrirLoDeLaV1()
    const { clave, definicion } = casos.edicionDeDefinicion
    const { escrito, base } = sinIds(anotado[clave]!)
    const leido = leerBorradorLocal(definicion)
    const recuperado = recuperarFormulario(leido, repo.estado, definicion)
    expect(recuperado?.cambiadoDespues).toBe(false)
    expect(visible(recuperado!.s)).toEqual(escrito)
    // Lo que se había cambiado a medias, y nada más.
    const antes = visible(formularioRecuperado(base, repo.estado)!) as Record<string, unknown>
    expect(Object.keys(escrito).filter((k) => !isDeepStrictEqual(escrito[k], antes[k])).sort()).toEqual(['localizacion', 'miNota'])
    expect(recuperado!.s).toMatchObject({ localizacion: 'parte 2, cuestión 10, art. 4 (cambio a medias)', miNota: 'Nota inventada escrita a medias.' })
    // La 1.0.0 solo anotaba el nombre del término: es el que tiene la definición.
    expect(recuperado!.s.suTermino).toEqual({ id: terminosDeDefinicion(definicion, repo)[0]!.id, nombre: escrito.termino })
    expect(repo.estado.definiciones.get(definicion)).toMatchObject({ localizacion: 'parte 2, cuestión 10, art. 3', miNota: '' })
  })

  it('la edición de un autor se recupera como se dejó, sobre el autor guardado', async () => {
    const repo = await abrirLoDeLaV1()
    const { clave, autor } = casos.edicionDeAutor
    const a = repo.estado.autores.get(autor)!
    const guardado = { nombre: a.nombre, clase: a.clase, tipos: [...a.tipos], otroTipo: '', notaFechas: a.notaFechas }
    const { escrito } = JSON.parse(anotado[clave]!) as { escrito: typeof guardado }
    const r = recuperarEdicion(`autores:${autor}`, guardado)
    expect(r.recuperado).toEqual({ cambiadoDespues: false })
    expect(r.escrito).toEqual(escrito)
    expect(r.escrito).toMatchObject({ tipos: ['Santo/a', 'Doctor/a de la Iglesia', 'Místico/a'], notaFechas: 'fechas inventadas, escritas a medias' })
    expect(a).toMatchObject({ nombre: 'Autora Ficticia Medieval', tipos: ['Santo/a', 'Doctor/a de la Iglesia'], notaFechas: '' })
  })
})

describe('Los formularios llenos que la 1.0.0 dejó a medias (segunda foto)', () => {
  const { casos, localStorage: anotado } = formulariosBV1()
  beforeEach(() => void almacenCon(anotado))

  // Se recorre todo lo que hay en lo congelado: un campo que no se recuperara haría fallar la prueba con su nombre.
  it.each(['definicionNueva', 'edicionDeDefinicion'] as const)('«%s» se recupera campo a campo, sin perder ninguno', async (caso) => {
    const repo = await abrirLoDeLaV1(basesV1('b'))
    const { escrito } = sinIds(anotado[casos[caso].clave]!)
    const definicion = caso === 'edicionDeDefinicion' ? casos.edicionDeDefinicion.definicion : null
    const recuperado = recuperarFormulario(leerBorradorLocal(claveCorta(casos[caso])), repo.estado, definicion)
    expect(recuperado?.cambiadoDespues).toBe(false)
    const s: Record<string, unknown> = { ...recuperado!.s }
    for (const [campo, valor] of Object.entries(escrito)) expect(s[campo], campo).toEqual(valor)
  })

  it.each(['edicionDeTermino', 'edicionDeAutor', 'edicionDeObra', 'edicionDeEdicion'] as const)(
    '«%s» se recupera campo a campo, sin perder ninguno',
    (caso) => {
      const { base, escrito } = JSON.parse(anotado[casos[caso].clave]!) as Record<'base' | 'escrito', Record<string, unknown>>
      // (`base`: lo que había guardado al empezar a escribir, que sigue igual. La prueba en el navegador lo toma de los datos.)
      const r = recuperarEdicion(claveCorta(casos[caso]), base)
      expect(r.recuperado).toEqual({ cambiadoDespues: false })
      for (const [campo, valor] of Object.entries(escrito)) expect(r.escrito[campo], campo).toEqual(valor)
    },
  )
})
