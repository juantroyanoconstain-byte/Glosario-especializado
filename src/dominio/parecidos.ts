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
/** Lo que se añade, con la letra de antes: «testigo-s», «habla-n», «habla-r», «doctrina-l», «pastor-a», «primer-o». */
const TERMINACION_AÑADIDA = /^(?:[aeiou]s|[aei][nr]|al|[^aeiou][ao])$/

/** ¿Cambia solo la terminación, como del singular al plural, del masculino al femenino, entre dos formas de un verbo…? */
function sonFormasDeLaMisma(a: string, b: string, donde: number): boolean {
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a]
  const [final, otroFinal] = [corta.slice(donde), larga.slice(donde)]
  const antes = corta.charAt(donde - 1)
  if (final === '') return TERMINACION_AÑADIDA.test(antes + otroFinal)
  if (VOCAL_DE_TERMINACION.test(final) && VOCAL_DE_TERMINACION.test(otroFinal)) return true
  return /[aeiou]/.test(antes) && /^[snrd]$/.test(final) && /^[snrd]$/.test(otroFinal) // «hablas», «hablan», «hablar», «hablad»
}

/**
 * Palabras a una letra de otra que también existe: si se escriben las dos, no es una errata. Van sin tildes y, las que tienen singular de 5 letras o
 * más, en singular. No están todas: son las que se parecen entre sí de unas 2 000 palabras corrientes.
 */
const EXISTEN: ReadonlySet<string> = new Set(`
  abrazo acento acoger acusar adivino adulterio adultero afable afecto agosto agrado aliento alimento almas altar amable amado ancha ancla andar
  andrea andres angosto animal animar aprender apuesta arado armas asiento astro atento autor ayudar ayunar banco barba barca barco barra barrio barro
  bastar beber bello besar blanco brasa brazo brisa bulla burla burro caballo cabello callar calle calma calmar calor camello camilla campana campaña
  cansado cantar canto capaz capilla capital capitan carga cargo caridad carro carta casado casas casco casto causa causar cedro cegar cenar centro
  cerco cerdo cerrar cesar cesta cesto cetro ciego cielo cieno ciento cierto ciervo cinto clamar clamor claridad claro clavo cobrar cobre coche coger
  collar color comer confesion confusion contar contento convento cortar corte cosas costa creado creador crear crecer creer criado cuadro cuarto
  cuatro cuento cuerno cuero cuerpo cuervo cueva culto cumbre curar danza danzar deber decreto defecto digno dinero divino doble dolor domingo dominio
  donar dudar duelo dueño durar dureza efecto eleccion elias elisa encender entender errar error espada espalda espejo espeso espiga espina esposo
  falda fallar falta faltar fecha feria fiera fiesta firma flaco flanco flecha fondo forma formar forzar frente fuego fuente fuera fuerte fuerza
  funcion furia gallo ganar gastar gasto gente gesto girar gordo grado grano grasa grato grito gustar gusto hablar hacer hallar hambre harta harto
  hecho hielo higos higuera hijos hilar hilos hogar hoguera hojas hombre honda hondo honra horas hueco huerta huerto hueso huevo hurto impio infierno
  invierno jarra jonas joyas judio juego jugar julio junco junio junta juntar junto jurar justo juzgar labio labor lagar lanza lanzar largo lavar
  leccion lecho legion legua lengua lepra letra leyes limpio llaga llama llamar llano llanto llegar llenar lleno llevar luego lugar lumbre madera
  madre magia magos malicia malos mancha manchar manco mandar mando manera manjar manos manso manta manto marca marcar marcha marchar marco marea
  maria marta martir marzo matrimonio medico medio medir mejor menor menos mente mentir merecer milicia minero mirada mirar mirra mision mojar moler
  monje montar monte morada moral morar morir mortal mover mudar muerta muerte muerto mundo nacer nacion necio negar nieve noble noche nombre noria
  norma norte notar novena noventa novia nuera nueva nueve nuevo obrar obras obscuro oculto opinar oracion oreja oscuro otras oveja paciente pacto
  padre pagar palma paloma panal pañal parar pariente parir partir parto pasada pasado pasar pastar pasto pastor patrimonio pausa pecado pecador pecar
  peces pecho pedido pedir pedro penar pensar perdido perecer pereza perro pesada pesado pesar pescado pescador pescar peste picar pilar pilato pinar
  pintar pisada pisar placa plaga planta plata plato playa plaza plazo pleno pobre podar poder poema poeta poner portal portar posada poste prado
  precio premio prender preparar presa prisa probar prodigio prodigo projimo proximo pudor puente puerco puerta puerto puesta puesto punto pureza
  quejar quemar queso racion rapaz rastro raton razon recio recto redes regar region regir reina remar renta reparar resina resto reyes rezar riego
  riesgo rigor robar roble rocio rodar rodear rogar rostro rubor ruego ruina rumor saber sabio sabor sacar saciar sagrado salar salir salmo saltar
  salto salvar salvo sanar sanidad santidad santo secar secreto secta sedes segar sello senda sentar sentir separar sesenta setenta sexta sidon siento
  sierra siervo siesta siglo signo simeon simon sobra sobrar sobre solar soltar sombra sonar soñar soplar sordo sudar sudor suelo suelto sueño suerte
  sumar susto tallo tanto tarea tarro tarso techo tejer temblar temblor temer temor tender tener tentar tercero ternera ternero ternura terror tierra
  timon tirar tocar tomar tonto torpe torre tradicion traicion trampa trato trompa tronco trono tropa tuerto tumba tunica turba tutor uncion unica
  union untar vacio vagar valer valle valor vanidad vapor veces velar vencer venda vender venida venta verbo verso vicio viento vigor violar vision
  voces volar votar vuelo yacer yelmo yermo yerno yerro yunta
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
