/**
 * Las cuatro fuentes ficticias con las que se prueban la ficha, los filtros, la búsqueda y el copiado
 * (copiaCuatroFuentes, en tests/e2e/sinteticos.ts): están documentadas, dan sus referencias exactas y cubren lo que
 * esas pruebas necesitan.
 */
import { describe, expect, it } from 'vitest'
import { leerCopia } from '../../src/datos/copias'
import { estadoDesdeDatos, fuentesDe } from '../../src/datos/estado'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { citaBreve, citaCompleta } from '../../src/dominio/cita'
import { sigloDe, valorOrden } from '../../src/dominio/fechas'
import { comparar, slug } from '../../src/dominio/normalizar'
import { TABLAS, type Definicion } from '../../src/dominio/tipos'
import { autorDe, erroresDefinicion, estaDocumentada, fechaEfectiva, obraDe, urlEfectiva } from '../../src/dominio/validacion'
import { copiaCuatroFuentes, ID_FUENTES, SLUG_FUENTES, TERMINO_FUENTES } from '../e2e/sinteticos'

const I = ID_FUENTES

/** Los identificadores de las definiciones A, B, C y D, en orden cronológico. */
const CRONOLOGICO = [I.defRegla, I.defTratado, I.defCatecismo, I.defExhortacion]

/** Referencias fijadas: si cambia lo que muestra o copia la app, la prueba falla. */
const BREVES: Record<string, string> = {
  [I.defRegla]:
    '«Cita inventada de la regla: primera frase de relleno. Segunda frase que tampoco enseña nada.» — Autor Ficticio Antiguo, Regla Inventada, cap. V, vv. 1–2 (s. VI).',
  [I.defTratado]:
    '«Cita inventada del tratado: una definición de mentira, sin contenido real.» — Autora Ficticia Medieval, Tratado Inventado, II-II, q. 10, a. 3, respuesta (c. 1301–1305).',
  [I.defCatecismo]:
    '«Cita inventada del catecismo (de mentira): con ella se prueba que la app copia bien lo que se le escribe, y nada más.» — Organización Ficticia, Catecismo Inventado, n. 144 (1950).',
  [I.defExhortacion]:
    '«Cita inventada de la exhortación: una frase bastante más larga que las otras, para comprobar que en la ficha se ve entera, aunque ocupe varias líneas, y que se copia tal cual, sin perder ni una coma por el camino.» — Papa Ficticio, Exhortación Inventada, n. 91, 2.º párrafo (1975).',
}

const COMPLETAS: Record<string, string> = {
  [I.defRegla]: [
    '«Cita inventada de la regla: primera frase de relleno. Segunda frase que tampoco enseña nada.»',
    '— Autor Ficticio Antiguo, Regla Inventada (Regla; s. VI), cap. V, vv. 1–2, p. 53 de la edición (p. 51 del archivo).',
    'Edición: trad. Traductor Ficticio, Editorial Inventada, 2008, 3.ª ed.',
    'https://ejemplo.invalid/regla-inventada/edicion-2008 (consultado el 02-01-2026).',
  ].join('\n'),
  [I.defTratado]: [
    '«Cita inventada del tratado: una definición de mentira, sin contenido real.»',
    '— Autora Ficticia Medieval, Tratado Inventado (Tratado; c. 1301–1305), II-II, q. 10, a. 3, respuesta.',
    'https://ejemplo.invalid/tratado-inventado (consultado el 02-01-2026).',
  ].join('\n'),
  [I.defCatecismo]: [
    '«Cita inventada del catecismo (de mentira): con ella se prueba que la app copia bien lo que se le escribe, y nada más.»',
    '— Organización Ficticia, Catecismo Inventado (Catecismo; 1950), n. 144.',
    'Acepción: sentido ficticio.',
    'Promulgado por: Papa Ficticio.',
    'https://ejemplo.invalid/catecismo-inventado/144 (consultado el 02-01-2026).',
  ].join('\n'),
  [I.defExhortacion]: [
    '«Cita inventada de la exhortación: una frase bastante más larga que las otras, para comprobar que en la ficha se ve entera, aunque ocupe varias líneas, y que se copia tal cual, sin perder ni una coma por el camino.»',
    '— Papa Ficticio, Exhortación Inventada (Exhortación apostólica; 3 de marzo de 1975), n. 91, 2.º párrafo.',
    'https://ejemplo.invalid/exhortacion-inventada/91 (consultado el 02-01-2026).',
  ].join('\n'),
}

function cuatroFuentes() {
  const lectura = leerCopia(copiaCuatroFuentes())
  if (!lectura.ok) throw new Error(lectura.error)
  const { datos } = lectura.copia
  const e = estadoDesdeDatos(datos)
  return { datos, e, f: fuentesDe(e), definiciones: [...e.definiciones.values()] }
}

