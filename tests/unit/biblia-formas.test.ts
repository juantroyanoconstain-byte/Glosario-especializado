/**
 * La regla de «la otra forma»: el plural de una palabra en singular y el singular de una en plural.
 *
 * La regla mira solo cómo termina la palabra, así que a veces calla pudiendo proponer y a veces se equivoca. Aquí está
 * escrito también eso, con su nombre («silencio conocido», «fallo conocido»): no es lo que se quiere, es lo que hace hoy.
 * De la tabla del plan están todos; fuera de ella, unos cuantos ejemplos de cada clase, no todas las palabras en que falla.
 * Si un día cambia, estas pruebas lo dirán y habrá que corregir lo que se le cuenta al dueño.
 */
import { describe, expect, it } from 'vitest'
import { ARTICULOS_Y_PREPOSICIONES, CORRIENTES, otraForma, SIN_OTRA_FORMA } from '../../src/dominio/biblia/formas'

/** Lo que propone, como en la tabla del plan: «oculares?» si va sin marcar y «—» si no propone nada. */
function propone(palabra: string): string {
  const forma = otraForma(palabra)
  return forma ? forma.texto + (forma.segura ? '' : '?') : '—'
}

/** La tabla de 40 palabras del plan de la fase 1, entera y en su orden. */
const TABLA: readonly (readonly [palabra: string, propuesta: string])[] = [
  ['testigo', 'testigos'], ['testigos', 'testigo'], ['ocular', 'oculares?'], ['oculares', 'ocular'],
  ['palabra', 'palabras'], ['cielos', 'cielo'], ['corazón', 'corazones'], ['corazones', 'corazón'],
  ['nación', 'naciones'], ['luz', 'luces'], ['voces', 'voz'], ['raíces', 'raíz'],
  ['señal', 'señales'], ['ángeles', 'ángel'], ['fiel', 'fieles'], ['ciudad', 'ciudades'],
  ['verdades', 'verdad'], ['virtud', 'virtudes'], ['pastores', 'pastor'], ['temor', 'temores'],
  ['hombres', 'hombre'], ['noches', 'noche'], ['jóvenes', 'joven'], ['joven', '—'],
  ['vírgenes', 'virgen'], ['orden', '—'], ['pan', 'panes?'], ['panes', 'pan'],
  ['mujer', 'mujeres?'], ['altar', 'altares?'], ['mes', '—'], ['dioses', '—'],
  ['rey', 'reyes'], ['leyes', 'ley'], ['sedes', 'sed'], ['dulces', 'dulce'],
  ['clases', '—'], ['crisis', '—'], ['dijo', 'dijos'], ['escribir', 'escribires?'],
]

/** De esas 40, las que calla pudiendo proponer, y lo que podría proponer. */
const CALLA = new Map([['joven', 'jóvenes'], ['orden', 'órdenes'], ['mes', 'meses'], ['dioses', 'dios'], ['clases', 'clase']])

/** De esas 40, las que falla, y lo que sería lo correcto. Los verbos no tienen otra forma: la regla no los distingue. */
const FALLA = new Map([['sedes', 'sede'], ['dijo', '—'], ['escribir', '—']])

describe('la tabla de 40 palabras del plan', () => {
  for (const [palabra, propuesta] of TABLA) {
    const titulo = CALLA.has(palabra)
      ? `silencio conocido: de «${palabra}» no propone nada, y podría proponer «${CALLA.get(palabra)}»`
      : FALLA.has(palabra)
        ? `fallo conocido: ${palabra} → ${propuesta} (lo correcto: ${FALLA.get(palabra)})`
        : `${palabra} → ${propuesta}`
    it(titulo, () => {
      expect(propone(palabra)).toBe(propuesta)
      // Que nadie apunte como fallo o silencio algo que ya está bien.
      expect(propuesta).not.toBe(CALLA.get(palabra) ?? FALLA.get(palabra))
    })
  }

  it('son 40: 32 bien, 5 calla y 3 falla, una de ellas sin marcar', () => {
    const palabras = TABLA.map(([palabra]) => palabra)
    expect(new Set(palabras).size).toBe(40)
    expect(palabras.filter((p) => !CALLA.has(p) && !FALLA.has(p))).toHaveLength(32)
    expect(palabras.filter((p) => CALLA.has(p) && propone(p) === '—')).toHaveLength(5)
    expect(palabras.filter((p) => FALLA.has(p)).map(propone)).toEqual(['sed', 'dijos', 'escribires?'])
  })
})

