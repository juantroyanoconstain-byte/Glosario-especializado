import { clave } from '../dominio/normalizar'
import type { Definicion, Id, Registro, RegistroPorTabla, Tabla, Termino } from '../dominio/tipos'
import { mapa, type Estado } from './estado'
import type { Reloj } from './reloj'

/** Copias de registros que ya no están (purgados) y de donde se pueden recuperar, p. ej. la copia que se importa. */
export type Candidatos = <T extends Tabla>(tabla: T, id: Id) => RegistroPorTabla[T] | undefined

export const NOMBRE_RECUPERADO = 'Término sin nombre (recuperado)'

const QUE: Record<Tabla, string> = {
  terminos: 'el término',
  autores: 'el autor',
  obras: 'la obra',
  ediciones: 'la edición',
  definiciones: 'la definición',
}

export function nombreRegistro(tabla: Tabla, r: Registro | undefined): string {
  if (!r) return ''
  switch (tabla) {
    case 'terminos':
    case 'autores':
      return (r as RegistroPorTabla['terminos'] | RegistroPorTabla['autores']).nombre
    case 'obras':
      return (r as RegistroPorTabla['obras']).titulo
    case 'ediciones': {
      const e = r as RegistroPorTabla['ediciones']
      return e.titulo || e.traductor || e.editorial
    }
    case 'definiciones': {
      const c = (r as Definicion).cita
      return c.length > 60 ? `${c.slice(0, 57)}…` : c
    }
  }
}

type Resultado = 'ok' | 'restaurado' | 'recuperado' | 'falta'

/**
 * Se asegura de que el registro al que se apunta esté vivo:
 * si está en la papelera, lo restaura; si ya no existe, intenta recuperarlo de alguna copia.
 */
function asegurarVivo<T extends Tabla>(
  e: Estado,
  tabla: T,
  id: Id,
  reloj: Reloj,
  candidatos: Candidatos,
  motivo: string,
  avisos: Set<string>,
): Resultado {
  const m = mapa(e, tabla)
  const r = m.get(id)
  if (r && r.borradoEn === null) return 'ok'
  if (r) {
    m.set(id, { ...r, borradoEn: null, actualizadoEn: reloj(r.actualizadoEn + 1) })
    avisos.add(`Se restauró de la papelera ${QUE[tabla]} «${nombreRegistro(tabla, r)}», porque ${motivo}.`)
    return 'restaurado'
  }
  const c = candidatos(tabla, id)
  if (c) {
    const marca = e.marcas.get(id)
    const minimo = Math.max(c.actualizadoEn, marca?.actualizadoEn ?? 0) + 1
    m.set(id, { ...c, borradoEn: null, actualizadoEn: reloj(minimo) })
    e.marcas.delete(id)
    avisos.add(`Se recuperó ${QUE[tabla]} «${nombreRegistro(tabla, c)}», que se había borrado definitivamente, porque ${motivo}.`)
    return 'recuperado'
  }
  return 'falta'
}

/**
 * Repara las referencias rotas (modifica `e`) y devuelve avisos para el usuario:
 * - un registro vivo que apunta a otro en la papelera → se restaura el de la papelera;
 * - si el apuntado ya no existe → se recupera de alguna copia; si no hay copia, se quita la referencia
 *   (o, para el término de una definición, se crea un término provisional para no perder la definición);
 * - como máximo una definición «preferida» por término y acepción (queda la más reciente).
 */
