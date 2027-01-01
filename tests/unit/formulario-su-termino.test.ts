/**
 * El campo «Término» de «Añadir definición» y «Editar definición». Enseña uno, y la definición puede estar en más: los demás no se pierden.
 * Y el nombre no basta para saber de cuál es: dos términos sin unir se pueden escribir casi igual. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { guardarTerminoEn } from '../../src/datos/guardar-en'
import { cambiarTerminosDe, fijarPreferida, mandarAPapelera } from '../../src/datos/nucleo/gestos'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import type { Repositorio } from '../../src/datos/repositorio'
import type { Id } from '../../src/dominio/tipos'
import { preferidasDe } from '../../src/ui/consultas'
import { aplicarFormulario, formularioDe, formularioVacio, recuperarFormulario, yaGuardado, type EstadoFormulario } from '../../src/ui/vistas/formulario'
import { guardarEditando, guardarFormulario } from './ayudas-formulario'
import { abrir, limpiarTrasPrueba } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** Una definición con lo justo para guardarla como borrador, en ese término. */
const borrador = (termino: string, cambios: Partial<EstadoFormulario> = {}): EstadoFormulario => ({
  ...formularioVacio(),
  termino,
  cita: 'Cita inventada para el campo del término.',
  ...cambios,
})

const crearTermino = async (repo: Repositorio, nombre: string): Promise<Id> =>
  (await repo.modificar((e) => guardarTerminoEn(e, null, { nombre, variantes: [] }))).resultado

/** «Editar definición», desde la ficha de `desde`: cómo estaba y lo escrito. */
function editar(repo: Repositorio, id: Id, cambios: Partial<EstadoFormulario>, desde: Id | '' = '') {
  const base = formularioDe(repo.estado.definiciones.get(id)!, repo.estado, desde)
  return { base, s: { ...base, ...cambios } }
}

const guardar = (repo: Repositorio, id: Id, { base, s }: Pick<ReturnType<typeof editar>, 'base' | 's'>) => guardarEditando(repo, id, base, s, 'borrador')

/** Una definición en «lago», «lagos» y «laguna» (en ese orden, de la A a la Z). */
async function enTres(repo: Repositorio) {
  const [lago, lagos, laguna] = [await crearTermino(repo, 'lago'), await crearTermino(repo, 'lagos'), await crearTermino(repo, 'laguna')]
  const { id } = await guardarFormulario(repo, borrador('lago'), null, 'borrador')
  await repo.hacer(cambiarTerminosDe(id, { poner: [lagos, laguna], quitar: [] }))
  return { id, lago, lagos, laguna }
}

