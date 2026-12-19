/**
 * «Añadir definición» y «Editar definición»: lo que se cambia por otro lado mientras se escribe (en otra pestaña o
 * ventana, al importar, al unir o con «Editar término» y «Editar obra») no se deshace ni se toma por otra cosa al
 * guardar. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { guardarObraEn } from '../../src/datos/operaciones'
import type { Repositorio } from '../../src/datos/repositorio'
import { estadoFechaVacio } from '../../src/ui/componentes/campos'
import { aplicarFormulario, formularioVacio, resolverObra, type EstadoFormulario } from '../../src/ui/vistas/formulario'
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

/** Corrige el título de una obra (como «Editar obra», en otra pestaña o en otra pantalla). */
const corregirTitulo = (repo: Repositorio, id: string, titulo: string) =>
  repo.modificar((e, reloj) => guardarObraEn(e, id, { ...e.obras.get(id)!, titulo }, reloj))

const obrasVivas = (repo: Repositorio) => [...repo.estado.obras.values()].filter((o) => o.borradoEn === null)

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
