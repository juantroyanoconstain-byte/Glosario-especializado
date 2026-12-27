/**
 * Casos límite de la función que parte y pliega las palabras. TODAS las frases son ficticias.
 * Desde la carpeta `herramientas`: npx vitest run partir
 */
import { describe, expect, it } from 'vitest'
import {
  HUELLA_TABLAS,
  VERSION_PARTIR,
  autocomprobar,
  compararTextos,
  cotejarCita,
  huellaDeTablas,
  normalizarTexto,
  palabrasPlegadas,
  partir,
  plegar,
} from '../../src/dominio/palabras'

/** Los trozos separados por «|». */
const trozos = (t: string): string => partir(t).map((x) => x.texto).join('|')
/** Los términos que se indexan; «+» = va pegado al anterior. */
const terminos = (t: string): string => palabrasPlegadas(t).map((x) => (x.pegada ? '+' : '') + x.plegada).join(' ')
/** Cuántas veces aparece una palabra o expresión exacta. */
function veces(texto: string, busqueda: string): number {
  const a = palabrasPlegadas(texto).map((x) => x.plegada)
  const b = palabrasPlegadas(busqueda).map((x) => x.plegada)
  if (b.length === 0) return 0
  let n = 0
  for (let i = 0; i + b.length <= a.length; i++) if (b.every((p, k) => a[i + k] === p)) n++
  return n
}

describe('versión y tablas', () => {
  it('la autocomprobación pasa y la huella es la fijada', () => {
    expect(autocomprobar()).toEqual([])
    expect(huellaDeTablas()).toBe(HUELLA_TABLAS)
    expect([VERSION_PARTIR, HUELLA_TABLAS]).toEqual([1, 'feacfbb5'])
  })
})

