/**
 * Las definiciones que estaban documentadas y dejan de estarlo: pasan a Borradores y ya no salen en su ficha. Sirve igual para contar lo que ha
 * pasado al importar que para anunciar, antes de unir dos documentos o dos autores, lo que pasaría.
 */
import type { Id } from '../dominio/tipos'
import { estaDocumentada, faltantes, type Problema } from '../dominio/validacion'
import { fuentesDe } from './estado'
import { comparar, conMayuscula, cual, cuantas, linea, nombrar, type Comparacion, type Linea } from './informe-linea'
import type { Efecto } from './nucleo/efecto'
import type { Foto } from './nucleo/informe-union'
import type { Calculo } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

export interface PasaABorradores {
  id: Id
  faltan: readonly Problema[]
}

/** Las que se veían documentadas y se siguen viendo, pero les falta algo, y qué. */
export function dejanDeEstarDocumentadas(antes: Calculo, despues: Calculo): PasaABorradores[] {
  const [fuentesDeAntes, fuentesDeDespues] = [fuentesDe(antes.visto), fuentesDe(despues.visto)]
  return [...despues.visto.definiciones.values()].flatMap((d) => {
    const faltan = d.borradoEn === null ? faltantes(d, fuentesDeDespues) : []
    const era = faltan.length > 0 ? antes.visto.definiciones.get(d.id) : undefined
    return era && estaDocumentada(era, fuentesDeAntes) ? [{ id: d.id, faltan }] : []
  })
}

/** Lo que hay que decir antes de hacer una unión que ya se ha ensayado: el plan de `repo.preparar`. Vacío: ninguna pasaría a Borradores. */
export const loQuePasariaABorradores = ({ antes, despues, efecto }: { antes: Foto; despues: Foto; efecto?: Efecto }): Linea[] =>
  lasQuePasanABorradores(comparar(antes, despues, true, efecto), () => true, { una: 'pasaría', varias: 'pasarían' })

/** Una línea por causa: a las de un mismo documento les suele faltar lo mismo, que era de él. `cuales`: las definiciones de las que hay que hablar. */
export function lasQuePasanABorradores(c: Comparacion, cuales: (definicion: Id) => boolean, pasa = { una: 'ha pasado', varias: 'han pasado' }): Linea[] {
  const queFalta = ({ faltan }: PasaABorradores) => faltan.map((p) => p.mensaje).join(' ')
  const documentoDe = ({ id }: PasaABorradores) => c.ahora.calculo.visto.definiciones.get(id)?.obraId ?? null
  const dejan = dejanDeEstarDocumentadas(c.antes.calculo, c.ahora.calculo).filter((d) => cuales(d.id))
  const grupos = agrupar(dejan, (d) => `${documentoDe(d) ?? d.id} ${queFalta(d)}`)
  return [...grupos.values()].flatMap((suyas) => {
    const [una] = suyas
    if (!una) return []
    const documento = suyas.length > 1 ? documentoDe(una) : null
    if (documento === null) {
      const suya = nombrar(c, 'definiciones', una.id)
      return [linea({ ...suya, clase: 'borradores', frase: `${conMayuscula(cual(suya))} ${pasa.una} a Borradores. ${queFalta(una)}`, faltan: una.faltan })]
    }
    const suyo = nombrar(c, 'obras', documento)
    const frase = `${cuantas(suyas.length, 'definiciones')} del documento «${suyo.nombre}» ${pasa.varias} a Borradores. ${queFalta(una)}`
    return [linea({ ...suyo, clase: 'borradores', con: suyas.map(({ id }) => nombrar(c, 'definiciones', id)), frase, faltan: una.faltan })]
  })
}