export function repararIntegridad(e: Estado, reloj: Reloj, candidatos: Candidatos = () => undefined): string[] {
  const avisos = new Set<string>()
  let huboCambios = true
  let vueltas = 0
  while (huboCambios && vueltas < 20) {
    huboCambios = false
    vueltas++

    for (const d of [...e.definiciones.values()]) {
      if (d.borradoEn !== null) continue
      let nd: Definicion = d

      const rt = asegurarVivo(e, 'terminos', d.terminoId, reloj, candidatos, 'lo usa una definición', avisos)
      if (rt !== 'ok') huboCambios = true
      if (rt === 'falta') {
        const ahora = reloj()
        const t: Termino = { id: d.terminoId, creadoEn: ahora, actualizadoEn: ahora, borradoEn: null, nombre: NOMBRE_RECUPERADO, variantes: [] }
        e.terminos.set(t.id, t)
        e.marcas.delete(t.id)
        avisos.add(`Se creó el término «${NOMBRE_RECUPERADO}» para no perder una definición cuyo término ya no existía. Cámbiale el nombre.`)
      }

      if (nd.obraId !== null) {
        const ro = asegurarVivo(e, 'obras', nd.obraId, reloj, candidatos, 'la usa una definición', avisos)
        if (ro !== 'ok') huboCambios = true
        if (ro === 'falta') {
          nd = { ...nd, obraId: null, edicionId: null }
          avisos.add('Una definición apuntaba a una obra que ya no existe: queda en Borradores, sin obra.')
        }
      }

      if (nd.edicionId !== null) {
        const ed = e.ediciones.get(nd.edicionId)
        if (ed && ed.obraId !== nd.obraId) {
          nd = { ...nd, edicionId: null }
          avisos.add('Una definición apuntaba a una edición de otra obra: se le quitó la edición.')
        } else {
          const re = asegurarVivo(e, 'ediciones', nd.edicionId, reloj, candidatos, 'la usa una definición', avisos)
          if (re !== 'ok') huboCambios = true
          if (re === 'falta') {
            nd = { ...nd, edicionId: null }
            avisos.add('Una definición apuntaba a una edición que ya no existe: se le quitó la edición.')
          } else {
            const recuperada = e.ediciones.get(nd.edicionId)
            if (recuperada && recuperada.obraId !== nd.obraId) {
              nd = { ...nd, edicionId: null }
              avisos.add('Una definición apuntaba a una edición de otra obra: se le quitó la edición.')
            }
          }
        }
      }

      if (nd !== d) {
        e.definiciones.set(d.id, { ...nd, actualizadoEn: reloj(d.actualizadoEn + 1) })
        huboCambios = true
      }
    }

    for (const o of [...e.obras.values()]) {
      if (o.borradoEn !== null) continue
      let no = o
      for (const campo of ['autorId', 'promulgadoPorId'] as const) {
        const id = no[campo]
        if (id === null) continue
        const motivo = campo === 'autorId' ? 'es el autor de una obra' : 'promulgó una obra'
        const r = asegurarVivo(e, 'autores', id, reloj, candidatos, motivo, avisos)
        if (r !== 'ok') huboCambios = true
        if (r === 'falta') {
          no = { ...no, [campo]: null }
          avisos.add(
            campo === 'autorId'
              ? `La obra «${o.titulo}» apuntaba a un autor que ya no existe: se le quitó el autor (sus definiciones quedan en Borradores).`
              : `La obra «${o.titulo}» apuntaba a un «promulgado por» que ya no existe: se quitó ese dato.`,
          )
        }
      }
      if (no !== o) {
        e.obras.set(o.id, { ...no, actualizadoEn: reloj(o.actualizadoEn + 1) })
        huboCambios = true
      }
    }

    for (const ed of [...e.ediciones.values()]) {
      if (ed.borradoEn !== null) continue
      const r = asegurarVivo(e, 'obras', ed.obraId, reloj, candidatos, 'tiene ediciones en uso', avisos)
      if (r !== 'ok') huboCambios = true
      if (r === 'falta') {
        const ahora = reloj(ed.actualizadoEn + 1)
        e.ediciones.set(ed.id, { ...ed, borradoEn: ahora, actualizadoEn: ahora })
        avisos.add(`La edición «${nombreRegistro('ediciones', ed)}» era de una obra que ya no existe: se mandó a la papelera.`)
      }
    }

    // Como máximo una preferida por término y acepción: queda la marcada más recientemente.
    const preferidas = new Map<string, Definicion[]>()
    for (const d of e.definiciones.values()) {
      if (d.borradoEn !== null || !d.preferida) continue
      const k = `${d.terminoId}\u0000${clave(d.acepcion)}`
      const grupo = preferidas.get(k)
      if (grupo) grupo.push(d)
      else preferidas.set(k, [d])
    }
    for (const grupo of preferidas.values()) {
      if (grupo.length < 2) continue
      grupo.sort((a, b) => b.actualizadoEn - a.actualizadoEn || (a.id < b.id ? -1 : 1))
      for (const d of grupo.slice(1)) {
        e.definiciones.set(d.id, { ...d, preferida: false, actualizadoEn: reloj(d.actualizadoEn + 1) })
        huboCambios = true
      }
      avisos.add('Había dos definiciones preferidas para el mismo término y acepción: queda solo la marcada más recientemente.')
    }
  }
  return [...avisos]
}