describe('partir y plegar', () => {
  const casos: [nombre: string, texto: string, trozos: string, terminos: string][] = [
    ['texto vacío', '', '', ''],
    ['solo espacios', ' \t\r\n\u00a0\u2003\u202f\u3000', '', ''],
    ['solo signos', '«…» — ¡!', '«|…|»|—|¡|!', ''],
    ['mayúsculas, tildes y diéresis', 'El PINGÜINO comió MAÍZ', 'El|PINGÜINO|comió|MAÍZ', 'el pinguino comio maiz'],
    ['eñe distinta de ene', 'Un año, un ano y la Ñ', 'Un|año|,|un|ano|y|la|Ñ', 'un año un ano y la ñ'],
    ['signos de apertura pegados', '¿Quién?¡Nadie!', '¿|Quién|?|¡|Nadie|!', 'quien nadie'],
    ['palabras unidas solo por un signo', 'luz,mesa.Silla;pan', 'luz|,|mesa|.|Silla|;|pan', 'luz mesa silla pan'],
    ['guion', 'físico-químico', 'físico|-|químico', 'fisico quimico'],
    ['guion que no separa línea', 'físico\u2011químico', 'físico|\u2011|químico', 'fisico quimico'],
    ['rayas de inciso', 'el pan —blando— y seco', 'el|pan|—|blando|—|y|seco', 'el pan blando y seco'],
    ['intervalo', '1201–1202', '1201|–|1202', '1201 1202'],
    ["apóstrofo recto", "L'Astro", "L|'|Astro", 'l astro'],
    ['apóstrofo tipográfico', 'd’Abeto', 'd|’|Abeto', 'd abeto'],
    ['número abreviado', 'n.º 3', 'n|.|º|3', 'n 3'],
    ['número abreviado sin punto', 'nº 3', 'n|º|3', 'n 3'],
    ['ordinal', '1.º y 2.ª', '1|.|º|y|2|.|ª', '1 y 2'],
    ['ordinal sin punto', '3º', '3|º', '3'],
    ['abreviatura con letra volada', 'M.ª Ficticia', 'M|.|ª|Ficticia', 'm ficticia'],
    ['grado', '30° de calor', '30|°|de|calor', '30 de calor'],
    ['sigla con puntos', 'la A.B.C.', 'la|A|.|B|.|C|.', 'la a b c'],
    ['sigla sin puntos', 'la ABC', 'la|ABC', 'la abc'],
    ['miles y decimales', '1.234,56', '1|.|234|,|56', '1 234 56'],
    ['capítulo y versículos', 'Fic 3,14-15', 'Fic|3|,|14|-|15', 'fic 3 14 15'],
    ['romanos: son letras', 'Zutano XIV, siglo iv', 'Zutano|XIV|,|siglo|iv', 'zutano xiv siglo iv'],
    ['cifra pegada detrás', 'Zapato2', 'Zapato|2', 'zapato +2'],
    ['cifra pegada delante', '448Zapato', '448|Zapato', '448 +zapato'],
    ['cifra en medio', 'a1b22c', 'a|1|b|22|c', 'a +1 +b +22 +c'],
    ['cifra volada', 'zapato¹² rojo', 'zapato|¹²|rojo', 'zapato +12 rojo'],
    ['cifra volada tras una corriente', '19³', '19|³', '19 +3'],
    ['subíndice', 'H₂O', 'H|₂|O', 'h +2 +o'],
    ['letra volada', '25ᵒ', '25|ᵒ', '25'],
    ['ligaduras', 'ﬁn, ﬂor, cœur, æreo', 'ﬁn|,|ﬂor|,|cœur|,|æreo', 'fin flor coeur aereo'],
    ['eszett y ce cedilla', 'Straße, STRAẞE, Provença', 'Straße|,|STRAẞE|,|Provença', 'strasse strasse provenca'],
    ['letras de otras lenguas', 'Żółw Šaty Øre', 'Żółw|Šaty|Øre', 'zolw saty ore'],
    ['i turca', 'İ ı I i', 'İ|ı|I|i', 'i i i i'],
    ['griego', 'ΛΌΓΟΣ λόγος λόγοσ', 'ΛΌΓΟΣ|λόγος|λόγοσ', 'λογοσ λογοσ λογοσ'],
    ['griego antiguo', 'ᾠδή', 'ᾠδή', 'ωδη'],
    ['hebreo con puntos', 'שָׁלוֹם שלום', 'שָׁלוֹם|שלום', 'שלום שלום'],
    ['cirílico', 'ЁЖИК', 'ЁЖИК', 'ежик'],
    ['guion bajo, barra y arroba', 'pan_y/o@uva', 'pan|_|y|/|o|@|uva', 'pan y o uva'],
    ['emojis', 'pan😀 👩\u200d🌾 👍🏽', 'pan|😀|👩|🌾|👍|🏽', 'pan'],
    ['emoji con selector de variante', 'sol ☀\ufe0f', 'sol|☀', 'sol'],
    ['parejas sustitutas rotas', 'a\ud83db\ude00c', 'a|\ud83d|b|\ude00|c', 'a b c'],
    ['pareja rota al final', 'pan\ud83d', 'pan|\ud83d', 'pan'],
    ['carácter de sustitución', 'pa\ufffdn', 'pa|\ufffd|n', 'pa n'],
    ['tilde suelta sin letra delante', '\u0301 pan', '\u0301|pan', 'pan'],
  ]
  it.each(casos)('%s', (_n, texto, esperados, plegados) => {
    expect(trozos(texto)).toBe(esperados)
    expect(terminos(texto)).toBe(plegados)
  })

  it('el guion de corte y los demás invisibles no parten ni cambian una palabra', () => {
    for (const cp of [0xad, 0x34f, 0x61c, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x202a, 0x202e, 0x2060, 0x2066, 0xfe0f, 0xfeff, 0x00, 0x7f, 0xe0001, 0xe0100]) {
      const c = String.fromCodePoint(cp)
      const texto = `${c}la mi${c}${c}gaja${c}, ${c}`
      expect(terminos(texto), cp.toString(16)).toBe('la migaja')
      const t = palabrasPlegadas(texto)[1]!
      expect(texto.slice(t.inicio, t.fin)).toBe(`mi${c}${c}gaja`)
      expect(cotejarCita('la migaja,', texto).coincide).toBe(true)
    }
    // Tampoco unen una letra con una cifra, ni ocultan que iban pegadas.
    expect(terminos('pan\u00ad2')).toBe('pan +2')
  })

  it('las tildes separadas de su letra (NFD) dan lo mismo que las juntas (NFC)', () => {
    const frase = 'Añoró el PINGÜINO español: ¿qué camión?'
    const suelta = frase.normalize('NFD')
    expect(suelta).not.toBe(frase)
    expect(terminos(suelta)).toBe(terminos(frase))
    expect(normalizarTexto(suelta)).toBe(frase)
    expect(cotejarCita(suelta, frase)).toMatchObject({ coincide: true, soloCambia: [] })
    expect(plegar('n\u0303 N\u0303 n\u00ad\u0303 n\u0301 u\u0303')).toBe('ñ ñ ñ n u')
  })

  it('cada letra de las tablas se pliega igual junta que separada, y plegar dos veces no cambia nada', () => {
    let letras = 0
    for (let cp = 0; cp < 0x10000; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue
      const c = String.fromCharCode(cp)
      const p = partir(c)[0]
      if (p?.clase !== 'palabra') continue
      letras++
      const plegada = plegar(c)
      expect(/^\p{L}$/u.test(c), cp.toString(16)).toBe(true)
      expect(plegada.length, cp.toString(16)).toBeGreaterThan(0)
      expect(plegar(plegada), cp.toString(16)).toBe(plegada)
      expect(plegar(c.normalize('NFD')), cp.toString(16)).toBe(plegada)
      expect(plegar(c.normalize('NFC')), cp.toString(16)).toBe(plegada)
      expect(partir(plegada).length, cp.toString(16)).toBe(1)
      // Por otro camino: letra latina corriente + tildes = esa letra en minúscula (menos la eñe).
      const m = /^([A-Za-z])\p{M}+$/u.exec(c.normalize('NFD'))
      if (m && cp !== 0xf1 && cp !== 0xd1) expect(plegada, cp.toString(16)).toBe(m[1]!.toLowerCase())
    }
    expect(letras).toBe(1529)
  })
})

