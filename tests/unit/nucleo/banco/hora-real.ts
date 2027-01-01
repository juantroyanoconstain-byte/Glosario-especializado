/**
 * P19. Gana lo último en hora real (apartado 12 de DATOS-v2.md), y la parte de P5 que es del reloj.
 *
 * El dueño trabaja con dos aparatos que tienen la hora bien y con otro que la tiene mal, y de vez en cuando pasa una copia de uno a
 * otro. Aquí cada cosa que hace se apunta con la hora que es de verdad. Al final, cuando todos tienen las copias de todos, cada ficha
 * tendría que estar como la dejó la última vez: con lo último que escribió en ella y, según lo último que hizo con ella, a la vista
 * o en la papelera.
 *
 * El plan de una historia dice qué quiere hacer y cuándo; qué hace de verdad depende de lo que enseñe ese aparato en ese momento (no
 * escribe una nota en lo que ve en la papelera, ni restaura lo que ve vivo). Así el mismo plan se puede hacer en otro mundo —todos con
 * la 1.0.0, o con los relojes bien— y comparar. Cada ficha se toca por separado (las definiciones, en términos que no se borran), para
 * que cómo tiene que quedar no dependa de ninguna otra: lo mismo vale para la 1.0.0 que para la versión 2.
 */
import type { Id } from '../../../../src/dominio/tipos'
import { noEscribeNada } from '../../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../../src/datos/nucleo/fusion'
import type { Crudo, Marca, Registro } from '../../../../src/datos/nucleo/tipos'
import { crearAzar, segunPeso, type Azar } from './azar'
import { cambiosDe, textoDe, type Parte } from './guardado'
import { contarHistoria, crearMundo, crudoDe, NOMBRES, suceder, type Aparato, type Historia, type Paso, type Suceso } from './mundo'
import type { Pedido } from './pedidos'

// ---------------------------------------------------------------------------
// P5. Cada registro que escribe un gesto queda por delante del que había
// ---------------------------------------------------------------------------

/**
 * Lo que un gesto deja escrito sin que quede por delante de lo que sustituye: con una fecha que no es posterior, o de forma que al
 * juntarlo con una copia de antes volvería lo de antes. No hace falta que pase de lo que no toca.
 */
export function loQueNoVaPorDelante(antes: Crudo, despues: Crudo): string[] {
  const malos: string[] = []
  for (const { tabla, id, parte, antes: a, despues: d } of cambiosDe(antes, despues)) {
    if (!a) continue
    const que = `${tabla}:${id} (${parte})`
    if (parte === 'marca') {
      // Las marcas de «Vaciar» llevan sus propias fechas. Una se quita solo al escribir la existencia de su ficha, que tiene que ser posterior.
      const ficha: Registro | undefined = despues[(a as Marca).tabla].get(id)
      if (!d && !((ficha?.existeEn ?? 0) > (a as Marca).actualizadoEn)) malos.push(`${que} se quita, y su ficha no existe desde después`)
    } else if (!d) malos.push(`${que} desaparece`)
    else if (!(fechaDe(tabla, parte, d) > fechaDe(tabla, parte, a))) malos.push(`${que} lleva la ${fechaDe(tabla, parte, d)} y había una de ${fechaDe(tabla, parte, a)}`)
  }
  if (malos.length === 0 && textoDe(fusionarCrudo(antes, despues).crudo) !== textoDe(despues)) malos.push('al juntarlo con una copia de antes, no queda lo escrito')
  return malos
}

/** La fecha por la que se decide cada registro al juntar dos copias (apartado 1). */
function fechaDe(tabla: string, parte: Parte, registro: object): number {
  const { actualizadoEn = 0, existeEn = 0, preferidaEn = 0 } = registro as { actualizadoEn?: number; existeEn?: number; preferidaEn?: number }
  if (parte === 'preferida') return preferidaEn
  return parte === 'existencia' && tabla !== 'enlaces' ? existeEn : actualizadoEn
}

