/**
 * Nombres que se parecen: cuándo se avisa y cuándo no. La tabla se escribió antes que el programa, con nombres inventados y palabras
 * sueltas; donde la regla se equivoca está dicho con su nombre («aviso falso conocido», «silencio conocido»), y contado.
 */
import { describe, expect, it } from 'vitest'
import { otraForma } from '../../src/dominio/biblia/formas'
import { agruparRepetidas, claveDeParecido, crearParecidos, enQueCambian, textoDeCambios, type Cambio, type FichaConNombre } from '../../src/dominio/parecidos'
import { crearAzar } from './nucleo/banco/azar'

describe('la clave de parecido', () => {
  it('no distingue mayúsculas, tildes, espacios, guiones ni lo que no se ve', () => {
    const iguales = [
      'físico-químico', 'Físico-Químico', 'fisico-quimico', 'físico químico', '  físico   químico ', 'físicoquímico', 'físico – químico', 'físico\u2011químico',
      'físico\u2212químico', 'físico\u00a0químico', 'fí\u00adsico-quí\u200bmico', '\ufefffísico-químico', 'fi\u0301sico-qui\u0301mico', 'f\u2060ísico—químico',
    ]
    expect(new Set(iguales.map(claveDeParecido)).size).toBe(1)
    expect(claveDeParecido('conﬁanza')).toBe(claveDeParecido('confianza'))
  })

  it('distingue las palabras, la ñ, los signos y los números, también si son dos seguidos', () => {
    for (const [a, b] of [['año', 'ano'], ['lago', 'lagos'], ['Carta 1', 'Carta 2'], ['Carta 1 2', 'Carta 12'], ['1545-1563', '15451563'], ['lago', '¿lago?'], ['Papa II', 'Papa III']] as const) {
      expect(claveDeParecido(a), `${a} / ${b}`).not.toBe(claveDeParecido(b))
    }
  })
})

// ---------------------------------------------------------------------------
// La tabla
// ---------------------------------------------------------------------------

type Pareja = readonly [string, string]
/** Una en cada renglón, o varias con un punto entre medias. */
const parejas = (texto: string): Pareja[] => texto.trim().split(/\n| · /).map((pareja) => pareja.trim().split(' / ') as [string, string])

/** Lo mismo escrito de otra manera: cambia algo que no son las letras. */
const MISMAS_LETRAS: readonly Pareja[] = [
  ...parejas(`
    Papa Ficticio / papa ficticio
    Papa Ficticio / PAPA FICTICIO
    Papa Ficticio / Papa Fictício
    público / publicó
    físico-químico / físico químico
    físico-químico / físico–químico
    sinfín / sin fin
    pingüino / pinguino
    Carta a los Ficticios / «Carta a los Ficticios»
    C. S. Ficticio / C S Ficticio
    Ana O’Ficticia / Ana O'Ficticia
    Obra Ficticia: comentario / Obra Ficticia. Comentario
  `),
  ['Papa Ficticio', 'Papa   Ficticio'],
  ['testigo', 'testi\u00adgo'],
  ['testigo', '\ufefftestigo'],
  ['confianza', 'conﬁanza'],
  ['Autor Ficticio', 'Autor\u00a0Ficticio'],
]

/** Una sola letra de más, de menos, cambiada, o dos cambiadas de sitio. */
const ERRATAS = parejas(`
  Papa Ficticio / Papa Fictico
  Papa Ficticio / Papa Ficticcio
  Papa Ficticio / Papa Fictizio
  Papa Ficticio / Papa Ficitcio
  Papa Ficticio II / Papa Fictcio II
  testigo / tesitgo
  testigo / testiggo
  testigos oculares / testigos ocualres
  misericordia / misericorida
  misericordia / misericodia
  misericordia / miserocordia
  Encíclica / Encílica
  Exhortación ficticia / Exortación ficticia
  Homilía / Homillía
  Autor Inventado / Autor Imventado
  Concilio Ficticio I / Concilo Ficticio I
  Obra Ficticia 2 / Obra Ficitcia 2
  Carta a los Ficticios / Carta a los Fictcios
  montaña / montana
  barca / varca
  hermano / ermano
  zorro / sorro
  exceso / eceso
  ejército / egército
  paciencia / pasiencia
  sacerdote / sacerdorte
  Santa Inventada de Prueba / Santa Inventada de Prueva
  Tratado de las lámparas / Tratado de las lampraas
  Comentario inventado XXIII / Comentario invetado XXIII
  Revista Ficticia n. 12 / Revista Fictizia n. 12
  Elena Ficticia / Helena Ficticia
  Pablo Ficticio / Paulo Ficticio
  CARTA FICTICIA / CARTA FICTCIA
  Bautismo / Bautism · Sacramento / Sacrament · Milagro / Milagr · Evangelio / Evangeli · Homilía ficticia / Homilí ficticia
  Redentor / Redento · Vencedor / Vencedo · Humildad / Humidad
`)