describe('Las cuatro fuentes ficticias', () => {
  it('son exactamente 4 definiciones de «palabra ficticia», y todo lo suyo es claramente ficticio', () => {
    const { datos, e, definiciones } = cuatroFuentes()
    expect(datos.terminos.map((t) => t.nombre)).toEqual([TERMINO_FUENTES])
    expect(slug(TERMINO_FUENTES)).toBe(SLUG_FUENTES)
    expect(definiciones.map((d) => d.id).sort()).toEqual([...CRONOLOGICO].sort())
    // Con identificadores que no se confunden con los de los ejemplos de la versión 1 ni entre sí.
    const ids = TABLAS.flatMap((t) => datos[t].map((r) => r.id))
    expect([...ids].sort()).toEqual(Object.values(ID_FUENTES).sort())
    for (const id of ids) expect(id.startsWith('ejemplo-'), id).toBe(false)
    for (const { url } of [...datos.obras, ...datos.ediciones, ...datos.definiciones])
      if (url) expect(new URL(url).hostname, url).toBe('ejemplo.invalid')
    expect(posiblesDuplicados(e)).toEqual([])
  })

  it('están documentadas y sin errores; las verificadas llevan su fecha y «cotejada con»', () => {
    const { f, definiciones } = cuatroFuentes()
    for (const d of definiciones) {
      expect(estaDocumentada(d, f), d.id).toBe(true)
      expect(erroresDefinicion(d), d.id).toEqual([])
      expect(d.miNota, d.id).toBe('')
      expect(d.fechaVerificacion !== '' && d.cotejadaCon !== '', d.id).toBe(d.estado === 'verificada')
    }
    expect(Object.fromEntries(definiciones.map((d) => [d.id, d.estado]))).toEqual({
      [I.defRegla]: 'verificada',
      [I.defTratado]: 'por-cotejar',
      [I.defCatecismo]: 'verificada',
      [I.defExhortacion]: 'verificada',
    })
  })

  it('dan sus referencias exactas, breve y completa', () => {
    const { f, definiciones } = cuatroFuentes()
    expect(Object.fromEntries(definiciones.map((d) => [d.id, citaBreve(d, f)]))).toEqual(BREVES)
    expect(Object.fromEntries(definiciones.map((d) => [d.id, citaCompleta(d, f)]))).toEqual(COMPLETAS)
  })

  it('cubren cada precisión de fecha, los tres sitios de donde sale el enlace y un resultado distinto por filtro', () => {
    const { f, definiciones } = cuatroFuentes()
    const enOrden = [...definiciones].sort((a, b) => valorOrden(fechaEfectiva(a, f)) - valorOrden(fechaEfectiva(b, f)))
    expect(enOrden.map((d) => d.id)).toEqual(CRONOLOGICO)
    expect(enOrden.map((d) => fechaEfectiva(d, f)?.precision)).toEqual(['siglo', 'intervalo', 'anio', 'dia'])
    // Por orden de identificador (como salen de la base) no van en orden cronológico ni al revés.
    const porId = definiciones.map((d) => d.id).sort(comparar)
    expect(porId).not.toEqual(CRONOLOGICO)
    expect(porId).not.toEqual([...CRONOLOGICO].reverse())

    // El enlace: el de la edición, el de la obra y el propio (también cuando la obra tiene otro más general).
    const de = (id: string) => definiciones.find((d) => d.id === id)!
    expect([de(I.defRegla).url, f.obra(I.regla)?.url]).toEqual(['', ''])
    expect(urlEfectiva(de(I.defRegla), f)).toBe(f.edicion(I.edicionRegla)?.url)
    expect(de(I.defTratado).url).toBe('')
    expect(urlEfectiva(de(I.defTratado), f)).toBe(f.obra(I.tratado)?.url)
    expect(f.obra(I.exhortacion)?.url).not.toBe('')
    expect(urlEfectiva(de(I.defExhortacion), f)).toBe(de(I.defExhortacion).url)
    expect(new Set(definiciones.map((d) => urlEfectiva(d, f))).size).toBe(4)

    const cumplen = (condicion: (d: Definicion) => boolean) => CRONOLOGICO.filter((id) => condicion(de(id)))
    const tipos = (d: Definicion) => autorDe(d, f)?.tipos ?? []
    expect(cumplen((d) => tipos(d).includes('Papa'))).toEqual([I.defExhortacion])
    expect(cumplen((d) => tipos(d).includes('Santo/a'))).toEqual([I.defRegla, I.defTratado, I.defExhortacion])
    expect(cumplen((d) => sigloDe(fechaEfectiva(d, f)) === 20)).toEqual([I.defCatecismo, I.defExhortacion])
    expect(cumplen((d) => d.clase === 'formal')).toEqual([I.defTratado, I.defCatecismo])
    expect(cumplen((d) => d.estado === 'por-cotejar')).toEqual([I.defTratado])
    expect(cumplen((d) => obraDe(d, f)?.promulgadoPorId === I.papa)).toEqual([I.defCatecismo])
    expect(cumplen((d) => d.acepcion !== '')).toEqual([I.defCatecismo])
  })
})
