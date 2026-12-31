/**
 * «Añadir definición» y «Editar definición»: lo que se cambia por otro lado mientras se escribe (en otra pestaña o
 * ventana, al importar, al unir o con «Editar término» y «Editar documento») no se deshace ni se toma por otra cosa al
 * guardar. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ErrorOperacion, guardarObraEn, guardarTerminoEn } from '../../src/datos/operaciones'
import type { Repositorio } from '../../src/datos/repositorio'
import { estadoFechaVacio } from '../../src/ui/componentes/campos'
import {
  aplicarFormulario,
  conLoGuardado,
  formularioDe,
  formularioVacio,
  recuperarFormulario,
  resolverObra,
  type EstadoFormulario,
} from '../../src/ui/vistas/formulario'
import { abrir, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

const OBRA = 'Tratado Inventado Por Otro Lado'

/** Lo escrito en «Añadir definición», con una obra nueva y su autor (todo ficticio). */
function escrito(cambios: Partial<EstadoFormulario> = {}): EstadoFormulario {
  return {
    ...formularioVacio(),
    termino: 'término ficticio por otro lado',
    obra: OBRA,
    autor: 'Autor Ficticio Por Otro Lado',
    tipoDocumento: 'Tratado',
    fechaObra: { ...estadoFechaVacio(), precision: 'anio', anio: '1900' },
    cita: 'Cita inventada por otro lado.',
    localizacion: 'cap. 1',
    url: 'https://ejemplo.invalid/por-otro-lado',
    ...cambios,
  }
}

const guardarFormulario = (repo: Repositorio, s: EstadoFormulario, id: string | null = null, modo: 'documentada' | 'borrador' = 'documentada') =>
  repo.modificar((e, reloj) => aplicarFormulario(e, reloj, s, id, modo))

/** Corrige el título de una obra (como «Editar documento», en otra pestaña o en otra pantalla). */
const corregirTitulo = (repo: Repositorio, id: string, titulo: string) =>
  repo.modificar((e, reloj) => guardarObraEn(e, id, { ...e.obras.get(id)!, titulo }, reloj))

const obrasVivas = (repo: Repositorio) => [...repo.estado.obras.values()].filter((o) => o.borradoEn === null)
const terminosVivos = (repo: Repositorio) => [...repo.estado.terminos.values()].filter((t) => t.borradoEn === null).map((t) => t.nombre)

/** Abre «Editar definición»: cómo está guardada al empezar (`base`) y lo escrito a partir de ahí (`s`). */
function editar(repo: Repositorio, id: string, cambios: Partial<EstadoFormulario>) {
  const base = formularioDe(repo.estado.definiciones.get(id)!, repo.estado)
  return { base, s: { ...base, ...cambios } }
}

/** Guarda lo escrito en «Editar definición» como el formulario: junto con lo que haya guardado ahora. */
const guardarEditando = (repo: Repositorio, id: string, base: EstadoFormulario, s: EstadoFormulario) =>
  repo.modificar((e, reloj) => aplicarFormulario(e, reloj, conLoGuardado(e, id, base, s), id, 'documentada'))

/** Otra pestaña guarda esos cambios en «Editar definición» (sobre lo que hay guardado ahora). */
const guardarEnOtra = (repo: Repositorio, id: string, cambios: Partial<EstadoFormulario>) =>
  repo.modificar((e, reloj) => aplicarFormulario(e, reloj, { ...formularioDe(e.definiciones.get(id)!, e), ...cambios }, id, 'documentada'))

/** Cambia el nombre de un término (como «Editar término», en otra pestaña o en otra pantalla). */
const renombrar = (repo: Repositorio, id: string, nombre: string) =>
  repo.modificar((e, reloj) => guardarTerminoEn(e, id, { nombre, variantes: [] }, reloj))

/** Lo que queda anotado en el dispositivo (pasa por JSON, como en el almacenamiento del navegador). */
const anotado = (x: unknown): unknown => JSON.parse(JSON.stringify(x))

