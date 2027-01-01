/**
 * ¿Está ya guardada esta cita? Para avisar al escribirla, y ofrecer enlazar la que hay con otra palabra de su familia en vez de repetirla.
 *
 * Son la misma si tienen las mismas palabras y los mismos números, con sus tildes. No se mira lo que cambia al copiarla de otro sitio: espacios,
 * saltos, signos (las comillas, los guiones, «[…]» o «...»), mayúsculas, lo que no se ve ni los números que pueden ser de una nota al pie. El mismo
 * texto en dos documentos distintos no es la misma definición: se dice, y decide el dueño.
 */
import { claveDeTermino, limpiarTermino } from './biblia/claves'
import { enumerar } from './enumerar'
import type { ConsultasDeFamilias } from './familias'
import { comparar } from './normalizar'
import { numerosDeNota } from './numeros-de-nota'
import { plegar, recorrer } from './palabras'
import type { Id } from './tipos'

/** Igual para dos citas con las mismas palabras y los mismos números. Vacía si no tiene ninguno. */
export function claveDeCita(cita: string): string {
  const texto = claveDeTermino(sinNotas(cita))
  let clave = ''
  recorrer(texto, (clase, inicio, fin) => {
    // Las palabras van seguidas, y así da igual un guion de corte. Los números, con un espacio delante: «1 2» no es «12».
    if (clase === 'palabra') clave += texto.slice(inicio, fin)
    if (clase === 'numero') clave += ` ${plegar(texto.slice(inicio, fin))}`
  })
  return clave
}

/** Sin los números que pueden ser de una nota: si se guardó la cita ya sin ellos, al volver a pegarla los trae. */
function sinNotas(cita: string): string {
  if (!/\p{N}/u.test(cita)) return cita // no hay ninguno: casi todas
  const texto = limpiarTermino(cita)
  let [sinEllos, desde] = ['', 0]
  for (const { inicio, fin } of numerosDeNota(texto)) {
    sinEllos += `${texto.slice(desde, inicio)} `
    desde = fin
  }
  return sinEllos + texto.slice(desde)
}

/** Lo que se mira de una definición guardada. */
export interface CitaGuardada {
  id: Id
  cita: string
  obraId: Id | null
}

/**
 * La clave de cada definición se calcula una vez, no en cada formulario que se abre: al guardar una, las demás siguen siendo los mismos objetos.
 * Se borra sola con ellos.
 */
const calculadas = new WeakMap<CitaGuardada, { cita: string; clave: string }>()

function claveDe(definicion: CitaGuardada): string {
  const { cita } = definicion
  const calculada = calculadas.get(definicion)
  if (calculada?.cita === cita) return calculada.clave
  const clave = claveDeCita(cita)
  calculadas.set(definicion, { cita, clave })
  return clave
}

export interface CitaRepetida {
  definicionId: Id
  /** En el término desde el que se escribe, en otro de su familia (se puede enlazar en vez de repetirla) o en otro cualquiera. */
  donde: 'aqui' | 'familia' | 'otro'
  /** En cuáles, por orden alfabético. */
  terminos: readonly Id[]
  /** null si a alguna de las dos le falta el documento. */
  mismoDocumento: boolean | null
  /** «Esta cita ya está en «testigos», de su familia.» */
  frase: string
}

/** `terminoId`: null si aún no existe. `obraId`: el documento, si ya se ha puesto. `salvo`: la definición que se corrige. */
export type BuscarCita = (cita: string, desde: { terminoId: Id | null; obraId?: Id | null; salvo?: Id }) => CitaRepetida[]

/** El nombre de un término o el título de un documento, si se ve. */
export interface Nombres {
  termino(id: Id): string | undefined
  obra(id: Id): string | undefined
}

/** Prepara las definiciones que se ven vivas una vez, al abrir el formulario. Después, cada búsqueda va por índice. */
export function crearCitasRepetidas(
  definiciones: Iterable<CitaGuardada>,
  consultas: Pick<ConsultasDeFamilias, 'familiaDe' | 'enlacesDeDefinicion'>,
  nombres: Nombres,
): BuscarCita {
  const porClave = new Map<string, CitaGuardada[]>()
  for (const definicion of definiciones) {
    const clave = claveDe(definicion)
    if (clave === '') continue
    const iguales = porClave.get(clave)
    if (iguales) iguales.push(definicion)
    else porClave.set(clave, [definicion])
  }

  return (cita, { terminoId, obraId = null, salvo }) => {
    const suFamilia = new Set(terminoId === null ? [] : consultas.familiaDe(terminoId))
    const buscar = ({ id, obraId: suObra }: CitaGuardada): CitaRepetida[] => {
      const vistos = consultas
        .enlacesDeDefinicion(id)
        .map((enlace) => ({ id: enlace.terminoId, nombre: nombres.termino(enlace.terminoId) ?? '' }))
        .filter(({ nombre }) => nombre !== '')
        .sort((a, b) => comparar(a.nombre, b.nombre) || (a.id < b.id ? -1 : 1))
      const aqui = vistos.filter((t) => t.id === terminoId)
      const enFamilia = vistos.filter((t) => suFamilia.has(t.id))
      const [donde, terminos] = aqui.length > 0 ? (['aqui', aqui] as const) : enFamilia.length > 0 ? (['familia', enFamilia] as const) : (['otro', vistos] as const)
      if (terminos.length === 0) return []
      const titulo = suObra === null ? undefined : nombres.obra(suObra)
      const mismoDocumento = obraId === null || titulo === undefined ? null : obraId === suObra
      const lugar = enumerar(terminos.map((t) => t.nombre)) + (donde === 'familia' ? ', de su familia' : '')
      const frase =
        mismoDocumento === false
          ? `El mismo texto está en ${lugar}, pero es de otro documento: «${titulo}».`
          : `Esta cita ya está en ${lugar}.${mismoDocumento === null && titulo !== undefined ? ` Es de «${titulo}».` : ''}`
      return [{ definicionId: id, donde, terminos: terminos.map((t) => t.id), mismoDocumento, frase }]
    }
    const iguales = porClave.get(claveDeCita(cita)) ?? []
    return iguales
      .filter(({ id }) => id !== salvo)
      .flatMap(buscar)
      .sort((a, b) => orden(a) - orden(b) || (a.definicionId < b.definicionId ? -1 : 1))
  }
}

/** Primero lo más cercano al término; y en cada grupo, las del mismo documento. */
function orden({ donde, mismoDocumento }: CitaRepetida): number {
  return ['aqui', 'familia', 'otro'].indexOf(donde) * 3 + [true, null, false].indexOf(mismoDocumento)
}