describe('cada fila de la regla', () => {
  /** «monte → montes, …»: cada palabra con lo que se propone de ella. */
  function comprueba(ejemplos: string): void {
    const pares = ejemplos.split(', ').map((ejemplo) => ejemplo.split(' → '))
    expect(pares.map(([palabra]) => `${palabra} → ${propone(palabra!)}`)).toEqual(pares.map((par) => par.join(' → ')))
  }

  it('acaba en -a, -e, -o o -u: añade una s', () => {
    comprueba('lámpara → lámparas, monte → montes, tesoro → tesoros, espíritu → espíritus, mundo → mundos, lindo → lindos, cementerio → cementerios, mandolina → mandolinas')
  })
  it('acaba en -z, o en vocal + ces: una por la otra', () => {
    comprueba('cruz → cruces, cruces → cruz, feliz → felices, felices → feliz, peces → pez, maíces → maíz')
  })
  it('acaba en vocal + l, -or, -dad, -tad, -ud o vocal + y: añade -es', () => {
    comprueba('árbol → árboles, baúl → baúles, señor → señores, humildad → humildades, voluntad → voluntades, salud → saludes, ley → leyes, buey → bueyes, cuy → cuyes')
  })
  it('acaba en -ón o -ín: añade -es y pierde la tilde', () => {
    comprueba('perdón → perdones, bendición → bendiciones, jardín → jardines, guión → guiones, judión → judiones, soldadín → soldadines')
  })
  it('acaba en -as o -os: quita la s', () => {
    comprueba('ovejas → oveja, caminos → camino, días → día, famosos → famoso, animosos → animoso')
    comprueba('últimos → último, próximos → próximo, décimos → décimo, máximos → máximo, íntimos → íntimo')
  })
  it('acaba en -es tras vocal + n, l, r o y, o en -ades, -edes o -udes: quita -es y ajusta la tilde', () => {
    comprueba('imágenes → imagen, órdenes → orden, gérmenes → germen, volúmenes → volumen, bienes → bien, dones → don, trenes → tren')
    comprueba('leones → león, jardines → jardín, capitanes → capitán, almacenes → almacén, atunes → atún, canciones → canción')
    comprueba('árboles → árbol, baúles → baúl, soles → sol, lugares → lugar, mártires → mártir, bueyes → buey, voluntades → voluntad, paredes → pared, saludes → salud')
  })
  it('donde dice «vocal» vale cualquiera, con tilde o sin ella (palabras inventadas)', () => {
    for (const v of 'aeiouáéíóú') {
      comprueba(`tam${v}l → tam${v}les, tam${v}y → tam${v}yes`)
      comprueba(`tam${v}ces → tam${v}z, tam${v}les → tam${v}l, tam${v}res → tam${v}r, tam${v}yes → tam${v}y`)
    }
  })
  it('las demás que acaban en -es: quita la s', () => {
    comprueba('montes → monte, padres → padre, calles → calle, torres → torre, nobles → noble, grandes → grande, llaves → llave, lances → lance')
  })
  it('acaba en -ar, -er o -ir, o es de una sílaba y acaba en -n: añade -es, sin marcar', () => {
    comprueba('lugar → lugares?, poder → poderes?, mártir → mártires?, fin → fines?, bien → bienes?, tren → trenes?, guion → guiones?')
  })

  it.each([
    ['mayúscula inicial: un nombre propio', 'Testigo Testigos Ángeles Ñandúes TESTIGOS'],
    ['vocal final con tilde', 'salió vendrá café rubí tabú'],
    ['-ses', 'frases meses toses'],
    ['-mente, -ando, -endo', 'claramente hablando viendo'],
    ['-amos, -emos', 'andamos íbamos vemos'],
    ['menos de 3 letras', 'fe as no'],
    ['una lista corta', 'lunes entonces gracias doce cuatro trece cuarenta'],
    ['otros finales', 'crisis virus jamás taxi capitán almacén belén atún pared reloj récord récords bíceps club oír están juntan ínterin'],
  ])('lo demás, nada: %s', (_motivo, palabras) => {
    for (const palabra of palabras.split(' ')) expect(otraForma(palabra), palabra).toBeNull()
  })
})

