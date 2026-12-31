/**
 * Nombres que se parecen, para AVISAR de que algo quizá ya está: «Ya tienes «Papa Ficticio». ¿Es el mismo?». Aquí no se une nada: decide
 * el dueño. Sirve igual para términos, autores, documentos (con su autor) y tipos de documento escritos a mano.
 *
 * - Es el mismo nombre si solo cambia en las mayúsculas o en algo que no se ve: lo que dice `claveDeTermino`.
 * - Se parecen, y puede que no sean el mismo, si cambian en las tildes («público», «publicó»), los espacios, los guiones o los signos.
 * - Y si parece una errata: una sola letra de más, de menos o cambiada, o dos seguidas cambiadas de sitio, en una palabra de 5 letras o más.
 *   Una en todo el nombre. No lo es si lo que cambia es un número, si son dos formas de la misma palabra («testigo», «testigos») o si las
 *   dos existen («oveja», «oreja»).
 */
import { claveDeTermino, claveSinTildes, limpiarTermino } from './biblia/claves'
import { comparar, plegar } from './normalizar'
import { partir } from './palabras'
import type { Id } from './tipos'

/** Lo que hay entre palabra y palabra: espacios y guiones de cualquier clase (el signo menos se usa como guion). */
const SEPARACION = /[\s\p{Pd}\u2212]+/gu

/** Sin espacios ni guiones. Entre dos cifras queda una marca: «1 2» no es «12». */
const sinSeparar = (texto: string): string => texto.replace(/(\p{N})[\s\p{Pd}\u2212]+(?=\p{N})/gu, '$1\u0000').replace(SEPARACION, '')

/** Igual para dos nombres que solo cambian en mayúsculas, tildes, espacios, guiones o algo que no se ve. */
export function claveDeParecido(nombre: string): string {
  return sinSeparar(claveSinTildes(nombre))
}

// ---------------------------------------------------------------------------
// En qué cambian dos nombres
// ---------------------------------------------------------------------------

export type Cambio = 'invisibles' | 'mayusculas' | 'tildes' | 'separacion' | 'signos' | 'letra'

const LO_QUE_CAMBIA: Record<Cambio, string> = {
  invisibles: 'algo que no se ve',
  mayusculas: 'las mayúsculas',
  tildes: 'las tildes',
  separacion: 'los espacios o los guiones',
  signos: 'los signos',
  letra: 'una letra',
}
/** Del que menos importa al que más. */
const CAMBIOS = Object.keys(LO_QUE_CAMBIA) as Cambio[]
const enLista = new Intl.ListFormat('es')

export function textoDeCambios(cambios: readonly Cambio[]): string {
  if (cambios.length === 0) return 'Se llaman igual.'
  if (cambios.length === 1 && cambios[0] === 'invisibles') return `Se ven igual: solo cambia ${LO_QUE_CAMBIA.invisibles}.`
  const verbo = cambios.length === 1 && cambios[0] === 'letra' ? 'cambia' : 'cambian'
  return `Solo ${verbo} ${enLista.format(cambios.map((c) => LO_QUE_CAMBIA[c]))}.`
}

/** En qué cambian dos nombres que se parecen: nada, si son el mismo. null si no se parecen. */
export function enQueCambian(a: string, b: string): Cambio[] | null {
  return compararNombres(preparar(a), preparar(b))
}

interface Nombre {
  escrito: string
  /** Como se guardaría: sin nada que no se vea. */
  limpio: string
  clave: string
  /** Las palabras y los números. */
  trozos: readonly { texto: string; plegado: string; esPalabra: boolean }[]
}

function preparar(nombre: string): Nombre {
  const limpio = limpiarTermino(nombre)
  const trozos = partir(limpio)
    .filter((trozo) => trozo.clase !== 'signo')
    .map(({ texto, clase }) => ({ texto, plegado: plegar(texto), esPalabra: clase === 'palabra' }))
  return { escrito: nombre.trim(), limpio, clave: claveDeParecido(limpio), trozos }
}