const DISTINTAS = parejas(`
  Papa Ficticio II / Papa Ficticio III
  Papa Ficticio XXIII / Papa Ficticio XXVII
  Papa Ficticio XVIII / Papa Ficticio XVII
  Papa Ficticio xxiii / Papa Ficticio xxvii
  Papa Ficticio / Papa Ficticio II
  Obra Ficticia, tomo IV / Obra Ficticia, tomo VI
  Carta 1 / Carta 2
  Carta 1 2 / Carta 12
  Obra Ficticia 1998 / Obra Ficticia 1999
  EXPEDIENTE FICTICIO 12345 / EXPEDIENTE FICTICIO 12346
  Homilía del 3 de junio / Homilía del 3 de julio
  Lección sesenta / Lección setenta
  Lección cuatro / Lección cuarto
  Lección novena / Lección noventa
  Andrés Ficticio / Andrea Ficticio
  testigo / testigos
  testigos / testiga
  testigo / testiga
  testigos / testigas
  pastor / pastora
  monjes / monjas
  corazón / corazones
  luces / luz
  espíritu / espíritus
  testigo ocular / testigos oculares
  Juan Ficticio / Juana Ficticio
  escucha / escuchan
  escuchan / escuchar
  escuchar / escucha
  escuchad / escuchar
  escuchamos / escuchemos
  doctrina / doctrinal
  tercer / tercero
  lago / largo
  mar / mal
  fe / fea
  año / ano
  Carta de la Rana / Carta de las Rana
  Fray Inventado de la Casa / Fray Inventado de Casa
  CEF / CIF
  CELAF / CELAG
  Actas de la CELAF / Actas de la CELAG
  Autor Ficticio / Autor Inventado
  Carta a los Ficticios / Carta a los Inventados
  misericordia / miserciordai
  Papa Ficticio / Pappa Fictizio
  hombre / nombre
  hombre / hambre
  hombres / nombres
  pecado / pescado
  pecadores / pescadores
  oveja / oreja
  cielo / ciego
  camello / cabello
  espigas / espinas
  prójimo / próximo
  caridad / claridad
  siervo / ciervo
  Marta / María
  higuera / hoguera
  infierno / invierno
  tradición / traición
  fuente / puente
  templo / tiempo
  oración / ración
  sombra / sobra
  madera / manera
  lengua / legua
  médicos / medios
  pródigo / prodigio
  clamar / calmar
  profesor / profesora · león / leona · español / española · francés / francesa · andaluz / andaluza · primer / primero · algún / alguno · perdonar / perdonará
  salvado / salvador · sembrado / sembrador · perseguido / perseguidor · servido / servidor · tentado / tentador · acusado / acusador · consolado / consolador
  cuidado / cuidador · predicado / predicador · mediado / mediador · fundado / fundador · gobernado / gobernador · trabajado / trabajador
  vestido / vestidor · labrado / labrador · segado / segador · amado / amador · creado / creador
  maternidad / paternidad · maternal / paternal · materno / paterno · inmoral / inmortal · inmoralidad / inmortalidad · profesión / procesión
  vocación / votación · nación / noción · redención / retención · reducción / seducción · invención / intención · elección / erección · misión / omisión
  anunciación / enunciación · mediación / meditación · interior / inferior · anterior / interior · externo / eterno · eterno / etéreo · vencedor / vendedor
  adorar / adornar · tierra / tierna · salvo / calvo · sirvo / siervo · pecadora / pescadora · alegría / alergia · primacía / primicia
  castidad / cantidad · santidad / cantidad · caridad / calidad · carisma / crisma · cisma / crisma · credo / cerdo · ermita / eremita · jubileo / júbilo
  visita / vista · salud / saludo · gracia / Grecia · Ángelus / ángeles · Jacob / Jacobo · doctor / docto · publicano / publicado · mandato / mandado
`)

