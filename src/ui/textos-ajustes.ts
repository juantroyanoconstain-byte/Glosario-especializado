/**
 * Textos de Copias (importar, deshacer, restaurar y «Unir» posibles duplicados), sin nada de pantalla: así se pueden
 * probar sin navegador. (Se llama así porque en la versión 1 todo eso estaba en Ajustes.)
 */
import { ErrorConexion, esCambioAjeno, LO_ESCRITO_SE_CONSERVA, MENSAJE_VERSION_NUEVA, MENSAJE_YA_GUARDADO } from '../datos/errores'
import type { RecuentosDeApuntes } from '../datos/estado'
import { momentoDeCopia } from '../datos/formato2'
import type { InformeUnion } from '../datos/nucleo/informe-union'
import type { TablaUnible } from '../datos/nucleo/unir'
import type { InformeImportacion } from '../datos/repositorio'
import { fechaDia, fechaHora, horaDelDia, mensajeDe, plural } from './texto'

export type Accion = 'importar' | 'deshacer' | 'restaurar' | 'unir'

const NADA: Record<Accion, string> = {
  importar: 'No se importó nada.',
  deshacer: 'No se deshizo nada.',
  restaurar: 'No se restauró nada.',
  unir: 'No se unió nada.',
}

const NO_SE_SABE: Record<Accion, string> = {
  importar:
    'No se sabe si se llegó a importar: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se importó y no lo querías, usa «Deshacer la última importación».',
  deshacer:
    'No se sabe si se llegó a deshacer la importación: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se deshizo y no lo querías, restaura la instantánea «Antes de deshacer la importación…».',
  restaurar:
    'No se sabe si se llegó a restaurar la instantánea: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se restauró y no lo querías, restaura la instantánea «Antes de restaurar…», que se guardó justo antes.',
  unir: 'No se sabe si se llegaron a unir: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos antes de volver a intentarlo.',
}

/**
 * El mensaje de un error, sin lo que se dice de lo escrito al pedir recargar: es verdad, pero en Copias no se escribe
 * nada (el aviso de arriba ya lo dice entero).
 */
export function mensajeEnAjustes(err: unknown): string {
  return mensajeDe(err).replaceAll(`: ${LO_ESCRITO_SE_CONSERVA}.`, '.')
}

/**
 * Qué decir si falla importar, deshacer, restaurar o unir. «No se importó nada» (o «deshizo», «restauró», «unió») solo
 * cuando es seguro. Si se perdió la conexión al guardar, no se sabe si se llegó a guardar (el repositorio lo trata como
 * dudoso): se dice así, y qué hacer. Si lo que se intentó antes sí se había guardado, se dice tal cual, sin «No se…
 * nada» delante. En Copias no se escribe nada: no se habla de «lo escrito».
 */
export function textoSiFalla(accion: Accion, err: unknown): string {
  const mensaje = mensajeDe(err)
  if (err instanceof ErrorConexion && mensaje !== MENSAJE_VERSION_NUEVA) return NO_SE_SABE[accion]
  if (esCambioAjeno(err) && mensaje === MENSAJE_YA_GUARDADO) return mensaje
  return `${NADA[accion]} ${mensajeEnAjustes(err)}`
}

/**
 * La primera línea de lo que se enseña al elegir una copia para importar, con su fecha y su hora en la hora de este
 * dispositivo: «Copia del 19-12-2026 a las 11:00 (versión 1.0.0 de la app).». Si `exportedAt` falta o no es una fecha y
 * hora que exista (un archivo editado a mano), «Copia de fecha desconocida…»: la copia no se rechaza por eso.
 */
export function textoCopiaElegida(exportedAt: string, appVersion: string): string {
  const ms = momentoDeCopia(exportedAt)
  const cuando = ms === null ? 'de fecha desconocida' : `del ${fechaHora(ms)}`
  return `Copia ${cuando}${appVersion ? ` (versión ${appVersion} de la app)` : ''}.`
}

/**
 * Lo que hay apuntado en los términos de una copia o de una instantánea, sin lo que no hay. De lo que no se sabe (una instantánea que guardó
 * la versión 1) no se dice nada, que no es lo mismo que decir que no hay.
 */