describe('dos términos sin unir que se escriben casi igual', () => {
  /** «Inventó» e «invento», cada uno con lo suyo. */
  async function losDos() {
    const repo = await abrir()
    const verbo = await crearTermino(repo, 'Inventó')
    const nombre = await crearTermino(repo, 'invento')
    return { repo, verbo, nombre }
  }

  it('al cambiar solo la nota, la definición se queda en el suyo, sea cual sea', async () => {
    const { repo, verbo, nombre } = await losDos()
    for (const [de, id] of [['Inventó', verbo], ['invento', nombre]] as const) {
      const def = await guardarFormulario(repo, borrador(de), null, 'borrador')
      expect(def.terminoId).toBe(id)
      expect(await guardar(repo, def.id, editar(repo, def.id, { miNota: 'Nota inventada.' }))).toMatchObject({ terminoId: id, miNota: 'Nota inventada.' })
    }
  })

  it('aunque se llamen exactamente igual (uno llegó con la copia de otro aparato), cada definición se queda en el suyo', async () => {
    const repo = await abrir()
    const [uno, otro] = [await crearTermino(repo, 'lago'), await crearTermino(repo, 'lago')]
    for (const id of [uno, otro]) {
      const def = await guardarFormulario(repo, borrador('lago', { suTermino: { id, nombre: 'lago' } }), null, 'borrador')
      expect(def.terminoId).toBe(id)
      expect((await guardar(repo, def.id, editar(repo, def.id, { miNota: 'Nota inventada.' }))).terminoId).toBe(id)
    }
  })

  it('si se escribe el nombre del otro, tal cual, pasa a él; si solo se cambian mayúsculas o tildes, no se mueve', async () => {
    const { repo, verbo, nombre } = await losDos()
    const def = await guardarFormulario(repo, borrador('Inventó'), null, 'borrador')
    expect((await guardar(repo, def.id, editar(repo, def.id, { termino: 'INVENTÓ' }))).terminoId).toBe(verbo)
    expect((await guardar(repo, def.id, editar(repo, def.id, { termino: 'invento' }))).terminoId).toBe(nombre)
    expect((await guardar(repo, def.id, editar(repo, def.id, { termino: 'Invento' }))).terminoId).toBe(nombre)
  })

  it('al añadir, vale el que se llame exactamente así; y desde la ficha de uno, el de esa ficha', async () => {
    const { repo, verbo, nombre } = await losDos()
    expect((await guardarFormulario(repo, borrador('invento'), null, 'borrador')).terminoId).toBe(nombre)
    expect((await guardarFormulario(repo, borrador('Inventó', { suTermino: { id: verbo, nombre: 'Inventó' } }), null, 'borrador')).terminoId).toBe(verbo)
    // Se le cambió el nombre en otra pestaña mientras se escribía: con el de antes, sigue siendo ese.
    await repo.modificar((e) => guardarTerminoEn(e, verbo, { nombre: 'inventar', variantes: [] }))
    expect((await guardarFormulario(repo, borrador('Inventó', { suTermino: { id: verbo, nombre: 'Inventó' } }), null, 'borrador')).terminoId).toBe(verbo)
  })
})

describe('una definición que está en varios términos', () => {
  it('al cambiar otra cosa, sigue en todos', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    expect(await guardar(repo, id, editar(repo, id, { miNota: 'Nota inventada.' }))).toMatchObject({ terminos: ['lago', 'lagos', 'laguna'], miNota: 'Nota inventada.' })
    expect((await guardar(repo, id, editar(repo, id, { cita: 'Otra cita inventada.' }, lagos))).terminos).toEqual(['lago', 'lagos', 'laguna'])
  })

  it('el campo enseña el de la ficha de la que se viene; cambiar su nombre cambia ese, y solo ese', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    const desdeLagos = editar(repo, id, { termino: 'charca' }, lagos)
    expect(desdeLagos.base.termino).toBe('lagos')
    expect((await guardar(repo, id, desdeLagos)).terminos).toEqual(['charca', 'lago', 'laguna'])
    // Sin venir de ninguna, el primero.
    expect(editar(repo, id, {}).base.termino).toBe('charca')
  })

  it('escribir otro de los suyos es dejarla solo en los demás: no se repite', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    expect((await guardar(repo, id, editar(repo, id, { termino: 'laguna' }, lagos))).terminos).toEqual(['lago', 'laguna'])
  })

  it('la preferida es de cada término: la casilla enseña la del campo, y guardar no toca las demás', async () => {
    const repo = await abrir()
    const { id, lago, lagos, laguna } = await enTres(repo)
    await repo.hacer(fijarPreferida(id, lago, true))
    const marcada = () => [lago, lagos, laguna].map((t) => preferidasDe(t, repo).has(id))
    expect([editar(repo, id, {}, lago), editar(repo, id, {}, lagos)].map((x) => x.base.preferida)).toEqual([true, false])
    await guardar(repo, id, editar(repo, id, { miNota: 'Nota inventada.' }, lagos))
    expect(marcada()).toEqual([true, false, false])
    await guardar(repo, id, editar(repo, id, { preferida: true }, lagos))
    expect(marcada()).toEqual([true, true, false])
    await guardar(repo, id, editar(repo, id, { preferida: false }, lago))
    expect(marcada()).toEqual([false, true, false])
  })

  it('al cambiar el término, la marca de preferida va con ella; si ya estaba en el escrito, allí se queda como estaba', async () => {
    const repo = await abrir()
    const { id, lago, laguna } = await enTres(repo)
    await repo.hacer(fijarPreferida(id, lago, true))
    const def = await guardar(repo, id, editar(repo, id, { termino: 'charca' }, lago))
    const charca = [...repo.estado.terminos.values()].find((t) => t.nombre === 'charca')!.id
    expect(def.terminos).toEqual(['charca', 'lagos', 'laguna'])
    expect(preferidasDe(charca, repo).has(id)).toBe(true)
    await guardar(repo, id, editar(repo, id, { termino: 'laguna' }, charca))
    expect(preferidasDe(laguna, repo).has(id)).toBe(false)
  })
})

