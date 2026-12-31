/**
 * Nombres que se parecen, para AVISAR de que algo quizá ya está: «Ya tienes «Papa Ficticio». ¿Es el mismo?». Aquí no se une nada: decide
 * el dueño. Sirve igual para términos, autores, documentos y tipos de documento escritos a mano.
 *
 * - Es el mismo nombre si solo cambia en las mayúsculas o en algo que no se ve: lo que dice `claveDeTermino`.
 * - Un documento, además, solo es el mismo si coinciden su autor, su tipo y su fecha, y no falta nada: un Papa puede tener muchas homilías con el
 *   mismo título. Con dos fechas distintas son dos documentos.
 * - Se parecen, y puede que no sean el mismo, si cambian en las tildes («público», «publicó»), los espacios, los guiones o los signos.
 * - Y si parece una errata: una sola letra de más, de menos o cambiada, o dos seguidas cambiadas de sitio, en una palabra de 5 letras o más.
 *   Una en todo el nombre. No lo es si lo que cambia es un número, si son dos formas de la misma palabra («testigo», «testigos») o si las
 *   dos existen («oveja», «oreja»).
 */
import { claveDeTermino, claveSinTildes, limpiarTermino } from './biblia/claves'
import { fechaLarga } from './fechas'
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
  /** Como `clave`, pero sin los signos: igual para dos nombres que se parecen, menos si es por una errata. */
  letras: string
}

function preparar(nombre: string): Nombre {
  const limpio = limpiarTermino(nombre)
  const trozos = partir(limpio)
    .filter((trozo) => trozo.clase !== 'signo')
    .map(({ texto, clase }) => ({ texto, plegado: plegar(texto), esPalabra: clase === 'palabra' }))
  const clave = claveDeParecido(limpio)
  return { escrito: nombre.trim(), limpio, clave, trozos, letras: sinSeparar(palabras(trozos)) || clave }
}

const palabras = (trozos: Nombre['trozos']): string => trozos.map((trozo) => trozo.plegado).join(' ')

function compararNombres(a: Nombre, b: Nombre): Cambio[] | null {
  if (a.clave === '' || b.clave === '') return null
  if (a.limpio === b.limpio) return a.escrito === b.escrito ? [] : ['invisibles']
  if (a.letras === b.letras) {
    const juntas = ({ trozos }: Nombre) => trozos.map((trozo) => trozo.texto).join('')
    const signos = a.clave !== b.clave
    const separacion = signos ? palabras(a.trozos) !== palabras(b.trozos) : claveSinTildes(a.limpio) !== claveSinTildes(b.limpio)
    return [...mayusculasYTildes(juntas(a), juntas(b)), ...(separacion ? (['separacion'] as const) : []), ...(signos ? (['signos'] as const) : [])]
  }
  if (a.trozos.length !== b.trozos.length) return null
  const [cual, otro] = a.trozos.flatMap((trozo, i) => (trozo.plegado === b.trozos[i]!.plegado ? [] : [i]))
  return cual !== undefined && otro === undefined && esErrata(a, b, cual) ? ['letra'] : null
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
  /** Solo en los documentos, y los tres: el nombre de su autor, su tipo («Homilía») y su fecha como se ve (`fechaLarga`). O '' si falta. */
  autor?: string
  tipo?: string
  fecha?: string
}

/** Lo que distingue a dos documentos que se llaman igual. */
interface Documento {
  autor: Nombre
  tipo: string
  fecha: string
}

const FECHA_DESCONOCIDA = fechaLarga({ precision: 'desconocida' })

const prepararDocumento = ({ autor = '', tipo = '', fecha = '' }: Pick<FichaConNombre, 'autor' | 'tipo' | 'fecha'>): Documento => ({
  autor: preparar(autor),
  tipo: claveDeTermino(tipo),
  fecha: fecha === FECHA_DESCONOCIDA ? '' : claveDeTermino(fecha),
})

/** No le falta nada de lo que hace falta para saber si es el mismo que otro. */
const estaCompleto = ({ autor, tipo, fecha }: Documento): boolean => autor.clave !== '' && tipo !== '' && fecha !== ''

/** Dos fechas que se saben y son distintas. «1990» y «3 de mayo de 1990» pueden ser la misma: una es más exacta. */
const sonFechasDistintas = (a: string, b: string): boolean => a !== '' && b !== '' && !` ${a}`.endsWith(` ${b}`) && !` ${b}`.endsWith(` ${a}`)

interface Preparada {
  ficha: FichaConNombre
  nombre: Nombre
  /** null si no es un documento. */
  documento: Documento | null
}

const prepararFicha = (ficha: FichaConNombre): Preparada => ({
  ficha,
  nombre: preparar(ficha.nombre),
  documento: ficha.autor === undefined ? null : prepararDocumento(ficha),
})

export interface Parecido extends FichaConNombre {
  cambia: readonly Cambio[]
  /** Es el mismo: no hay nada que preguntar. */
  seguro: boolean
  /** «Ya tienes «Papa Ficticio». ¿Es el mismo?», «Ya tienes «Homilía ficticia», de Papa Ficticio (3 de mayo de 1990). ¿Es el mismo?» */
  frase: string
}