describe('fuera de la tabla', () => {
  it('calla también en -imos sin tilde, que casi siempre es un verbo: «vivimo» no existe', () => {
    for (const palabra of ['vivimos', 'dijimos', 'decimos']) expect(otraForma(palabra), palabra).toBeNull()
  })

  // Lo que cuesta no proponer «vivimo» ni «rubíe».
  it.each([['primos', 'primo'], ['racimos', 'racimo'], ['rubíes', 'rubí'], ['tabúes', 'tabú'], ['dios', 'dioses'], ['mies', 'mieses']])('silencio conocido: de «%s» no propone nada, y podría proponer «%s»', (palabra) => {
    expect(otraForma(palabra)).toBeNull()
  })

  it.each([
    // Un singular que acaba en -s: los más corrientes están en la lista corta, pero no todos.
    ['caos', 'cao', '—'], ['cosmos', 'cosmo', '—'], ['páncreas', 'páncrea', '—'],
    // Un plural en -es que pierde una letra de más o una de menos.
    ['aires', 'air', 'aire'], ['cofrades', 'cofrad', 'cofrade'], ['enlaces', 'enlaz', 'enlace'], ['índices', 'índiz', 'índice'],
    ['vides', 'vide', 'vid'], ['ataúdes', 'ataúde', 'ataúd'], ['clubes', 'clube', 'club'], ['relojes', 'reloje', 'reloj'],
    // La tilde.
    ['regímenes', 'regimen', 'régimen'], ['especímenes', 'especimen', 'espécimen'], ['carácter', 'carácteres?', 'caracteres'], ['caracteres', 'caracter', 'carácter'],
    // Un número compuesto: en la lista corta solo están los sencillos.
    ['dieciocho', 'dieciochos', '—'],
    // Un verbo: en la lista corta solo están los de una o dos sílabas que más estorban.
    ['tenía', 'tenías', '—'], ['quieres', 'quier', '—'], ['habla', 'hablas', '—'],
  ])('fallo conocido: %s → %s (lo correcto: %s)', (palabra, propuesta, correcto) => {
    expect(propone(palabra)).toBe(propuesta)
    expect(propuesta).not.toBe(correcto)
  })
})

describe('entradas difíciles', () => {
  it('con las tildes aparte (NFD) da lo mismo, y siempre las devuelve juntas', () => {
    for (const [palabra] of TABLA) {
      expect(otraForma(palabra.normalize('NFD')), palabra).toEqual(otraForma(palabra))
      const texto = otraForma(palabra.normalize('NFD'))?.texto ?? ''
      expect(texto).toBe(texto.normalize('NFC'))
    }
  })

  it('la ñ y la ü son letras como las demás', () => {
    expect(['niña', 'señores', 'riñón', 'riñones', 'pingüino', 'cigüeñas'].map(propone)).toEqual(['niñas', 'señor', 'riñones', 'riñón', 'pingüinos', 'cigüeña'])
  })

  it('lo que no es una palabra corriente en español no tiene otra forma', () => {
    for (const raro of ['', ' ', 'a', '—', '¿?', '12', '3a', 'testigo ocular', ' testigo', 'testigo\u200b', 'físico-químico', 'l’astro', 'çedilla', 'brrn', 'όνομα', '\ud83d']) {
      expect(otraForma(raro), JSON.stringify(raro)).toBeNull()
    }
  })

  it('las palabras de las tres listas no tienen otra forma', () => {
    for (const palabra of [...ARTICULOS_Y_PREPOSICIONES, ...CORRIENTES, ...SIN_OTRA_FORMA]) expect(otraForma(palabra), palabra).toBeNull()
  })

  it('una «palabra» de 100 000 letras no la atasca', () => {
    const inicio = performance.now()
    for (const larga of ['a'.repeat(100_000), 'gui'.repeat(33_333) + 'nes', 'b'.repeat(99_998) + 'es', 'ab'.repeat(50_000) + 'r']) otraForma(larga)
    expect(performance.now() - inicio).toBeLessThan(1000)
  })
})