export const apuntados = ({ versiculos = 0, familias = 0, expresiones = 0, capitulos = 0 }: Partial<RecuentosDeApuntes>): string[] => [
  ...(versiculos ? [plural(versiculos, 'versículo', 'versículos')] : []),
  ...(familias ? [plural(familias, 'familia de palabras', 'familias de palabras')] : []),
  ...(expresiones ? [plural(expresiones, 'expresión enlazada', 'expresiones enlazadas')] : []),
  ...(capitulos ? [plural(capitulos, 'capítulo terminado', 'capítulos terminados')] : []),
]

/** Si lo que trae el archivo no es lo que la app escribió en él. No se rechaza (puede ser la única copia que quede): se dice y se pregunta. */
export const ARCHIVO_CAMBIADO =
  'Este archivo se ha dañado, o alguien lo ha cambiado a mano: lo que trae no es lo que la app escribió en él. Si tienes otra copia, trae mejor esa.'

/**
 * Antes de juntar una copia que dice que se hizo, o que trae cambios, en un momento que aquí aún no ha llegado (`copiaDelFuturo`): al
 * juntar vale lo último que se hizo, y con la hora mal puesta no se sabe qué es lo último.
 */
export function textoHoraMalPuesta({ que, cuando }: { que: 'hecha' | 'cambios'; cuando: number }, ahora: number): string {
  const dice = que === 'hecha' ? 'dice que se hizo' : 'trae cambios hechos'
  const aqui = `${horaDelDia(ahora).startsWith('01:') ? 'es la' : 'son las'} ${horaDelDia(ahora)} del ${fechaDia(ahora)}`
  return (
    `La hora de uno de tus aparatos no es buena: esta copia ${dice} el ${fechaHora(cuando)}, y aquí ${aqui}. ` +
    'Ponla bien en el aparato que esté mal antes de seguir: si no, al juntar los datos podría quedar algo que no es lo último que hiciste.'
  )
}

/** Lo último de un informe: el botón está justo debajo. */
export const PUEDES_DESHACER = 'Si algo no te convence, puedes volver atrás con «Deshacer la última importación», aquí debajo.'

/** Solo si de verdad es así: que los números sean 0 no basta, porque no cuentan los versículos, las familias ni los capítulos terminados. */
export const NADA_A_LA_VISTA = 'Lo que ves sigue igual: solo cambia lo que hay en la papelera o en las listas de tipos.'

/** Los números de un informe, sin los que son 0; si lo son todos, vacío. */
const contados = (partes: [cuantos: number, texto: string][]): string => enumerar(partes.filter(([n]) => n).map(([, texto]) => texto))

/** Lo que se cuenta de una importación, sin los datos de los que sale ni lo que se dice por su nombre (secciones/informe.ts). */
export type CuentasDeImportar = Omit<InformeImportacion, 'antes' | 'despues' | 'gano' | 'informe'>

/**
 * Lo primero del informe de una importación: qué ha pasado, en números. Detrás van, aparte, lo que ha cambiado por su nombre, los posibles
 * duplicados y PUEDES_DESHACER. `seVeIgual`: se sabe que nada de lo que se ve ha cambiado. Si no se sabe, no se dice.
 */
export function lineasImportacion(inf: CuentasDeImportar, seVeIgual = false): string[] {
  if (!inf.cambios)
    return [
      inf.modo === 'reemplazar'
        ? 'Tus datos ya eran iguales a los de la copia: no se cambió nada.'
        : 'Fusión terminada: la copia no cambiaba nada (tus datos ya tenían todo lo que trae).',
    ]
  if (inf.modo === 'reemplazar') {
    const cambios = contados([
      [inf.anadidos, plural(inf.anadidos, 'elemento que no tenías', 'elementos que no tenías')],
      [inf.actualizados, `${inf.actualizados} con otro contenido`],
      [inf.borrados, plural(inf.borrados, 'que ya no está', 'que ya no están')],
    ])
    return ['Datos reemplazados por los de la copia.', ...(cambios ? [`${cambios}.`] : seVeIgual ? [NADA_A_LA_VISTA] : [])]
  }
  const cambios = contados([
    [inf.anadidos, plural(inf.anadidos, 'nuevo', 'nuevos')],
    [inf.actualizados, plural(inf.actualizados, 'actualizado', 'actualizados')],
    [inf.restaurados, plural(inf.restaurados, 'restaurado', 'restaurados')],
    [inf.borrados, `${plural(inf.borrados, 'borrado', 'borrados')} (porque el borrado era más reciente)`],
  ])
  return [
    cambios ? `Fusión terminada: ${cambios}.` : `Fusión terminada.${seVeIgual ? ` ${NADA_A_LA_VISTA}` : ''}`,
    ...(inf.conservados
      ? [`${plural(inf.conservados, 'elemento se quedó como estaba', 'elementos se quedaron como estaban')} porque tu versión era igual o más reciente.`]
      : []),
  ]
}