/** `autor`, `tipo` y `fecha`: los del documento que se escribe, los que ya se sepan. `salvo`: la ficha que se está cambiando. */
export type BuscarParecidos = (nombre: string, ademas?: { autor?: string; tipo?: string; fecha?: string; salvo?: Id }) => Parecido[]

/**
 * Prepara las fichas una vez, al abrir el formulario, y después contesta en cada tecla. Una ficha puede venir varias veces, con otro nombre
 * suyo: sale una, por el que más se parezca. Primero lo más parecido; al final, los documentos de otra fecha.
 */
export function crearParecidos(fichas: Iterable<FichaConNombre>): BuscarParecidos {
  const porLetras = new Map<string, Preparada[]>()
  /** Para las erratas: sus palabras, con un hueco en lugar de una. */
  const conUnHueco = new Map<string, Preparada[]>()
  for (const ficha of fichas) {
    const preparada = prepararFicha(ficha)
    if (preparada.nombre.clave === '') continue
    apuntar(porLetras, preparada.nombre.letras, preparada)
    for (const clave of clavesConHueco(preparada.nombre)) apuntar(conUnHueco, clave, preparada)
  }

  return (escrito, { salvo, ...ademas } = {}) => {
    const nombre = preparar(escrito)
    const suyo = prepararDocumento(ademas)
    const candidatas = new Set([...(porLetras.get(nombre.letras) ?? []), ...clavesConHueco(nombre).flatMap((clave) => conUnHueco.get(clave) ?? [])])
    const hallados: { parecido: Parecido; orden: number[] }[] = []
    for (const { ficha, nombre: otro, documento } of candidatas) {
      if (ficha.id === salvo) continue
      const cambia = juntar(compararNombres(nombre, otro), documento === null ? [] : compararAutores(suyo.autor, documento.autor))
      if (cambia === null) continue
      const seguro = cambia.every((c) => c === 'invisibles' || c === 'mayusculas') && (documento === null || sonElMismo(suyo, documento))
      const parecido = { ...ficha, cambia, seguro, frase: `Ya tienes «${ficha.nombre}»${deQuien(ficha)}.${seguro ? '' : ' ¿Es el mismo?'}` }
      const deOtraFecha = documento !== null && sonFechasDistintas(suyo.fecha, documento.fecha)
      const faltan = documento === null ? 0 : [documento.autor.clave, documento.fecha].filter((dato) => dato === '').length
      hallados.push({ parecido, orden: [Number(!seguro), Number(deOtraFecha), loQueImporta(cambia), faltan] })
    }
    hallados.sort(
      ({ parecido: a, orden }, { parecido: b, orden: otro }) =>
        orden.reduce((dif, n, i) => dif || n - otro[i]!, 0) || comparar(a.nombre, b.nombre) || (a.id < b.id ? -1 : 1),
    )
    const vistas = new Set<Id>()
    return hallados.map(({ parecido }) => parecido).filter(({ id }) => !vistas.has(id) && vistas.add(id))
  }
}

/** Dos documentos que se llaman igual y son del mismo autor, ¿seguro que son el mismo? */
const sonElMismo = (a: Documento, b: Documento): boolean => estaCompleto(a) && estaCompleto(b) && a.tipo === b.tipo && a.fecha === b.fecha

function deQuien({ autor, fecha }: FichaConNombre): string {
  if (autor === undefined) return ''
  if (fecha) return `${autor === '' ? ', sin autor' : `, de ${autor}`} (${fecha})`
  return autor === '' ? ', sin autor ni fecha' : `, de ${autor}, sin fecha`
}

function apuntar<T>(indice: Map<string, T[]>, clave: string, cosa: T): void {
  const lista = indice.get(clave)
  if (lista) lista.push(cosa)
  else indice.set(clave, [cosa])
}

const HUECO = '\u0000'

/**
 * Dos nombres con una errata comparten una: la que deja un hueco donde está la palabra que cambia. Cuando no hay más palabras, el hueco lo
 * compartirían todos: se deja con las dos primeras letras de la palabra y con las dos últimas, porque una errata, en 5 letras o más, nunca toca las
 * dos cosas.
 */
function clavesConHueco({ trozos }: Nombre): string[] {
  const plegados = trozos.map((trozo) => trozo.plegado)
  const huecosDe = (palabra: string) => (trozos.length > 1 ? [HUECO] : [palabra.slice(0, 2) + HUECO, HUECO + palabra.slice(-2)])
  return trozos.flatMap((trozo, i) =>
    puedeLlevarErrata(trozo) ? huecosDe(trozo.plegado).map((hueco) => plegados.map((p, j) => (j === i ? hueco : p)).join(' ')) : [],
  )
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
  /** Se llaman igual (y, si son documentos, también coincide lo demás). Si no, pueden ser distintas, como «público» y «publicó». */
  seguro: boolean
  /** «Solo cambian las tildes.», «Se llaman igual. A alguno le falta la fecha.» */
  porque: string
}

