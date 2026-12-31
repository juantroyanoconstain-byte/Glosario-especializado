/**
 * Las cuatro fuentes ficticias con las que se prueban la ficha, los filtros, la búsqueda y el copiado
 * (copiaCuatroFuentes, en tests/e2e/sinteticos.ts): están documentadas, dan sus referencias exactas y cubren lo que
 * esas pruebas necesitan.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { fuentesDe } from '../../src/datos/estado'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { vista } from '../../src/datos/nucleo/vista'
import type { Repositorio } from '../../src/datos/repositorio'
import { citaBreve, citaCompleta } from '../../src/dominio/cita'
import { sigloDe, valorOrden } from '../../src/dominio/fechas'
import { comparar, slug } from '../../src/dominio/normalizar'
import { TABLAS, type Definicion } from '../../src/dominio/tipos'
import { autorDe, erroresDefinicion, estaDocumentada, fechaEfectiva, obraDe, urlEfectiva } from '../../src/dominio/validacion'
import { copiaCuatroFuentes, ID_FUENTES, SLUG_FUENTES, TERMINO_FUENTES } from '../e2e/sinteticos'
import { abrir, cargarCuatroFuentes, leida, limpiarTrasPrueba } from './ayudas-repositorio'

const I = ID_FUENTES

/** Los identificadores de las definiciones A, B, C y D, en orden cronológico. */
const CRONOLOGICO = [I.defRegla, I.defTratado, I.defCatecismo, I.defExhortacion]

/** Referencias fijadas: si cambia lo que muestra o copia la app, la prueba falla. */
const BREVES: Record<string, string> = {
  [I.defRegla]:
    '«Cita inventada de la regla: primera frase de relleno. Segunda frase que tampoco enseña nada.» — Santo Ficticio Antiguo, Regla Inventada, cap. V, vv. 1–2 (s. VI).',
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
    '— Santo Ficticio Antiguo, Regla Inventada (Regla; s. VI), cap. V, vv. 1–2, p. 53 de la edición (p. 51 del archivo).',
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
    '— Papa Ficticio, Exhortación Inventada (Exhortación apostólica; 14 de marzo de 1975), n. 91, 2.º párrafo.',
    'https://ejemplo.invalid/exhortacion-inventada/91 (consultado el 02-01-2026).',
  ].join('\n'),
}

async function cuatroFuentes() {
  const { crudo } = await leida(copiaCuatroFuentes())
  const calculo = vista(crudo)
  const e = calculo.visto
  return { crudo, calculo, e, f: fuentesDe(e), definiciones: [...e.definiciones.values()] }
}