function compararNombres(a: Nombre, b: Nombre): Cambio[] | null {
  if (a.clave === '' || b.clave === '') return null
  if (a.limpio === b.limpio) return a.escrito === b.escrito ? [] : ['invisibles']
  if (a.clave === b.clave) {
    const separacion: Cambio[] = claveSinTildes(a.limpio) === claveSinTildes(b.limpio) ? [] : ['separacion']
    return [...mayusculasYTildes(sinSeparar(a.limpio), sinSeparar(b.limpio)), ...separacion]
  }
  if (a.trozos.length !== b.trozos.length || a.trozos.length === 0) return null
  const [cual, otro] = a.trozos.flatMap((trozo, i) => (trozo.plegado === b.trozos[i]!.plegado ? [] : [i]))
  if (cual === undefined) {
    const juntos = (n: Nombre) => n.trozos.map((trozo) => trozo.texto).join(' ')
    return [...mayusculasYTildes(juntos(a), juntos(b)), 'signos']
  }
  return otro === undefined && esErrata(a, b, cual) ? ['letra'] : null
}

/** Dos textos con las mismas letras: ¿cambian en las mayúsculas?, ¿y en las tildes? */
function mayusculasYTildes(a: string, b: string): Cambio[] {
  const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '')
  const cambios: Cambio[] = sinTildes(a) === sinTildes(b) ? [] : ['mayusculas']
  return a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es') ? cambios : [...cambios, 'tildes']
}

// ---------------------------------------------------------------------------
// Erratas
// ---------------------------------------------------------------------------

const LETRAS_DE_UNA_ERRATA = 5

/** ¿La palabra que cambia, que es una sola, parece la misma mal escrita? */
function esErrata(a: Nombre, b: Nombre, cual: number): boolean {
  const [una, otra] = [a.trozos[cual]!, b.trozos[cual]!]
  if (!puedeLlevarErrata(una) || !puedeLlevarErrata(otra) || (esSigla(a, cual) && esSigla(b, cual))) return false
  const donde = dondeCambia(una.plegado, otra.plegado)
  return donde >= 0 && !sonFormasDeLaMisma(una.plegado, otra.plegado, donde) && !(existe(una.plegado) && existe(otra.plegado))
}

/** Los números en romanos de 5 letras o más también se parecen entre sí: «XXIII» y «XXVII». */
const EN_ROMANOS = /^m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/

const puedeLlevarErrata = ({ plegado, esPalabra }: Nombre['trozos'][number]): boolean =>
  esPalabra && plegado.length >= LETRAS_DE_UNA_ERRATA && !EN_ROMANOS.test(plegado)

/** Todo en mayúsculas, sin que lo esté el nombre entero. Una letra distinta es otra sigla. */
function esSigla({ limpio, trozos }: Nombre, cual: number): boolean {
  const { texto } = trozos[cual]!
  const enMayusculas = (t: string) => t === t.toLocaleUpperCase('es')
  return enMayusculas(texto) && (trozos.length === 1 || !enMayusculas(limpio))
}

/** Dónde está la letra de más, de menos o cambiada, o la primera de dos seguidas cambiadas de sitio. −1 si cambia algo más. */
function dondeCambia(a: string, b: string): number {
  if (a.length > b.length) return dondeCambia(b, a)
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1) ? i : -1
  const cambiada = a.slice(i + 1) === b.slice(i + 1)
  const cruzadas = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
  return cambiada || cruzadas ? i : -1
}

/** La vocal que cambia en «testigo» y «testiga», en «monjes» y «monjas» o en «habla» y «hable», con lo que la sigue. */
const VOCAL_DE_TERMINACION = /^[aeo](?:s|n|mos)?$/
/** Con una letra más: «testigo-s», «habla-n», «habla-r», «salvado-r», «doctrina-l», «pastor-a», «primer-o». «Milagr-o» no: es una errata. */
const TERMINACION_AÑADIDA = /(?:[aeiou]s|[aei][nr]|[ai]dor|al|[aeiou][lnrsz][ao])$/

