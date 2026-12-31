/**
 * Los tipos nuevos (de autor o de documento) se añaden a las listas a la vez que el registro que los usa, y sin
 * perder los que otra pestaña añadió mientras tanto. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { MENSAJE_CAMBIO_AJENO } from '../../src/datos/errores'
import { guardarObraEn } from '../../src/datos/guardar-en'
import { LISTAS_POR_DEFECTO } from '../../src/dominio/tipos'
import { obraFicticia } from './ayudas'
import { abrir, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

describe('listas de tipos', () => {
  it('con «modificar» (lo que usa «Editar documento»), el tipo de documento nuevo se añade sin perder el que añadió otra pestaña', async () => {
    const nombre = nombreNuevo('listas-modificar')
    const a = await abrir(nombre)
    const b = await abrir(nombre)
    await a.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Tipo Ficticio A'], notaFechas: '' }, { tiposAutor: ['Tipo Ficticio A'] })
    // En B, justo cuando llega el aviso de A (y relee), se guarda una obra con un tipo de documento nuevo.
    const relectura = b.recargar('otra-pestana')
    await b.modificar((e) => guardarObraEn(e, null, obraFicticia(null, { tipoDocumento: 'Documento Ficticio B' })), {
      tiposDocumento: ['Documento Ficticio B'],
    })
    await relectura
    expect(b.listas.tiposAutor).toContain('Tipo Ficticio A')
    expect(b.listas.tiposDocumento).toContain('Documento Ficticio B')
    const otra = await abrir(nombre)
    expect(otra.listas).toEqual(b.listas)
  })

  it('añadir un tipo a una lista no toca la otra (aunque esté personalizada)', async () => {
    const repo = await abrir()
    await repo.guardarListas({ tiposAutor: ['Tipo Ficticio'], tiposDocumento: ['Documento Ficticio Propio'] })
    await repo.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Tipo Nuevo Ficticio'], notaFechas: '' }, { tiposAutor: ['Tipo Nuevo Ficticio'] })
    expect(repo.listas).toEqual({ tiposAutor: ['Tipo Ficticio', 'Tipo Nuevo Ficticio'], tiposDocumento: ['Documento Ficticio Propio'] })
    await repo.modificar((e) => guardarObraEn(e, null, obraFicticia(null, { tipoDocumento: 'Documento Nuevo Ficticio' })), {
      tiposDocumento: ['Documento Nuevo Ficticio'],
    })
    expect(repo.listas).toEqual({
      tiposAutor: ['Tipo Ficticio', 'Tipo Nuevo Ficticio'],
      tiposDocumento: ['Documento Ficticio Propio', 'Documento Nuevo Ficticio'],
    })
  })

  it('un tipo añadido en otra pestaña no se pierde al guardar aquí un autor con otro tipo nuevo', async () => {
    const nombre = nombreNuevo('listas')
    const a = await abrir(nombre)
    const b = await abrir(nombre)
    const autor = { nombre: 'Autor Ficticio', clase: 'persona' as const, notaFechas: '' }
    await a.guardar('autores', null, { ...autor, tipos: ['Tipo Ficticio A'] }, { tiposAutor: ['Tipo Ficticio A'] })
    // En B, justo cuando llega el aviso de A (y relee), se guarda otro autor con «Tipo Ficticio B».
    const relectura = b.recargar('otra-pestana')
    await b.guardar('autores', null, { ...autor, nombre: 'Otro Autor Ficticio', tipos: ['Tipo Ficticio B'] }, { tiposAutor: ['Tipo Ficticio B'] })
    await relectura
    expect(b.listas.tiposAutor).toEqual(expect.arrayContaining(['Tipo Ficticio A', 'Tipo Ficticio B']))
    // Repetido (aunque cambien mayúsculas o tildes), no se añade otra vez.
    await b.guardar('autores', null, { ...autor, nombre: 'Tercer Autor Ficticio', tipos: [] }, { tiposAutor: ['tipo ficticio a'] })
    expect(b.listas.tiposAutor.filter((t) => t.toLowerCase() === 'tipo ficticio a')).toHaveLength(1)
  })

  it('un tipo nuevo se guarda limpio, como en la ficha; uno en blanco no se añade', async () => {
    const repo = await abrir()
    const tipos = ['  Tipo Ficticio Nuevo ', '   ']
    const autor = await repo.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos, notaFechas: '' }, { tiposAutor: tipos })
    expect(autor.tipos).toEqual(['Tipo Ficticio Nuevo'])
    expect(repo.listas.tiposAutor).toEqual([...LISTAS_POR_DEFECTO.tiposAutor, 'Tipo Ficticio Nuevo'])
  })

  it('el autor y su tipo nuevo se guardan juntos: si no se guarda uno, tampoco el otro', async () => {
    const nombre = nombreNuevo('juntos')
    const a = await abrir(nombre)
    const b = await abrir(nombre)
    await a.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    // B guarda antes de enterarse de lo de A: no se guarda nada (ni el autor ni el tipo).
    await expect(
      b.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Tipo Ficticio'], notaFechas: '' }, { tiposAutor: ['Tipo Ficticio'] }),
    ).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
    expect(b.estado.autores.size).toBe(0)
    expect(b.listas.tiposAutor).not.toContain('Tipo Ficticio')
    // Al volver a intentarlo, se guardan los dos.
    await b.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Tipo Ficticio'], notaFechas: '' }, { tiposAutor: ['Tipo Ficticio'] })
    expect(b.estado.autores.size).toBe(1)
    expect(b.listas.tiposAutor).toContain('Tipo Ficticio')
  })
})
