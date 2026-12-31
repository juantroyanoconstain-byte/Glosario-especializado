import { describe, expect, it } from 'vitest'
import { citaBreve, citaCompleta, entrecomillar } from '../../src/dominio/cita'
import {
  esFechaISO,
  fechaCorta,
  fechaLarga,
  isoADma,
  limpiarFecha,
  sigloDe,
  validarFecha,
  valorOrden,
} from '../../src/dominio/fechas'
import { comparar, letraIndice, plegar, slug, urlSegura } from '../../src/dominio/normalizar'
import type { Fecha } from '../../src/dominio/tipos'
import { erroresDefinicion, estaDocumentada, faltantes } from '../../src/dominio/validacion'
import { fuentesDe } from '../../src/datos/estado'
import { clonarVisto } from '../../src/datos/nucleo/formularios'
import { conBasicos } from './ayudas'

/** Lo que se ve, para cambiarlo a mano en la prueba. */
function basicos() {
  const { a, b } = conBasicos()
  return { e: clonarVisto(a.e), b }
}

describe('fechas', () => {
  it('muestran solo lo introducido, con su precisión', () => {
    expect(fechaCorta({ precision: 'siglo', siglo: 6 })).toBe('s. VI')
    expect(fechaCorta({ precision: 'intervalo', anio: 1271, anioFin: 1272, aprox: true })).toBe('c. 1271–1272')
    expect(fechaCorta({ precision: 'dia', anio: 1992, mes: 10, dia: 11 })).toBe('1992')
    expect(fechaLarga({ precision: 'dia', anio: 1992, mes: 10, dia: 11 })).toBe('11 de octubre de 1992')
    expect(fechaLarga({ precision: 'mes', anio: 1996, mes: 3 })).toBe('marzo de 1996')
    expect(fechaCorta({ precision: 'antes', anio: 547 })).toBe('antes de 547')
    expect(fechaCorta({ precision: 'despues', anio: 1200 })).toBe('después de 1200')
    expect(fechaCorta({ precision: 'anio', anio: -400 })).toBe('400 a. C.')
    expect(fechaCorta({ precision: 'siglo', siglo: -2 })).toBe('s. II a. C.')
    expect(fechaCorta({ precision: 'desconocida' })).toBe('fecha desconocida')
    expect(fechaCorta(null)).toBe('')
  })

  it('las cuatro precisiones de las fuentes ficticias se muestran como pedían los criterios: breve y completa', () => {
    // Siglo, intervalo aproximado, solo el año y día exacto. Breve, para las referencias; completa, para la ficha.
    const casos: [Fecha, string, string][] = [
      [{ precision: 'siglo', siglo: 6 }, 's. VI', 's. VI'],
      [{ precision: 'intervalo', anio: 1301, anioFin: 1305, aprox: true }, 'c. 1301–1305', 'c. 1301–1305'],
      [{ precision: 'anio', anio: 1950 }, '1950', '1950'],
      [{ precision: 'dia', dia: 14, mes: 3, anio: 1975 }, '1975', '14 de marzo de 1975'],
    ]
    for (const [fecha, corta, larga] of casos) expect([fechaCorta(fecha), fechaLarga(fecha)]).toEqual([corta, larga])
    // Y van en ese orden, del siglo al día.
    const valores = casos.map(([fecha]) => valorOrden(fecha))
    expect([...valores].sort((a, b) => a - b)).toEqual(valores)
  })

  it('ordenan cronológicamente y las desconocidas van al final', () => {
    const fechas: Fecha[] = [
      { precision: 'desconocida' },
      { precision: 'anio', anio: 1996 },
      { precision: 'dia', anio: 1992, mes: 10, dia: 11 },
      { precision: 'intervalo', anio: 1271, anioFin: 1272, aprox: true },
      { precision: 'siglo', siglo: 6 },
      { precision: 'anio', anio: -400 },
    ]
    const orden = [...fechas].sort((a, b) => valorOrden(a) - valorOrden(b)).map(fechaCorta)
    expect(orden).toEqual(['400 a. C.', 's. VI', 'c. 1271–1272', '1992', '1996', 'fecha desconocida'])
    expect(valorOrden(null)).toBe(Number.POSITIVE_INFINITY)
  })

  it('validan datos imposibles', () => {
    expect(validarFecha({ precision: 'anio', anio: 0 })).toMatch(/año 0/)
    expect(validarFecha({ precision: 'dia', anio: 2023, mes: 2, dia: 29 })).toMatch(/día/)
    expect(validarFecha({ precision: 'dia', anio: 2024, mes: 2, dia: 29 })).toBeNull()
    expect(validarFecha({ precision: 'intervalo', anio: 1272, anioFin: 1271 })).toMatch(/posterior/)
    expect(validarFecha({ precision: 'siglo', siglo: 0 })).toMatch(/siglo/)
    expect(validarFecha({ precision: 'desconocida' })).toBeNull()
    expect(validarFecha(null)).toBeNull()
  })

  it('limpian datos que no corresponden a la precisión', () => {
    expect(limpiarFecha({ precision: 'siglo', siglo: 6, anio: 550, aprox: true })).toEqual({ precision: 'siglo', siglo: 6 })
    expect(limpiarFecha({ precision: 'dia', anio: 1992, mes: 10, dia: 11, aprox: true })).toEqual({
      precision: 'dia',
      anio: 1992,
      mes: 10,
      dia: 11,
    })
  })

  it('calculan el siglo', () => {
    expect(sigloDe({ precision: 'anio', anio: 1992 })).toBe(20)
    expect(sigloDe({ precision: 'anio', anio: 2000 })).toBe(20)
    expect(sigloDe({ precision: 'anio', anio: 2001 })).toBe(21)
    expect(sigloDe({ precision: 'siglo', siglo: 6 })).toBe(6)
    expect(sigloDe({ precision: 'anio', anio: -400 })).toBe(-4)
    expect(sigloDe({ precision: 'desconocida' })).toBeNull()
  })

  it('formatean y validan fechas ISO', () => {
    expect(isoADma('2026-12-11')).toBe('11-12-2026')
    expect(esFechaISO('2026-02-30')).toBe(false)
    expect(esFechaISO('2026-12-11')).toBe(true)
  })
})