describe('Las cuatro fuentes ficticias', () => {
  it('son exactamente 4 definiciones de «palabra ficticia», y todo lo suyo es claramente ficticio', async () => {
    const { crudo, calculo, definiciones } = await cuatroFuentes()
    expect([...crudo.terminos.values()].map((t) => t.nombre)).toEqual([TERMINO_FUENTES])
    expect(slug(TERMINO_FUENTES)).toBe(SLUG_FUENTES)
    expect(definiciones.map((d) => d.id).sort()).toEqual([...CRONOLOGICO].sort())
    // Con identificadores «prueba-…», que no se confunden con los que ponía la versión 1 ni entre sí.
    const ids = TABLAS.flatMap((t) => [...crudo[t].keys()])
    expect([...ids].sort()).toEqual(Object.values(ID_FUENTES).sort())
    for (const id of ids) expect(id.startsWith('prueba-'), id).toBe(true)
    for (const { url } of [...crudo.obras.values(), ...crudo.ediciones.values(), ...crudo.definiciones.values()])
      if (url) expect(new URL(url).hostname, url).toBe('ejemplo.invalid')
    expect(posiblesDuplicados(calculo)).toEqual([])
  })

  it('están documentadas y sin errores; las verificadas llevan su fecha y «cotejada con»', async () => {
    const { f, definiciones } = await cuatroFuentes()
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

  it('dan sus referencias exactas, breve y completa', async () => {
    const { f, definiciones } = await cuatroFuentes()
    expect(Object.fromEntries(definiciones.map((d) => [d.id, citaBreve(d, f)]))).toEqual(BREVES)
    expect(Object.fromEntries(definiciones.map((d) => [d.id, citaCompleta(d, f)]))).toEqual(COMPLETAS)
  })

  it('cubren cada precisión de fecha, los tres sitios de donde sale el enlace y un resultado distinto por filtro', async () => {
    const { f, definiciones } = await cuatroFuentes()
    const enOrden = [...definiciones].sort((a, b) => valorOrden(fechaEfectiva(a, f)) - valorOrden(fechaEfectiva(b, f)))
    expect(enOrden.map((d) => d.id)).toEqual(CRONOLOGICO)
    expect(enOrden.map((d) => fechaEfectiva(d, f)?.precision)).toEqual(['siglo', 'intervalo', 'anio', 'dia'])
    // Puestas en orden por otra cosa, no van en orden cronológico ni al revés: si la app las ordenara por el nombre del
    // autor, o las dejara como salen de la base (por identificador), se notaría en la ficha.
    const otrosOrdenes: Record<string, (d: Definicion) => string> = {
      'su identificador': (d) => d.id,
      'el nombre de su autor': (d) => autorDe(d, f)?.nombre ?? '',
      'el identificador de su autor': (d) => autorDe(d, f)?.id ?? '',
      'el título de su obra': (d) => obraDe(d, f)?.titulo ?? '',
      'el identificador de su obra': (d) => obraDe(d, f)?.id ?? '',
      'su cita': (d) => d.cita,
      'cuándo se creó': (d) => String(d.creadoEn),
    }
    for (const [por, valor] of Object.entries(otrosOrdenes)) {
      const ids = [...definiciones].sort((a, b) => comparar(valor(a), valor(b))).map((d) => d.id)
      expect(ids, por).not.toEqual(CRONOLOGICO)
      expect([...ids].reverse(), por).not.toEqual(CRONOLOGICO)
    }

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

describe('Traer otra vez las cuatro fuentes ficticias', () => {
  afterEach(limpiarTrasPrueba)

  const conCuatroFuentes = async () => {
    const repo = await abrir()
    await cargarCuatroFuentes(repo)
    return repo
  }
  /** Todos los registros guardados, por su identificador. */
  const registros = (repo: Repositorio) => Object.fromEntries(TABLAS.flatMap((t) => [...repo.estado[t].values()].map((r) => [r.id, r] as const)))

  it('no duplica nada ni sobrescribe lo que cambié', async () => {
    const repo = await conCuatroFuentes()
    const d = repo.estado.definiciones.get(I.defExhortacion)!
    await repo.guardar('definiciones', d.id, { ...d, terminos: [{ id: I.termino, preferida: false }], miNota: 'Nota ficticia mía' })
    const antes = registros(repo)
    expect(Object.keys(antes).sort()).toEqual(Object.values(ID_FUENTES).sort())
    await cargarCuatroFuentes(repo)
    expect(registros(repo)).toEqual(antes)
    expect(repo.estado.definiciones.get(d.id)?.miNota).toBe('Nota ficticia mía')
  })

  it('no restaura lo que está en la papelera, ni lo que depende de ello', async () => {
    const repo = await conCuatroFuentes()
    await repo.hacer(mandarAPapelera('definiciones', I.defRegla))
    await repo.hacer(mandarAPapelera('obras', I.regla))
    const antes = registros(repo)
    // (La edición de esa obra se fue con ella.)
    for (const id of [I.defRegla, I.regla, I.edicionRegla]) expect(antes[id]?.borradoEn, id).not.toBeNull()
    await cargarCuatroFuentes(repo)
    expect(registros(repo)).toEqual(antes)
  })

  it('tampoco vuelve a crear lo que se borró definitivamente (vaciando la papelera)', async () => {
    const repo = await conCuatroFuentes()
    await repo.hacer(mandarAPapelera('definiciones', I.defExhortacion))
    await repo.hacer(vaciarPapelera())
    expect(repo.estado.definiciones.has(I.defExhortacion)).toBe(false)
    expect(repo.estado.marcas.has(I.defExhortacion)).toBe(true)
    await cargarCuatroFuentes(repo)
    expect(repo.estado.definiciones.has(I.defExhortacion)).toBe(false)
    expect(repo.estado.marcas.has(I.defExhortacion)).toBe(true)
    expect(repo.estado.definiciones.size).toBe(3)
  })

  it('si ya tengo un término «Palabra ficticia» propio, sale como posible duplicado', async () => {
    const repo = await abrir()
    const propio = await repo.guardar('terminos', null, { nombre: 'Palabra ficticia', variantes: [] })
    await cargarCuatroFuentes(repo)
    const grupos = posiblesDuplicados(repo.foto.calculo)
    expect(grupos.map((g) => g.tabla)).toEqual(['terminos'])
    expect([...(grupos[0]?.ids ?? [])].sort()).toEqual([I.termino, propio.id].sort())
  })
})