/** ¿Cambia solo la terminación, como del singular al plural, del masculino al femenino, entre dos formas de un verbo…? */
function sonFormasDeLaMisma(a: string, b: string, donde: number): boolean {
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a]
  const [final, otroFinal] = [corta.slice(donde), larga.slice(donde)]
  if (final === '') return TERMINACION_AÑADIDA.test(larga)
  if (VOCAL_DE_TERMINACION.test(final) && VOCAL_DE_TERMINACION.test(otroFinal)) return true
  return /[aeiou]/.test(corta.charAt(donde - 1)) && /^[snrd]$/.test(final) && /^[snrd]$/.test(otroFinal) // «hablas», «hablan», «hablar», «hablad»
}

/**
 * Palabras a una letra de otra que también existe: si se escriben las dos, no es una errata. Van sin tildes y, las que tienen singular de 5 letras o
 * más, en singular. No están todas: son las que se parecen entre sí de unas 2 700 palabras corrientes y del campo del glosario.
 */
const EXISTEN: ReadonlySet<string> = new Set(`
  aaron abrazo acaso acento acoger actor acusar adivino adorar adornar adulterio adultero afable afecto agosto agrado ahogar alegria alergia aliento
  alimento almas altar alzar amable amado ancha ancla andar andrea andres angel angelus angosto animal animar anterior anunciacion aprender apuesta
  arado armas asiento asiria astro atento autor ayudar ayunar banco barba barca barco baron barra barrio barro basta bastar beber bello bendito benito
  besar blanco brasa brazo brisa bulla burla burro caballo cabello calidad callar calle calma calmar calor calvo camello camilla campana campaña
  cansado cantar cantidad canto cantor capaz capilla capital capitan carga cargo caridad carisma carro carta casado casas casco casta castidad casto
  causa causar cedro cegar cenar centro cerco cerdo cerrar certeza cesar cesta cesto cetro ciego cielo cieno ciento cierto cierva ciervo cinto cisma
  clamar clamor claridad claro clase clave clavo clero cobrar cobre coche coger collar color comer comision concesion confesar confesion confeso
  confesor confusion contar contento convenio convento correcto corrector cortar corte corteza cosas costa creacion creado crear crecer credo creer
  cremacion criado crisma cuadro cuarto cuatro cuento cuerno cuero cuerpo cuervo cueva culto cumbre curacion curar danza danzar deber decreto
  deduccion defecto denuncia detencion digno dimision dinero directo director divino division doble docto doctor dolor domingo dominio donar dudar
  duelo dueño duracion durar dureza efecto eleccion electo elector elias elisa emision encender enero entender entero enunciacion ereccion eremita
  ermita errar error escrito escritor esfera espada espalda espejo espera espeso espiga espina esposo estado estrado etereo eterno externo factor
  falda fallar falta faltar fecha feria fiera fiesta firma flaco flanco flecha fondo forma formar forzar frente fuego fuente fuera fuerte fuerza
  funcion furia gallo ganar gastar gasto genero gente gesto girar gordo gracia grado grano grasa grato grecia griego grito guarda guardia gustar gusto
  hablar hacer hallar hambre harta harto hecho hielo higos higuera hijos hilar hilos hogar hoguera hojas hombre honda hondo honra horas hueco huerta
  huerto hueso huevo humano hurto impio indicio inferior infierno inicio inmenso inmoral inmoralidad inmortal inmortalidad intencion intenso intento
  interior invencion invento inventor invierno jacob jacobo jarra jonas joyas jubileo jubilo judea judia judio juego jugar julio junco junio junta
  juntar junto jurar justo juzgar labio labor lagar lanza lanzar largo lavar leccion lecho lector legion legua lengua lepra letra leyes liberar librar
  limpio llaga llama llamar llano llanto llave llegar llenar lleno llevar lucha lucia luego lugar lumbre madera madre maestra magia magos malicia
  malos malvado mancha manchar manco mandado mandar mandato mando manera manjar manos manso manta manto marca marcar marcha marchar marco marea maria
  marido mario marta martir marzo maternal maternidad materno matrimonio mediacion medico medio medir meditacion mejor menor menos mente mentir
  merecer milicia minero mirada mirar mirra mision mojar moler monje montar monte morada moral morar morir mortal mover mudar muerta muerte muerto
  muestra mundo nacer nacion natan necio negar nieve noble noche nocion nombre noria norma norte notar novena noventa novia nuera nuestra nueva nueve
  nuevo obrar obras obscuro ocaso oculto omision opinar opresion oracion oreja oscuro otras oveja paciente pacto padre pagado pagano pagar palma
  paloma panal pañal parar pariente parir partir parto pasada pasado pasar pastar pasto pastor paternal paternidad paterno patrimonio pausa pecado
  pecador pecadora pecar peces pecho pedido pedir pedro penar pensar pension perdido perecer pereza perro pesada pesado pesar pescado pescador
  pescadora pescar peste picar pierna pilar pilato pinar pintar pintor pisada pisar placa plaga planta plata plato playa plaza plazo pleno pobre podar
  poder poema poeta poner portal portar posada posar poste prado precio premio prender preparar presa presion primacia primicia prisa prision probar
  procesion prodigio prodigo producto productor profesion projimo proximo publicado publicano pudor puente puerco puerta puerto puesta puesto punto
  pureza quejar quemar queso racion rapaz rastro raton razon reaccion recio recto rector redaccion redencion redes reduccion regar region regir reina
  remar remision renta renuncia reparar resina resto retencion reyes rezar riego riesgo rigor robar roble rocio rodar rodear rogar romano rostro rubor
  ruego ruina rumano rumor saber sabio sabor sacar saciar sagrado salar salir salmo saltar salto salud saludo salvado salvar salvo sanar sanidad
  santidad santo satan secar seccion secreto secta sector sedes seduccion segar seleccion sello senda sentar sentir separar servil servir sesenta
  setenta sexta sidon siento sierra sierva siervo siesta siglo signo silla simeon simon siria sirvo sobra sobrar sobre solar soltar sombra sonar soñar
  soplar sordo suceso sucesor sudar sudor suelo suelto sueño suerte sumar susto tallo tanto tarea tarro tarso techo tejer temblar temblor temer temor
  tender tener tension tentar tercera tercero ternera ternero ternura terror tierna tierra timon tirar tocar tomar tonto torpe torre tradicion
  traicion trampa trato trigo trino trompa tronco trono tropa tuerto tumba tunica turba tutor uncion unica unida unidad union untar vacio vagar valer
  valle valor vanidad vapor varon veces velar vencedor vencer venda vendedor vender venida venta verbo verso vertido vestido vicio viento vigor villa
  violar vision visita vista vocacion voces volar votacion votar vuelo vuestra yacer yelmo yermo yerno yerro yunta
`.trim().split(/\s+/))

