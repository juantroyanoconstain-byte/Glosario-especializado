/**
 * Un mundo de aparatos: unos con la versión 1 (el código congelado de la 1.0.0) y otros con el núcleo, cada uno con su reloj, que se
 * pasan copias y se actualizan cuando les toca. Una historia es una lista de sucesos: hecha otra vez, da lo mismo; y si se le quita
 * alguno, lo que ya no se puede hacer no hace nada. Así se encogen las que fallan.
 */
import { TABLAS, type Tabla } from '../../../../src/dominio/tipos'
import { crudoVacio, clonar } from '../../../../src/datos/nucleo/crudo'
import { desdeV1 } from '../../../../src/datos/nucleo/desde-v1'
import { ensayarAhora, type Ensayo } from '../../../../src/datos/nucleo/escritura'
import { fusionarCrudo, type Gano } from '../../../../src/datos/nucleo/fusion'
import { APUNTES, type Calculo, type Crudo, type TablaDeApuntes } from '../../../../src/datos/nucleo/tipos'
import { vista } from '../../../../src/datos/nucleo/vista'
import { crearCopia, leerCopia, textoCopia } from '../../../datos/v1/codigo/datos/copias'
import { clonarEstado, estadoDesdeDatos, estadoVacio, type Estado as EstadoV1 } from '../../../datos/v1/codigo/datos/estado'
import { fusionar as fusionarEnV1 } from '../../../datos/v1/codigo/datos/fusion'
import { crearReloj, type Reloj } from '../../../datos/v1/codigo/datos/reloj'
import { enEspanol, esNegativa, gestoDe, hacerEnV1, type Pedido } from './pedidos'

export type TablaGuardada = Tabla | TablaDeApuntes | 'marcas'
export const TODAS_LAS_TABLAS: readonly TablaGuardada[] = [...TABLAS, ...APUNTES, 'marcas']
export type Suceso = { aparato: number; hora: number } & (
  | { que: 'gesto'; pedido: Pedido }
  /** `sin`: la copia sale dañada, sin esas filas. */
  | { que: 'copiar'; copia: string; sin?: readonly (readonly [TablaGuardada, string])[] }
  | { que: 'importar'; copia: string }
  | { que: 'actualizar' }
)

export interface Historia {
  /** De dónde sale, para poder repetirla. */
  titulo: string
  aparatos: readonly { version: 1 | 2; desfase: number }[]
  sucesos: readonly Suceso[]
}

/** Los gestos de los que tiene noticia un aparato o una copia: suyos o llegados. Son su puesto en la historia. */
type Sabe = ReadonlySet<number>
/** Entre lo que sabe: que alguna copia, de primera mano o no, le llegó sin todas sus filas. De algún gesto puede no tener lo que escribió. */
export const LE_FALTAN_FILAS = -1
interface ConV1 {
  version: 1
  datos: EstadoV1
}
interface ConV2 {
  version: 2
  crudo: Crudo
  calculo: Calculo
}
export type Guardado = ConV1 | ConV2
export type Aparato = { reloj: Reloj; desfase: number; sabe: Sabe } & Guardado
export type Copia = { de: number; danada: boolean; sabe: Sabe } & ({ version: 1; texto: string } | { version: 2; crudo: Crudo })

/** Lo que acaba de pasar, para quien lo mire. `n`: su puesto en la historia. */
export type Paso = { n: number; suceso: Suceso; aparato: number } & (
  | { que: 'gesto'; pedido: Pedido; T: number; antes: ConV2; ensayo: Ensayo }
  | { que: 'vaciarGlosario'; antes: ConV2; despues: ConV2 }
  | { que: 'gestoV1'; pedido: Pedido; antes: EstadoV1; despues: EstadoV1 }
  | { que: 'negado'; pedido: Pedido; motivo: string }
  | { que: 'importar'; antes: ConV2; copia: Copia; llega: Crudo; gano: Gano; despues: ConV2 }
  | { que: 'importarEnV1'; antes: EstadoV1; copia: Copia; despues: EstadoV1 }
  | { que: 'actualizar'; antes: EstadoV1; despues: ConV2 }
)