/** Lo que hoy sale mal. Si un día cambia, estas pruebas lo dirán, y habrá que corregir lo que se cuenta. */
const AVISOS_FALSOS = parejas(`
  ayuno / ayudo
  cuenta / cuesta
`)
const SILENCIOS = parejas(`
  virgen / virge
  mujer / muje
  Carlos Ficticio / Carlo Ficticio
  padre / pdre
  publicano / publican
`)

describe('la tabla de parejas', () => {
  const seAvisa = ([a, b]: Pareja) => enQueCambian(a, b) !== null

  it.each(MISMAS_LETRAS)('se avisa, solo está escrito de otra manera: %s / %s', (a, b) => {
    expect(enQueCambian(a, b)).not.toBeNull()
    expect(enQueCambian(a, b)).not.toContain('letra')
  })
  it.each(ERRATAS)('se avisa, parece una errata: %s / %s', (a, b) => {
    expect(enQueCambian(a, b)).toEqual(['letra'])
    expect(enQueCambian(b, a)).toEqual(['letra'])
  })
  it.each(DISTINTAS)('no se avisa: %s / %s', (a, b) => {
    expect(enQueCambian(a, b)).toBeNull()
    expect(enQueCambian(b, a)).toBeNull()
  })
  it.each(AVISOS_FALSOS)('aviso falso conocido, son dos palabras de verdad: %s / %s', (a, b) => {
    expect(enQueCambian(a, b)).toEqual(['letra'])
  })
  it.each(SILENCIOS)('silencio conocido: %s / %s', (a, b) => {
    expect(enQueCambian(a, b)).toBeNull()
  })

  it('sin ninguna repetida: 198 bien, 2 avisos falsos y 5 silencios', () => {
    const [si, no] = [[...MISMAS_LETRAS, ...ERRATAS, ...SILENCIOS], [...DISTINTAS, ...AVISOS_FALSOS]]
    const todas = [...si, ...no].map((p) => [...p].sort().join(' / '))
    expect(new Set(todas).size).toBe(todas.length)
    expect([si.length, no.length]).toEqual([63, 142])
    expect([si.filter(seAvisa).length, no.filter((p) => !seAvisa(p)).length]).toEqual([58, 140])
  })

  it('una palabra y su otra forma no se avisan nunca', () => {
    const palabras = 'testigo palabra corazón nación luz raíz señal ángel ciudad verdad pastor hombre noche joven árbol jardín león imagen monte tesoro espíritu montes torres ley'
    for (const palabra of palabras.split(' ')) {
      const otra = otraForma(palabra)?.texto
      if (otra !== undefined) expect(enQueCambian(palabra, otra), `${palabra} / ${otra}`).toBeNull()
    }
  })
})