describe('resolverObra: la obra elegida se sigue reconociendo aunque se le corrija el título', () => {
  it('se guarda con ella, sin pedir sus datos ni crear otra con el título de antes', async () => {
    const repo = await abrir(nombreNuevo('obra-elegida-corregida'))
    const { obraId } = await guardarFormulario(repo, escrito())
    // Otro formulario la elige (por su título) y, mientras tanto, se le corrige el título.
    const s = escrito({ termino: 'otro término ficticio', autor: '', tipoDocumento: '', fechaObra: estadoFechaVacio(), obraElegida: obraId! })
    await corregirTitulo(repo, obraId!, 'Tratado Inventado Corregido')
    expect(resolverObra(repo.estado, s)).toMatchObject({ tipo: 'existente', obra: { id: obraId, titulo: 'Tratado Inventado Corregido' } })
    const def = await guardarFormulario(repo, s)
    expect(def.obraId).toBe(obraId)
    expect(obrasVivas(repo).map((o) => o.titulo)).toEqual(['Tratado Inventado Corregido'])
  })

  it('si la elegida ya no está (o está en la papelera), se busca por el título escrito, como siempre', async () => {
    const repo = await abrir(nombreNuevo('obra-elegida-en-papelera'))
    const { obraId } = await guardarFormulario(repo, escrito())
    const otra = await guardarFormulario(repo, escrito({ obra: 'Otro Tratado Inventado', cita: 'Otra cita inventada.' }))
    await repo.mandarAPapelera('definiciones', otra.id)
    await repo.mandarAPapelera('obras', otra.obraId!)
    expect(resolverObra(repo.estado, escrito({ obraElegida: otra.obraId! }))).toMatchObject({ tipo: 'existente', obra: { id: obraId } })
    expect(resolverObra(repo.estado, escrito({ obra: 'Tratado Inexistente Ficticio', obraElegida: 'id-que-no-existe' }))).toEqual({ tipo: 'nueva', hayParecidas: false })
  })
})

