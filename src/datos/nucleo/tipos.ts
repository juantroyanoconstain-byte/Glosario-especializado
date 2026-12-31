/**
 * Los datos de la versión 2: lo que se guarda («crudo») y lo que se ve («visto»), que se calcula de lo guardado.
 *
 * - Lo guardado solo crece: juntar dos copias es quedarse, registro a registro, con la versión mayor (fusion.ts). Lo que
 *   en la versión 1 era «reparar» aquí no se escribe nunca: se calcula cada vez (vista.ts).
 * - Todo es inmutable: cambiar un registro es crear otro, y lo que se ve igual que está guardado es el mismo objeto.
 * - Las fechas internas son milisegundos desde 1970 (UTC). Lo que no cambia de la versión 1 se toma de ella.
 */
import type { IdLibro, Ref } from '../../dominio/biblia/libros'
import type {
  Autor as AutorV1,
  Definicion as DefinicionV1,
  Edicion as EdicionV1,
  Id,
  Obra as ObraV1,
  Tabla,
  Termino as TerminoV1,
} from '../../dominio/tipos'

// ---------------------------------------------------------------------------
// Fichas: las cinco tablas de siempre
// ---------------------------------------------------------------------------

/** Lo común de las cinco tablas. Cada ficha son DOS registros, cada uno con su fecha: el contenido y la existencia. */
export interface Registro {
  id: Id
  creadoEn: number
  /** Fecha del contenido: todo menos `existeEn`, `borradoEn` y `unidoA`. */
  actualizadoEn: number
  /** Fecha de la existencia: la última vez que se creó, se mandó a la papelera o se restauró. */
  existeEn: number
  /** Existencia: null si está viva; si no, desde cuándo está en la papelera. */
  borradoEn: number | null
}

export interface Termino extends TerminoV1, Registro {
  /** Existencia: el término que se quedó con lo suyo, si se mandó a la papelera al unirlos. */
  unidoA?: Id
}

export interface Autor extends AutorV1, Registro {}

export interface Obra extends ObraV1, Registro {}

export interface Edicion extends EdicionV1, Registro {}

/** Una definición ya no dice cuál es su término ni si es la preferida: puede tener varios, y lo dicen sus enlaces. */
export interface Definicion extends Omit<DefinicionV1, 'terminoId' | 'preferida'>, Registro {
  /** Último cambio de la cita, el documento o la localización; si falta, vale `actualizadoEn`. */
  contenidoEn?: number
}

/** Lo guardado y lo que viaja conservan, sin usarlos, los dos campos de la versión 1; las definiciones nuevas no los llevan. */
export interface DefinicionGuardada extends Definicion {
  terminoId?: Id
  preferida?: boolean
}

/** Las fichas, tal como se ven. */
export interface FichaPorTabla {
  terminos: Termino
  autores: Autor
  obras: Obra
  ediciones: Edicion
  definiciones: Definicion
}

/** Las fichas, tal como se guardan. */
export interface GuardadaPorTabla extends FichaPorTabla {
  definiciones: DefinicionGuardada
}

/**
 * Lo que escribe «Vaciar la papelera». No borra la ficha, la tapa: deja de verse en todos los aparatos mientras su
 * existencia no sea posterior a la marca.
 */
export interface Marca {
  id: Id
  tabla: Tabla
  borradoEn: number
  /** La fecha de existencia que tenía la ficha al vaciar: vaciar no crea una fecha nueva. */
  actualizadoEn: number
  /** El de la ficha, para los aparatos que solo tengan la marca. */
  unidoA?: Id
  /** Lo que la papelera enseñaba CON este término o documento al vaciarla (sus definiciones o ediciones) → su `existeEn`. */
  con?: Readonly<Record<Id, number>>
}

// ---------------------------------------------------------------------------
// Apuntes: lo que une unas cosas con otras
// ---------------------------------------------------------------------------

/** Su identificador sale de lo que une (crudo.ts), así que dos aparatos que apuntan lo mismo escriben el mismo registro. */
export interface Apunte {
  id: string
  actualizadoEn: number
  /** null si está puesto; si no, desde cuándo está quitado. */
  borradoEn: number | null
}

/** Una definición puesta en un término. También son dos registros: la existencia (con el nombre) y si es la preferida. */
export interface Enlace extends Apunte {
  definicionId: Id
  terminoId: Id
  /** El nombre del término al enlazarlo: solo sirve para poder enseñarlo si algún día falta su ficha. */
  nombre: string
  preferida: boolean
  /** Fecha de `preferida`. 0: viene de la versión 1, y nunca gana a lo que se decidió a mano en la 2. */
  preferidaEn: number
  /** Solo si viene de la versión 1: el `actualizadoEn` de la definición de la que salió. */
  segunV1?: number
}