describe('en qué cambian', () => {
  it('se dice todo lo que cambia, y solo eso', () => {
    const casos: [string, string, Cambio[] | null, string][] = [
      ['Papa Ficticio', 'Papa Ficticio', [], 'Se llaman igual.'],
      [' Papa Ficticio ', 'Papa Ficticio', [], 'Se llaman igual.'],
      ['testigo', 'testi\u00adgo', ['invisibles'], 'Se ven igual: solo cambia algo que no se ve.'],
      ['testigo falso', 'testigo\u00a0 falso', ['invisibles'], 'Se ven igual: solo cambia algo que no se ve.'],
      ['Papa Ficticio', 'papa ficticio', ['mayusculas'], 'Solo cambian las mayúsculas.'],
      ['público', 'publicó', ['tildes'], 'Solo cambian las tildes.'],
      ['Público', 'publico', ['mayusculas', 'tildes'], 'Solo cambian las mayúsculas y las tildes.'],
      ['físico-químico', 'físico químico', ['separacion'], 'Solo cambian los espacios o los guiones.'],
      ['Físico-Químico', 'fisico quimico', ['mayusculas', 'tildes', 'separacion'], 'Solo cambian las mayúsculas, las tildes y los espacios o los guiones.'],
      ['«Lago» azul', 'Lago azul', ['signos'], 'Solo cambian los signos.'],
      ['«Lago» azul', 'lago ázul', ['mayusculas', 'tildes', 'signos'], 'Solo cambian las mayúsculas, las tildes y los signos.'],
      ['testigo', 'tesitgo', ['letra'], 'Solo cambia una letra.'],
      ['testigo', 'lago', null, ''],
      ['', '', null, ''],
      ['', 'lago', null, ''],
      ['¿?', '¡!', null, ''],
    ]
    for (const [a, b, cambios, texto] of casos) {
      expect(enQueCambian(a, b), `${a} / ${b}`).toEqual(cambios)
      expect(enQueCambian(b, a), `${b} / ${a}`).toEqual(cambios)
      if (cambios) expect(textoDeCambios(cambios), `${a} / ${b}`).toBe(texto)
    }
  })
})

// ---------------------------------------------------------------------------
// Mientras se escribe
// ---------------------------------------------------------------------------

const fichas = (...nombres: string[]): FichaConNombre[] => nombres.map((nombre) => ({ id: nombre, nombre }))

