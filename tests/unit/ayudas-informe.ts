/** Historias cortas de dos aparatos para probar el informe de una importación: qué hace cada uno, y qué dice el informe al juntarlos. */
import { expect } from 'vitest'
import type { Id, Tabla } from '../../src/dominio/tipos'
import { informeDeImportar, type Informe } from '../../src/datos/informe'
import { fechaMasAlta } from '../../src/datos/nucleo/crudo'
import type { Efecto } from '../../src/datos/nucleo/efecto'
import { ensayar, type Contenido, type Gesto } from '../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { loQueElInformeDiceMal } from './informe-comprobado'
import { loQueElInformeCuentaMal } from './informe-cuentas-comprobadas'
import { hacer } from './nucleo/ayudas-gestos'
import { ver } from './nucleo/ayudas-vista'
import { gestoDe, type Puestos } from './nucleo/banco/pedidos'

export const foto = (crudo: Crudo): Foto => ({ crudo, calculo: ver(crudo) })

/** Lo que queda guardado después de esos gestos, uno detrás de otro: el primero, en el momento 20, si lo de antes era del 10. */
export const tras = (crudo: Crudo, ...gestos: Gesto[]): Crudo => gestos.reduce((c, gesto) => hacer(c, gesto, fechaMasAlta(c) + 10).crudo, crudo)
/** Lo mismo, pero después de todo lo que haya hecho el otro aparato. */
export const despuesDe = (otro: Crudo, crudo: Crudo, ...gestos: Gesto[]): Crudo =>
  gestos.reduce((c, gesto, i) => hacer(c, gesto, Math.max(fechaMasAlta(otro), fechaMasAlta(crudo)) + 10 * (i + 1)).crudo, crudo)

/** Guardar un formulario. `en`: los términos de una definición, y si es la preferida de cada uno. */
export const crear = (tabla: Tabla, id: Id, campos: Contenido, en?: Puestos): Gesto => gestoDe({ op: 'crear', tabla, id, campos, ...(en && { en }) })
export const corregir = (tabla: Tabla, id: Id, campos: Contenido, en?: Puestos): Gesto => gestoDe({ op: 'corregir', tabla, id, campos, ...(en && { en }) })

export interface Importado {
  informe: Informe
  antes: Foto
  despues: Foto
}

/** Junta lo de aquí con una copia, como «Fusionar», y comprueba de paso todo lo que un informe tiene que cumplir siempre. */
export function alImportar(aqui: Crudo, copia: Crudo): Importado {
  const { crudo, gano } = fusionarCrudo(aqui, copia)
  const [antes, despues] = [foto(aqui), foto(crudo)]
  return comprobado({ informe: informeDeImportar(antes, despues, { gano, copia }), antes, despues }, copia)
}

/** Lo deja todo como en la copia, como «Reemplazar». */
export function alReemplazar(aqui: Crudo, copia: Crudo): Importado {
  const [antes, despues] = [foto(aqui), foto(copia)]
  return comprobado({ informe: informeDeImportar(antes, despues, null), antes, despues }, copia)
}

function comprobado(importado: Importado, copia: Crudo): Importado {
  const { informe, antes, despues } = importado
  expect([...loQueElInformeDiceMal(informe, antes, despues), ...loQueElInformeCuentaMal(informe, antes, despues, copia)]).toEqual([])
  return importado
}

/** «clase: frase», una por línea. */
export const enTexto = ({ lineas }: Informe): string[] => lineas.map((l) => `${l.clase}: ${l.frase}`)
/** Lo que dice el informe al importar esa copia en ese aparato. */
export const loQueDice = (aqui: Crudo, copia: Crudo): string[] => enTexto(alImportar(aqui, copia).informe)
/** Lo que cuenta sin nombrarlo. */
export const loQueCuenta = (aqui: Crudo, copia: Crudo): string[] => alImportar(aqui, copia).informe.contado.map((x) => x.frase)

/** Lo que daría `repo.preparar`: cómo quedaría todo si se hace ese gesto. */
export function planDe(antes: Foto, gesto: Gesto): { antes: Foto; despues: Foto; efecto: Efecto } {
  const { crudo, calculo, efecto } = ensayar(antes.crudo, antes.calculo, gesto, fechaMasAlta(antes.crudo) + 1, () => {
    throw new Error('Recuperar no crea nada.')
  })
  return { antes, despues: { crudo, calculo }, efecto }
}