describe('posiciones', () => {
  it('cada trozo está en su sitio y entre trozos solo hay espacios o invisibles', () => {
    const piezas = ['pan', 'Año', 'n\u0303', '\u0301', '12', '³', '₂', '«', '…', '😀', '\ud83d', '\ude00', ' ', '\u00a0', '\u00ad', '\u200b', '\n', '.', 'ﬁ', 'λό', 'שָׁ', '\u{e0001}']
    let semilla = 5
    for (let v = 0; v < 5000; v++) {
      let texto = ''
      for (let k = 0; k < 12; k++) {
        semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0
        texto += piezas[(semilla >>> 8) % piezas.length]
      }
      let antes = 0
      const lista = partir(texto)
      for (const t of lista) {
        expect(t.texto).toBe(texto.slice(t.inicio, t.fin))
        expect(t.inicio).toBeGreaterThanOrEqual(antes)
        expect(t.fin).toBeGreaterThan(t.inicio)
        expect(texto.slice(antes, t.inicio)).toMatch(/^[\s\u00ad\u200b\u{e0001}]*$/u)
        antes = t.fin
      }
      expect(texto.slice(antes)).toMatch(/^[\s\u00ad\u200b\u{e0001}]*$/u)
      const palabras = palabrasPlegadas(texto)
      expect(palabras.map((p) => [p.inicio, p.fin])).toEqual(lista.filter((t) => t.clase !== 'signo').map((t) => [t.inicio, t.fin]))
      expect(palabras.map((p) => p.orden)).toEqual(palabras.map((_p, k) => k))
    }
  })
  it('se resalta la palabra tal como está escrita', () => {
    const texto = '😀 El «PIN\u00adGÜINO»2'
    const t = palabrasPlegadas(texto).find((x) => x.plegada === 'pinguino')!
    expect(texto.slice(t.inicio, t.fin)).toBe('PIN\u00adGÜINO')
  })
})

