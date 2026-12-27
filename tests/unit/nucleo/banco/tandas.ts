/**
 * Hace una historia comprobando las propiedades y, si alguna falla, la encoge: le va quitando sucesos mientras siga fallando lo mismo,
 * hasta dejar los que hacen falta, y la cuenta en español.
 */
import { crearAzar } from './azar'
import { cambiaPorVaciar, conActualizaciones, laSabeHacerLaV1, peorQueLaV1 } from './dos-mundos'
import { inventar, type Perfil } from './generador'
import { contarVez, crearInspector, type Fallo, type Propiedad } from './inspector'
import { contarHistoria, repetir, type Historia, type Suceso } from './mundo'

/** Un fallo, con la historia en la que sale. */
export type Encontrado = Fallo & { historia: Historia }

/** Lo que ha lanzado el núcleo sin que fuera una negativa pensada para el dueño: siempre es un fallo. */
const elError = (error: unknown): Fallo => {
  const { message, stack = '' } = error as Error
  return { propiedad: 'ERROR', clase: message.replace(/\d+|«[^»]*»|[a-z]\d+/g, '…'), detalle: `${message} ${stack.split('\n').slice(1, 4).map((x) => x.trim()).join(' ')}`, n: null, admitida: false }
}

/** Inventa la historia de esa semilla y la comprueba a la vez; y si hace falta otro mundo para compararla, también. */
export function probar(perfil: Perfil, semilla: number, cuanto = 1, veces?: Map<Propiedad, number>): Encontrado[] {
  const inspector = crearInspector({ az: crearAzar(semilla), cuanto, veces })
  const de = (historia: Historia, fallos: readonly Fallo[]): Encontrado[] => fallos.map((f) => ({ ...f, historia }))
  try {
    const { historia, mundo } = inventar(perfil, semilla, inspector.mirar)
    inspector.terminar(mundo)
    const fallos = de(historia, [...inspector.fallos, ...cambiaPorVaciar(historia)])
    if (!laSabeHacerLaV1(historia)) return fallos
    contarVez(veces, 'P13')
    const enDosMundos = conActualizaciones(historia, semilla)
    return [...fallos, ...de(enDosMundos, peorQueLaV1(enDosMundos))]
  } catch (error) {
    return de(inventarSinMirar(perfil, semilla), [...inspector.fallos, elError(error)])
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
export function comprobar(historia: Historia, solo: Propiedad): Fallo[] {
  const inspector = crearInspector({ az: crearAzar(1), cuanto: Infinity, solo: solo === 'ERROR' ? undefined : solo })
  try {
    if (solo === 'P13') return peorQueLaV1(historia)
    inspector.terminar(repetir(historia, inspector.mirar))
    return [...inspector.fallos, ...(solo === 'P14' ? cambiaPorVaciar(historia) : [])]
  } catch (error) {
    return [...inspector.fallos, elError(error)]
  }
}

/** La misma historia con lo justo para que siga fallando lo mismo. */
export function encoger(historia: Historia, fallo: Fallo): { historia: Historia; fallo: Fallo } {
  const elMismo = (h: Historia): Fallo | undefined => comprobar(h, fallo.propiedad).find((x) => x.propiedad === fallo.propiedad && x.clase === fallo.clase && x.admitida === fallo.admitida)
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
export function contar(fallo: Encontrado): string {
  const corta = encoger(fallo.historia, fallo)
  const donde = corta.fallo.n === null ? 'al final' : `en el paso ${corta.fallo.n + 1}`
  return `${fallo.propiedad}, ${fallo.clase} (${donde}): ${corta.fallo.detalle}\n${contarHistoria(corta.historia)}`
}