describe('lo que ya hay parecido a lo que se escribe', () => {
  it('pregunta si es el mismo, sin decidir nada', () => {
    expect(crearParecidos(fichas('Papa Ficticio', 'Autora Inventada'))('Papa Fictico')).toEqual([
      { id: 'Papa Ficticio', nombre: 'Papa Ficticio', cambia: ['letra'], seguro: false, frase: 'Ya tienes «Papa Ficticio». ¿Es el mismo?' },
    ])
  })

  it('si es el mismo nombre no se pregunta: ya está', () => {
    const buscar = crearParecidos(fichas('Papa Ficticio'))
    for (const escrito of ['Papa Ficticio', '  papa  ficticio', 'PAPA FICTICIO', 'Papa\u00a0Fic\u00adticio']) {
      expect(buscar(escrito), escrito).toMatchObject([{ id: 'Papa Ficticio', seguro: true, frase: 'Ya tienes «Papa Ficticio».' }])
    }
  })

  it('si solo cambia una tilde se pregunta: pueden ser dos palabras', () => {
    expect(crearParecidos(fichas('publicó'))('público')).toMatchObject([{ cambia: ['tildes'], seguro: false, frase: 'Ya tienes «publicó». ¿Es el mismo?' }])
  })

  it('primero lo más parecido; después, por orden alfabético', () => {
    const nombres = ['testigos', 'tesstigo', 'testi-go', 'tesitgo', 'Testigo', 'téstigo', '¿testigo?', 'lago']
    const buscar = crearParecidos(nombres.map((nombre, i) => ({ id: `t${i}`, nombre })))
    expect(buscar('testigo').map((p) => p.nombre)).toEqual(['Testigo', 'téstigo', 'testi-go', '¿testigo?', 'tesitgo', 'tesstigo'])
  })

  it('también con palabras cortas, si solo cambian los signos', () => {
    expect(crearParecidos(fichas('«Lago» azul'))('lago azul')).toMatchObject([{ id: '«Lago» azul', cambia: ['mayusculas', 'signos'], seguro: false }])
  })

  it('no se compara consigo misma, ni dice dos veces la que se encuentra por dos nombres', () => {
    const buscar = crearParecidos([{ id: 't1', nombre: 'testigo' }, { id: 't1', nombre: 'tesitgo' }, { id: 't2', nombre: 'testiggo' }])
    expect(buscar('testigo').map((p) => [p.id, p.nombre])).toEqual([['t1', 'testigo'], ['t2', 'testiggo']])
    expect(buscar('testigo', { salvo: 't1' }).map((p) => p.id)).toEqual(['t2'])
  })

  it('sin nada escrito, nada', () => {
    const buscar = crearParecidos(fichas('lago', '', ' '))
    for (const nada of ['', '  ', '\u200b']) expect(buscar(nada)).toEqual([])
  })

  it('un documento es su título y su autor', () => {
    const buscar = crearParecidos([
      { id: 'o1', nombre: 'Obra Ficticia', autor: 'Autor Ficticio' },
      { id: 'o2', nombre: 'Obra Ficticia', autor: 'Autora Inventada' },
      { id: 'o3', nombre: 'Obra Ficticia', autor: '' },
    ])
    const ids = (nombre: string, autor?: string) => buscar(nombre, { autor }).map((p) => p.id)
    // Mientras no se sabe el autor, cualquiera de las tres.
    expect(ids('Obra Ficticia').sort()).toEqual(['o1', 'o2', 'o3'])
    expect(ids('Obra Ficticia', '').sort()).toEqual(['o1', 'o2', 'o3'])
    // Con autor: las suyas y la que no lo tiene puesto.
    expect(ids('Obra Ficticia', 'Autor Ficticio')).toEqual(['o1', 'o3'])
    expect(ids('Obra Ficticia', 'Otro Cualquiera')).toEqual(['o3'])
    // Una sola errata en total, entre el título y el autor.
    expect(ids('Obra Ficticia', 'Autor Fictizio')).toEqual(['o3', 'o1'])
    expect(ids('Obra Fictizia', 'Autor Ficticio')).toEqual(['o1', 'o3'])
    expect(ids('Obra Fictizia', 'Autor Fictizio')).toEqual(['o3'])
  })

  it('de un documento se dice de quién es, o que no lo tiene puesto; y solo es el mismo si también lo es su autor', () => {
    const buscar = crearParecidos([{ id: 'o1', nombre: 'Obra Ficticia', autor: 'Autor Ficticio' }, { id: 'o3', nombre: 'Obra Ficticia', autor: '' }])
    expect(buscar('obra ficticia', { autor: 'autor ficticio' }).map((p) => [p.seguro, p.frase])).toEqual([
      [true, 'Ya tienes «Obra Ficticia», de Autor Ficticio.'],
      [false, 'Ya tienes «Obra Ficticia», sin autor. ¿Es el mismo?'],
    ])
    expect(buscar('Obra Ficticia').map((p) => [p.seguro, p.frase])).toEqual([
      [true, 'Ya tienes «Obra Ficticia», sin autor.'],
      [false, 'Ya tienes «Obra Ficticia», de Autor Ficticio. ¿Es el mismo?'],
    ])
  })

  it('encuentra una errata en cualquier sitio, también en una palabra corta y sola', () => {
    for (const nombre of ['barca', 'testigo', 'barca azul', 'la barca']) {
      const buscar = crearParecidos(fichas(nombre))
      let erratas = 0
      for (let i = 0; i < nombre.length; i++) {
        const [antes, letra, despues] = [nombre.slice(0, i), nombre.charAt(i), nombre.slice(i + 1)]
        for (const escrito of [antes + despues, `${antes}x${despues}`, `${antes}x${letra}${despues}`, antes + despues.charAt(0) + letra + despues.slice(1)]) {
          if (!enQueCambian(nombre, escrito)?.includes('letra')) continue
          erratas++
          expect(buscar(escrito).map((p) => p.id), escrito).toEqual([nombre])
        }
      }
      expect(erratas, nombre).toBeGreaterThan(12)
    }
  })

  it('por índice encuentra lo mismo que comparando uno por uno', () => {
    const PALABRAS = ['papa', 'ficticio', 'fictizio', 'ficitcio', 'ficticcio', 'fictico', 'ficticios', 'testigo', 'tesitgo', 'testiggo', 'tetigo', 'téstigo', 'Testigo', 'lago', 'II', 'III', 'XXIII', 'XXVII', '1', '2', 'de', 'la', 'del', 'pecador', 'pescador']
    const az = crearAzar(20261231)
    const unNombre = () => Array.from({ length: 1 + az.entero(3) }, () => az.elige(PALABRAS)).join(az.elige([' ', ' ', '-', '  ', '. ']))
    let encontradas = 0
    for (let vez = 0; vez < 60; vez++) {
      const todas = Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, nombre: unNombre() }))
      const buscar = crearParecidos(todas)
      for (let i = 0; i < 20; i++) {
        const escrito = unNombre()
        const unaAUna = todas.filter((t) => enQueCambian(escrito, t.nombre) !== null).map((t) => t.id)
        expect(buscar(escrito).map((p) => p.id).sort(), escrito).toEqual(unaAUna.sort())
        encontradas += unaAUna.length
      }
    }
    expect(encontradas).toBeGreaterThan(500)
  })
})