describe('si mientras se escribe cambian sus términos en otra pestaña', () => {
  it('se quitó del que enseña el campo: al guardar otra cosa, no vuelve a él, y la casilla de preferida no pasa a otro', async () => {
    const repo = await abrir()
    const { id, lago, lagos, laguna } = await enTres(repo)
    const abierto = editar(repo, id, { miNota: 'Nota inventada.', preferida: true }, lagos)
    await repo.hacer(cambiarTerminosDe(id, { poner: [], quitar: [lagos] }))
    expect((await guardar(repo, id, abierto)).terminos).toEqual(['lago', 'laguna'])
    expect([lago, laguna].map((t) => preferidasDe(t, repo).has(id))).toEqual([false, false])
  })

  it('y si además se le escribió otro: se le pone ese, y no se le quita ninguno de los que tiene', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    const abierto = editar(repo, id, { termino: 'charca' }, lagos)
    await repo.hacer(cambiarTerminosDe(id, { poner: [], quitar: [lagos] }))
    expect((await guardar(repo, id, abierto)).terminos).toEqual(['charca', 'lago', 'laguna'])
  })

  it('se le puso otro término: se queda', async () => {
    const repo = await abrir()
    const { id, lago } = await enTres(repo)
    const abierto = editar(repo, id, { termino: 'charca' }, lago)
    const otro = await crearTermino(repo, 'embalse')
    await repo.hacer(cambiarTerminosDe(id, { poner: [otro], quitar: [] }))
    expect((await guardar(repo, id, abierto)).terminos).toEqual(['charca', 'embalse', 'lagos', 'laguna'])
  })

  it('su término se unió a otro: sin tocar el nombre, sigue en el que quedó, y no se crea otro con el nombre de antes', async () => {
    const repo = await abrir()
    const queda = await crearTermino(repo, 'lago')
    const { id, terminoId } = await guardarFormulario(repo, borrador('laguito'), null, 'borrador')
    const abierto = editar(repo, id, { miNota: 'Nota inventada.' })
    const nueva = borrador('laguito', { suTermino: { id: terminoId, nombre: 'laguito' }, cita: 'Otra cita inventada.' })
    await repo.hacer(unirTerminos(queda, [terminoId]))
    expect((await guardar(repo, id, abierto)).terminos).toEqual(['lago'])
    expect((await guardarFormulario(repo, nueva, null, 'borrador')).terminos).toEqual(['lago'])
  })
})