/** Un versículo en el que está un término, con la misma forma o con otra. */
export interface VersiculoDeTermino extends Apunte, Ref {
  terminoId: Id
  otraForma: boolean
}

/** Un lazo entre dos términos de la misma familia (a < b). La familia es todo lo que se alcanza de lazo en lazo. */
export interface EnlaceFamilia extends Apunte {
  a: Id
  b: Id
}

/** Una palabra que forma parte de una expresión (que es otro término). No junta familias. */
export interface EnlaceExpresion extends Apunte {
  expresionId: Id
  palabraId: Id
}

/** Un capítulo que el dueño ha dado por terminado. */
export interface CapituloTerminado extends Apunte {
  libro: IdLibro
  capitulo: number
}

export const APUNTES = ['enlaces', 'versiculos', 'familias', 'expresiones', 'capitulos'] as const
export type TablaDeApuntes = (typeof APUNTES)[number]

export interface ApuntePorTabla {
  enlaces: Enlace
  versiculos: VersiculoDeTermino
  familias: EnlaceFamilia
  expresiones: EnlaceExpresion
  capitulos: CapituloTerminado
}

/** Cómo se nombra una ficha cuando hay que decir también su tabla: «definiciones:<id>». */
export type ClaveDeFicha = `${Tabla}:${Id}`
/** Lo mismo, un apunte: «enlaces:<id>». */
export type ClaveDeApunte = `${TablaDeApuntes}:${string}`

// ---------------------------------------------------------------------------
// Lo guardado y lo que se ve
// ---------------------------------------------------------------------------

/** Solo se leen: lo que se ve comparte con lo guardado las tablas en las que no cambia nada. */
type Tablas<P> = { readonly [T in keyof P]: ReadonlyMap<string, P[T]> }

/**
 * Lo guardado. De aquí sale lo que se escribe en la base, en las copias y en las instantáneas, y nada más que de aquí:
 * `clase` está para que nadie pueda guardar por error lo que se ve, ni al compilar ni al ejecutar.
 */
export interface Crudo extends Tablas<GuardadaPorTabla>, Tablas<ApuntePorTabla> {
  readonly clase: 'crudo'
  readonly marcas: ReadonlyMap<Id, Marca>
}

/**
 * Lo que se ve: todo lo que se enseña o se cuenta. Las fichas, vivas (`borradoEn` nulo) o en la papelera; lo que no se
 * ve en ningún sitio no está. Los apuntes llevan también los quitados y los de términos que no se ven: se preguntan en
 * consultas.ts. Los enlaces de una definición que no está aquí, no: todo enlace es de una que se ve, viva o en la papelera.
 */
export interface Estado extends Tablas<FichaPorTabla>, Tablas<ApuntePorTabla> {
  readonly clase: 'visto'
  /** No es la tabla guardada: una entrada por cada identificador guardado que no se enseña en ninguna de las cinco tablas. */
  readonly marcas: ReadonlyMap<Id, { readonly id: Id; readonly tabla: Tabla }>
}

/** Lo mismo, con tablas que sí se pueden cambiar: para construir uno nuevo, nunca para tocar uno que ya se usa. */
export type Modificable<T> = {
  -readonly [K in keyof T]: T[K] extends ReadonlyMap<infer I, infer R> ? Map<I, R> : T[K] extends ReadonlySet<infer I> ? Set<I> : T[K]
}

/** Lo que se calcula de lo guardado. */
export interface Calculo {
  visto: Estado
  derivado: Derivado
}

