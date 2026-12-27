/**
 * Lo que se propone al añadir palabras desde un versículo, cómo se compara con los términos que ya hay y la regla del
 * recuadro de paso. «testigos oculares» es el ejemplo del encargo; lo demás son palabras sueltas y frases inventadas.
 */
import { describe, expect, it } from 'vitest'
import { claveDeTermino, limpiarTermino } from '../../src/dominio/biblia/claves'
import { ARTICULOS_Y_PREPOSICIONES, CORRIENTES } from '../../src/dominio/biblia/formas'
import type { Ref } from '../../src/dominio/biblia/libros'
import { clasificar, juntarTocadas, proponer, type Propuesta, type TerminoExistente } from '../../src/dominio/biblia/proponer'
import { partir } from '../../src/dominio/palabras'

/** Las propuestas en corto, en su orden; entre paréntesis, las que van sin marcar. */
const corto = (texto: string): string[] => proponer(texto).map((p) => (p.marcada ? p.texto : `(${p.texto})`))

/** La propuesta de ese texto. */
function propuesta(texto: string, buscada: string): Propuesta | undefined {
  return proponer(texto).find((p) => p.texto === buscada)
}

describe('proponer', () => {
  it('«testigos oculares» da los cinco términos del encargo, en su orden y todos marcados', () => {
    expect(proponer('testigos oculares')).toEqual([
      { texto: 'testigos oculares', clase: 'expresion', de: null, marcada: true, motivo: null, larga: false },
      { texto: 'testigos', clase: 'palabra', de: null, marcada: true, motivo: null, larga: false },
      { texto: 'oculares', clase: 'palabra', de: null, marcada: true, motivo: null, larga: false },
      { texto: 'testigo', clase: 'otra-forma', de: 'testigos', marcada: true, motivo: null, larga: false },
      { texto: 'ocular', clase: 'otra-forma', de: 'oculares', marcada: true, motivo: null, larga: false },
    ])
  })

  it('de una sola palabra salen ella y su otra forma, sin expresión', () => {
    expect(corto('lago')).toEqual(['lago', 'lagos'])
    expect(corto('corazones')).toEqual(['corazones', 'corazón'])
    expect(corto('crisis')).toEqual(['crisis'])
  })

  it('la otra forma dudosa va sin marcar, y dice por qué y de cuál sale', () => {
    expect(proponer('altar')).toEqual([
      { texto: 'altar', clase: 'palabra', de: null, marcada: true, motivo: null, larga: false },
      { texto: 'altares', clase: 'otra-forma', de: 'altar', marcada: false, motivo: 'dudosa', larga: false },
    ])
  })

  it('los artículos, las preposiciones y las palabras corrientes van sin marcar, cada una con su motivo', () => {
    expect(corto('el lago de nuestra barca')).toEqual(['el lago de nuestra barca', '(el)', 'lago', '(de)', '(nuestra)', 'barca', 'lagos', 'barcas'])
    expect(propuesta('el lago de nuestra barca', 'el')).toEqual({ texto: 'el', clase: 'palabra', de: null, marcada: false, motivo: 'articulo-o-preposicion', larga: false })
    expect(propuesta('el lago de nuestra barca', 'nuestra')).toEqual({ texto: 'nuestra', clase: 'palabra', de: null, marcada: false, motivo: 'corriente', larga: false })
  })

  it('ninguna palabra de esas listas sale marcada si va con otra', () => {
    for (const [motivo, lista] of [['articulo-o-preposicion', ARTICULOS_Y_PREPOSICIONES], ['corriente', CORRIENTES]] as const) {
      for (const palabra of lista) expect(propuesta(`${palabra} lago`, palabra), palabra).toMatchObject({ clase: 'palabra', marcada: false, motivo })
    }
    expect(corto('dentro del mismo lago')).toEqual(['dentro del mismo lago', '(dentro)', '(del)', '(mismo)', 'lago', 'lagos'])
  })

  it('las listas se comparan con tildes y sin contar las mayúsculas', () => {
    expect(corto('El té')).toEqual(['El té', '(El)', 'té'])
    expect(propuesta('el él', 'el')?.motivo).toBe('articulo-o-preposicion')
    expect(propuesta('el él', 'él')?.motivo).toBe('corriente')
    expect(corto('SEGÚN segun')).toEqual(['SEGÚN segun', '(SEGÚN)', 'segun'])
  })

  it('si el texto es una sola palabra de esas listas, va marcada', () => {
    for (const palabra of ['el', 'Él', 'de', 'según', 'nunca', '«hoy»', '  sí ', '2 de']) {
      expect(proponer(palabra), palabra).toHaveLength(1)
      expect(proponer(palabra)[0], palabra).toMatchObject({ clase: 'palabra', marcada: true, motivo: null })
    }
    for (const palabra of [...ARTICULOS_Y_PREPOSICIONES, ...CORRIENTES]) expect(corto(palabra)).toEqual([palabra])
  })

  it('una expresión hecha solo de esas palabras se propone marcada; las palabras, no', () => {
    expect(corto('de la')).toEqual(['de la', '(de)', '(la)'])
  })

  it('una otra forma que está en las listas tampoco va marcada', () => {
    expect(corto('bajos')).toEqual(['bajos', '(bajo)'])
    expect(propuesta('bajos', 'bajo')).toMatchObject({ clase: 'otra-forma', de: 'bajos', motivo: 'articulo-o-preposicion' })
  })

  it('sin signos en los extremos; dentro de la expresión se conservan', () => {
    expect(corto('  «¿Lago azul?»… ')).toEqual(['Lago azul', 'Lago', 'azul', 'azules'])
    expect(corto('lago, azul')).toEqual(['lago, azul', 'lago', 'azul', 'lagos', 'azules'])
    expect(corto('rana-tambor')).toEqual(['rana-tambor', 'rana', 'tambor', 'ranas', 'tambores'])
    expect(corto('l’astro')).toEqual(['l’astro', 'l', 'astro', 'astros'])
  })

  it('un signo de dentro que se queda sin su pareja al quitar los extremos también se quita', () => {
    for (const texto of [
      '«lago» azul', '“lago” azul', '‘lago’ azul', '(lago) azul', '[lago] azul', '¿lago? azul', '¡lago! azul', '"lago" azul', "'lago' azul",
      'lago «azul»', 'lago “azul”', 'lago ‘azul’', 'lago (azul)', 'lago [azul]', 'lago ¿azul?', 'lago ¡azul!', 'lago "azul"', "lago 'azul'",
      '«lago» «azul»', '"lago" "azul"', '«¿lago?» (azul).', '«¿lago?»(azul)', 'lago(azul)', '3 (lago) azul', 'lago (azul 3)...',
    ]) expect(proponer(texto)[0]?.texto, texto).toBe('lago azul')
    expect(proponer('el «lago azul»')[0]?.texto).toBe('el lago azul')
    expect(proponer('(el lago) azul (y verde)')[0]?.texto).toBe('el lago azul y verde')
    // Si pegaba dos palabras, o una y un número, queda un espacio en su sitio; junto a otro signo, nada.
    expect(proponer('«lago»azul(verde)')[0]?.texto).toBe('lago azul verde')
    expect(proponer('«lag\u0303»azul')[0]?.texto).toBe('lag\u0303 azul')
    expect(proponer('(lago 3)azul')[0]?.texto).toBe('lago 3 azul')
    expect(proponer('lago(3 ranas)')[0]?.texto).toBe('lago 3 ranas')
    expect(proponer('«testigos», oculares')[0]?.texto).toBe('testigos, oculares')
    expect(proponer('rana-«tambor»')[0]?.texto).toBe('rana-tambor')
  })

  it('las parejas enteras se conservan, y el signo que ya se escribió sin ella también', () => {
    for (const texto of ['el «lago» azul', 'lago (muy) azul', 'mapa "roto" y "nuevo" ya', 'rana ¿azul? y ¡verde! ya', 'lago (azul', 'lago? azul', 'lago» y «azul']) {
      expect(proponer(texto)[0]?.texto, texto).toBe(texto)
      expect(proponer(`[${texto}]`)[0]?.texto, `[${texto}]`).toBe(texto)
    }
    // De dos parejas, una dentro de la otra, se quita solo la que se rompe.
    expect(proponer('(el (gran) lago) azul')[0]?.texto).toBe('el (gran) lago azul')
    expect(proponer('lago (el (gran) azul)')[0]?.texto).toBe('lago el (gran) azul')
  })

  it('el apóstrofo no es una comilla: ni se quita ni cierra las que se abrieron', () => {
    for (const texto of ['l’astro azul', "l'astro azul", 'el d’or']) expect(proponer(texto)[0]?.texto, texto).toBe(texto)
    expect(proponer('‘l’astro’ azul')[0]?.texto).toBe('l’astro azul')
    expect(proponer("'l'astro azul'")[0]?.texto).toBe("l'astro azul")
    expect(proponer("'l'astro' azul")[0]?.texto).toBe("l'astro azul")
    // Pegada a otro signo es una comilla, no un apóstrofo.
    expect(proponer("('lago') azul")[0]?.texto).toBe('lago azul')
    expect(proponer('‘lago’, azul')[0]?.texto).toBe('lago, azul')
  })

  it('los números no son términos: ni solos ni en los extremos; dentro de la expresión se conservan', () => {
    expect(corto('12')).toEqual([])
    expect(corto('12 lagos')).toEqual(['lagos', 'lago'])
    expect(corto('lago 12')).toEqual(['lago', 'lagos'])
    expect(corto('los 12 lagos')).toEqual(['los 12 lagos', '(los)', 'lagos', 'lago'])
    expect(corto('1.º lago azul 3')).toEqual(['lago azul', 'lago', 'azul', 'lagos', 'azules'])
  })

  it('de un texto sin palabras no sale nada', () => {
    for (const nada of ['', '   ', '\n', '\u200b', '¿?', '…—«»', '3, 4', '½']) expect(proponer(nada), JSON.stringify(nada)).toEqual([])
  })

  it('sin repetir: ni palabras iguales, ni las que solo cambian en mayúsculas, ni la otra forma de una ya escrita', () => {
    expect(corto('lago lago')).toEqual(['lago lago', 'lago', 'lagos'])
    expect(corto('testigos y testigo')).toEqual(['testigos y testigo', 'testigos', '(y)', 'testigo'])
    expect(propuesta('testigos y testigo', 'testigo')).toMatchObject({ clase: 'palabra', de: null })
  })

  it('sin repetir: ni la misma forma de dos palabras, ni una que solo se distingue en la tilde de la escrita', () => {
    expect(corto('cruz cruce')).toEqual(['cruz cruce', 'cruz', 'cruce', 'cruces'])
    expect(propuesta('cruz cruce', 'cruces')).toMatchObject({ clase: 'otra-forma', de: 'cruz' })
    expect(corto('corazones corazón')).toEqual(['corazones corazón', 'corazones', 'corazón'])
    expect(corto('corazones corazon')).toEqual(['corazones corazon', 'corazones', 'corazon', 'corazón'])
  })

  it('si una palabra está con mayúscula y sin ella, vale sin ella, en el sitio de la primera: no es un nombre propio', () => {
    expect(corto('Lago azul lago')).toEqual(['Lago azul lago', 'lago', 'azul', 'lagos', 'azules'])
    expect(corto('lago Lago')).toEqual(['lago Lago', 'lago', 'lagos'])
    expect(corto('LAGO Lago')).toEqual(['LAGO Lago', 'LAGO'])
  })

  it('una palabra escrita manda sobre la forma dudosa igual que ella: va marcada', () => {
    expect(corto('altar altares')).toEqual(['altar altares', 'altar', 'altares'])
    expect(propuesta('altar altares', 'altares')).toMatchObject({ clase: 'palabra', marcada: true, motivo: null })
  })

  it('las que solo se distinguen en la tilde son dos términos', () => {
    expect(corto('publicó público')).toEqual(['publicó público', 'publicó', 'público', 'públicos'])
  })

  it('una expresión de 8 palabras o más lleva el aviso de que es larga, y se propone igual', () => {
    const palabras = 'rana cojo lana tapa cubo mapa nube taza'.split(' ')
    const siete = palabras.slice(0, 7).join(' ')
    expect(proponer(siete)[0]).toMatchObject({ texto: siete, larga: false, marcada: true })
    expect(proponer(palabras.join(' '))[0]).toMatchObject({ texto: palabras.join(' '), larga: true, marcada: true })
    // Los números no cuentan como palabras, y solo la expresión lleva el aviso.
    expect(proponer(`${siete} 8 9`)[0]?.larga).toBe(false)
    expect(proponer(palabras.join(' ')).filter((p) => p.larga)).toHaveLength(1)
  })
})

