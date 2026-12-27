/**
 * Cuándo dos palabras o expresiones son el mismo término: ni las mayúsculas, ni los espacios, ni los caracteres que no
 * se ven hacen otro; las tildes, sí. Todas las palabras son sueltas o inventadas para la prueba.
 */
import { describe, expect, it } from 'vitest'
import { claveDeTermino, claveSinTildes, limpiarTermino } from '../../src/dominio/biblia/claves'

/** Caracteres que no se ven, uno de cada clase: guion blando, anchura cero, dirección, marca de orden de bytes… */
const INVISIBLES = [
  0x0000, 0x0007, 0x001f, 0x007f, 0x009f, 0x00ad, 0x034f, 0x061c, 0x115f, 0x180b, 0x180e, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f,
  0x202a, 0x202e, 0x2060, 0x2064, 0x2066, 0x2069, 0x206f, 0x3164, 0xfe00, 0xfe0f, 0xfeff, 0xfff9, 0xfffb, 0xe0001, 0xe0020, 0xe0100,
]

describe('clave de un término', () => {
  it('las mayúsculas no hacen otro término, tampoco con tilde, ñ o diéresis', () => {
    expect(claveDeTermino('Testigos')).toBe('testigos')
    expect(claveDeTermino('TESTIGOS OCULARES')).toBe(claveDeTermino('testigos oculares'))
    expect(claveDeTermino('CORAZÓN')).toBe('corazón')
    expect(claveDeTermino('ÑANDÚ')).toBe('ñandú')
    expect(claveDeTermino('PINGÜINO')).toBe('pingüino')
  })

  it('las tildes sí: «publicó», «público» y «publico» son tres; «él» no es «el»', () => {
    expect(new Set(['publicó', 'público', 'publico'].map(claveDeTermino)).size).toBe(3)
    expect(claveDeTermino('Él')).toBe('él')
    expect(claveDeTermino('Él')).not.toBe(claveDeTermino('El'))
    expect(claveDeTermino('pingüino')).not.toBe(claveDeTermino('pinguino'))
    expect(claveDeTermino('año')).not.toBe(claveDeTermino('ano'))
  })

  it('una letra con su tilde aparte (NFD) es la misma que junta (NFC)', () => {
    for (const palabra of ['corazón', 'Ñandú', 'pingüino', 'ÁRBOL viejo']) {
      const aparte = palabra.normalize('NFD')
      expect(aparte).not.toBe(palabra)
      expect(claveDeTermino(aparte)).toBe(claveDeTermino(palabra))
      expect(limpiarTermino(aparte)).toBe(palabra)
    }
  })

  it('los caracteres que no se ven no hacen otro término, ni en medio ni en los extremos', () => {
    for (const cp of INVISIBLES) {
      const c = String.fromCodePoint(cp)
      const nombre = `U+${cp.toString(16)}`
      expect(claveDeTermino(`${c}testi${c}${c}gos${c} ocu${c}lares${c}`), nombre).toBe('testigos oculares')
      expect(limpiarTermino(`${c}La${c}go${c}`), nombre).toBe('Lago')
      // Entre una letra y su tilde suelta tampoco estorban.
      expect(limpiarTermino(`man\u0303${c}ana y man${c}\u0303ana`), nombre).toBe('mañana y mañana')
    }
  })

  it('las letras pegadas en un solo carácter (al copiar de algunos PDF) son las mismas letras', () => {
    const LIGADURAS = [['\ufb00', 'ff'], ['\ufb01', 'fi'], ['\ufb02', 'fl'], ['\ufb03', 'ffi'], ['\ufb04', 'ffl'], ['\ufb05', 'st'], ['\ufb06', 'st']] as const
    for (const [pegadas, sueltas] of LIGADURAS) expect(limpiarTermino(`Ra${pegadas}o`), sueltas).toBe(`Ra${sueltas}o`)
    expect(claveDeTermino('Con\ufb01anza')).toBe(claveDeTermino('confianza'))
    expect(claveSinTildes('con\ufb01anza')).toBe('confianza')
    // Con la tilde aparte, primero se separan las letras: si no, la tilde se quedaría suelta.
    expect(limpiarTermino('desa\ufb01\u0301o')).toBe('desafío')
    // Solo esas: los demás caracteres que juntan varios se ven distintos, y se quedan como están.
    expect(limpiarTermino('1.ª ½ x² … ™')).toBe('1.ª ½ x² … ™')
  })

  it('los espacios de cualquier clase valen por uno, y en los extremos sobran', () => {
    for (const espacio of ['  ', '\u00a0', '\u2003', '\u2009', '\u202f', '\u3000', '\t', '\n', '\r\n', '\u2028', '\u0085', ' \u200b ']) {
      expect(claveDeTermino(`${espacio}testigos${espacio}oculares${espacio}`), JSON.stringify(espacio)).toBe('testigos oculares')
    }
    expect(claveDeTermino('testigosoculares')).not.toBe(claveDeTermino('testigos oculares'))
  })

  it('de un texto vacío, de espacios o de caracteres que no se ven no sale nada', () => {
    for (const nada of ['', '   ', '\u200b', '\ufeff \u00ad\n']) {
      expect([limpiarTermino(nada), claveDeTermino(nada), claveSinTildes(nada)]).toEqual(['', '', ''])
    }
  })
})

describe('nombre de un término, tal como se guarda', () => {
  it('conserva las mayúsculas, las tildes y los signos que se escribieron', () => {
    expect(limpiarTermino('  Lago\u00a0 Ficticio ')).toBe('Lago Ficticio')
    expect(limpiarTermino('físico-químico')).toBe('físico-químico')
    expect(limpiarTermino('L’Astro, él')).toBe('L’Astro, él')
  })
})

describe('clave sin tildes: para preguntar si es el mismo', () => {
  it('no distingue tildes ni diéresis', () => {
    expect(new Set(['publicó', 'Público', 'publico'].map(claveSinTildes))).toEqual(new Set(['publico']))
    expect(claveSinTildes('PINGÜINO')).toBe('pinguino')
    expect(claveSinTildes('corazo\u0301n')).toBe('corazon')
  })

  it('la ñ no es una n con tilde: «año» y «ano» no se confunden, junta o aparte', () => {
    expect(claveSinTildes('AÑO')).toBe('año')
    expect(claveSinTildes('an\u0303o')).toBe('año')
    expect(claveSinTildes('an\u00ad\u0303o')).toBe('año')
    expect(claveSinTildes('año')).not.toBe(claveSinTildes('ano'))
  })
})

describe('aplicar dos veces no cambia nada', () => {
  it('con cualquier carácter, solo o detrás de una letra', () => {
    const distintos: string[] = []
    for (let cp = 0; cp <= 0xffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue
      const texto = `a${String.fromCharCode(cp)} B${String.fromCharCode(cp)}`
      for (const f of [limpiarTermino, claveDeTermino, claveSinTildes]) if (f(f(texto)) !== f(texto)) distintos.push(`${f.name} U+${cp.toString(16)}`)
    }
    expect(distintos).toEqual([])
  })
})
