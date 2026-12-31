/** El archivo que se envía con «Enviar o guardar en Archivos» está hecho antes del toque, y se rehace solo si han cambiado los datos o el día. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { prepararCopia } from '../../src/ui/copia-preparada'

afterEach(() => {
  vi.useRealTimers()
})

/** Un repositorio con lo que hace falta, y cuántas veces se ha hecho el archivo. */
function conRepo({ alHacer = () => undefined, seDeja = true }: { alHacer?: (vez: number) => void; seDeja?: boolean } = {}) {
  const repo = { ultimoCambio: 7 }
  const hechas: string[] = []
  const preparador = prepararCopia(repo, async () => {
    const texto = `con el cambio ${repo.ultimoCambio}`
    hechas.push(texto)
    await Promise.resolve()
    alHacer(hechas.length)
    return seDeja ? new File([texto], 'glosario-de-prueba.json') : null
  })
  return { repo, hechas, preparador }
}

describe('la copia preparada', () => {
  it('hasta que no se hace, no está lista; después, sí, sin volver a hacerla', async () => {
    const { hechas, preparador } = conRepo()
    expect(preparador.lista()).toBeNull()
    const copia = await preparador.preparar()
    expect(copia?.marca).toBe(7)
    expect(preparador.lista()).toBe(copia)
    expect(await preparador.preparar()).toBe(copia)
    expect(hechas).toEqual(['con el cambio 7'])
  })

  it('si cambian los datos, la de antes ya no vale, y se hace otra', async () => {
    const { repo, hechas, preparador } = conRepo()
    await preparador.preparar()
    repo.ultimoCambio = 8
    expect(preparador.lista()).toBeNull()
    expect((await preparador.preparar())?.marca).toBe(8)
    expect(hechas).toEqual(['con el cambio 7', 'con el cambio 8'])
  })

  it('si cambian mientras se hace, la que da es la de ahora, con su marca', async () => {
    const { repo, hechas, preparador } = conRepo({ alHacer: (vez) => vez === 1 && (repo.ultimoCambio = 8) })
    const copia = await preparador.preparar()
    expect(hechas).toEqual(['con el cambio 7', 'con el cambio 8'])
    expect(copia?.marca).toBe(8)
    expect(await copia?.archivo.text()).toBe('con el cambio 8')
  })

  it('aunque se pida dos veces a la vez, se hace una', async () => {
    const { hechas, preparador } = conRepo()
    const [una, otra] = await Promise.all([preparador.preparar(), preparador.preparar()])
    expect(una).toBe(otra)
    expect(hechas).toHaveLength(1)
  })

  it('al día siguiente se hace otra: su nombre dice el día', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 23, 59), toFake: ['Date'] })
    const { hechas, preparador } = conRepo()
    expect((await preparador.preparar())?.dia).toBe('2026-12-30')
    vi.setSystemTime(new Date(2026, 11, 31, 0, 1))
    expect(preparador.lista()).toBeNull()
    expect((await preparador.preparar())?.dia).toBe('2026-12-31')
    expect(hechas).toHaveLength(2)
  })

  it('si el navegador no deja enviar ese archivo, no hay ninguna', async () => {
    const { preparador } = conRepo({ seDeja: false })
    expect(await preparador.preparar()).toBeNull()
    expect(preparador.lista()).toBeNull()
  })

  it('si falla, lo dice; y la próxima vez se vuelve a intentar', async () => {
    const { hechas, preparador } = conRepo({
      alHacer: (vez) => {
        if (vez === 1) throw new Error('fallo ficticio')
      },
    })
    await expect(preparador.preparar()).rejects.toThrow('fallo ficticio')
    expect((await preparador.preparar())?.marca).toBe(7)
    expect(hechas).toHaveLength(2)
  })
})