/** También en plural: «hombres», «pecadores». */
const existe = (palabra: string): boolean => [palabra, palabra.replace(/s$/, ''), palabra.replace(/es$/, '')].some((p) => EXISTEN.has(p))

// ---------------------------------------------------------------------------
// Mientras se escribe
// ---------------------------------------------------------------------------

/** Lo que se compara de un término, un autor, un documento o un tipo de documento. */
export interface FichaConNombre {
  id: Id
  nombre: string
  /** Solo en los documentos: el nombre de su autor, o '' si no lo tiene. */
  autor?: string
}

export interface Parecido extends FichaConNombre {
  cambia: readonly Cambio[]
  /** Es el mismo: no hay nada que preguntar. */
  seguro: boolean
  /** «Ya tienes «Papa Ficticio». ¿Es el mismo?» */
  frase: string
}

/** `autor`: el del documento que se escribe; si aún no se sabe, vale cualquiera. `salvo`: la ficha que se está cambiando. */
export type BuscarParecidos = (nombre: string, ademas?: { autor?: string; salvo?: Id }) => Parecido[]

/**
 * Prepara las fichas una vez, al abrir el formulario, y después contesta en cada tecla. Una ficha puede venir varias veces, con otro nombre
 * suyo: sale una, por el que más se parezca. Primero lo más parecido.
 */
