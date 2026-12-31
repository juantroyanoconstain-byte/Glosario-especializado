/**
 * Las copias de formato 2 a tamaño de diseño: 5 000 términos, 5 000 definiciones y 20 000 versículos (apartados 6 y 7 de
 * DATOS-v2). Caben de sobra en el límite de la fase 1 (12 MB) y se escriben y se leen sin que se note. Datos inventados.
 */
import { expect, it } from 'vitest'
import { crearCopia, leerCopia, textoCopia } from '../../src/datos/formato2'
import { crudoVacio, idEnlace, idVersiculo, mismoCrudo } from '../../src/datos/nucleo/crudo'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { autor, definicion, edicion, obra, termino } from './nucleo/ayudas'

const LIMITE_DE_LA_FASE_1 = 12 * 1024 * 1024
/** Las mediciones de verdad están en el informe; aquí, solo que no se dispare, aunque la máquina esté ocupada. */
const TIEMPO_MAXIMO_MS = 5000

/** Una cita ficticia de unas 650 letras, con tildes, comillas y un salto de línea. */
const citaFicticia = (n: number): string => `Cita ficticia número ${n}: «${'texto inventado de relleno, con tildes aquí y allá; '.repeat(12)}»\nFin de la cita ${n}.`

function glosarioGrande(): Crudo {
  const c = crudoVacio()
  const ahora = 1_766_000_000_000
  for (let i = 0; i < 100; i++) c.autores.set(`a${i}`, autor(`a${i}`, { tipos: ['Tipo de prueba'] }))
  for (let i = 0; i < 300; i++) c.obras.set(`o${i}`, obra(`o${i}`, { autorId: `a${i % 100}`, tipoDocumento: 'Documento de prueba', fecha: { precision: 'anio', anio: 1900 + (i % 100) }, url: `https://fuentes.invalid/obra-${i}` }))
  for (let i = 0; i < 300; i++) c.ediciones.set(`e${i}`, edicion(`e${i}`, `o${i}`, { editorial: 'Editorial Ficticia', anio: '1999' }))
  for (let i = 0; i < 5000; i++) {
    // Identificadores como los de la app: 36 letras.
    const [t, d] = [`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`]
    c.terminos.set(t, termino(t, { nombre: `palabra inventada ${i}`, variantes: i % 3 === 0 ? [`otra forma ${i}`] : [], creadoEn: ahora + i, actualizadoEn: ahora + i, existeEn: ahora + i }))
    c.definiciones.set(d, definicion(d, { obraId: `o${i % 300}`, edicionId: `e${i % 300}`, cita: citaFicticia(i), localizacion: `n.º ${i}`, pagina: `${i}`, fechaConsulta: '2026-12-30', creadoEn: ahora + i, actualizadoEn: ahora + i, existeEn: ahora + i }))
    c.enlaces.set(idEnlace(d, t), { id: idEnlace(d, t), definicionId: d, terminoId: t, nombre: `palabra inventada ${i}`, preferida: i % 2 === 0, preferidaEn: ahora + i, actualizadoEn: ahora + i, borradoEn: null })
    for (let v = 0; v < 4; v++) {
      const ref = { libro: 'lucas', capitulo: 1 + ((i + v) % 24), versiculo: String(1 + ((i * 7 + v * 13) % 50)) }
      const id = idVersiculo(t, ref, v === 3)
      c.versiculos.set(id, { id, terminoId: t, ...ref, otraForma: v === 3, actualizadoEn: ahora + i, borradoEn: null })
    }
  }
  return c
}

it('con 5 000 términos, 5 000 definiciones y 20 000 versículos: cabe en 12 MB, y se escribe y se lee en un momento', async () => {
  const crudo = glosarioGrande()
  expect([crudo.terminos.size, crudo.definiciones.size, crudo.enlaces.size, crudo.versiculos.size]).toEqual([5000, 5000, 5000, 20000])

  const t0 = performance.now()
  const copia = await crearCopia(crudo, null, new Date('2026-12-30T12:00:00.000Z'), 'pruebas')
  const t1 = performance.now()
  const texto = textoCopia(copia)
  const t2 = performance.now()
  const leida = await leerCopia(texto)
  const t3 = performance.now()

  const octetos = new TextEncoder().encode(texto).length
  // Para el informe: `MEDIR=1 npx vitest run tests/unit/formato2-tamano.test.ts`.
  if (process.env['MEDIR']) throw new Error(`MEDIDAS octetos=${octetos} lineas=${texto.split('\n').length} crearCopia=${(t1 - t0).toFixed(0)}ms textoCopia=${(t2 - t1).toFixed(0)}ms leerCopia=${(t3 - t2).toFixed(0)}ms`)

  expect(octetos).toBeLessThan(LIMITE_DE_LA_FASE_1)
  expect(octetos).toBeGreaterThan(5_000_000)
  if (!leida.ok) throw new Error(leida.error)
  expect(leida.huella).toBe('coincide')
  expect(mismoCrudo(leida.crudo, crudo)).toBe(true)
  expect(t1 - t0).toBeLessThan(TIEMPO_MAXIMO_MS)
  expect(t2 - t1).toBeLessThan(TIEMPO_MAXIMO_MS)
  expect(t3 - t2).toBeLessThan(TIEMPO_MAXIMO_MS)
}, 30_000)
