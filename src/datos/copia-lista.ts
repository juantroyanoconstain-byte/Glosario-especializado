/**
 * La copia, preparada y comprobada antes de que el dueño la pida.
 *
 * - Antes: «Enviar o guardar en Archivos» solo funciona si se llama nada más tocar, y hacer la copia lleva un rato.
 * - Comprobada: recién hecha se vuelve a leer, y tiene que decir lo mismo que hay guardado. Si no lo dice (hay algo guardado que el lector
 *   no admite: no debería pasar nunca), es mejor saberlo hoy que el día que haga falta. Se le dice al dueño, y esa copia no cuenta como hecha.
 */
import { hoyISO } from '../dominio/fechas'
import { esLoMismo, nombrar } from './comprobar-copia'
import { leerCopia, textoCopia, vuelveIgual } from './formato2'
import { TABLAS_DEL_CRUDO } from './nucleo/crudo'
import type { Crudo } from './nucleo/tipos'
import type { Repositorio } from './repositorio'

export type CopiaLista = {
  /** El archivo entero. Se puede guardar aunque haya un problema: podría servir para recuperar lo demás. */
  texto: string
  /** Cuándo se hizo (ms). Lo dice dentro: con esto se le pone nombre (`nombreArchivo`) y se anota (`repo.anotarCopia`). */
  cuando: number
} & (
  | {
      problema: null
      /** El «último cambio» que lleva, para `repo.anotarCopia`. */
      marca: number
    }
  | {
      /** No se puede volver a leer, o no dice lo mismo: lo que hay que decirle al dueño. */
      problema: string
      marca: null
    }
)

export type CopiaBuena = Extract<CopiaLista, { problema: null }>

/** Hace una copia de lo que hay ahora, la vuelve a leer y mira que diga lo mismo. */
export async function prepararCopia(
  repo: Pick<Repositorio, 'foto' | 'listasPersonalizadas' | 'ultimoCambio' | 'exportar'>,
  ahora: Date = new Date(),
): Promise<CopiaLista> {
  // Todo de este mismo momento, que es del que será la copia aunque algo cambie mientras se hace.
  const loGuardado = { crudo: repo.foto.crudo, listas: repo.listasPersonalizadas }
  const marca = repo.ultimoCambio
  const texto = textoCopia(await repo.exportar(ahora))
  const copia = { texto, cuando: ahora.getTime() }
  const lectura = await leerCopia(texto)
  if (lectura.ok && lectura.huella !== 'no-coincide' && esLoMismo(lectura, loGuardado)) return { ...copia, problema: null, marca }
  const problema = `Esta copia no ha salido bien: algo falla en ${loQueNoVuelve(loGuardado.crudo)}, y no se podría volver a leer. Si puedes, corrígelo y haz otra; mientras tanto, no borres las copias que ya tengas.`
  return { ...copia, problema, marca: null }
}

/** Lo primero que el lector no admitiría, por su nombre. Si no es nada de lo guardado, son las listas de tipos: no hay más. */
function loQueNoVuelve(crudo: Crudo): string {
  for (const tabla of TABLAS_DEL_CRUDO) {
    for (const id of crudo[tabla].keys()) if (!vuelveIgual(crudo, tabla, id)) return nombrar(crudo, tabla, id)
  }
  return 'las listas de tipos'
}

/** La copia de un repositorio, lista para darla al tocar. */
export class CopiaAPunto {
  readonly #repo: Repositorio
  #hecha: { copia: CopiaLista; de: number } | null = null
  #enMarcha: Promise<CopiaLista> | null = null

  constructor(repo: Repositorio) {
    this.#repo = repo
  }

  /** La que se puede dar ya, sin esperar. null si no hay, si desde que se hizo cambiaron los datos o si es de otro día: su nombre lleva la fecha. */
  get actual(): CopiaLista | null {
    if (!this.#hecha || this.#hecha.de !== this.#repo.ultimoCambio) return null
    const { copia } = this.#hecha
    return hoyISO(new Date(copia.cuando)) === hoyISO(new Date()) ? copia : null
  }

  /** La prepara, si no lo está. Al terminar es de lo que haya entonces, aunque algo cambiara mientras se hacía. */
  preparar(): Promise<CopiaLista> {
    this.#enMarcha ??= this.#hacer().finally(() => {
      this.#enMarcha = null
    })
    return this.#enMarcha
  }

  async #hacer(): Promise<CopiaLista> {
    for (;;) {
      const lista = this.actual
      if (lista) return lista
      const de = this.#repo.ultimoCambio
      this.#hecha = { copia: await prepararCopia(this.#repo), de }
    }
  }
}

const deCadaUno = new WeakMap<Repositorio, CopiaAPunto>()

/** La misma para todos los botones: así se hace una sola vez. */
export function copiaAPunto(repo: Repositorio): CopiaAPunto {
  const suya = deCadaUno.get(repo) ?? new CopiaAPunto(repo)
  deCadaUno.set(repo, suya)
  return suya
}