describe('normalización', () => {
  it('ignora mayúsculas, tildes y diéresis, pero no la ñ', () => {
    expect(plegar('OBEDIENCIA')).toBe('obediencia')
    expect(plegar('obediéncia')).toBe('obediencia')
    expect(plegar('pingüino')).toBe('pinguino')
    expect(plegar('Oración')).toBe('oracion')
    expect(plegar('año')).toBe('año')
    expect(plegar('AÑO')).toBe('año')
    expect(plegar('año')).not.toBe(plegar('ano'))
    // La ñ escrita con tilde combinada (NFD) también se conserva.
    expect(plegar('an\u0303o')).toBe('año')
  })

  it('ordena la ñ después de la n', () => {
    const lista = ['ñu', 'oración', 'nube', 'Ángel', 'año', 'ano']
    expect([...lista].sort(comparar)).toEqual(['Ángel', 'ano', 'año', 'nube', 'ñu', 'oración'])
    expect(letraIndice('Ñandú')).toBe('Ñ')
    expect(letraIndice('Ángel')).toBe('A')
    expect(letraIndice('«Dios»')).toBe('#')
  })

  it('crea enlaces legibles', () => {
    expect(slug('Obediencia de la fe')).toBe('obediencia-de-la-fe')
    expect(slug('Año santo')).toBe('año-santo')
  })

  it('solo admite enlaces http y https', () => {
    expect(urlSegura('javascript:alert(1)')).toBe(false)
    expect(urlSegura(' JavaScript:alert(1)')).toBe(false)
    expect(urlSegura('data:text/html,hola')).toBe(false)
    expect(urlSegura('https://ejemplo.invalid/x')).toBe(true)
    expect(urlSegura('http://ejemplo.invalid')).toBe(true)
    expect(urlSegura('')).toBe(true)
  })
})