/**
 * Los grupos de una lista (los términos que se ven, por ejemplo) que quizá están repetidos: primero los seguros. Las erratas no entran: se
 * avisan al escribir. Si unas son la misma y otras solo se parecen, salen aparte, y en el grupo de las parecidas va una de cada. Un documento al
 * que le falta la fecha o el autor sale con cada uno de los que puede ser.
 */
export function agruparRepetidas(fichas: Iterable<FichaConNombre & { creadoEn: number }>): Repetidas[] {
  const enOrden = [...fichas].sort((a, b) => a.creadoEn - b.creadoEn || (a.id < b.id ? -1 : 1)).map(prepararFicha)
  const salen = enGrupos(enOrden.filter(({ nombre }) => nombre.clave !== ''), ({ nombre }) => nombre.letras).flatMap((parecidas) => {
    const iguales = enGrupos(parecidas, claveDeLaMisma)
    const posibles = lasQuePuedenSerLaMisma(iguales.map(([primera]) => primera!))
    return [...iguales.flatMap((grupo) => repetidas(grupo, true)), ...posibles.flatMap((grupo) => repetidas(grupo, false))]
  })
  return salen.sort((a, b) => Number(b.seguro) - Number(a.seguro) || comparar(a.nombre, b.nombre) || (a.ids[0]! < b.ids[0]! ? -1 : 1))
}

function enGrupos<T>(cosas: Iterable<T>, claveDe: (cosa: T) => string): T[][] {
  const grupos = new Map<string, T[]>()
  for (const cosa of cosas) apuntar(grupos, claveDe(cosa), cosa)
  return [...grupos.values()]
}

/** Igual para las que son la misma seguro. */
function claveDeLaMisma({ ficha, nombre, documento }: Preparada): string {
  const clave = claveDeTermino(nombre.limpio)
  if (documento === null) return clave
  return estaCompleto(documento) ? [clave, claveDeTermino(documento.autor.limpio), documento.tipo, documento.fecha].join('\u0000') : `\u0000${ficha.id}`
}

/** Grupos en los que cualquiera puede ser la misma que cualquier otra. Cada una sale en uno, por lo menos, si hay otra que lo pueda ser. */
function lasQuePuedenSerLaMisma(fichas: readonly Preparada[]): Preparada[][] {
  const grupos: Preparada[][] = []
  const yaSalen = new Set<Preparada>()
  for (const una of fichas) {
    if (yaSalen.has(una)) continue
    const conElla = fichas.filter((otra) => otra !== una && puedenSerLaMisma(una, otra))
    const grupo = new Set([una])
    for (const otra of conElla) if ([...grupo].every((esta) => puedenSerLaMisma(esta, otra))) grupo.add(otra)
    if (grupo.size === 1) continue
    for (const esta of grupo) yaSalen.add(esta)
    grupos.push(fichas.filter((ficha) => grupo.has(ficha)))
  }
  return grupos
}

/** Dos que se llaman igual, o casi. Dos documentos de otro autor o de otra fecha no pueden ser el mismo; si no se sabe, sí. */
function puedenSerLaMisma({ documento: a }: Preparada, { documento: b }: Preparada): boolean {
  if (a === null || b === null) return true
  return (a.autor.clave === '' || b.autor.clave === '' || a.autor.letras === b.autor.letras) && !sonFechasDistintas(a.fecha, b.fecha)
}

function repetidas(grupo: readonly Preparada[], seguro: boolean): Repetidas[] {
  const [primera, ...demas] = grupo
  if (!primera || demas.length === 0) return []
  const cambian = demas.flatMap(({ nombre, documento }) => {
    const autores = primera.documento && documento ? compararAutores(primera.documento.autor, documento.autor) : []
    return juntar(compararNombres(primera.nombre, nombre), autores) ?? []
  })
  const porque = [textoDeCambios(CAMBIOS.filter((c) => cambian.includes(c))), ...loQueNoSeSabe(grupo.flatMap((g) => g.documento ?? []))]
  return [{ nombre: primera.ficha.nombre, ids: grupo.map(({ ficha }) => ficha.id), seguro, porque: porque.join(' ') }]
}

const cualquieraDe = new Intl.ListFormat('es', { type: 'disjunction' })

/** Por qué no se sabe si unos documentos que se llaman igual son el mismo. */
function loQueNoSeSabe(documentos: readonly Documento[]): string[] {
  const falta = (de: (documento: Documento) => string, que: string) => (documentos.some((d) => de(d) === '') ? [que] : [])
  const faltan = [...falta((d) => d.autor.clave, 'el autor'), ...falta((d) => d.tipo, 'el tipo'), ...falta((d) => d.fecha, 'la fecha')]
  const cambia = (de: (documento: Documento) => string) => new Set(documentos.map(de).filter((dato) => dato !== '')).size > 1
  return [
    ...(faltan.length > 0 ? [`A alguno le falta ${cualquieraDe.format(faltan)}.`] : []),
    ...(cambia((d) => d.tipo) ? ['No son del mismo tipo.'] : []),
    ...(cambia((d) => d.fecha) ? ['Una fecha es más exacta que otra.'] : []),
  ]
}
