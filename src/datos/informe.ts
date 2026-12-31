/** El informe de una importación (apartado 6 de DATOS-v2): qué ha cambiado de lo que ve el dueño, por su nombre y con una línea por causa. */
import { comparar as porNombre } from '../dominio/normalizar'
import { lasQuePasanABorradores } from './informe-borradores'
import { fichasDe, lasUnidas, loQueVuelve, losAvisos, losSeparados } from './informe-cambios'
import { comparar, CLASES_DE_LINEA, type Comparacion, type Linea } from './informe-linea'
import { lasPreferidas, lasQueCambianDePalabra } from './informe-palabras'
import { lasPerdidas } from './informe-perdidas'
import { losSustituidos } from './informe-textos'
import { lasUniones } from './informe-uniones'
import type { Foto } from './nucleo/informe-union'

export type { ClaseDeLinea, Linea, Nombrada, TextoCambiado } from './informe-linea'

export interface Informe {
  /** Todas: primero lo que se ha perdido de vista, después lo que se ha sustituido y después lo demás. */
  readonly lineas: readonly Linea[]
}

export function informeDeImportar(antes: Foto, despues: Foto): Informe {
  return informe(comparar(antes, despues, true))
}

function informe(c: Comparacion): Informe {
  const uniones = lasUniones(c)
  const perdidas = lasPerdidas(c, uniones)
  const unidas = lasUnidas(c, uniones, fichasDe(perdidas))
  const separados = losSeparados(c, fichasDe(perdidas))
  const lineas = [
    ...perdidas,
    ...lasQuePasanABorradores(c),
    ...losSustituidos(c, uniones),
    ...unidas,
    ...separados,
    ...lasQueCambianDePalabra(c, fichasDe(separados)),
    ...lasPreferidas(c),
    ...loQueVuelve(c, fichasDe([...unidas, ...separados])),
  ]
  lineas.push(...losAvisos(c, lineas))
  const puesto = (l: Linea) => CLASES_DE_LINEA.indexOf(l.clase)
  return { lineas: lineas.sort((a, b) => puesto(a) - puesto(b) || porNombre(a.nombre, b.nombre)) }
}