// ---------------------------------------------------------------------------
// P19. El plan de una historia
// ---------------------------------------------------------------------------

export const MINUTO = 60_000
export const HORA = 60 * MINUTO
export const DIA = 24 * HORA
/** Cuando empieza la historia: un lunes por la mañana. */
export const EMPIEZA = Date.UTC(2027, 0, 4, 9)
/** El glosario ya tenía dos años: así un aparato atrasado, aunque lo esté un año, escribe con su hora en lo que nadie ha tocado desde entonces. */
const HACE_DOS_ANOS = EMPIEZA - 2 * 365 * DIA

/** Qué toca el aparato de la hora mal: otras fichas que los demás, las mismas, o unas veces unas y otras veces otras. */
export type Toca = 'otras' | 'lo mismo' | 'mitad'
/** Todos con la versión 2; con un cuarto aparato que sigue en la 1.0.0; o empezando todos en la 1.0.0 y actualizándose por el camino. */
export type Versiones = 'v2' | 'con-v1' | 'migracion'
export interface Caso {
  /** Lo que se desvía el reloj del tercer aparato. */
  desfase: number
  toca: Toca
  versiones: Versiones
}

type Ficha = readonly [tabla: 'terminos' | 'definiciones', id: Id]
type Accion =
  /** `papelera`: mandarla o, si ya está allí, restaurarla. */
  | { que: 'escribir' | 'papelera'; aparato: number; ficha: Ficha }
  | { que: 'pasar'; de: number; a: number }
  | { que: 'actualizar'; aparato: number }
type Plan = readonly { espera: number; accion: Accion }[]

/** Pocas fichas, para que los aparatos coincidan muchas veces en la misma: es donde se nota un reloj mal. */
interface Grupo {
  /** Cada término con definiciones, y las suyas. A estos solo se les cambia el nombre: así sus definiciones se ven siempre. */
  conDefiniciones: Readonly<Record<Id, readonly Id[]>>
  sueltos: readonly Id[]
  /** Lo que crea el aparato de la hora mal si trabaja en este grupo: una definición del último término y un término suelto. */
  deLaHoraMal: readonly [definicion: Id, suelto: Id]
}
/** Las fichas en las que trabajan los aparatos con la hora bien, y las que no tocan nunca. */
const COMUNES: Grupo = { conDefiniciones: { t1: ['d1', 'd2'], t2: ['d3'] }, sueltos: ['s1', 's2'], deLaHoraMal: ['d4', 's3'] }
const OTRAS: Grupo = { conDefiniciones: { u1: ['e1', 'e2'] }, sueltos: ['r1'], deLaHoraMal: ['e3', 'r2'] }
const [A, B, EL_DE_LA_HORA_MAL, EL_DE_LA_V1] = [0, 1, 2, 3]
const ultimoTermino = (grupo: Grupo): Id => Object.keys(grupo.conDefiniciones).at(-1)!
/** Los grupos en los que trabaja el aparato de la hora mal. */
const losSuyos = (toca: Toca): Grupo[] => ({ otras: [OTRAS], 'lo mismo': [COMUNES], mitad: [COMUNES, OTRAS] })[toca]