describe('«Editar definición»: al guardar se junta lo escrito con lo guardado ahora, campo a campo', () => {
  it('no se deshace lo que otra pestaña guardó mientras tanto en otro campo', async () => {
    const repo = await abrir(nombreNuevo('editar-nota-de-otra'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    await guardarEnOtra(repo, def.id, { miNota: 'Nota ficticia de la otra pestaña.' })
    const guardada = await guardarEditando(repo, def.id, base, s)
    expect(guardada).toMatchObject({ id: def.id, localizacion: 'cap. 2', miNota: 'Nota ficticia de la otra pestaña.' })
  })

  it('en el campo que se cambió aquí, queda lo escrito aquí', async () => {
    const repo = await abrir(nombreNuevo('editar-mismo-campo'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    await guardarEnOtra(repo, def.id, { localizacion: 'cap. 3', miNota: 'Nota ficticia de la otra pestaña.' })
    const guardada = await guardarEditando(repo, def.id, base, s)
    expect(guardada).toMatchObject({ localizacion: 'cap. 2', miNota: 'Nota ficticia de la otra pestaña.' })
  })

  it('si se renombró su término, sigue en él (no pasa a uno nuevo con el nombre de antes)', async () => {
    const repo = await abrir(nombreNuevo('editar-termino-renombrado'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    await renombrar(repo, def.terminoId, 'término renombrado ficticio')
    const guardada = await guardarEditando(repo, def.id, base, s)
    expect(guardada.terminoId).toBe(def.terminoId)
    expect(terminosVivos(repo)).toEqual(['término renombrado ficticio'])
  })

  it('si aquí se le cambió el término, pasa a ese (aunque el suyo se renombrara)', async () => {
    const repo = await abrir(nombreNuevo('editar-termino-cambiado'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { termino: 'otro término ficticio' })
    await renombrar(repo, def.terminoId, 'término renombrado ficticio')
    const guardada = await guardarEditando(repo, def.id, base, s)
    expect(repo.estado.terminos.get(guardada.terminoId)?.nombre).toBe('otro término ficticio')
    expect(terminosVivos(repo).sort()).toEqual(['otro término ficticio', 'término renombrado ficticio'])
  })

  it('si se corrigió el título de su obra, se guarda completa con ella (sin pedir sus datos ni crear otra)', async () => {
    const repo = await abrir(nombreNuevo('editar-obra-corregida'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    await corregirTitulo(repo, def.obraId!, 'Tratado Inventado Corregido')
    const guardada = await guardarEditando(repo, def.id, base, s)
    expect(guardada.obraId).toBe(def.obraId)
    expect(obrasVivas(repo).map((o) => o.titulo)).toEqual(['Tratado Inventado Corregido'])
  })

  it('los identificadores (de lo nuevo que se cree) son los de lo escrito', async () => {
    const repo = await abrir(nombreNuevo('editar-identificadores'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    const otros = { ...s, ids: formularioVacio().ids }
    expect(conLoGuardado(repo.estado, def.id, base, otros).ids).toEqual(otros.ids)
  })

  it('si mientras tanto se mandó a la papelera, no se guarda (como siempre)', async () => {
    const repo = await abrir(nombreNuevo('editar-en-papelera'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    await repo.mandarAPapelera('definiciones', def.id)
    await expect(guardarEditando(repo, def.id, base, s)).rejects.toThrow(ErrorOperacion)
    expect(repo.estado.definiciones.get(def.id)).toMatchObject({ localizacion: 'cap. 1' })
  })
})

describe('recuperarFormulario: lo anotado en «Editar definición» se junta con lo guardado ahora', () => {
  it('con lo que cambió después por otro lado, y se dice', async () => {
    const repo = await abrir(nombreNuevo('recuperar-cambiado-despues'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    const leido = anotado({ ...s, base })
    await guardarEnOtra(repo, def.id, { miNota: 'Nota ficticia llegada después.' })
    await renombrar(repo, def.terminoId, 'término renombrado ficticio')
    const r = recuperarFormulario(leido, repo.estado, def.id)!
    expect(r.cambiadoDespues).toBe(true)
    expect(r.s).toMatchObject({ localizacion: 'cap. 2', miNota: 'Nota ficticia llegada después.', termino: 'término renombrado ficticio' })
    expect(r.s).not.toHaveProperty('base')
  })

  it('si no cambió nada después, lo escrito tal cual, sin decir nada', async () => {
    const repo = await abrir(nombreNuevo('recuperar-sin-cambios'))
    const def = await guardarFormulario(repo, escrito())
    const { base, s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    const r = recuperarFormulario(anotado({ ...s, base }), repo.estado, def.id)!
    expect(r.cambiadoDespues).toBe(false)
    expect(r.s).toMatchObject({ localizacion: 'cap. 2', termino: 'término ficticio por otro lado', obra: OBRA })
  })

  it('lo anotado por una versión anterior de la app (sin `base`), tal cual, como antes', async () => {
    const repo = await abrir(nombreNuevo('recuperar-version-anterior'))
    const def = await guardarFormulario(repo, escrito())
    const { s } = editar(repo, def.id, { localizacion: 'cap. 2' })
    await guardarEnOtra(repo, def.id, { miNota: 'Nota ficticia llegada después.' })
    const r = recuperarFormulario(anotado(s), repo.estado, def.id)!
    expect(r).toMatchObject({ cambiadoDespues: false, s: { localizacion: 'cap. 2', miNota: '' } })
  })

  it('en «Añadir definición», tal cual; y lo que no tiene la forma esperada, nada', async () => {
    const repo = await abrir(nombreNuevo('recuperar-nueva'))
    expect(recuperarFormulario(anotado(escrito()), repo.estado, null)).toMatchObject({ cambiadoDespues: false, s: { obra: OBRA, localizacion: 'cap. 1' } })
    expect(recuperarFormulario(null, repo.estado, null)).toBeNull()
    expect(recuperarFormulario({ v: 2 }, repo.estado, null)).toBeNull()
  })
})