describe('buscar', () => {
  const texto = 'El zapato rojo. ZAPATO2, 7Zapato, «zapato»; zapatos y zapa\u00adto-bota. Reino, luz: reino luz.'
  it('palabra entera, con cualquier signo o cifra pegados', () => {
    expect(veces(texto, 'zapato')).toBe(5)
    expect(veces(texto, 'Zapatos')).toBe(1)
    expect(veces(texto, 'zapat')).toBe(0)
    expect(veces(texto, 'zapato-bota')).toBe(1)
    expect(veces(texto, 'zapato bota')).toBe(1)
  })
  it('la expresión pide las palabras seguidas; los signos de en medio no cuentan', () => {
    expect(veces(texto, 'reino luz')).toBe(2)
    expect(veces(texto, 'zapato luz')).toBe(0)
  })
  it('una búsqueda sin letras ni cifras no busca nada', () => {
    expect(veces(texto, '«…»')).toBe(0)
  })
  it('da lo mismo que una lectura bruta, letra a letra y sin usar la función', () => {
    // Se quitan tildes salvo la de la eñe y se mira qué hay a cada lado de cada aparición.
    const bruta = (t: string, palabra: string): number => {
      const llano = [...t.replaceAll('\u00ad', '').normalize('NFC').toLowerCase()].map((c) => (c === 'ñ' ? c : c.normalize('NFD').charAt(0))).join('')
      let n = 0
      for (let i = llano.indexOf(palabra); i >= 0; i = llano.indexOf(palabra, i + 1)) {
        const letra = (c: string | undefined): boolean => c !== undefined && /[a-zñ]/.test(c)
        if (!letra(llano[i - 1]) && !letra(llano[i + palabra.length])) n++
      }
      return n
    }
    const piezas = ['ano', 'año', 'Áno', 'an\u0303o', 'AÑO', 'a', 'no', 's', '\u00ad', ' ', ' ', ' ', '-', '2', '«', '’', '.', '\n']
    let semilla = 11
    let total = 0
    for (let v = 0; v < 3000; v++) {
      let t = ''
      for (let k = 0; k < 20; k++) {
        semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0
        t += piezas[(semilla >>> 8) % piezas.length]
      }
      for (const p of ['ano', 'año', 'a', 'no', 'anos']) {
        const n = bruta(t, p)
        total += n
        expect(veces(t, p), JSON.stringify([t, p])).toBe(n)
      }
    }
    expect(total).toBeGreaterThan(5000)
  })
})

describe('comparar textos enteros', () => {
  it('admite otra forma de comillas, rayas, puntos y espacios, y dice cuál cambia', () => {
    expect(compararTextos('«uno» — dos…', '"uno"-\u00a0dos...')).toEqual({ iguales: true, soloCambia: ['comillas', 'rayas', 'puntos suspensivos'], diferencia: null })
    expect(compararTextos('uno  dos\n', 'uno dos')).toEqual({ iguales: true, soloCambia: [], diferencia: null })
    expect(compararTextos('', ' ')).toEqual({ iguales: true, soloCambia: [], diferencia: null })
  })
  it('señala la primera diferencia', () => {
    const c = compararTextos('uno dos', 'uno Dos')
    expect([c.iguales, c.diferencia?.enA?.texto, c.diferencia?.enB?.texto]).toEqual([false, 'dos', 'Dos'])
    expect(compararTextos('uno', 'uno.').diferencia).toMatchObject({ enA: null, enB: { texto: '.' } })
  })
})