describe('validación de definiciones', () => {
  it('sin localización no está documentada y el error señala ese campo', () => {
    const { e, b } = basicos()
    const f = fuentesDe(e)
    expect(estaDocumentada(b.definicion, f)).toBe(true)
    const sinLocalizacion = { ...b.definicion, localizacion: '' }
    expect(estaDocumentada(sinLocalizacion, f)).toBe(false)
    expect(faltantes(sinLocalizacion, f).map((p) => p.campo)).toEqual(['localizacion'])
  })

  it('exige dónde consultarla: URL con fecha de consulta, o edición con editorial, año y página', () => {
    const { e, b } = basicos()
    const sinObraUrl = { ...b.obra, url: '' }
    e.obras.set(sinObraUrl.id, sinObraUrl)
    const f = fuentesDe(e)
    const sinNada = { ...b.definicion, url: '', fechaConsulta: '' }
    expect(faltantes(sinNada, f).map((p) => p.campo)).toEqual(['consulta'])
    const conEdicionSinPagina = { ...sinNada, edicionId: b.edicion.id }
    expect(faltantes(conEdicionSinPagina, f).map((p) => p.campo)).toEqual(['pagina'])
    expect(faltantes({ ...conEdicionSinPagina, pagina: '53' }, f)).toEqual([])
    const conUrlSinFecha = { ...sinNada, url: 'https://ejemplo.invalid/texto' }
    expect(faltantes(conUrlSinFecha, f).map((p) => p.campo)).toEqual(['fechaConsulta'])
    // Con la página y sin URL, si a la edición le falta la editorial, el año o los dos, solo falta eso (y solo con
    // espacios tampoco vale).
    const conPagina = { ...conEdicionSinPagina, pagina: '53' }
    for (const cambio of [{ editorial: '' }, { anio: '' }, { editorial: '', anio: '' }, { editorial: '   ' }, { anio: ' ' }]) {
      e.ediciones.set(b.edicion.id, { ...b.edicion, ...cambio })
      expect(faltantes(conPagina, f), JSON.stringify(cambio)).toEqual([{ campo: 'edicion', mensaje: 'La edición necesita editorial y año.' }])
    }
    // Y si además falta la página, faltan las dos cosas.
    e.ediciones.set(b.edicion.id, { ...b.edicion, editorial: '' })
    expect(faltantes(conEdicionSinPagina, f).map((p) => p.campo)).toEqual(['edicion', 'pagina'])
    e.ediciones.set(b.edicion.id, b.edicion)
    expect(faltantes(conPagina, f)).toEqual([])
  })

  it('la fecha puede venir de la obra, o marcarse desconocida a propósito', () => {
    const { e, b } = basicos()
    e.obras.set(b.obra.id, { ...b.obra, fecha: null })
    const f = fuentesDe(e)
    expect(faltantes(b.definicion, f).map((p) => p.campo)).toEqual(['fecha'])
    expect(faltantes({ ...b.definicion, fecha: { precision: 'desconocida' } }, f)).toEqual([])
  })

  it('una cita tomada de segunda mano no puede estar verificada', () => {
    const { b } = basicos()
    const d = { ...b.definicion, estado: 'verificada' as const, fechaVerificacion: '2026-01-02', cotejadaCon: 'Edición de prueba' }
    expect(erroresDefinicion(d)).toEqual([])
    expect(erroresDefinicion({ ...d, tomadaDe: 'Libro Ficticio, p. 3' }).map((p) => p.campo)).toEqual(['tomadaDe'])
    expect(erroresDefinicion({ ...d, fechaVerificacion: '', cotejadaCon: '' }).map((p) => p.campo)).toEqual([
      'fechaVerificacion',
      'cotejadaCon',
    ])
  })

  it('rechaza enlaces javascript:', () => {
    const { b } = basicos()
    expect(erroresDefinicion({ ...b.definicion, url: 'javascript:alert(1)' }).map((p) => p.campo)).toEqual(['url'])
  })
})

describe('formato de las citas', () => {
  it('breve: «cita» — Autor, Obra, localización (fecha).', () => {
    const { e, b } = basicos()
    expect(citaBreve(b.definicion, fuentesDe(e))).toBe(
      '«Cita inventada para las pruebas.» — Autor Ficticio, Tratado Inventado de Pruebas, cap. 1 (1900).',
    )
  })

  it('completa: con edición, página, URL y fecha de consulta, y nunca «Mi nota»', () => {
    const { e, b } = basicos()
    const d = { ...b.definicion, edicionId: b.edicion.id, pagina: '12', miNota: 'NOTA PERSONAL SECRETA' }
    const texto = citaCompleta(d, fuentesDe(e))
    expect(texto).toContain('«Cita inventada para las pruebas.»')
    expect(texto).toContain('p. 12')
    expect(texto).toContain('Edición: Edición de prueba, trad. Traductor Ficticio, Editorial Inventada, Ciudad Imaginaria, 2000.')
    expect(texto).toContain('https://ejemplo.invalid/tratado (consultado el 01-01-2026).')
    expect(texto).not.toContain('NOTA PERSONAL SECRETA')
  })

  it('completa: el tipo de documento no se repite cuando es igual que el título (sin contar mayúsculas)', () => {
    const { e, b } = basicos()
    e.obras.set(b.obra.id, { ...b.obra, titulo: 'Regla', tipoDocumento: 'regla' })
    expect(citaCompleta(b.definicion, fuentesDe(e))).toContain('— Autor Ficticio, Regla (1900), cap. 1.')
    e.obras.set(b.obra.id, { ...b.obra, titulo: 'Regla Inventada', tipoDocumento: 'Regla' })
    expect(citaCompleta(b.definicion, fuentesDe(e))).toContain('— Autor Ficticio, Regla Inventada (Regla; 1900), cap. 1.')
  })

  it('no duplica las comillas', () => {
    expect(entrecomillar('«ya entre comillas»')).toBe('«ya entre comillas»')
    expect(entrecomillar('sin comillas')).toBe('«sin comillas»')
    expect(entrecomillar('«a» y «b»')).toBe('««a» y «b»»')
  })
})
