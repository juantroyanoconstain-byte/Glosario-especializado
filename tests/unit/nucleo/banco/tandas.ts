/**
 * Hace una historia comprobando las propiedades y, si alguna falla, la encoge: le va quitando sucesos mientras siga fallando lo mismo,
 * hasta dejar los que hacen falta, y la cuenta en español.
 */
import { crearAzar } from './azar'
import { inventar, type Perfil } from './generador'
import { crearInspector, type Fallo, type Propiedad } from './inspector'
import { contarHistoria, repetir, type Historia, type Suceso } from './mundo'

export interface Resultado {
  historia: Historia
  fallos: Fallo[]
}

/** Lo que ha lanzado el núcleo sin que fuera una negativa pensada para el dueño: siempre es un fallo. */
const elError = (error: unknown): Fallo => {
  const { message, stack = '' } = error as Error
  return { propiedad: 'ERROR', clase: message.replace(/\d+|«[^»]*»|[a-z]\d+/g, '…'), detalle: `${message} ${stack.split('\n').slice(1, 4).map((x) => x.trim()).join(' ')}`, n: null, porLaV1: false }
}

/** Inventa la historia de esa semilla y la comprueba a la vez. */
export function probar(perfil: Perfil, semilla: number, cuanto = 1): Resultado {
  const inspector = crearInspector({ az: crearAzar(semilla), cuanto })
  try {
    const { historia, mundo } = inventar(perfil, semilla, inspector.mirar)
    inspector.terminar(mundo)
    return { historia, fallos: inspector.fallos }
  } catch (error) {
    return { historia: inventarSinMirar(perfil, semilla), fallos: [...inspector.fallos, elError(error)] }
  }
}
function inventarSinMirar(perfil: Perfil, semilla: number): Historia {
  try {
    return inventar(perfil, semilla).historia
  } catch {
    return { titulo: `Perfil «${perfil}», semilla ${semilla}: no se puede contar, falla al inventarla`, aparatos: [], sucesos: [] }
  }
}

/** Repite una historia ya escrita comprobando solo una propiedad, siempre. */
export function comprobar(historia: Historia, solo?: Propiedad): Fallo[] {
  const inspector = crearInspector({ az: crearAzar(1), cuanto: Infinity, solo: solo === 'ERROR' ? undefined : solo })
  try {
    inspector.terminar(repetir(historia, inspector.mirar))
  } catch (error) {
    return [...inspector.fallos, elError(error)]
  }
  return inspector.fallos
}

/** La misma historia con lo justo para que siga fallando lo mismo. */
export function encoger(historia: Historia, fallo: Fallo): { historia: Historia; fallo: Fallo } {
  const elMismo = (h: Historia): Fallo | undefined => comprobar(h, fallo.propiedad).find((x) => x.propiedad === fallo.propiedad && x.clase === fallo.clase && x.porLaV1 === fallo.porLaV1)
  let mejor = historia
  let suyo = elMismo(historia)
  if (!suyo) return { historia, fallo }
  const probarSin = (sucesos: readonly Suceso[], aparatos = mejor.aparatos): boolean => {
    const otra = { ...mejor, aparatos, sucesos }
    const x = elMismo(otra)
    if (x) [mejor, suyo] = [otra, x]
    return x !== undefined
  }
  for (let trozo = Math.ceil(mejor.sucesos.length / 2); trozo >= 1; trozo = trozo === 1 ? 0 : Math.ceil(trozo / 2)) {
    for (let desde = mejor.sucesos.length - trozo; desde > -trozo; desde -= trozo) {
      const i = Math.max(desde, 0)
      if (i < mejor.sucesos.length) probarSin([...mejor.sucesos.slice(0, i), ...mejor.sucesos.slice(i + trozo)])
    }
  }
  // Quitar uno puede permitir quitar otro de antes.
  for (let quitado = true; quitado; ) {
    quitado = false
    for (let i = mejor.sucesos.length - 1; i >= 0; i--) quitado = probarSin([...mejor.sucesos.slice(0, i), ...mejor.sucesos.slice(i + 1)]) || quitado
  }
  // Y los relojes en hora, si da igual.
  for (const i of mejor.aparatos.keys()) if (mejor.aparatos[i]!.desfase !== 0) probarSin(mejor.sucesos, mejor.aparatos.map((a, j) => (i === j ? { ...a, desfase: 0 } : a)))
  return { historia: mejor, fallo: suyo }
}

/** Para leerlo: qué falla, con qué semilla y con qué historia. */
export function contar(historia: Historia, fallo: Fallo): string {
  const corta = encoger(historia, fallo)
  const donde = corta.fallo.n === null ? 'al final' : `en el paso ${corta.fallo.n + 1}`
  return `${fallo.propiedad}, ${fallo.clase} (${donde}): ${corta.fallo.detalle}\n${contarHistoria(corta.historia)}`
}