describe('proponer, con entradas difíciles', () => {
  it('con las tildes aparte (NFD) da lo mismo, con las tildes juntas', () => {
    const texto = 'Corazón pingüino, señales: ÁRBOL ñandú'
    expect(proponer(texto.normalize('NFD'))).toEqual(proponer(texto))
    expect(corto(texto)).toEqual(['Corazón pingüino, señales: ÁRBOL ñandú', 'Corazón', 'pingüino', 'señales', 'ÁRBOL', 'ñandú', 'pingüinos', 'señal'])
  })

  it('los caracteres que no se ven no cambian nada', () => {
    expect(proponer('\ufefftesti\u00adgos\u200b \u2066ocu\u200dlares\u2069')).toEqual(proponer('testigos oculares'))
  })

  it('lo que no separa palabras al partirlas tampoco hace otro término', () => {
    // Todo carácter que partir() no ve dentro de una palabra lo quita también la clave del término.
    const distintos: string[] = []
    for (let cp = 1; cp <= 0x10ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue
      const c = String.fromCodePoint(cp)
      const trozos = partir(`la${c}go`)
      const sola = trozos.length === 1 && trozos[0]?.clase === 'palabra'
      // Una letra o una tilde sí se ven y cambian la palabra; los códigos sin asignar todavía no son nada.
      if (sola && !/[\p{L}\p{M}\p{Cn}]/u.test(c) && claveDeTermino(`la${c}go`) !== 'lago') distintos.push(`U+${cp.toString(16)}`)
    }
    expect(distintos).toEqual([])
  })

  it('al revés: lo que quita la clave del término tampoco parte una palabra en dos', () => {
    const sola = proponer('lago')
    const distintos: string[] = []
    let mirados = 0
    for (let cp = 1; cp <= 0x10ffff; cp++) {
      const c = String.fromCodePoint(cp)
      if (!/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(c) || claveDeTermino(`la${c}go`) !== 'lago') continue
      mirados++
      if (JSON.stringify(proponer(`la${c}go`)) !== JSON.stringify(sola)) distintos.push(`U+${cp.toString(16)}`)
    }
    expect(mirados).toBeGreaterThan(4000)
    expect(distintos).toEqual([])
  })

  it('con las letras pegadas en un solo carácter da lo mismo que con ellas sueltas', () => {
    expect(proponer('con\ufb01anza \ufb02ores')).toEqual(proponer('confianza flores'))
  })

  it('espacios raros y saltos de línea: uno sencillo', () => {
    expect(proponer('testigos\u00a0\u2003oculares')).toEqual(proponer('testigos oculares'))
    expect(proponer('\r\ntestigos\n\toculares\n')).toEqual(proponer('testigos oculares'))
  })

  it('con cualquier texto: en su orden, ninguna repetida, todas limpias, las sin marcar con su motivo y sin romper parejas', () => {
    const piezas = ['lago', 'Lagos', 'altar', 'altares', 'él', 'el', 'de', 'corazón', 'corazo\u0301n', '7', ',', '—', '-', '’', '\u200b', '\u00a0', ' ', ' ', ' ', '\n', 'Ñ', 'ñ', '\ud83d\ude00', '\ud83d', '(', ')', '(', ')', '\u3164']
    const soloPalabras = (texto: string): string[] => partir(limpiarTermino(texto)).filter((t) => t.clase === 'palabra').map((t) => t.texto)
    /** Los paréntesis que quedan al ir quitando los que van en pareja. */
    function sinPareja(texto: string): number {
      let resto = texto.replace(/[^()]/g, '')
      while (resto.includes('()')) resto = resto.replaceAll('()', '')
      return resto.length
    }
    let semilla = 11
    const azar = (n: number) => (semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0) % n
    for (let i = 0; i < 2000; i++) {
      const texto = Array.from({ length: azar(12) }, () => piezas[azar(97) % piezas.length]).join('')
      const lista = proponer(texto)
      const palabras = soloPalabras(texto)
      const deClase = (clase: Propuesta['clase']): Propuesta[] => lista.filter((p) => p.clase === clase)
      const [expresiones, sueltas, formas] = [deClase('expresion'), deClase('palabra'), deClase('otra-forma')]
      expect(lista, texto).toEqual([...expresiones, ...sueltas, ...formas])
      expect(new Set(lista.map((p) => claveDeTermino(p.texto))).size, texto).toBe(lista.length)
      for (const p of lista) expect([p.texto, p.marcada, p.de === null], texto).toEqual([limpiarTermino(p.texto), p.motivo === null, p.clase !== 'otra-forma'])
      // Con dos palabras o más hay una expresión, con esas mismas palabras y sin más paréntesis sueltos que los que ya había.
      expect(expresiones, texto).toHaveLength(palabras.length > 1 ? 1 : 0)
      for (const { texto: expresion } of expresiones) {
        expect(soloPalabras(expresion), texto).toEqual(palabras)
        expect(sinPareja(expresion), texto).toBeLessThanOrEqual(sinPareja(texto))
      }
      // Cada otra forma sale de una de las palabras, y van en el orden de ellas.
      const sitios = formas.map((p) => sueltas.findIndex((palabra) => palabra.texto === p.de))
      expect(sitios.every((sitio, j) => sitio > (sitios[j - 1] ?? -1)), texto).toBe(true)
    }
  })

  it('un texto de 100 000 caracteres no la atasca', () => {
    const inicio = performance.now()
    expect(proponer('testigos oculares '.repeat(5_600))).toHaveLength(5)
    expect(proponer('a'.repeat(100_000))).toHaveLength(2)
    expect(proponer(', '.repeat(50_000))).toEqual([])
    expect(proponer('lago ('.repeat(14_000) + ')'.repeat(14_000))[0]?.texto).toBe('lago '.repeat(14_000).trim())
    const distintas = Array.from({ length: 12_000 }, (_, i) => `la${[...String(i)].map((c) => 'bcdfglmnrs'[Number(c)]).join('a')}o`).join(' ')
    expect(distintas.length).toBeGreaterThan(100_000)
    expect(proponer(distintas).length).toBeGreaterThan(20_000)
    expect(performance.now() - inicio).toBeLessThan(3000)
  })
})

