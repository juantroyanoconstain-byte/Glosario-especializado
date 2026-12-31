/**
 * El archivo de la copia, hecho antes de que haga falta. Enviarlo solo vale dentro del toque del dueño, sin esperar a nada, y hacerlo
 * lleva un momento: hay que escribirlo todo y calcular su huella. Por eso se tiene ya hecho, y se rehace solo si han cambiado los datos o
 * el día, que va en su nombre.
 */
import { hoyISO } from '../dominio/fechas'
import type { Repositorio } from '../datos/repositorio'

export interface CopiaPreparada {
  archivo: File
  /** El último cambio de los datos que lleva: con él se anota la copia (`repo.anotarCopia`). */
  marca: number
  /** El día que dice su nombre. */
  dia: string
}

export interface PreparadorDeCopia {
  /** La de los datos de ahora mismo, si ya está hecha. */
  lista(): CopiaPreparada | null
  /** La de los datos de ahora mismo; si no está hecha, se hace. null: el navegador no deja enviar ese archivo. */
  preparar(): Promise<CopiaPreparada | null>
}

export function prepararCopia(repo: Pick<Repositorio, 'ultimoCambio'>, hacerArchivo: (ahora: Date) => Promise<File | null>): PreparadorDeCopia {
  let hecha: CopiaPreparada | null = null
  let enMarcha: Promise<CopiaPreparada | null> | null = null

  const lista = () => (hecha?.marca === repo.ultimoCambio && hecha.dia === hoyISO(new Date()) ? hecha : null)

  const hacer = async (): Promise<CopiaPreparada | null> => {
    // Si algo cambia mientras se hace, se hace otra: al terminar, siempre es la de ahora.
    for (;;) {
      const ya = lista()
      if (ya) return ya
      const ahora = new Date()
      // Se apuntan juntos, antes de esperar: son de los mismos datos.
      const marca = repo.ultimoCambio
      const archivo = await hacerArchivo(ahora)
      hecha = archivo && { archivo, marca, dia: hoyISO(ahora) }
      if (!hecha) return null
    }
  }

  return {
    lista,
    preparar: () =>
      (enMarcha ??= hacer().finally(() => {
        enMarcha = null
      })),
  }
}
