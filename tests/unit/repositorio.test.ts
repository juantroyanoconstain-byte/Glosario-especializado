import { afterEach, describe, expect, it } from 'vitest'
import { leerCopia, textoCopia } from '../../src/datos/copias'
import { guardarAutorEn, guardarObraEn, guardarTerminoEn, guardarDefinicionEn } from '../../src/datos/operaciones'
import { AJUSTE, Repositorio } from '../../src/datos/repositorio'
import { definicionVacia, obraFicticia } from './ayudas'

let abiertos: Repositorio[] = []
let contador = 0

async function abrir(nombre = `prueba-${Date.now()}-${contador++}`): Promise<Repositorio> {
  const r = await Repositorio.abrir(nombre)
  abiertos.push(r)
  return r
}

afterEach(() => {
  for (const r of abiertos) r.cerrar()
  abiertos = []
})

async function conDatos(repo: Repositorio) {
  return repo.modificar((e, reloj) => {
    const termino = guardarTerminoEn(e, null, { nombre: 'término de prueba', variantes: [] }, reloj)
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' }, reloj)
    const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
    const definicion = guardarDefinicionEn(
      e,
      null,
      { ...definicionVacia(termino.id), obraId: obra.id, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' },
      reloj,
    )
    return { termino, autor, obra, definicion }
  })
}

describe('repositorio', () => {
  it('guarda cada cambio al momento y lo recupera al reabrir', async () => {
    const nombre = `persistencia-${contador++}`
    const repo = await abrir(nombre)
    const { termino } = await conDatos(repo)
    expect(repo.ajuste<number>(AJUSTE.ultimoCambio)).toBeTypeOf('number')
    repo.cerrar()
    const otra = await abrir(nombre)
    expect(otra.estado.terminos.get(termino.id)?.nombre).toBe('término de prueba')
    expect(otra.estado.definiciones.size).toBe(1)
  })

  it('si una operación falla, no se guarda nada', async () => {
    const repo = await abrir()
    await expect(
      repo.modificar((e, reloj) => {
        guardarTerminoEn(e, null, { nombre: 'no debe quedar', variantes: [] }, reloj)
        throw new Error('fallo a propósito')
      }),
    ).rejects.toThrow('fallo a propósito')
    expect(repo.estado.terminos.size).toBe(0)
  })

  it('las escrituras simultáneas no se pisan', async () => {
    const repo = await abrir()
    await Promise.all(
      Array.from({ length: 10 }, (_, i) => repo.guardar('terminos', null, { nombre: `término ${i}`, variantes: [] })),
    )
    expect(repo.estado.terminos.size).toBe(10)
  })

  it('exportar e importar en otro «dispositivo» reproduce exactamente los datos', async () => {
    const a = await abrir()
    await conDatos(a)
    await a.guardarListas({ tiposAutor: ['Tipo Ficticio'], tiposDocumento: ['Documento Ficticio'] })
    const textoA = textoCopia(a.exportar(new Date('2026-12-17T00:00:00Z')))
    const leida = leerCopia(textoA)
    if (!leida.ok) throw new Error(leida.error)

    const b = await abrir()
    const informe = await b.importar(leida.copia, 'fusionar')
    expect(informe.anadidos).toBe(4)
    expect(textoCopia(b.exportar(new Date('2026-12-17T00:00:00Z')))).toBe(textoA)
  })

  it('«Reemplazar» deja exactamente los datos de la copia', async () => {
    const a = await abrir()
    await conDatos(a)
    const leida = leerCopia(textoCopia(a.exportar()))
    if (!leida.ok) throw new Error(leida.error)

    const b = await abrir()
    await b.guardar('terminos', null, { nombre: 'solo en b', variantes: [] })
    const informe = await b.importar(leida.copia, 'reemplazar')
    expect(informe.borrados).toBe(1)
    expect([...b.estado.terminos.values()].map((t) => t.nombre)).toEqual(['término de prueba'])
    expect(b.exportar().datos).toEqual(a.exportar().datos)
  })

  it('avisa a los demás al cambiar y otra pestaña ve los cambios', async () => {
    const nombre = `pestanas-${contador++}`
    const uno = await abrir(nombre)
    const dos = await abrir(nombre)
    const recibido = new Promise<void>((resolver) => {
      dos.suscribir((origen) => {
        if (origen === 'otra-pestana') resolver()
      })
    })
    await uno.guardar('terminos', null, { nombre: 'desde otra pestaña', variantes: [] })
    await recibido
    expect([...dos.estado.terminos.values()].map((t) => t.nombre)).toEqual(['desde otra pestaña'])
  })
})