export function crearParecidos(fichas: Iterable<FichaConNombre>): BuscarParecidos {
  interface Preparada {
    ficha: FichaConNombre
    nombre: Nombre
    autor: Nombre | null
  }
  const porClave = new Map<string, Preparada[]>()
  /** Las palabras de un nombre sin contar los signos; o, para las erratas, con el hueco de una de ellas. */
  const porPalabras = new Map<string, Preparada[]>()
  for (const ficha of fichas) {
    const nombre = preparar(ficha.nombre)
    if (nombre.clave === '') continue
    const preparada = { ficha, nombre, autor: ficha.autor === undefined ? null : preparar(ficha.autor) }
    apuntar(porClave, nombre.clave, preparada)
    for (const clave of clavesDePalabras(nombre)) apuntar(porPalabras, clave, preparada)
  }

  return (escrito, { autor = '', salvo } = {}) => {
    const nombre = preparar(escrito)
    const suAutor = preparar(autor)
    const candidatas = new Set([...(porClave.get(nombre.clave) ?? []), ...clavesDePalabras(nombre).flatMap((clave) => porPalabras.get(clave) ?? [])])
    const parecidos: Parecido[] = []
    for (const { ficha, nombre: otro, autor: otroAutor } of candidatas) {
      if (ficha.id === salvo) continue
      const cambia = juntar(compararNombres(nombre, otro), otroAutor === null ? [] : compararAutores(suAutor, otroAutor))
      if (cambia === null) continue
      const mismoNombre = cambia.every((c) => c === 'invisibles' || c === 'mayusculas')
      const seguro = mismoNombre && (otroAutor === null || (suAutor.clave === '') === (otroAutor.clave === ''))
      const deQuien = ficha.autor === undefined ? '' : ficha.autor === '' ? ', sin autor' : `, de ${ficha.autor}`
      parecidos.push({ ...ficha, cambia, seguro, frase: `Ya tienes «${ficha.nombre}»${deQuien}.${seguro ? '' : ' ¿Es el mismo?'}` })
    }
    parecidos.sort((a, b) => primeroLoSeguro(a, b) || loQueImporta(a.cambia) - loQueImporta(b.cambia) || comparar(a.nombre, b.nombre) || (a.id < b.id ? -1 : 1))
    const vistas = new Set<Id>()
    return parecidos.filter(({ id }) => !vistas.has(id) && vistas.add(id))
  }
}

const primeroLoSeguro = (a: { seguro: boolean }, b: { seguro: boolean }): number => Number(b.seguro) - Number(a.seguro)

function apuntar<T>(indice: Map<string, T[]>, clave: string, cosa: T): void {
  const lista = indice.get(clave)
  if (lista) lista.push(cosa)
  else indice.set(clave, [cosa])
}

const HUECO = '\u0000'

/**
 * Dos nombres que solo cambian en los signos comparten la primera. Dos con una errata, una de las demás, que dejan un hueco donde está la palabra que
 * cambia. Cuando no hay más palabras, el hueco lo compartirían todos: se deja con las dos primeras letras de la palabra y con las dos últimas, porque
 * una errata, en 5 letras o más, nunca toca las dos cosas.
 */
