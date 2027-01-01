import { afterEach, describe, expect, it, vi } from 'vitest'
import { mandarAPapelera, restaurar } from '../../src/datos/nucleo/gestos'
import type { Hecho, Plan, Repositorio } from '../../src/datos/repositorio'
import { anunciarYHacer, preguntarConLoDeAhora } from '../../src/ui/anunciar'
import { dondeSeHaceUnPlan, pantallasQueHacenUnPlan } from './ayudas-planes'
import { abrir, conDatos, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** Los identificadores de lo que se va a la papelera. */
const seVan = ({ efecto }: Plan | Hecho) => efecto.fichas.filter((f) => f.despues === 'papelera').map((f) => f.id).sort()

/** Dos pestañas con los mismos datos. La segunda no se entera de lo que guarda la primera hasta que va a guardar. */
async function dosPestanas(): Promise<[Repositorio, Repositorio]> {
  const nombre = nombreNuevo('anunciar')
  return [await abrir(nombre), await abrir(nombre)]
}

describe('anunciarYHacer', () => {
  it('se pregunta una vez, con lo que va a pasar, y se hace', async () => {
    const repo = await abrir()
    const { termino, definicion } = await conDatos(repo)
    const preguntar = vi.fn((plan: Plan, haCambiado: boolean) => !haCambiado && seVan(plan).length === 2)
    const hecho = await anunciarYHacer(repo, mandarAPapelera('terminos', termino.id), preguntar)
    expect(preguntar).toHaveBeenCalledTimes(1)
    expect(seVan(hecho!)).toEqual([termino.id, definicion.id].sort())
    expect(repo.estado.terminos.get(termino.id)!.borradoEn).not.toBeNull()
  })

  it('si dice que no, no se guarda nada', async () => {
    const repo = await abrir()
    const { termino } = await conDatos(repo)
    const { crudo } = repo.foto
    expect(await anunciarYHacer(repo, mandarAPapelera('terminos', termino.id), async () => false)).toBeNull()
    expect(repo.foto.crudo).toBe(crudo)
  })

  it('si mientras lee cambia algo en otra pestaña, no se hace: se pregunta otra vez, y lo que se hace es lo de la segunda', async () => {
    const [esta, otra] = await dosPestanas()
    const { termino, definicion } = await conDatos(otra)
    await esta.recargar()
    const vistos: [string[], boolean][] = []
    const hecho = await anunciarYHacer(esta, mandarAPapelera('terminos', termino.id), async (plan, haCambiado) => {
      vistos.push([seVan(plan), haCambiado])
      // La otra pestaña manda la definición a la papelera mientras aquí se lee la primera pregunta.
      if (!haCambiado) await otra.hacer(mandarAPapelera('definiciones', definicion.id))
      return true
    })
    expect(vistos).toEqual([
      [[termino.id, definicion.id].sort(), false],
      [[termino.id], true],
    ])
    expect(seVan(hecho!)).toEqual([termino.id])
    expect(esta.estado.terminos.get(termino.id)!.borradoEn).not.toBeNull()
  })

  it('y se puede decir que no a la segunda: no se ha hecho nada, tampoco lo de la primera', async () => {
    const [esta, otra] = await dosPestanas()
    const { termino } = await conDatos(otra)
    await esta.recargar()
    const respuestas = [true, false]
    const hecho = await anunciarYHacer(esta, mandarAPapelera('terminos', termino.id), async (_plan, haCambiado) => {
      if (!haCambiado) await conDatos(otra, 'otro término de prueba')
      return respuestas.shift()!
    })
    expect(hecho).toBeNull()
    expect(respuestas).toEqual([])
    expect(esta.estado.terminos.get(termino.id)!.borradoEn).toBeNull()
  })

  it('cambia tantas veces como haga falta', async () => {
    const [esta, otra] = await dosPestanas()
    const { termino } = await conDatos(otra)
    await esta.recargar()
    let preguntas = 0
    const hecho = await anunciarYHacer(esta, mandarAPapelera('terminos', termino.id), async () => {
      if (++preguntas < 4) await conDatos(otra, `término de prueba ${preguntas}`)
      return true
    })
    expect(preguntas).toBe(4)
    expect(hecho!.hecho).toBe(true)
    expect(esta.estado.terminos.size).toBe(4)
  })

  it('si no se puede, se dice antes de preguntar; y si deja de poderse mientras lee, en vez de preguntar otra vez', async () => {
    const [esta, otra] = await dosPestanas()
    const { definicion } = await conDatos(otra)
    await esta.recargar()
    const preguntar = vi.fn(async () => true)
    await expect(anunciarYHacer(esta, restaurar('terminos', 'este-no-existe'), preguntar)).rejects.toThrow('No se encontró en la papelera.')
    expect(preguntar).not.toHaveBeenCalled()

    // Un documento no se manda a la papelera mientras lo use una definición. Cuando se preguntó, no lo usaba ninguna.
    await otra.hacer(mandarAPapelera('definiciones', definicion.id))
    await esta.recargar()
    let veces = 0
    const intento = anunciarYHacer(esta, mandarAPapelera('obras', definicion.obraId!), async () => {
      veces++
      await otra.hacer(restaurar('definiciones', definicion.id))
      return true
    })
    await expect(intento).rejects.toThrow(/No se puede borrar/)
    expect(veces).toBe(1)
    expect(esta.estado.obras.get(definicion.obraId!)!.borradoEn).toBeNull()
  })
})

describe('preguntarConLoDeAhora (lo que lo cambia todo de una vez: «Reemplazar», una instantánea)', () => {
  it('se pregunta una vez, y vale lo que se conteste', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const preguntar = vi.fn(async () => true)
    expect(await preguntarConLoDeAhora(repo, preguntar)).toBe(true)
    expect(preguntar.mock.calls).toEqual([[false]])
    expect(await preguntarConLoDeAhora(repo, async () => false)).toBe(false)
  })

  it('si mientras lee llega algo de otra pestaña, se pregunta otra vez, diciéndolo: lo que se quitaría ya es otra cosa', async () => {
    const [esta, otra] = await dosPestanas()
    await conDatos(otra)
    await esta.recargar()
    const vistos: [number, boolean][] = []
    const ok = await preguntarConLoDeAhora(esta, async (haCambiado) => {
      vistos.push([esta.estado.terminos.size, haCambiado])
      if (!haCambiado) {
        await conDatos(otra, 'otro término de prueba')
        await esta.recargar()
      }
      return true
    })
    expect(ok).toBe(true)
    expect(vistos).toEqual([
      [1, false],
      [2, true],
    ])
  })

  it('si dice que no, no se vuelve a preguntar, aunque haya cambiado', async () => {
    const [esta, otra] = await dosPestanas()
    const preguntar = vi.fn(async () => {
      await conDatos(otra)
      await esta.recargar()
      return false
    })
    expect(await preguntarConLoDeAhora(esta, preguntar)).toBe(false)
    expect(preguntar).toHaveBeenCalledTimes(1)
  })

  it('que se anote una copia en otra pestaña no cambia los datos: no se vuelve a preguntar', async () => {
    const [esta, otra] = await dosPestanas()
    await conDatos(otra)
    await esta.recargar()
    const preguntar = vi.fn(async () => {
      await otra.anotarCopia(Date.now(), otra.ultimoCambio)
      await esta.recargar()
      return true
    })
    expect(await preguntarConLoDeAhora(esta, preguntar)).toBe(true)
    expect(preguntar).toHaveBeenCalledTimes(1)
  })
})