describe('las listas de palabras', () => {
  const LISTAS = { ARTICULOS_Y_PREPOSICIONES, CORRIENTES, SIN_OTRA_FORMA }

  it('los artículos y las preposiciones son estos 30, escritos aquí a mano', () => {
    const treinta = 'el la los las lo un una unos unas al del a ante bajo con contra de desde durante en entre hacia hasta mediante para por según sin sobre tras'
    expect([...ARTICULOS_Y_PREPOSICIONES]).toEqual(treinta.split(' '))
  })

  it('son listas cerradas: quitar o añadir una palabra tiene que ser a propósito', () => {
    expect(Object.values(LISTAS).map((lista) => lista.size)).toEqual([30, 225, 40])
  })

  it.each([
    ['los relativos, como los interrogativos', 'que quien quienes cual cuales como cuando donde cuanto cuanta cuantos cuantas'],
    ['los demostrativos, también con la tilde que se les ponía antes', 'este esta estos estas éste ésta éstos éstas ése ésa ésos ésas aquél aquélla aquéllos aquéllas'],
    ['mismo, tal, ambos, varios, cualquiera y demás', 'mismo misma mismos mismas tal tales ambos ambas varios varias cualquier cualquiera demás'],
    ['los de cantidad', 'mucho mucha muchos muchas poco poca pocos pocas tanto tanta tantos tantas bastante bastantes demasiado demasiada demasiados demasiadas'],
    ['los adverbios de lugar', 'cerca lejos dentro fuera adentro afuera arriba abajo delante detrás adelante atrás encima debajo enfrente alrededor'],
    ['otros adverbios', 'casi sólo además incluso acaso pronto'],
  ])('entre las corrientes están %s', (_clase, palabras) => {
    expect(palabras.split(' ').filter((palabra) => !CORRIENTES.has(palabra))).toEqual([])
  })

  it('no se repite ninguna palabra, ni en una lista ni de una a otra, y todas están en minúsculas y con las tildes juntas', () => {
    const todas = Object.values(LISTAS).flatMap((lista) => [...lista])
    expect(new Set(todas).size).toBe(todas.length)
    for (const palabra of todas) expect(palabra).toMatch(/^[a-zñáéíóú]+$/)
  })

  it('las tildes cuentan: «el» es un artículo y «él» un pronombre; «té», «dé» y «sé» no están', () => {
    expect([ARTICULOS_Y_PREPOSICIONES.has('el'), ARTICULOS_Y_PREPOSICIONES.has('él'), CORRIENTES.has('él'), CORRIENTES.has('el')]).toEqual([true, false, true, false])
    for (const palabra of ['té', 'dé', 'sé']) for (const lista of Object.values(LISTAS)) expect(lista.has(palabra), palabra).toBe(false)
  })

  it('no están «bien», «mal», «mañana» ni «solo» sin tilde, que pueden ser lo que se busca; los verbos, solo entre las que no tienen otra forma', () => {
    for (const palabra of ['bien', 'mal', 'mañana', 'solo']) for (const lista of Object.values(LISTAS)) expect(lista.has(palabra), palabra).toBe(false)
    for (const verbo of ['hay', 'soy', 'eres', 'es', 'son']) expect(CORRIENTES.has(verbo) || ARTICULOS_Y_PREPOSICIONES.has(verbo), verbo).toBe(false)
  })
})