// ---------------------------------------------------------------------------
// Las que ya están repetidas
// ---------------------------------------------------------------------------

describe('los grupos de repetidas', () => {
  const lista = (...cosas: (string | [string, string])[]) =>
    cosas.map((cosa, i) => (typeof cosa === 'string' ? { id: `x${i}`, nombre: cosa, creadoEn: i } : { id: `x${i}`, nombre: cosa[0], autor: cosa[1], creadoEn: i }))

  it('las que se llaman igual son seguras; las que solo cambian en tildes, espacios o guiones, posibles', () => {
    expect(agruparRepetidas(lista('publicó', 'Lago', 'Público', 'físico químico', 'lago', 'fisico-quimico', 'rana'))).toEqual([
      { nombre: 'Lago', ids: ['x1', 'x4'], seguro: true, porque: 'Solo cambian las mayúsculas.' },
      { nombre: 'físico químico', ids: ['x3', 'x5'], seguro: false, porque: 'Solo cambian las tildes y los espacios o los guiones.' },
      { nombre: 'publicó', ids: ['x0', 'x2'], seguro: false, porque: 'Solo cambian las mayúsculas y las tildes.' },
    ])
  })

  it('por qué, también cuando no se ve', () => {
    expect(agruparRepetidas(lista('lago', 'lago'))).toMatchObject([{ seguro: true, porque: 'Se llaman igual.' }])
    expect(agruparRepetidas(lista('lago', 'la\u00adgo'))).toMatchObject([{ seguro: true, porque: 'Se ven igual: solo cambia algo que no se ve.' }])
  })

  it('si hay de las dos clases, cada grupo dice la suya: en el posible va una de cada', () => {
    expect(agruparRepetidas(lista('público', 'publicó', 'Público', 'publicó'))).toEqual([
      { nombre: 'público', ids: ['x0', 'x2'], seguro: true, porque: 'Solo cambian las mayúsculas.' },
      { nombre: 'publicó', ids: ['x1', 'x3'], seguro: true, porque: 'Se llaman igual.' },
      { nombre: 'público', ids: ['x0', 'x1'], seguro: false, porque: 'Solo cambian las tildes.' },
    ])
  })

  it('en cada grupo, primero la más antigua y, si se crearon a la vez, siempre en el mismo orden', () => {
    const grupo = agruparRepetidas([{ id: 'c', nombre: 'lago', creadoEn: 5 }, { id: 'b', nombre: 'Lago', creadoEn: 5 }, { id: 'a', nombre: 'LAGO', creadoEn: 9 }])
    expect(grupo).toMatchObject([{ nombre: 'Lago', ids: ['b', 'c', 'a'] }])
  })

  it('un documento, con su autor: el mismo título de otro no es el mismo', () => {
    expect(agruparRepetidas(lista(['Obra', 'Autor Ficticio'], ['obra', 'Autora Inventada'], ['Obra', ''], ['Obra', 'Autor Fictício'], ['Obra', 'autor ficticio'], ['Obra', '']))).toEqual([
      { nombre: 'Obra', ids: ['x0', 'x4'], seguro: true, porque: 'Solo cambian las mayúsculas.' },
      { nombre: 'Obra', ids: ['x2', 'x5'], seguro: true, porque: 'Se llaman igual.' },
      { nombre: 'Obra', ids: ['x0', 'x3'], seguro: false, porque: 'Solo cambian las tildes.' },
    ])
  })

  it('no se agrupa lo que parece una errata, ni lo que no tiene nombre, ni dos números distintos', () => {
    expect(agruparRepetidas(lista('testigo', 'tesitgo', '', '', ' ', '-', '–', 'Carta 1', 'Carta 2', 'Papa II', 'Papa III', 'Carta 1 2', 'Carta 12'))).toEqual([])
  })
})