/** «a», «a y b», «a, b y c». */
export function enumerar(partes: string[]): string {
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

const RECIBE: Record<TablaUnible, string> = {
  terminos: 'las definiciones y las variantes',
  autores: 'los documentos',
  obras: 'las definiciones y las ediciones',
}

/** «recibe las definiciones del otro; el otro va a la papelera». */
export function textoRecibe(tabla: TablaUnible, nombre: string, otros: number): string {
  return `«${nombre}» recibe ${RECIBE[tabla]} ${otros === 1 ? 'del otro; el otro va' : 'de los otros; los otros van'} a la papelera.`
}

/**
 * Qué pasa si después se restaura el otro. Al unir términos no se copia nada, y recupera lo suyo; lo de los autores y los
 * documentos pasa de verdad al que se queda.
 */
export function textoAyudaUnion(tabla: TablaUnible, otros: number): string {
  if (tabla === 'terminos') {
    return otros === 1
      ? 'El otro se puede restaurar desde la papelera, y entonces recupera lo suyo.'
      : 'Los otros se pueden restaurar desde la papelera, y entonces cada uno recupera lo suyo.'
  }
  return otros === 1
    ? 'El otro se puede restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a él.'
    : 'Los otros se pueden restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a ellos.'
}

export type Tiempo = 'recibe' | 'recibió'

/** «También recibe los datos que le faltan: fecha y enlace.» (vacío si no recibe ninguno). */
export function textoCompletados(completados: string[], tiempo: Tiempo): string {
  if (!completados.length) return ''
  return tiempo === 'recibe'
    ? `También recibe los datos que le faltan: ${enumerar(completados)}.`
    : `También recibió los datos que le faltaban: ${enumerar(completados)}.`
}

/** «También recibe los tipos: Papa y Santo/a.» (al unir autores; vacío si no recibe ninguno). */
export function textoTipos(tipos: string[], tiempo: Tiempo): string {
  if (!tipos.length) return ''
  return `También ${tiempo} ${tipos.length === 1 ? 'el tipo' : 'los tipos'}: ${enumerar(tipos)}.`
}

/** Lo que se dice al terminar de unir. `aBorradores`: cuántas definiciones han dejado de estar documentadas (casi nunca hay ninguna). */
export function textoUnion(tabla: TablaUnible, nombre: string, inf: InformeUnion, aBorradores: number): string {
  let texto: string
  switch (tabla) {
    case 'terminos':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.definiciones, 'definición', 'definiciones')}; ${plural(inf.aPapelera, 'término fue', 'términos fueron')} a la papelera.`
      break
    case 'autores':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.obras, 'documento', 'documentos')}; ${plural(inf.aPapelera, 'autor fue', 'autores fueron')} a la papelera.`
      break
    case 'obras':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.definiciones, 'definición', 'definiciones')} y ${plural(inf.ediciones, 'edición', 'ediciones')}; ${plural(inf.aPapelera, 'documento fue', 'documentos fueron')} a la papelera.`
      break
  }
  return [
    texto,
    textoCompletados(inf.completados, 'recibió'),
    textoTipos(inf.tipos, 'recibió'),
    ...inf.avisos,
    aBorradores ? `Ojo: ${plural(aBorradores, 'definición ha pasado', 'definiciones han pasado')} a Borradores: ya no ${aBorradores === 1 ? 'sale' : 'salen'} en la ficha.` : '',
  ]
    .filter(Boolean)
    .join(' ')
}