describe('clasificar: qué pasa con los términos que ya hay', () => {
  const v = (versiculo: string): Ref => ({ libro: 'ficticio-a', capitulo: 1, versiculo })
  const existente = (id: string, nombre: string, mas: Partial<TerminoExistente> = {}): TerminoExistente => ({ id, nombre, enPapelera: false, ...mas })
  /** La situación de un solo texto. */
  const situacion = (texto: string, existentes: readonly TerminoExistente[], versiculo?: Ref) => clasificar([{ texto }], existentes, versiculo)[0]?.situacion

  it('uno que no está es nuevo', () => {
    expect(situacion('lago', [])).toEqual({ caso: 'nuevo' })
    expect(situacion('lago', [existente('t1', 'lagos'), existente('t2', 'el lago')])).toEqual({ caso: 'nuevo' })
  })

  it('uno que ya está da su identificador; no cuentan ni las mayúsculas ni lo que no se ve', () => {
    for (const texto of ['Lago Azul', 'lago azul', 'LAGO  AZUL', 'la\u00adgo\u00a0azul\u200b']) expect(situacion(texto, [existente('t0', 'lago'), existente('t1', 'Lago azul')]), texto).toEqual({ caso: 'existe', id: 't1' })
    expect(situacion('corazo\u0301n', [existente('t1', 'Corazón')])).toEqual({ caso: 'existe', id: 't1' })
    expect(situacion('corazón', [existente('t1', 'CORAZO\u0301N\ufeff')])).toEqual({ caso: 'existe', id: 't1' })
  })

  it('si ya tiene ese versículo, lo dice; solo si se pregunta por uno', () => {
    const lago = existente('t1', 'lago', { versiculos: [v('3'), v('3a'), { libro: '2-ficticio-c', capitulo: 1, versiculo: '5' }] })
    expect(situacion('lago', [lago], v('3a'))).toEqual({ caso: 'ya-en-el-versiculo', id: 't1' })
    expect(situacion('lago', [lago], v('5'))).toEqual({ caso: 'existe', id: 't1' })
    expect(situacion('lago', [lago], { ...v('3'), capitulo: 2 })).toEqual({ caso: 'existe', id: 't1' })
    expect(situacion('lago', [lago])).toEqual({ caso: 'existe', id: 't1' })
    expect(situacion('lago', [existente('t1', 'lago')], v('3'))).toEqual({ caso: 'existe', id: 't1' })
  })

  it('si en ese versículo solo está como «otra forma» y ahora se escribe tal cual, lo dice: hay algo que apuntar', () => {
    const lago = existente('t1', 'lago', { versiculos: [{ ...v('3'), enOtraForma: true }] })
    const caso = (clase: Propuesta['clase'], existentes = [lago]) => clasificar([{ texto: 'lago', clase }], existentes, v('3'))[0]?.situacion
    expect(caso('palabra')).toEqual({ caso: 'ahi-en-otra-forma', id: 't1' })
    expect(situacion('lago', [lago], v('3'))).toEqual({ caso: 'ahi-en-otra-forma', id: 't1' }) // lo escrito a mano, sin clase, es tal cual
    // Como «otra forma» ya está apuntado, y con los dos apuntes manda «tal cual»: no hay nada que hacer.
    expect(caso('otra-forma')).toEqual({ caso: 'ya-en-el-versiculo', id: 't1' })
    const losDos = existente('t1', 'lago', { versiculos: [{ ...v('3'), enOtraForma: true }, v('3')] })
    expect(caso('palabra', [losDos])).toEqual({ caso: 'ya-en-el-versiculo', id: 't1' })
    // En otro versículo no cuenta. De dos iguales, el que ya está ahí tal cual va antes que el que está en otra forma.
    expect(situacion('lago', [lago], v('4'))).toEqual({ caso: 'existe', id: 't1' })
    expect(caso('palabra', [lago, existente('t2', 'Lago', { versiculos: [v('3')] })])).toEqual({ caso: 'ya-en-el-versiculo', id: 't2' })
    expect(caso('palabra', [existente('t0', 'LAGO'), lago])).toEqual({ caso: 'ahi-en-otra-forma', id: 't1' })
  })

  it('si solo cambia la tilde, da los que se le parecen, con su nombre, para preguntar si es el mismo', () => {
    const existentes = [existente('t1', 'Público'), existente('t2', 'lago'), existente('t3', 'publicó')]
    expect(situacion('publico', existentes)).toEqual({ caso: 'solo-la-tilde', parecidos: [{ id: 't1', nombre: 'Público' }, { id: 't3', nombre: 'publicó' }] })
    expect(situacion('publicó', [existente('t1', 'público')])).toEqual({ caso: 'solo-la-tilde', parecidos: [{ id: 't1', nombre: 'público' }] })
    expect(situacion('pinguino', [existente('t1', 'pingüino')])).toMatchObject({ caso: 'solo-la-tilde' })
    // La eñe no es una ene con tilde, y el que ya está igual manda sobre el que se parece.
    expect(situacion('ano', [existente('t1', 'año')])).toEqual({ caso: 'nuevo' })
    expect(situacion('publicó', existentes)).toEqual({ caso: 'existe', id: 't3' })
  })

  it('si está en la papelera, lo dice; pero uno vivo igual manda, esté antes o después', () => {
    const borrado = existente('t1', 'Lago', { enPapelera: true, versiculos: [v('3')] })
    const vivo = existente('t2', 'lago')
    expect(situacion('lago', [borrado], v('3'))).toEqual({ caso: 'en-la-papelera', id: 't1' })
    expect(situacion('lago', [borrado, vivo], v('3'))).toEqual({ caso: 'existe', id: 't2' })
    expect(situacion('lago', [vivo, borrado], v('3'))).toEqual({ caso: 'existe', id: 't2' })
  })

  it('uno de la papelera que solo se parece no cuenta; el igual de la papelera va antes que uno vivo parecido', () => {
    expect(situacion('publico', [existente('t1', 'público', { enPapelera: true })])).toEqual({ caso: 'nuevo' })
    expect(situacion('publico', [existente('t1', 'público', { enPapelera: true }), existente('t2', 'publicó')])).toEqual({ caso: 'solo-la-tilde', parecidos: [{ id: 't2', nombre: 'publicó' }] })
    expect(situacion('publico', [existente('t1', 'público'), existente('t2', 'publico', { enPapelera: true })])).toEqual({ caso: 'en-la-papelera', id: 't2' })
  })

  it('si hay dos iguales (creados en dos aparatos), manda el que ya tiene el versículo; si no, el primero', () => {
    const uno = existente('t1', 'lago', { versiculos: [v('2')] })
    const otro = existente('t2', 'Lago', { versiculos: [v('3')] })
    expect(situacion('lago', [uno, otro], v('3'))).toEqual({ caso: 'ya-en-el-versiculo', id: 't2' })
    expect(situacion('lago', [uno, otro], v('4'))).toEqual({ caso: 'existe', id: 't1' })
  })

  it('de dos filas iguales, la segunda es repetida: las mayúsculas y lo que no se ve no cuentan; las tildes, sí', () => {
    const casos = (...textos: string[]): string[] => clasificar(textos.map((texto) => ({ texto })), [existente('t1', 'lago')]).map((c) => c.situacion.caso)
    expect(casos('testigos', 'Testigos', 'testigo', 'tes\u00adtigos ')).toEqual(['nuevo', 'repetida', 'nuevo', 'repetida'])
    expect(casos('Lago', 'lago')).toEqual(['existe', 'repetida'])
    expect(casos('corazón', 'Corazo\u0301n')).toEqual(['nuevo', 'repetida'])
    expect(casos('publicó', 'público')).toEqual(['nuevo', 'nuevo'])
  })

  it('una fila sin ninguna palabra no es nada que crear, aunque haya dos', () => {
    for (const vacia of ['', '  ', '\u200b', '¿?', '12', '«3»']) {
      expect(clasificar([{ texto: vacia }, { texto: vacia }], []).map((c) => c.situacion), JSON.stringify(vacia)).toEqual([{ caso: 'sin-palabras' }, { caso: 'sin-palabras' }])
    }
    expect(situacion('3 lagos', [])).toEqual({ caso: 'nuevo' })
  })

  it('añade la situación a cada propuesta, en su orden y sin tocar lo demás', () => {
    const propuestas = proponer('testigos oculares')
    const existentes = [existente('t1', 'Testigo'), existente('t2', 'oculares', { enPapelera: true })]
    const antes = structuredClone({ propuestas, existentes })
    const clasificadas = clasificar(propuestas, existentes, v('2'))
    expect(clasificadas.map((c) => c.situacion.caso)).toEqual(['nuevo', 'nuevo', 'en-la-papelera', 'existe', 'nuevo'])
    expect(clasificadas.map(({ situacion: _situacion, ...propia }) => propia)).toEqual(propuestas)
    expect({ propuestas, existentes }).toEqual(antes)
  })

  it('repetir lo mismo no crea nada: después de crearlos, todos están ya en el versículo', () => {
    const creados = proponer('testigos oculares').map((p, i) => existente(`t${i}`, p.texto, { versiculos: [v('2')] }))
    expect(clasificar(proponer('Testigos OCULARES'), creados, v('2')).map((c) => c.situacion)).toEqual([
      { caso: 'ya-en-el-versiculo', id: 't0' }, { caso: 'ya-en-el-versiculo', id: 't1' }, { caso: 'ya-en-el-versiculo', id: 't2' },
    ])
    expect(clasificar(proponer('testigos oculares'), creados, v('2')).map((c) => c.situacion)).toEqual(creados.map((t) => ({ caso: 'ya-en-el-versiculo', id: t.id })))
  })
})