export interface Mundo {
  hora: number
  readonly historia: Pick<Historia, 'titulo' | 'aparatos'>
  readonly aparatos: Aparato[]
  readonly copias: Map<string, Copia>
}

const conCrudo = (crudo: Crudo): ConV2 => ({ version: 2, crudo, calculo: vista(crudo) })

export function crearMundo(historia: Pick<Historia, 'titulo' | 'aparatos'>): Mundo {
  const mundo: Mundo = { hora: 0, historia, aparatos: [], copias: new Map() }
  for (const { version, desfase } of historia.aparatos) {
    const guardado: Guardado = version === 1 ? { version, datos: estadoVacio() } : conCrudo(crudoVacio())
    mundo.aparatos.push({ desfase, reloj: crearReloj(() => mundo.hora + desfase), sabe: new Set(), ...guardado })
  }
  return mundo
}

/** Lo que daría su copia al importarla en un aparato con la versión 2. */
export const crudoDe = (a: Guardado): Crudo => (a.version === 2 ? a.crudo : desdeV1(a.datos))
export const crudoDeCopia = (c: Copia): Crudo => (c.version === 2 ? c.crudo : desdeV1(leerEnV1(c.texto)))

function leerEnV1(texto: string): EstadoV1 {
  const leida = leerCopia(texto)
  if (!leida.ok) throw new Error(`La versión 1 no lee su propia copia: ${leida.error}`)
  return estadoDesdeDatos(leida.copia.datos)
}
const enTexto = (datos: EstadoV1): string => textoCopia(crearCopia(datos, null, new Date(0), 'pruebas'))
const juntas = (a: Sabe, b: Sabe): Sabe => new Set([...a, ...b])
export const deAntesDeActualizarse = (aparato: number): string => `de ${NOMBRES[aparato]} antes de actualizarse`

/** Hace un suceso. Devuelve lo que ha pasado, o null si no se podía hacer en ese aparato: no pasa nada. */
export function suceder(mundo: Mundo, suceso: Suceso, n: number): Paso | null {
  mundo.hora = Math.max(mundo.hora, suceso.hora)
  const { aparato } = suceso
  const a = mundo.aparatos[aparato]!
  const base = { n, suceso, aparato }
  const queda = (guardado: Guardado, sabe: Sabe): void => void (mundo.aparatos[aparato] = { desfase: a.desfase, reloj: a.reloj, sabe, ...guardado })

  switch (suceso.que) {
    case 'gesto':
      return hacer(mundo, a, suceso.pedido, base, queda)
    case 'copiar': {
      const { copia, sin = [] } = suceso
      const danada = sin.length > 0
      const comun = { de: aparato, danada, sabe: danada ? juntas(a.sabe, new Set([LE_FALTAN_FILAS])) : a.sabe }
      if (a.version === 1) {
        const datos = clonarEstado(a.datos)
        for (const [tabla, id] of sin) if (tabla in datos) datos[tabla as Tabla].delete(id)
        mundo.copias.set(copia, { ...comun, version: 1, texto: enTexto(datos) })
      } else {
        const crudo = clonar(a.crudo)
        for (const [tabla, id] of sin) crudo[tabla].delete(id)
        mundo.copias.set(copia, { ...comun, version: 2, crudo })
      }
      return null
    }
    case 'importar': {
      const copia = mundo.copias.get(suceso.copia)
      if (!copia) return null
      if (a.version === 1) {
        if (copia.version !== 1) return null // la 1.0.0 no lee las copias de la 2
        const despues = fusionarEnV1(a.datos, leerEnV1(copia.texto), a.reloj).nuevo
        queda({ version: 1, datos: despues }, juntas(a.sabe, copia.sabe))
        return { ...base, que: 'importarEnV1', antes: a.datos, copia, despues }
      }
      const llega = crudoDeCopia(copia)
      const { crudo, gano } = fusionarCrudo(a.crudo, llega)
      const despues = conCrudo(crudo)
      queda(despues, juntas(a.sabe, copia.sabe))
      return { ...base, que: 'importar', antes: a, copia, llega, gano, despues }
    }
    case 'actualizar': {
      if (a.version === 2) return null
      // Una copia de antes de actualizarse, que alguien importará más tarde.
      mundo.copias.set(deAntesDeActualizarse(aparato), { de: aparato, danada: false, sabe: a.sabe, version: 1, texto: enTexto(a.datos) })
      const despues = conCrudo(desdeV1(a.datos))
      queda(despues, a.sabe)
      return { ...base, que: 'actualizar', antes: a.datos, despues }
    }
  }
}