function clavesDePalabras({ trozos }: Nombre): string[] {
  if (trozos.length === 0) return []
  const plegados = trozos.map((trozo) => trozo.plegado)
  const huecosDe = (palabra: string) => (trozos.length > 1 ? [HUECO] : [palabra.slice(0, 2) + HUECO, HUECO + palabra.slice(-2)])
  const conHueco = trozos.flatMap((trozo, i) =>
    puedeLlevarErrata(trozo) ? huecosDe(trozo.plegado).map((hueco) => plegados.map((p, j) => (j === i ? hueco : p)).join(' ')) : [],
  )
  return [plegados.join(' '), ...conHueco]
}

/** Si uno de los dos no tiene autor, no se sabe si es otro: no descarta nada. */
const compararAutores = (a: Nombre, b: Nombre): Cambio[] | null => (a.clave === '' || b.clave === '' ? [] : compararNombres(a, b))

/** Lo que cambia en el título y en el autor. Una sola errata entre los dos. */
function juntar(enElNombre: Cambio[] | null, enElAutor: Cambio[] | null): Cambio[] | null {
  if (enElNombre === null || enElAutor === null || (enElNombre.includes('letra') && enElAutor.includes('letra'))) return null
  return CAMBIOS.filter((c) => enElNombre.includes(c) || enElAutor.includes(c))
}

/** Por lo que más importa de lo que cambia. */
const loQueImporta = (cambios: readonly Cambio[]): number => Math.max(-1, ...cambios.map((c) => CAMBIOS.indexOf(c)))

// ---------------------------------------------------------------------------
// Las que ya están repetidas
// ---------------------------------------------------------------------------

export interface Repetidas {
  /** El nombre de la más antigua. */
  nombre: string
  /** De la más antigua a la más nueva. */
  ids: Id[]
  /** Se llaman igual. Si no, solo se parecen y pueden ser distintas, como «público» y «publicó». */
  seguro: boolean
  /** «Solo cambian las tildes.» */
  porque: string
}

/**
 * Los grupos de una lista (los términos que se ven, por ejemplo) que quizá están repetidos: primero los seguros. Las erratas no entran: se
 * avisan al escribir. Si unas se llaman igual y otras solo se parecen, salen aparte, y en el grupo de las parecidas va una de cada.
 */
export function agruparRepetidas(fichas: Iterable<FichaConNombre & { creadoEn: number }>): Repetidas[] {
  type Ficha = FichaConNombre & { creadoEn: number }
  const clave = (de: (nombre: string) => string, { nombre, autor = '' }: Ficha): string => `${de(nombre)}\u0000${de(autor)}`
  const agrupar = (lista: Iterable<Ficha>, de: (nombre: string) => string): Ficha[][] => {
    const grupos = new Map<string, Ficha[]>()
    for (const ficha of lista) apuntar(grupos, clave(de, ficha), ficha)
    return [...grupos.values()]
  }
  const grupo = (lista: readonly Ficha[], seguro: boolean): Repetidas[] => {
    const [primera, ...demas] = lista
    if (!primera || demas.length === 0) return []
    const suAutor = preparar(primera.autor ?? '')
    const cambios = demas.flatMap(({ nombre, autor = '' }) => juntar(enQueCambian(primera.nombre, nombre), compararAutores(suAutor, preparar(autor))) ?? [])
    return [{ nombre: primera.nombre, ids: lista.map((f) => f.id), seguro, porque: textoDeCambios(CAMBIOS.filter((c) => cambios.includes(c))) }]
  }

  const enOrden = [...fichas].filter((f) => claveDeParecido(f.nombre) !== '').sort((a, b) => a.creadoEn - b.creadoEn || (a.id < b.id ? -1 : 1))
  const parecidas = agrupar(enOrden, claveDeParecido).map((lista) => agrupar(lista, claveDeTermino))
  const salen = parecidas.flatMap((formas) => [...formas.flatMap((iguales) => grupo(iguales, true)), ...grupo(formas.map((iguales) => iguales[0]!), false)])
  return salen.sort((a, b) => primeroLoSeguro(a, b) || comparar(a.nombre, b.nombre) || (a.ids[0]! < b.ids[0]! ? -1 : 1))
}