describe('lo que se recupera', () => {
  const anotado = (x: unknown): unknown => JSON.parse(JSON.stringify(x))
  /** Lo que anotaba la 1.0.0: el término, solo por su nombre. */
  const deLa1 = ({ suTermino: _suTermino, ...s }: EstadoFormulario) => s

  it('vuelve al término que enseñaba, aunque entretanto le cambiaran el nombre', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    const { base, s } = editar(repo, id, { miNota: 'Nota inventada.' }, lagos)
    await repo.modificar((e) => guardarTerminoEn(e, lagos, { nombre: 'zanja', variantes: [] }))
    const r = recuperarFormulario(anotado({ ...s, base }), repo.estado, id)!
    expect(r.s).toMatchObject({ termino: 'zanja', suTermino: { id: lagos }, miNota: 'Nota inventada.' })
    expect(r.cambiadoDespues).toBe(true)
  })

  it('de la 1.0.0, si la definición está ahora en varios, es el que se llamaba así', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    const { base, s } = editar(repo, id, { miNota: 'Nota inventada.' }, lagos)
    const r = recuperarFormulario(anotado({ ...deLa1(s), base: deLa1(base) }), repo.estado, id)!
    expect(r).toMatchObject({ cambiadoDespues: false, s: { termino: 'lagos', suTermino: { id: lagos }, miNota: 'Nota inventada.' } })
    expect((await guardar(repo, id, { base: r.base!, s: r.s })).terminos).toEqual(['lago', 'lagos', 'laguna'])
  })

  it('de la 1.0.0, si solo está en uno y le cambiaron el nombre, es ese', async () => {
    const repo = await abrir()
    const { id, terminoId } = await guardarFormulario(repo, borrador('lago'), null, 'borrador')
    const { base, s } = editar(repo, id, { miNota: 'Nota inventada.' })
    await repo.modificar((e) => guardarTerminoEn(e, terminoId, { nombre: 'embalse', variantes: [] }))
    const r = recuperarFormulario(anotado({ ...deLa1(s), base: deLa1(base) }), repo.estado, id)!
    expect(r.s).toMatchObject({ termino: 'embalse', suTermino: { id: terminoId } })
    expect(await guardar(repo, id, { base: r.base!, s: r.s })).toMatchObject({ terminos: ['embalse'], miNota: 'Nota inventada.' })
  })

  it('una nueva que ya se guardó sin que el formulario se enterara: si se le cambia el término, se cambia, y no se añade', async () => {
    const repo = await abrir()
    const s = borrador('lago')
    await guardarFormulario(repo, s, null, 'borrador')
    const r = recuperarFormulario(anotado({ ...s, termino: 'laguna' }), repo.estado, null)!
    expect(await guardarFormulario(repo, r.s, null, 'borrador')).toMatchObject({ id: s.ids.definicion, terminos: ['laguna'] })
  })

  it('sobra si ya está guardado tal cual; si está en más términos, también', async () => {
    const repo = await abrir()
    const { id, lagos } = await enTres(repo)
    const { s } = editar(repo, id, {}, lagos)
    expect(yaGuardado(repo.foto, s, id)).toBe(id)
    expect(yaGuardado(repo.foto, { ...s, termino: 'charca' }, id)).toBeNull()
  })
})

describe('si al guardarla otra vez está en la papelera', () => {
  it('porque se fue con su término: no se escribe nada, y se sabe dónde está por lo que devuelve', async () => {
    const repo = await abrir()
    const s = borrador('lago')
    const { terminoId } = await guardarFormulario(repo, s, null, 'borrador')
    await repo.hacer(mandarAPapelera('terminos', terminoId))
    const { crudo } = repo.foto
    const { resultado, despues } = await repo.modificar((e) => aplicarFormulario(e, s, null, 'borrador'))
    expect(resultado).toBe(s.ids.definicion)
    expect(despues.calculo.visto.definiciones.get(resultado)?.borradoEn).not.toBeNull()
    expect(repo.foto.crudo).toEqual(crudo)
  })
})

/** El autor y el promulgador de un documento nuevo, igual que el término: antes el que se llame exactamente así. */
describe('el autor de un documento nuevo', () => {
  it('entre dos que se escriben casi igual, vale el que se llame exactamente así', async () => {
    const repo = await abrir()
    const LOS_DOS = ['Inventó Ficticio', 'Invento Ficticio']
    for (const nombre of LOS_DOS) await repo.guardar('autores', null, { nombre, clase: 'persona', tipos: [], notaFechas: '' })
    for (const [i, nombre] of LOS_DOS.entries()) {
      const { obraId } = await guardarFormulario(repo, borrador('lago', { obra: `Tratado Inventado ${i}`, autor: nombre, promulgadoPor: nombre }), null, 'borrador')
      const { autorId, promulgadoPorId } = repo.estado.obras.get(obraId!)!
      expect([autorId, promulgadoPorId].map((id) => repo.estado.autores.get(id!)?.nombre)).toEqual([nombre, nombre])
    }
    expect(repo.estado.autores.size).toBe(2)
  })
})