type Queda = (guardado: Guardado, sabe: Sabe) => void
function hacer(mundo: Mundo, a: Aparato, pedido: Pedido, base: { n: number; suceso: Suceso; aparato: number }, queda: Queda): Paso {
  const sabe = new Set([...a.sabe, base.n])
  try {
    if (a.version === 1) {
      const despues = hacerEnV1(a.datos, pedido, a.reloj)
      queda({ version: 1, datos: despues }, sabe)
      return { ...base, que: 'gestoV1', pedido, antes: a.datos, despues }
    }
    if (pedido.op === 'vaciarGlosario') {
      const despues = conCrudo(crudoVacio())
      queda(despues, new Set())
      return { ...base, que: 'vaciarGlosario', antes: a, despues }
    }
    // La fecha la decide el núcleo, con la hora que marca el reloj de este aparato.
    const { T, ...ensayo } = ensayarAhora(a.crudo, a.calculo, gestoDe(pedido), mundo.hora + a.desfase, nuevosDe(pedido, base.n))
    queda({ version: 2, crudo: ensayo.crudo, calculo: ensayo.calculo }, sabe)
    return { ...base, que: 'gesto', pedido, T, antes: a, ensayo }
  } catch (error) {
    if (!esNegativa(error)) throw error
    return { ...base, que: 'negado', pedido, motivo: error.message }
  }
}

/** Los identificadores que daría la app: los del pedido y, si no llegan, otros que salen del puesto del suceso. */
export function nuevosDe(pedido: Pedido, n: number): () => string {
  const dados = pedido.op === 'crearTerminos' ? pedido.ids : []
  let i = 0
  return () => dados[i++] ?? `x${n}-${i}`
}

export const NOMBRES = ['A', 'B', 'C', 'D'] as const

export function repetir(historia: Historia, mirar: (paso: Paso, mundo: Mundo) => void): Mundo {
  const mundo = crearMundo(historia)
  historia.sucesos.forEach((suceso, n) => {
    const paso = suceder(mundo, suceso, n)
    if (paso) mirar(paso, mundo)
  })
  return mundo
}

export function contarHistoria({ titulo, aparatos, sucesos }: Historia): string {
  const cuando = (hora: number): string => `[${hora}]`
  const linea = (s: Suceso): string => {
    const quien = NOMBRES[s.aparato]
    if (s.que === 'gesto') return `${quien} ${enEspanol(s.pedido)}`
    if (s.que === 'importar') return `${quien} importa la copia «${s.copia}»`
    if (s.que === 'actualizar') return `${quien} pasa a la versión 2`
    return `${quien} hace la copia «${s.copia}»${s.sin?.length ? `, dañada: le faltan ${s.sin.map((x) => x.join(':')).join(' y ')}` : ''}`
  }
  const quienes = aparatos.map(({ version, desfase }, i) => `${NOMBRES[i]} con la versión ${version}${desfase ? ` y el reloj ${desfase > 0 ? 'adelantado' : 'atrasado'} ${Math.abs(desfase)}` : ''}`)
  return [`${titulo}. Aparatos: ${quienes.join('; ')}.`, ...sucesos.map((s, i) => `  ${i + 1}. ${linea(s)} ${cuando(s.hora)}`)].join('\n')
}
