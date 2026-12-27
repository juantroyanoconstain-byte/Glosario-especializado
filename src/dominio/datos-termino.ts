/**
 * Los dos datos que cada término enseña siempre: sus definiciones y sus lugares. Se dicen con las mismas palabras en
 * toda la app; por eso los textos salen solo de aquí. Son los del encargo (docs/prompt-v2-glosario-biblico.md, sección
 * 3, «Trabajo por capítulos»), y solo los de la fase 1: los que cuentan lugares o cierran un término llegan con la
 * biblioteca de fuentes.
 */

/** Cuántas definiciones hay. Un término enseña las que están enlazadas con él. */
export interface CuentaDefiniciones {
  /** Suyas y documentadas. */
  documentadas: number
  /** Suyas y sin completar. */
  borradores: number
  /** Documentadas de los demás términos de su familia. */
  enSuFamilia: number
}

export interface DatosTermino {
  definiciones: string
  lugares: string
}

export function textoDefiniciones({ documentadas, borradores, enSuFamilia }: CuentaDefiniciones): string {
  if (documentadas > 0) return documentadas === 1 ? '1 definición' : `${documentadas} definiciones`
  const propias = borradores > 0 ? 'solo borradores' : 'sin definir'
  // El encargo pide decir también si las tiene su familia, pero no con qué palabras: estas son una propuesta nuestra.
  return enSuFamilia > 0 ? `${propias} · ${enSuFamilia} en su familia` : propias
}

/** En la fase 1 todavía no hay biblioteca de fuentes que cargar. */
export function textoLugares(): string {
  return 'biblioteca sin cargar'
}

export function datosDeTermino(cuenta: CuentaDefiniciones): DatosTermino {
  return { definiciones: textoDefiniciones(cuenta), lugares: textoLugares() }
}