describe('el recuadro de paso: las palabras que se tocan en un texto pegado', () => {
  const FRASE = 'La rana azul, verde y gris-perla mira «el lago» de cartón; l’astro (de papel) no.'

  /** Toca esas palabras (la primera vez que salen) y devuelve lo que se propondría. */
  function toca(texto: string, ...palabras: string[]): string[] {
    const trozos = partir(texto)
    return juntarTocadas(texto, palabras.map((p) => trozos.find((t) => t.texto === p) ?? expect.fail(`«${p}» no está en el texto`)))
  }

  it('una palabra suelta es ella misma', () => {
    expect(toca(FRASE, 'lago')).toEqual(['lago'])
  })

  it('dos seguidas forman expresión si entre ellas solo hay espacios, un guion o un apóstrofo', () => {
    expect(toca(FRASE, 'rana', 'azul')).toEqual(['rana azul'])
    expect(toca(FRASE, 'gris', 'perla')).toEqual(['gris-perla'])
    expect(toca(FRASE, 'l', 'astro')).toEqual(['l’astro'])
    for (const union of [' ', '\u00a0', '  ', '\n', '-', '\u2010', '\u2011', ' - ', '\'', '’', '\u02bc', '\u200b \u200b', '\u200b-\u200b']) {
      expect(toca(`mapa${union}roto`, 'mapa', 'roto'), JSON.stringify(union)).toEqual([limpiarTermino(`mapa${union}roto`)])
    }
  })

  it('una coma, o cualquier otro signo, la corta', () => {
    expect(toca(FRASE, 'azul', 'verde')).toEqual(['azul', 'verde'])
    expect(toca(FRASE, 'mira', 'el')).toEqual(['mira', 'el'])
    expect(toca(FRASE, 'lago', 'de')).toEqual(['lago', 'de'])
    expect(toca(FRASE, 'cartón', 'l')).toEqual(['cartón', 'l'])
    for (const corte of [',', ', ', '. ', '; ', ': ', '/', '…', ' … ', ' – ', '—', '«', '» ', ' (', ') ', ' "', '" ', '--', ' -- ', '-’', '·', '_', '\u00b4', ' 7 ', '7']) {
      expect(toca(`mapa${corte}roto`, 'mapa', 'roto'), JSON.stringify(corte)).toEqual(['mapa', 'roto'])
    }
  })

  it('la comilla de cierre no es un apóstrofo: el apóstrofo va pegado a las dos palabras', () => {
    for (const corte of ['’ ', ' ’', ' ’ ', '\' ', ' \'']) expect(toca(`‘mapa${corte}roto`, 'mapa', 'roto'), JSON.stringify(corte)).toEqual(['mapa', 'roto'])
  })

  it('si entre las dos hay una palabra sin tocar, no van seguidas', () => {
    expect(toca(FRASE, 'La', 'azul')).toEqual(['La', 'azul'])
    expect(toca(FRASE, 'verde', 'gris')).toEqual(['verde', 'gris'])
    expect(toca(FRASE, 'verde', 'y', 'gris', 'perla', 'mira')).toEqual(['verde y gris-perla mira'])
  })

  it('salen en el orden del texto, se toquen en el que se toquen, y tocar dos veces la misma no la repite', () => {
    expect(toca(FRASE, 'papel', 'azul', 'rana', 'rana', 'lago')).toEqual(['rana azul', 'lago', 'papel'])
  })

  it('las mismas palabras en otro sitio del texto son otras', () => {
    const texto = 'nube, nube nube'
    const [a, , b, c] = partir(texto)
    expect(juntarTocadas(texto, [a!, b!, c!])).toEqual(['nube', 'nube nube'])
  })

  it('un signo o un número no cuentan como palabras tocadas', () => {
    const texto = 'mapa 7 roto, no'
    expect(juntarTocadas(texto, partir(texto))).toEqual(['mapa', 'roto', 'no'])
    expect(juntarTocadas('7, 8', partir('7, 8'))).toEqual([])
    expect(juntarTocadas(texto, [])).toEqual([])
  })

  it('sin caracteres que no se ven y con las tildes juntas, como cualquier término', () => {
    const texto = 'ma\u00adpa\u00a0de carto\u0301n'
    expect(juntarTocadas(texto, partir(texto))).toEqual(['mapa de cartón'])
  })

  it('un texto pegado de 100 000 caracteres, todo tocado, no la atasca', () => {
    const texto = 'mapa roto, '.repeat(9_100)
    const inicio = performance.now()
    expect(juntarTocadas(texto, partir(texto))).toHaveLength(9_100)
    expect(performance.now() - inicio).toBeLessThan(2000)
  })
})
