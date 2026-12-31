/** Lo que cambia de en qué términos se ve cada definición, y de cuál es la preferida, sin que se haya ido ninguna ficha. */
import { enumerar } from '../dominio/enumerar'
import type { Id } from '../dominio/tipos'
import { conMayuscula, cual, linea, nombrar, segun, type Comparacion, type Linea } from './informe-linea'
import { seVeEn } from './informe-uniones'
import { claveDeFicha, idEnlace } from './nucleo/crudo'
import { estaALaVista } from './nucleo/efecto'
import type { Foto } from './nucleo/informe-union'
import type { ClaveDeFicha } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

/** Las definiciones que ya no están en uno de sus términos, si él se sigue viendo y ellas también. `dichas`: las que se han ido con uno separado de él. */
export function lasQueCambianDePalabra(c: Comparacion, dichas: ReadonlySet<ClaveDeFicha>): Linea[] {
  const quitadas = c.efecto.enlaces.filter(({ definicionId, terminoId, aparece }) => {
    const seVen = estaALaVista(c.ahora.calculo, 'terminos', terminoId) && estaALaVista(c.ahora.calculo, 'definiciones', definicionId)
    return !aparece && seVen && !dichas.has(claveDeFicha('definiciones', definicionId))
  })
  return [...agrupar(quitadas, (l) => l.definicionId)].map(([id, suyas]) => {
    const suya = nombrar(c, 'definiciones', id)
    const con = suyas.map((l) => nombrar(c, 'terminos', l.terminoId))
    const seQuito = suyas.every((l) => laHanQuitado(c, id, l.terminoId))
    const ahora = c.deAhora.enlacesDeDefinicion(id).map((l) => nombrar(c, 'terminos', l.terminoId).nombre)
    const yaNo = `${conMayuscula(cual(suya))} ya no está en ${con.map((t) => `«${t.nombre}»`).join(' ni en ')}`
    return linea({ ...suya, clase: 'palabras', con, frase: `${yaNo}${seQuito ? segun(c, ': en la copia se había quitado') : ''}. Ahora está en ${enumerar(ahora)}.` })
  })
}

/** ¿Está quitada de ese término en lo guardado, y antes no? Si no, deja de verse en él por otra cosa. */
function laHanQuitado({ antes, ahora }: Comparacion, definicion: Id, termino: Id): boolean {
  const estaQuitada = ({ crudo }: Foto) => (crudo.enlaces.get(idEnlace(definicion, termino))?.borradoEn ?? null) !== null
  return estaQuitada(ahora) && !estaQuitada(antes)
}

/**
 * Los términos en los que la preferida es otra, o ya no hay ninguna. No se dice si se entiende por lo demás: la que lo era se ha ido, la que lo
 * es ahora ha llegado con su marca, o es la misma en otra acepción. De un término con más de una marcada habla su aviso.
 */
export function lasPreferidas(c: Comparacion): Linea[] {
  const esPreferida = (foto: Foto, definicion: Id, termino: Id) =>
    seVeEn(foto, definicion, termino) && foto.calculo.visto.enlaces.get(idEnlace(definicion, termino))?.preferida === true
  return c.efecto.preferidas.flatMap(({ terminoId, acepcion, antes, despues }) => {
    if (![c.antes, c.ahora].every(({ calculo }) => estaALaVista(calculo, 'terminos', terminoId))) return []
    if (antes !== null && c.ahora.calculo.derivado.apagadas.has(idEnlace(antes, terminoId))) return []
    const suyo = nombrar(c, 'terminos', terminoId)
    const cita = (id: Id) => `«${nombrar(c, 'definiciones', id).nombre}»`
    const donde = `En «${suyo.nombre}»${acepcion.trim() ? ` (acepción «${acepcion.trim()}»)` : ''}`
    const decir = (frase: string) => {
      const con = [antes, despues].flatMap((id) => (id === null ? [] : [nombrar(c, 'definiciones', id)]))
      return [linea({ ...suyo, clase: 'preferida', con, frase })]
    }
    if (antes !== null && despues !== null) return decir(`${donde}, la preferida es ahora ${cita(despues)}; antes era ${cita(antes)}.`)
    if (antes !== null) {
      const sigueAhi = seVeEn(c.ahora, antes, terminoId) && !esPreferida(c.ahora, antes, terminoId)
      return sigueAhi ? decir(`${donde} ya no hay ninguna marcada como preferida; antes lo era ${cita(antes)}.`) : []
    }
    const yaEstaba = despues !== null && seVeEn(c.antes, despues, terminoId) && !esPreferida(c.antes, despues, terminoId)
    return yaEstaba ? decir(`${donde} está ahora marcada como preferida ${cita(despues)}.`) : []
  })
}
