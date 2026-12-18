/**
 * «Unir» posibles duplicados: queda uno, recibe lo de los otros y los otros van a la papelera.
 * Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { estadoVacio, vivos } from '../../src/datos/estado'
import { ErrorOperacion, guardarAutorEn, guardarDefinicionEn, guardarEdicionEn, guardarObraEn, guardarTerminoEn, mandarAPapelera, restaurar } from '../../src/datos/operaciones'
import { Repositorio } from '../../src/datos/repositorio'
import { propuestaConservar, unir } from '../../src/datos/unir'
import { definicionVacia, obraFicticia, relojDePrueba } from './ayudas'

function base() {
  const { reloj } = relojDePrueba()
  const e = estadoVacio()
  const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '' }, reloj)
  const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
  const def = (terminoId: string, cambios: Partial<ReturnType<typeof definicionVacia>> = {}) =>
    guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(terminoId), obraId: obra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01', ...cambios },
      reloj,
    )
  return { e, reloj, autor, obra, def }
}

describe('unir términos', () => {
  it('las definiciones pasan al que se queda, sus variantes se añaden y el otro va a la papelera', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: ['variante a'] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'Término Fictício', variantes: ['variante b', 'VARIANTE A'] }, reloj)
    const d1 = def(a.id)
    const d2 = def(b.id, { cita: 'Otra cita inventada.' })
    expect(posiblesDuplicados(e)).toEqual([{ tabla: 'terminos', nombre: 'término ficticio', ids: [a.id, b.id] }])

    const { nuevo, informe } = unir(e, 'terminos', a.id, [b.id], reloj)
    expect(informe).toEqual({ definiciones: 1, obras: 0, ediciones: 0, aPapelera: 1 })
    expect(nuevo.definiciones.get(d2.id)!.terminoId).toBe(a.id)
    expect(nuevo.definiciones.get(d2.id)!.actualizadoEn).toBeGreaterThan(d2.actualizadoEn)
    expect(nuevo.definiciones.get(d1.id)).toBe(e.definiciones.get(d1.id))
    // «Término Fictício» se escribe igual sin mayúsculas ni tildes: no se añade como variante.
    expect(nuevo.terminos.get(a.id)!.variantes).toEqual(['variante a', 'variante b'])
    expect(nuevo.terminos.get(b.id)!.borradoEn).not.toBeNull()
    expect(posiblesDuplicados(nuevo)).toEqual([])
    // No modifica el estado de partida.
    expect(e.definiciones.get(d2.id)!.terminoId).toBe(b.id)
    expect(e.terminos.get(b.id)!.borradoEn).toBeNull()
  })

  it('si el que se queda ya tiene «preferida» para esa acepción, la que llega deja de serlo', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const pa = def(a.id, { preferida: true })
    const pb = def(b.id, { preferida: true, cita: 'Otra cita inventada.' })
    const pbOtra = def(b.id, { preferida: true, acepcion: 'acepción ficticia', cita: 'Tercera cita inventada.' })
    const { nuevo } = unir(e, 'terminos', a.id, [b.id], reloj)
    expect(nuevo.definiciones.get(pa.id)!.preferida).toBe(true)
    expect(nuevo.definiciones.get(pb.id)!.preferida).toBe(false)
    // Otra acepción: sigue siendo la preferida de esa acepción.
    expect(nuevo.definiciones.get(pbOtra.id)!.preferida).toBe(true)
  })

  it('las definiciones que ya estaban en la papelera no se mueven, y restaurarlas sigue funcionando', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    def(b.id)
    const enPapelera = def(b.id, { cita: 'Cita inventada en la papelera.' })
    const conPapelera = mandarAPapelera(e, 'definiciones', enPapelera.id, reloj).nuevo
    const { nuevo, informe } = unir(conPapelera, 'terminos', a.id, [b.id], reloj)
    expect(informe.definiciones).toBe(1)
    expect(nuevo.definiciones.get(enPapelera.id)!.terminoId).toBe(b.id)
    const { nuevo: restaurado } = restaurar(nuevo, 'definiciones', enPapelera.id, reloj)
    expect(restaurado.definiciones.get(enPapelera.id)!.borradoEn).toBeNull()
  })
})

describe('unir autores', () => {
  it('las obras (como autor o «promulgado por») pasan al que se queda y sus tipos se añaden', () => {
    const { e, reloj } = base()
    const a = guardarAutorEn(e, null, { nombre: 'Autora Ficticia', clase: 'persona', tipos: ['Santo/a'], notaFechas: 'nota a' }, reloj)
    const b = guardarAutorEn(e, null, { nombre: 'autora ficticia', clase: 'persona', tipos: ['Papa', 'santo/a'], notaFechas: 'nota b' }, reloj)
    const o1 = guardarObraEn(e, null, obraFicticia(b.id, { titulo: 'Obra Inventada Uno' }), reloj)
    const o2 = guardarObraEn(e, null, obraFicticia(null, { titulo: 'Obra Inventada Dos', promulgadoPorId: b.id }), reloj)
    const { nuevo, informe } = unir(e, 'autores', a.id, [b.id], reloj)
    expect(informe).toEqual({ definiciones: 0, obras: 2, ediciones: 0, aPapelera: 1 })
    expect(nuevo.obras.get(o1.id)!.autorId).toBe(a.id)
    expect(nuevo.obras.get(o2.id)!.promulgadoPorId).toBe(a.id)
    expect(nuevo.autores.get(a.id)).toMatchObject({ tipos: ['Santo/a', 'Papa'], notaFechas: 'nota a' })
    expect(nuevo.autores.get(b.id)!.borradoEn).not.toBeNull()
  })
})

describe('unir obras', () => {
  it('las definiciones y ediciones pasan a la que se queda; la otra va a la papelera', () => {
    const { e, reloj, autor, obra } = base()
    const t = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const otra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
    const ed = guardarEdicionEn(
      e,
      null,
      { obraId: otra.id, titulo: 'Edición Ficticia', traductor: '', editorial: 'Editorial Inventada', lugar: '', anio: '2000', detalles: '', url: '' },
      reloj,
    )
    const d = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(t.id), obraId: otra.id, edicionId: ed.id, cita: 'Cita inventada.', localizacion: 'p. 3', fechaConsulta: '2026-01-01' },
      reloj,
    )
    expect(posiblesDuplicados(e).map((g) => g.tabla)).toEqual(['obras'])
    const { nuevo, informe } = unir(e, 'obras', obra.id, [otra.id], reloj)
    expect(informe).toEqual({ definiciones: 1, obras: 0, ediciones: 1, aPapelera: 1 })
    expect(nuevo.definiciones.get(d.id)).toMatchObject({ obraId: obra.id, edicionId: ed.id })
    expect(nuevo.ediciones.get(ed.id)!.obraId).toBe(obra.id)
    expect(nuevo.ediciones.get(ed.id)!.borradoEn).toBeNull()
    expect(nuevo.obras.get(otra.id)!.borradoEn).not.toBeNull()
  })
})

describe('unir: comprobaciones', () => {
  it('rechaza grupos de uno, elementos que no existen o que están en la papelera', () => {
    const { e, reloj } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    expect(() => unir(e, 'terminos', a.id, [a.id], reloj)).toThrow(ErrorOperacion)
    expect(() => unir(e, 'terminos', a.id, ['no-existe'], reloj)).toThrow(/ya no existe/)
    const conB = mandarAPapelera(e, 'terminos', b.id, reloj).nuevo
    expect(() => unir(conB, 'terminos', a.id, [b.id], reloj)).toThrow(/papelera/)
  })

  it('propone conservar el que más cosas tiene (y, en empate, el más antiguo)', () => {
    const { e, reloj, def } = base()
    const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
    const [grupo] = posiblesDuplicados(e)
    expect(propuestaConservar(e, grupo!)).toBe(a.id)
    def(b.id)
    expect(propuestaConservar(e, grupo!)).toBe(b.id)
  })
})

describe('unir desde el repositorio', () => {
  let repo: Repositorio | null = null
  afterEach(() => repo?.cerrar())

  it('guarda todo junto y se conserva al reabrir', async () => {
    const nombre = `unir-${Date.now()}`
    repo = await Repositorio.abrir(nombre)
    const { a, b } = await repo.modificar((e, reloj) => {
      const a = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
      const b = guardarTerminoEn(e, null, { nombre: 'término ficticio', variantes: [] }, reloj)
      const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
      const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
      guardarDefinicionEn(e, null, { ...definicionVacia(b.id), obraId: obra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }, reloj)
      return { a, b }
    })
    const informe = await repo.unir('terminos', a.id, [b.id])
    expect(informe.definiciones).toBe(1)
    repo.cerrar()
    repo = await Repositorio.abrir(nombre)
    expect(vivos(repo.estado, 'terminos').map((t) => t.id)).toEqual([a.id])
    expect(vivos(repo.estado, 'definiciones').every((d) => d.terminoId === a.id)).toBe(true)
  })

  it('si algo falla, no cambia nada', async () => {
    repo = await Repositorio.abrir(`unir-error-${Date.now()}`)
    const a = await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const version = repo.version
    await expect(repo.unir('terminos', a.id, ['no-existe'])).rejects.toThrow(ErrorOperacion)
    expect(repo.version).toBe(version)
  })
})
