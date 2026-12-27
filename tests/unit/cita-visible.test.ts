/**
 * Cómo se ven una localización y una cita en la pantalla (src/ui/componentes/cita.ts): ninguna abreviatura se queda al
 * final de un renglón con su número en el siguiente, y el texto es el mismo, letra por letra; y, en los resultados de una
 * búsqueda, se ve lo encontrado aunque esté al final de una cita larga. Lo que se copia no pasa por aquí: sale de
 * src/dominio/cita.ts.
 */
import { describe, expect, it } from 'vitest'
import { desdeLoHallado, trozosConSuNumero } from '../../src/ui/componentes/cita'

const juntos = (texto: string) =>
  trozosConSuNumero(texto)
    .filter((t) => t.junto)
    .map((t) => t.texto)

describe('la abreviatura, siempre con su número', () => {
  it.each([
    ['n. 12', ['n. 12']],
    ['n.º 144', ['n.º 144']],
    ['nn. 12-14', ['nn. 12-14']],
    ['cap. V, vv. 1–2', ['cap. V', 'vv. 1–2']],
    ['II-II, q. 10, a. 3, respuesta', ['q. 10,', 'a. 3,']],
    ['n. 91, 2.º párrafo', ['n. 91,', '2.º párrafo']],
    ['can. 1055 § 1', ['can. 1055', '§ 1']],
    ['3.ª parte, cap. XII–XIV (p. 27)', ['3.ª parte', 'cap. XII–XIV', 'p. 27']],
    ['s. VI', ['s. VI']],
    ['c. 1301–1305', ['c. 1301–1305']],
  ])('%s', (texto, esperado) => {
    expect(juntos(texto)).toEqual(esperado)
  })

  it('lo que no lleva número, o no es una abreviatura, se queda como está', () => {
    for (const texto of ['', 'respuesta', 'prólogo', 'capítulo 3', 'cap. Vida inventada', 'cap. último', 'n.12', '12', 'Capítulos. 3', 'inventadas. 3']) {
      expect(juntos(texto), texto).toEqual([])
    }
  })

  it('al juntar los trozos sale el mismo texto, sea cual sea', () => {
    const piezas = ['n. 12', 'cap. V', ', ', ' ', '  ', '§ 3', '«', '2.º párrafo', '…', 'a.', '\n', 'ñ', '𝕏', '(', 'vv. 1–2)', '12.', 'n.\u00a03']
    let semilla = 7
    const azar = (n: number) => (semilla = (semilla * 1103515245 + 12345) % 2 ** 31) % n
    for (let vez = 0; vez < 500; vez++) {
      const texto = Array.from({ length: 1 + azar(9) }, () => piezas[azar(piezas.length)]).join('')
      const trozos = trozosConSuNumero(texto)
      expect(trozos.map((t) => t.texto).join('')).toBe(texto)
      expect(trozos.every((t) => t.texto !== '')).toBe(true)
    }
  })
})

describe('en un resultado, la cita se enseña desde donde está lo encontrado', () => {
  const relleno = Array.from({ length: 20 }, (_, i) => `palabra${i}`).join(' ')

  it('si se ve sin moverla, entera', () => {
    const cita = `«Un ejemplo inventado, y después ${relleno}.»`
    expect(desdeLoHallado(cita, new Set(['ejemplo']))).toBe(cita)
    expect(desdeLoHallado(cita, new Set())).toBe(cita)
    // Se encontró en otra cosa (el autor, la obra…).
    expect(desdeLoHallado(cita, new Set(['otra']))).toBe(cita)
  })

  it('si está lejos, desde unas palabras antes, enteras, y diciendo que falta lo anterior', () => {
    const cita = `«${relleno} y al final un ejemplo inventado.»`
    const visto = desdeLoHallado(cita, new Set(['ejemplo']))
    expect(visto).toBe('«[…] palabra18 palabra19 y al final un ejemplo inventado.»')
    expect(cita.endsWith(visto.slice('«[…] '.length))).toBe(true)
  })
})