/** El plan no depende de los relojes ni de las versiones: solo de la semilla y de qué toca el aparato de la hora mal. */
function planDe(az: Azar, toca: Toca): Plan {
  const gesto = (aparato: number, grupo: Grupo): Accion => {
    // Las que creó el aparato de la hora mal también están, si él trabaja en este grupo.
    const [suya, suyo] = losSuyos(toca).includes(grupo) ? [[grupo.deLaHoraMal[0]], [grupo.deLaHoraMal[1]]] : [[], []]
    const definiciones = [...Object.values(grupo.conDefiniciones).flat(), ...suya]
    const sueltos = [...grupo.sueltos, ...suyo]
    const [que, tabla, ids] = segunPeso<readonly ['escribir' | 'papelera', Ficha[0], readonly Id[]]>(az, [
      [['escribir', 'definiciones', definiciones], 50],
      [['papelera', 'definiciones', definiciones], 20],
      [['escribir', 'terminos', Object.keys(grupo.conDefiniciones)], 8],
      [['escribir', 'terminos', sueltos], 10],
      [['papelera', 'terminos', sueltos], 12],
    ])
    return { que, aparato, ficha: [tabla, az.elige(ids)] }
  }
  const pasos = Array.from({ length: 30 + az.entero(20) }, () => {
    const espera = az.elige([MINUTO, 10 * MINUTO, HORA, HORA, 5 * HORA])
    if (az.prob(0.3)) {
      const de = az.elige([A, B, EL_DE_LA_HORA_MAL, EL_DE_LA_V1])
      return { espera, accion: { que: 'pasar', de, a: az.elige([A, B, EL_DE_LA_HORA_MAL].filter((x) => x !== de)) } as Accion }
    }
    const aparato = segunPeso(az, [[A, 30], [B, 30], [EL_DE_LA_HORA_MAL, 25], [EL_DE_LA_V1, 15]])
    const suyas = toca === 'otras' || (toca === 'mitad' && az.prob(0.5)) ? OTRAS : COMUNES
    return { espera, accion: gesto(aparato, aparato === EL_DE_LA_HORA_MAL ? suyas : COMUNES) }
  })
  // Cada uno se actualiza en un momento distinto de los dos primeros tercios; solo cuenta si la historia es de migración.
  for (const aparato of [A, B, EL_DE_LA_HORA_MAL]) pasos.splice(az.entero(Math.floor((pasos.length * 2) / 3)), 0, { espera: MINUTO, accion: { que: 'actualizar', aparato } })
  return pasos
}

// ---------------------------------------------------------------------------
// P19. Hacerla, y contar lo que no queda como lo dejó el dueño
// ---------------------------------------------------------------------------

export interface Cuenta {
  historias: number
  /** En las que, con todas las copias en todos, dos aparatos con la versión 2 no guardan lo mismo: mirar uno solo no diría nada. */
  sinJuntar: number
  /** Las fichas con las que el dueño hizo algo. */
  miradas: number
  /** Las que no quedan como las dejó la última vez. Una puede estar mal por más de una cosa. */
  mal: number
  otroTexto: number
  perdidas: number
  resucitadas: number
  /** De las que el aparato de la hora mal ni creó ni tocó nunca: lo que les pase no es por lo que él hizo con ellas, sino por lo que contagia. */
  sinTocar: number
  malSinTocar: number
}
export const NADA: Cuenta = { historias: 0, sinJuntar: 0, miradas: 0, mal: 0, otroTexto: 0, perdidas: 0, resucitadas: 0, sinTocar: 0, malSinTocar: 0 }
const sumar = (a: Cuenta, b: Cuenta): Cuenta => Object.fromEntries(Object.keys(NADA).map((k) => [k, a[k as keyof Cuenta] + b[k as keyof Cuenta]])) as unknown as Cuenta

interface Dejada {
  /** Lo último que escribió en ella, si escribió algo. */
  texto?: string
  /** Cómo la dejó lo último que hizo: a la vista o en la papelera. */
  viva: boolean
  laTocoElDeLaHoraMal: boolean
}

export interface Hecha {
  cuenta: Cuenta
  /** Lo que se hizo de verdad, para poder contarlo si sale mal. */
  historia: Historia
  /** En español: cada ficha que no quedó como la dejó el dueño. */
  malas: string[]
}

/** Lo que enseña un aparato de una ficha, sea cual sea su versión. */
type Vista = { borradoEn: number | null; nombre?: string; miNota?: string }
const fichaDe = (a: Aparato, [tabla, id]: Ficha): Vista | undefined => (a.version === 1 ? a.datos[tabla].get(id) : a.calculo.visto[tabla].get(id))

/**
 * Hace la historia de esa semilla. `todosConLaV1`: los mismos aparatos, con los mismos relojes y el mismo plan, pero con la 1.0.0 en
 * todos y hasta el final: es con lo que se compara.
 */
