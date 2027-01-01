import { afterEach, describe, expect, it } from 'vitest'
import { textoCopia } from '../../src/datos/formato2'
import { guardarAutorEn, guardarObraEn, guardarTerminoEn, guardarDefinicionEn } from '../../src/datos/guardar-en'
import { AJUSTE, Repositorio } from '../../src/datos/repositorio'
import { definicionVacia, obraFicticia } from './ayudas'
import { leida } from './ayudas-repositorio'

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
  const { resultado } = await repo.modificar((e) => {
    const termino = guardarTerminoEn(e, null, { nombre: 'término de prueba', variantes: [] })
    const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const obra = guardarObraEn(e, null, obraFicticia(autor))
    const def = { ...definicionVacia(termino), obraId: obra, cita: 'Cita inventada.', localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }
    return { termino, autor, obra, definicion: guardarDefinicionEn(e, null, def) }
  })
  return resultado
}

describe('repositorio', () => {
  it('guarda cada cambio al momento y lo recupera al reabrir', async () => {
    const nombre = `persistencia-${contador++}`
    const repo = await abrir(nombre)
    const { termino } = await conDatos(repo)
    expect(repo.ajuste<number>(AJUSTE.ultimoCambio)).toBeTypeOf('number')
    repo.cerrar()
    const otra = await abrir(nombre)
    expect(otra.estado.terminos.get(termino)?.nombre).toBe('término de prueba')
    expect(otra.estado.definiciones.size).toBe(1)
  })

  it('si una operación falla, no se guarda nada', async () => {
    const repo = await abrir()
    await expect(
      repo.modificar((e) => {
        guardarTerminoEn(e, null, { nombre: 'no debe quedar', variantes: [] })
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
    const textoA = textoCopia(await a.exportar(new Date('2026-12-17T00:00:00Z')))

    const b = await abrir()
    const informe = await b.importar(await leida(textoA), 'fusionar')
    expect(informe.anadidos).toBe(4)
    expect(textoCopia(await b.exportar(new Date('2026-12-17T00:00:00Z')))).toBe(textoA)
  })

  it('«Reemplazar» deja exactamente los datos de la copia', async () => {
    const a = await abrir()
    await conDatos(a)
    const copia = await a.exportar()

    const b = await abrir()
    await b.guardar('terminos', null, { nombre: 'solo en b', variantes: [] })
    const informe = await b.importar(await leida(textoCopia(copia)), 'reemplazar')
    expect(informe.borrados).toBe(1)
    expect([...b.estado.terminos.values()].map((t) => t.nombre)).toEqual(['término de prueba'])
    expect((await b.exportar()).datos).toEqual(copia.datos)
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