describe('ninguna pantalla hace un plan por su cuenta', () => {
  it('lo hace anunciarYHacer, y nadie más', () => {
    const sitios = pantallasQueHacenUnPlan().filter((s) => !s.startsWith('src/ui/anunciar.ts:'))
    expect(sitios, 'Usa anunciarYHacer; si no se pregunta nada, repo.hacer(gesto(…)), con el gesto hecho ahí mismo').toEqual([])
    // Y se mira donde hay que mirar.
    expect(pantallasQueHacenUnPlan()).toHaveLength(1)
  })

  it.each([
    ['el plan, en una variable', 'const plan = repo.preparar(g)\nawait repo.hacer(plan)', [2]],
    ['el plan, sin más', 'void repo.hacer(repo.preparar(g))', [1]],
    ['según el caso', 'await repo.hacer(va ? plan : fijar(a, b))', [1]],
    ['la función, para llamarla en otro sitio', 'const h = repo.hacer.bind(repo)\nconst { hacer } = repo\nplanes.map(repo.hacer)', [1, 2, 3]],
    ['con otro nombre de repositorio, dentro de una función', "const f = async () => {\n  if ((await ctx.repo['hacer'](x)).hecho) avisar('Hecho.')\n}", [2]],
    ['un gesto, hecho ahí mismo', 'await repo.hacer(fijarPreferida(d.id, t, true))\nawait repo.hacer(gestos.restaurar(tabla, id))', []],
    ['lo que hace un botón', "avisar('Hecho.', 'exito', { accion: { texto: 'Deshacer', hacer: () => void 0 } })\nopcion.hacer()", []],
  ])('%s', (_nombre, codigo, lineas) => {
    expect(dondeSeHaceUnPlan('pantalla.ts', codigo)).toEqual(lineas)
  })
})
