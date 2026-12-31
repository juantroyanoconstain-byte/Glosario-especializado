/**
 * Lo que la pantalla añade a las frases de un informe (src/datos/informe.ts), que ya vienen escritas: por dónde se parten para enlazar cada
 * nombre, y qué se queda sin decir en ellas. Sin nada de pantalla: así se puede probar sin navegador.
 */
import type { ClaseDeLinea, Informe, Linea, Nombrada } from '../datos/informe'

/** Un trozo de una frase. `de`: es el nombre de esa ficha. */
export interface Trozo {
  texto: string
  de?: Nombrada
}

export interface FraseRepartida {
  /** Seguidos, son la frase tal cual. */
  trozos: Trozo[]
  /** De las fichas de las que habla, las que no llega a nombrar: «y 2 definiciones suyas». */
  sinNombrar: Nombrada[]
}

/** `fichas`: de las que habla la frase, primero la suya. En la frase, sus nombres van entre comillas. */
export function repartir(frase: string, fichas: readonly Nombrada[]): FraseRepartida {
  const puestos: { desde: number; hasta: number; de: Nombrada }[] = []
  const sinNombrar: Nombrada[] = []
  for (const de of fichas) {
    const entreComillas = `«${de.nombre}»`
    let desde = frase.indexOf(entreComillas)
    // Dos se pueden llamar igual: cada una se queda con su sitio. Y una cita puede llevar dentro el nombre de otra.
    while (desde >= 0 && puestos.some((p) => desde < p.hasta && p.desde < desde + entreComillas.length)) desde = frase.indexOf(entreComillas, desde + 1)
    if (desde < 0) sinNombrar.push(de)
    else puestos.push({ desde, hasta: desde + entreComillas.length, de })
  }

  const trozos: Trozo[] = []
  let hecho = 0
  for (const { desde, hasta, de } of puestos.sort((a, b) => a.desde - b.desde)) {
    // Las comillas no son del nombre.
    trozos.push({ texto: frase.slice(hecho, desde + 1) }, { texto: frase.slice(desde + 1, hasta - 1), de })
    hecho = hasta - 1
  }
  trozos.push({ texto: frase.slice(hecho) })
  return { trozos, sinNombrar }
}

/** Un grupo de renglones de los que solo se enseñan los primeros. */
export interface GrupoRepartido {
  clase: ClaseDeLinea
  titulo: string
  primeras: readonly Linea[]
  /** Los que faltan: van detrás de un botón. */
  resto: readonly Linea[]
}

/** null: son pocos renglones, y se enseñan todos seguidos. */
export function enGrupos({ grupos, lineas }: Pick<Informe, 'grupos' | 'lineas'>): GrupoRepartido[] | null {
  return grupos && grupos.map(({ clase, titulo, primeras }) => ({ clase, titulo, primeras, resto: lineas.filter((l) => l.clase === clase).slice(primeras.length) }))
}