describe('cotejo de una cita con su lugar', () => {
  const LUGAR = 'El pingüino «Fermín» cruzó la plaza —sin prisa— y compró 1.234 panes; luego volvió a su casa… Era el año 1207 (n.º 5) y llovía.'
  const no = (cita: string): string[] => {
    const r = cotejarCita(cita, LUGAR)
    expect(r.coincide, cita).toBe(false)
    expect(r.seRompeEn, cita).not.toBeNull()
    return r.noEncontrados.map((t) => t.texto)
  }
  const si = (cita: string, lugar = LUGAR): string[] => {
    const r = cotejarCita(cita, lugar)
    expect(r.noEncontrados.map((t) => t.texto), cita).toEqual([])
    expect(r.coincide, cita).toBe(true)
    for (const t of r.tramos) {
      const deLaCita = cita.slice(t.inicioCita, t.finCita).replace(/\[(?!12)[^\]…]*\]/g, '') // sin los añadidos
      expect(compararTextos(deLaCita, lugar.slice(t.inicioLugar, t.finLugar)).iguales, cita).toBe(true)
    }
    return r.soloCambia
  }

  it('cita correcta: entera, por el medio y con el trozo del lugar señalado', () => {
    expect(si(LUGAR)).toEqual([])
    expect(si('cruzó la plaza')).toEqual([])
    const [t] = cotejarCita('cruzó la plaza', LUGAR).tramos
    expect(LUGAR.slice(t!.inicioLugar, t!.finLugar)).toBe('cruzó la plaza')
  })
  it('una letra, una tilde, una diéresis, una mayúscula o un signo cambiados no coinciden, y se señalan', () => {
    expect(no('cruzó la plata')).toEqual(['plata'])
    expect(no('cruzo la plaza')).toEqual(['cruzo'])
    expect(no('El pinguino «Fermín»')).toEqual(['pinguino'])
    expect(no('Cruzó la plaza')).toEqual(['Cruzó'])
    expect(no('panes, luego')).toEqual([','])
    expect(no('el ano 1207')).toEqual(['ano'])
    expect(no('compró 1234 panes')).toEqual(['1234'])
    expect(no('compró 1,234 panes')).toEqual([','])
  })
  it('una palabra de más se señala; una de menos deja la cita rota y se dice dónde', () => {
    expect(no('cruzó toda la plaza')).toEqual(['toda'])
    const r = cotejarCita('cruzó plaza', LUGAR)
    expect([r.coincide, r.motivo, r.noEncontrados.length, r.seRompeEn?.texto]).toEqual([false, 'no seguidas', 0, 'plaza'])
  })
  it('una palabra cambiada por otra que está en otro punto del lugar también se señala', () => {
    const r = cotejarCita('cruzó la casa', LUGAR)
    expect([r.coincide, r.motivo, r.seRompeEn?.texto]).toEqual([false, 'no seguidas', 'casa'])
  })
  it('una cita cortada a mitad de palabra no coincide', () => {
    expect(no('cruzó la pla')).toEqual(['pla'])
    expect(no('uzó la plaza')).toEqual(['uzó'])
    expect(no('la pla […] y compró')).toEqual(['pla'])
  })
  it('una cita cortada a mitad de un número con punto o coma tampoco', () => {
    for (const c of ['compró 1', 'compró 1.', '234 panes', '.234 panes', 'compró 1 […] panes']) expect(cotejarCita(c, LUGAR).coincide, c).toBe(false)
    expect(si('compró 1.234')).toEqual([])
    expect(si('en 1207.', 'Fue en 1207. 3 días')).toEqual([])
    expect(si('en 1207', 'Fue en 1207, sí')).toEqual([])
  })
  it('ni juntar ni separar palabras es una diferencia de espacios', () => {
    expect(no('cruzó laplaza')).toEqual(['laplaza'])
    expect(no('cru zó la plaza')).toEqual(['cru', 'zó'])
  })
  it('espacios raros e invisibles no cuentan', () => {
    expect(si('  cruzó\u00a0la\n\n\tpla\u00adza\u200b —\u202fsin prisa ')).toEqual([])
    expect(si('Era el año 1207 (n. º 5)')).toEqual([])
  })
  it('otras comillas, rayas y puntos suspensivos valen, y se dice', () => {
    expect(si('"Fermín"')).toEqual(['comillas'])
    expect(si('“Fermín” cruzó')).toEqual(['comillas'])
    expect(si('la plaza - sin prisa – y')).toEqual(['rayas'])
    expect(si('a su casa...')).toEqual(['puntos suspensivos'])
    expect(si("d'Abeto", 'el pan d’Abeto')).toEqual(['comillas'])
  })
  it('un punto no vale por unos puntos suspensivos de un solo carácter', () => {
    expect(cotejarCita('a su casa.', LUGAR).coincide).toBe(false)
  })
  it('los cortes saltan texto, sin cambiar el orden', () => {
    expect(si('El pingüino […] cruzó la plaza […] y compró')).toEqual([])
    expect(si('El pingüino [...] cruzó la plaza [. . .] y llovía')).toEqual([])
    expect(si('Era […] llovía.')).toEqual([]) // una sola palabra delante del corte
    expect(si('[…] cruzó la plaza […]')).toEqual([])
    expect(si('uno […] uno', 'uno dos uno')).toEqual([])
    const r = cotejarCita('y compró […] cruzó la plaza', LUGAR)
    expect([r.coincide, r.motivo]).toEqual([false, 'no encontrada'])
    expect(cotejarCita('uno […] uno', 'uno dos').coincide).toBe(false)
  })
  it('unos puntos suspensivos sin corchetes no son un corte', () => {
    expect(cotejarCita('El pingüino ... cruzó la plaza', LUGAR).coincide).toBe(false)
  })
  it('un corte escrito en el propio documento vale como texto', () => {
    expect(si('dos […] cuatro', 'uno dos [...] cuatro')).toEqual(['puntos suspensivos'])
    expect(si('uno […] cinco', 'uno dos [...] cuatro cinco')).toEqual([])
  })
  it('se admiten los añadidos entre corchetes, pero no tapan nada', () => {
    expect(si('cruzó [el pingüino] la plaza [sic]')).toEqual([])
    expect(si('[Entonces] cruzó la plaza [?]')).toEqual([])
    expect(cotejarCita('cruzó [toda] plaza', LUGAR).coincide).toBe(false)
    expect(no('[C]ruzó la plaza')).toEqual(['ruzó'])
    expect(no('cruzó [la plaza')).toEqual(['['])
  })
  it('un corchete solo con cifras no es un añadido', () => {
    for (const n of ['12', '1.234', '1965-1966', '1, 2', '¹²']) expect(cotejarCita(`cruzó [${n}] la plaza`, LUGAR).coincide, n).toBe(false)
    expect(si('dos [12] tres', 'uno dos [12] tres')).toEqual([])
  })
  it('una llamada de nota solo se pasa por alto donde el lugar la tiene anotada', () => {
    const lugar = 'Compró pan y volvió. Era tarde.'
    const nota = [{ numero: '12', posicion: 10 }] // detrás de «pan»
    for (const c of ['pan12 y', 'pan¹² y', 'pan [12] y', 'pan (12) y', 'pan 12 y', 'pan y', '12 y volvió', 'Compró […] 12 y']) {
      expect(cotejarCita(c, lugar, nota).coincide, c).toBe(true)
    }
    for (const c of ['pan13 y', 'pan y12 volvió', '12 Era tarde', 'Compró 12 pan']) expect(cotejarCita(c, lugar, nota).coincide, c).toBe(false)
    expect(cotejarCita('pan12 y', lugar).coincide).toBe(false)
    const r = cotejarCita('pan12 y volvía', lugar, nota)
    expect(r.noEncontrados.map((t) => t.texto)).toEqual(['volvía']) // no se culpa a la llamada
  })
  it('un número del texto entre paréntesis es texto', () => {
    expect(no('la feria (1207)')).toContain('feria')
    expect(si('feria (1207) de', 'La feria (1207) de pan')).toEqual([])
    expect(cotejarCita('feria de', 'La feria (1207) de pan').coincide).toBe(false)
  })
  it('una cita de dos lugares seguidos coincide con esos lugares unidos', () => {
    expect(si('volvió. Era', ['Y volvió.', 'Era tarde.'].join(' '))).toEqual([])
  })
  it('un texto del documento que va entero entre corchetes se puede citar', () => {
    expect(cotejarCita('[Pan del día.]', 'Hoy: [Pan del día.] Fin.').coincide).toBe(true)
    expect(cotejarCita('[Pan del día.]', 'Hoy: pan del día.').coincide).toBe(false)
  })
  it('una cita sin palabras no coincide nunca', () => {
    for (const c of ['', '  ', '\u00ad', '«', '[…]', '[pan]', '…']) expect(cotejarCita(c, LUGAR), c).toMatchObject({ coincide: false, motivo: 'cita vacia', seRompeEn: null })
    expect(cotejarCita('pan', '').coincide).toBe(false)
  })
  it('una cita con muchos cortes en un lugar enorme se resuelve sin atascarse', () => {
    const enorme = 'la luz y el sol 12, '.repeat(2000)
    const t0 = performance.now()
    expect(cotejarCita('la […] luz […] sol […] '.repeat(10) + 'fin', enorme).coincide).toBe(false)
    expect(performance.now() - t0).toBeLessThan(2000)
  })
})