export function enHoraReal(semilla: number, { desfase, toca, versiones }: Caso, todosConLaV1 = false): Hecha {
  const plan = planDe(crearAzar(semilla), toca)
  const cuantos = versiones === 'con-v1' ? 4 : 3
  const version = (aparato: number): 1 | 2 => (todosConLaV1 || versiones === 'migracion' || aparato === EL_DE_LA_V1 ? 1 : 2)
  const aparatos = Array.from({ length: cuantos }, (_, i) => ({ version: version(i), desfase: i === EL_DE_LA_HORA_MAL ? desfase : 0 }))
  const titulo = `En hora real, semilla ${semilla}: el aparato C toca ${toca}${todosConLaV1 ? ', y todos siguen con la 1.0.0' : ''}`
  const mundo = crearMundo({ titulo, aparatos })
  const sucesos: Suceso[] = []
  const dejadas = new Map<string, Dejada>()
  let hora = HACE_DOS_ANOS

  const sucede = (suceso: Suceso): Paso | null => {
    sucesos.push(suceso)
    return suceder(mundo, suceso, sucesos.length - 1)
  }
  const hace = (aparato: number, pedido: Pedido): boolean => {
    const paso = sucede({ que: 'gesto', aparato, hora, pedido })
    return paso?.que === 'gestoV1' || (paso?.que === 'gesto' && !noEscribeNada(paso.ensayo.escritura))
  }
  const pasa = (de: number, a: number, copia: string): void => {
    if (de >= cuantos || a >= cuantos) return
    sucede({ que: 'copiar', aparato: de, hora, copia })
    sucede({ que: 'importar', aparato: a, hora, copia })
  }

  // Lo de siempre lo crea uno con la hora bien, y lo pasa a los demás. Con un aparato en la 1.0.0, él: los otros no podrían dárselo.
  const primero = versiones === 'con-v1' ? EL_DE_LA_V1 : A
  for (const grupo of [COMUNES, OTRAS]) {
    for (const t of [...Object.keys(grupo.conDefiniciones), ...grupo.sueltos]) hace(primero, { op: 'crear', tabla: 'terminos', id: t, campos: { nombre: `palabra ficticia ${t}` } })
    for (const [t, suyas] of Object.entries(grupo.conDefiniciones)) {
      for (const d of suyas) hace(primero, { op: 'crear', tabla: 'definiciones', id: d, campos: { cita: `Cita ficticia ${d}.` }, en: { [t]: false } })
    }
  }
  for (let a = 0; a < cuantos; a++) if (a !== primero) pasa(primero, a, 'la primera')
  // Y ahora el de la hora mal crea dos fichas más en cada grupo en el que trabaja: llevan la fecha de su reloj desde que nacen.
  hora = EMPIEZA
  for (const grupo of losSuyos(toca)) {
    const [definicion, suelto] = grupo.deLaHoraMal
    hace(EL_DE_LA_HORA_MAL, { op: 'crear', tabla: 'definiciones', id: definicion, campos: { cita: `Cita ficticia ${definicion}.` }, en: { [ultimoTermino(grupo)]: false } })
    hace(EL_DE_LA_HORA_MAL, { op: 'crear', tabla: 'terminos', id: suelto, campos: { nombre: `palabra ficticia ${suelto}` } })
  }
  for (const a of [A, B]) pasa(EL_DE_LA_HORA_MAL, a, 'la segunda')
  const suyas = new Set(losSuyos(toca).flatMap((grupo) => grupo.deLaHoraMal))

  for (const [n, { espera, accion }] of plan.entries()) {
    hora += espera
    if (accion.que === 'pasar') pasa(accion.de, accion.a, `la ${n}`)
    else if (accion.que === 'actualizar') {
      if (versiones === 'migracion' && !todosConLaV1) sucede({ que: 'actualizar', aparato: accion.aparato, hora })
    } else if (accion.aparato < cuantos) {
      // Qué hace de verdad depende de lo que le enseñe ese aparato: no escribe en lo que ve en la papelera.
      const { aparato, ficha } = accion
      const [tabla, id] = ficha
      const laVe = fichaDe(mundo.aparatos[aparato]!, ficha)
      if (!laVe || (accion.que === 'escribir' && laVe.borradoEn !== null)) continue
      const texto = tabla === 'definiciones' ? `nota ficticia ${n}` : `nombre ficticio ${n}`
      const pedido: Pedido =
        accion.que === 'papelera'
          ? { op: laVe.borradoEn === null ? 'mandar' : 'restaurar', tabla, id }
          : { op: 'corregir', tabla, id, campos: tabla === 'definiciones' ? { miNota: texto } : { nombre: texto } }
      if (!hace(aparato, pedido)) continue
      const era = dejadas.get(ficha.join(':'))
      dejadas.set(ficha.join(':'), {
        ...(accion.que === 'escribir' ? { texto } : era?.texto !== undefined && { texto: era.texto }),
        viva: pedido.op !== 'mandar',
        laTocoElDeLaHoraMal: era?.laTocoElDeLaHoraMal === true || aparato === EL_DE_LA_HORA_MAL || suyas.has(id),
      })
    }
  }

  // Al final, las copias de todos llegan a todos los que las pueden leer, hasta que no cambia nada.
  hora += HORA
  for (const vuelta of [1, 2, 3]) for (let de = 0; de < cuantos; de++) for (let a = 0; a < cuantos; a++) if (a !== de) pasa(de, a, `la última de ${NOMBRES[de]}, vuelta ${vuelta}`)
  const [uno, ...otros] = mundo.aparatos.filter((a) => a.version === 2).map((a) => textoDe(crudoDe(a)))

  const cuenta = { ...NADA, historias: 1, sinJuntar: Number(otros.some((otro) => otro !== uno)) }
  const malas: string[] = []
  const queda = mundo.aparatos[A]!
  for (const [clave, { texto, viva, laTocoElDeLaHoraMal }] of dejadas) {
    const ficha = fichaDe(queda, clave.split(':') as unknown as Ficha)
    const seVe = ficha?.borradoEn === null
    const escrito = ficha?.miNota ?? ficha?.nombre
    // En la 1.0.0 una ficha es un solo registro: si lo último fue mandarla a la papelera, lo que se escribió antes en otro aparato no cuenta.
    const otroTexto = texto !== undefined && escrito !== texto && (queda.version === 2 || viva)
    const peros = [otroTexto && `pone «${escrito}» y lo último que escribió fue «${texto}»`, viva && !seVe && 'la dejó a la vista y no se ve', !viva && seVe && 'la dejó en la papelera y se ve']
    cuenta.miradas++
    cuenta.otroTexto += Number(otroTexto)
    cuenta.perdidas += Number(viva && !seVe)
    cuenta.resucitadas += Number(!viva && seVe)
    cuenta.sinTocar += Number(!laTocoElDeLaHoraMal)
    if (!peros.some(Boolean)) continue
    cuenta.mal++
    cuenta.malSinTocar += Number(!laTocoElDeLaHoraMal)
    malas.push(`${clave}: ${peros.filter(Boolean).join('; ')}`)
  }
  return { cuenta, historia: { titulo, aparatos, sucesos }, malas }
}

/** Varias historias seguidas de un caso: lo que suman, y la primera en la que algo queda mal, contada en español. */
export function variasEnHoraReal(caso: Caso, primera: number, cuantas: number, todosConLaV1 = false): { cuenta: Cuenta; ejemplo: string } {
  let cuenta = NADA
  let ejemplo = ''
  for (let semilla = primera; semilla < primera + cuantas; semilla++) {
    const hecha = enHoraReal(semilla, caso, todosConLaV1)
    cuenta = sumar(cuenta, hecha.cuenta)
    if (ejemplo === '' && hecha.malas.length > 0) ejemplo = `${hecha.malas.join('\n')}\n${contarHistoria(hecha.historia)}`
  }
  return { cuenta, ejemplo }
}