/** Por qué se ve lo que se ve cuando no es, sin más, lo guardado. Todas las listas, en orden. */
export interface Derivado {
  /**
   * Lo que se ve vivo sin estarlo en lo guardado, porque otra cosa lo necesita: «En la papelera, pero en uso». Se puede
   * usar o restaurar, no editar.
   */
  readonly porNecesidad: ReadonlyMap<ClaveDeFicha, Necesidad>
  /** Definición viva en lo guardado que se ve en la papelera porque se fue con su término → los que están en la papelera. */
  readonly conSuTermino: ReadonlyMap<Id, readonly Id[]>
  /** Definición viva que se ve en la papelera, con su letrero: al vaciar sus términos, el dueño no la vio con ellos → esos términos. */
  readonly conTerminoVaciado: ReadonlyMap<Id, readonly Id[]>
  /** Definición viva que no se ve en ningún sitio: el dueño la vio en la papelera con su término y la vació → sus términos. */
  readonly vaciadasConSuTermino: ReadonlyMap<Id, readonly Id[]>
  /** Lo mismo que los tres de arriba, para una edición → su documento (que en el segundo caso también puede no existir). */
  readonly conSuDocumento: ReadonlyMap<Id, Id>
  readonly conDocumentoVaciado: ReadonlyMap<Id, Id>
  readonly vaciadasConSuDocumento: ReadonlyMap<Id, Id>
  /** Enlaces quitados que se ven puestos, para que su definición no se quede sin ningún término. */
  readonly devueltos: ReadonlySet<string>
  /** Enlace marcado como preferido que se ve sin marca → el que se ve preferido en su mismo término y acepción. */
  readonly apagadas: ReadonlyMap<string, string>
  /** Referencias que se ven vacías porque no hay qué enseñar → lo que tienen guardado, que no se toca. */
  readonly referenciasVacias: ReadonlyMap<ClaveDeFicha, ReferenciasGuardadas>
  /** Término que se ve solo en parte → sus apuntes puestos que no se ven. Vuelven con él si se restaura. */
  readonly ocultos: ReadonlyMap<Id, readonly ClaveDeApunte[]>
  /** Término unido a otro → el término en el que se ve lo suyo: el último de la cadena. */
  readonly destino: ReadonlyMap<Id, Id>
  /** Término unido a otro → qué aporta, y a quién: al siguiente de la cadena. */
  readonly aportes: ReadonlyMap<Id, Aporte>
  readonly avisos: readonly Aviso[]
}

export interface Necesidad {
  /** De dónde sale lo que se enseña: de la papelera, de una ficha vaciada («tapada») o, si no hay ficha, hecha de nuevo. */
  desde: 'papelera' | 'tapada' | 'recreada'
  por: PorQue
  /**
   * Solo en un término: se ve en él nada más que lo que lo hace necesario (lo demás, en `ocultos`) y hace de puente en su
   * familia sin verse en ella. Es así siempre, menos en el que queda de un círculo de uniones.
   */
  parcial: boolean
}

/** Quién necesita algo que no está vivo en lo guardado. */
export interface PorQue {
  definiciones: readonly Id[]
  /** Documentos: necesitan a su autor y a quien los promulgó. */
  obras: readonly Id[]
  /** Ediciones que se crearon o restauraron después de borrar su documento. */
  ediciones: readonly Id[]
  /** Versículos y expresiones que se pusieron en un término después de borrarlo. */
  apuntes: readonly ClaveDeApunte[]
  /** Los términos de un círculo de uniones, él incluido: se unió a otro, y ese otro, a él. Se ve uno, con lo de todos. */
  circulo: readonly Id[]
}

export interface ReferenciasGuardadas {
  obraId?: Id
  edicionId?: Id
  autorId?: Id
  promulgadoPorId?: Id
}

export interface Aporte {
  /** El siguiente de la cadena. */
  a: Id
  /** Los apuntes que le pasa, con la clave que tenían en el término unido. */
  apuntes: readonly ClaveDeApunte[]
}

export type ClaseDeAviso =
  /** Se ve algo que está en la papelera o se vació. */
  | 'por-necesidad'
  /** Una definición cuya palabra no consta: se enseña en un término sin nombre. */
  | 'sin-palabra'
  /** Una definición a la que se le quitaron todos sus términos: se sigue viendo en uno. */
  | 'devuelta'
  /** Términos unidos en círculo: se ve uno. */
  | 'circulo'
  /** Una definición o una edición en la papelera porque lo suyo se vació sin que el dueño la viera con ello (o no consta). */
  | 'termino-vaciado'
  | 'documento-vaciado'
  /** Referencias que se ven vacías. */
  | 'sin-obra'
  | 'sin-edicion'
  | 'edicion-de-otra-obra'
  | 'sin-autor'
  | 'sin-promulgador'
  /** Dos preferidas en el mismo término y acepción: se ve una. */
  | 'preferidas'

/** Algo que el dueño debe saber de lo que se ve. Es un dato, con su frase ya escrita: quien lo enseñe no descifra nada. */
export interface Aviso {
  clase: ClaseDeAviso
  /** De qué ficha se habla. */
  tabla: Tabla
  id: Id
  /** Con qué se relaciona: quién la necesita, qué le falta, en qué término se ve… */
  con: readonly (ClaveDeFicha | ClaveDeApunte)[]
  frase: string
}
