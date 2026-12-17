/**
 * Los 4 ejemplos reales sobre la «obediencia» (sección 7 del encargo).
 *
 * Las citas son LITERALES y se recotejaron con el texto en bruto de su fuente el 17-12-2026
 * (ver docs/informe-verificacion.md). No añadas otras ni cambies una palabra sin volver a cotejarlas.
 * Los identificadores son fijos: así, cargarlos en varios dispositivos no crea duplicados al fusionar.
 */
import type { Autor, Definicion, Edicion, Id, Obra, RegistroPorTabla, Tabla, Termino } from '../dominio/tipos'
import { nombreRegistro } from './integridad'
import type { Estado } from './estado'
import type { Reloj } from './reloj'

type SinTiempos<T> = Omit<T, 'creadoEn' | 'actualizadoEn' | 'borradoEn'>

/** Fecha en que se recotejaron las citas con su fuente (y fecha de consulta de sus enlaces). */
export const FECHA_COTEJO = '2026-12-17'

const NOTA_RECOTEJO =
  'Verificada en su fuente el 11-12-2026 y recotejada el 17-12-2026 con el texto en bruto del enlace: coincide palabra por palabra (solo cambia el formato).'

export const ID_EJEMPLOS = {
  termino: 'ejemplo-termino-obediencia',
  benito: 'ejemplo-autor-benito-de-nursia',
  tomas: 'ejemplo-autor-tomas-de-aquino',
  iglesia: 'ejemplo-autor-iglesia-catolica',
  juanPablo: 'ejemplo-autor-juan-pablo-ii',
  regla: 'ejemplo-obra-regla',
  suma: 'ejemplo-obra-suma-teologica',
  catecismo: 'ejemplo-obra-catecismo',
  vita: 'ejemplo-obra-vita-consecrata',
  edicionRegla: 'ejemplo-edicion-regla-2008',
  defBenito: 'ejemplo-definicion-regla-5',
  defTomas: 'ejemplo-definicion-suma-104-2',
  defCatecismo: 'ejemplo-definicion-catecismo-144',
  defVita: 'ejemplo-definicion-vita-consecrata-91',
} as const

const I = ID_EJEMPLOS

const terminos: SinTiempos<Termino>[] = [{ id: I.termino, nombre: 'obediencia', variantes: [] }]

const autores: SinTiempos<Autor>[] = [
  { id: I.benito, nombre: 'San Benito de Nursia', clase: 'persona', tipos: ['Santo/a'], notaFechas: '' },
  { id: I.tomas, nombre: 'Santo Tomás de Aquino', clase: 'persona', tipos: ['Santo/a', 'Doctor/a de la Iglesia'], notaFechas: '' },
  { id: I.iglesia, nombre: 'Iglesia Católica', clase: 'organizacion', tipos: ['Magisterio'], notaFechas: '' },
  { id: I.juanPablo, nombre: 'San Juan Pablo II', clase: 'persona', tipos: ['Papa', 'Santo/a'], notaFechas: 'Canonizado el 27-04-2014.' },
]

const obras: SinTiempos<Obra>[] = [
  {
    id: I.regla,
    titulo: 'Regla',
    autorId: I.benito,
    promulgadoPorId: null,
    tipoDocumento: 'Regla',
    fecha: { precision: 'siglo', siglo: 6 },
    notaFecha: '',
    idiomaOriginal: '',
    url: '',
  },
  {
    id: I.suma,
    titulo: 'Suma Teológica',
    autorId: I.tomas,
    promulgadoPorId: null,
    // El encargo no indica el tipo de documento de la Suma: «Tratado» es el más cercano de la lista (editable).
    tipoDocumento: 'Tratado',
    fecha: { precision: 'intervalo', anio: 1271, anioFin: 1272, aprox: true },
    notaFecha: 'Datación según fuentes secundarias.',
    idiomaOriginal: '',
    url: '',
  },
  {
    id: I.catecismo,
    titulo: 'Catecismo de la Iglesia Católica',
    autorId: I.iglesia,
    promulgadoPorId: I.juanPablo,
    tipoDocumento: 'Catecismo',
    fecha: { precision: 'dia', dia: 11, mes: 10, anio: 1992 },
    notaFecha: '',
    idiomaOriginal: '',
    url: '',
  },
  {
    id: I.vita,
    titulo: 'Vita consecrata',
    autorId: I.juanPablo,
    promulgadoPorId: null,
    tipoDocumento: 'Exhortación apostólica postsinodal',
    fecha: { precision: 'dia', dia: 25, mes: 3, anio: 1996 },
    notaFecha: '',
    idiomaOriginal: '',
    url: '',
  },
]

const ediciones: SinTiempos<Edicion>[] = [
  {
    id: I.edicionRegla,
    obraId: I.regla,
    titulo: '',
    traductor: 'García M. Colombás',
    editorial: 'Movimiento Apostólico Manquehue',
    lugar: '',
    anio: '2008',
    detalles: '3.ª ed.',
    url: 'https://manquehue.org/wp-content/uploads/sites/8/2023/06/Regla-de-san-Benito-_digital.pdf',
  },
]

const base = {
  terminoId: I.termino,
  acepcion: '',
  edicionId: null,
  textoOriginal: '',
  pagina: '',
  fecha: null,
  url: '',
  fechaConsulta: FECHA_COTEJO,
  tomadaDe: '',
  fechaVerificacion: '',
  cotejadaCon: '',
  notaVerificacion: '',
  miNota: '',
  preferida: false,
} satisfies Partial<SinTiempos<Definicion>>

const definiciones: SinTiempos<Definicion>[] = [
  {
    ...base,
    id: I.defBenito,
    obraId: I.regla,
    edicionId: I.edicionRegla,
    cita: 'El primer grado de humildad es la obediencia sin demora. Esta obediencia es propia de quienes nada estiman más que a Cristo.',
    localizacion: 'cap. V, vv. 1–2',
    pagina: '53 de la edición (p. 51 del PDF)',
    clase: 'sin',
    estado: 'verificada',
    fechaVerificacion: FECHA_COTEJO,
    cotejadaCon: 'PDF de la edición de 2008 (Movimiento Apostólico Manquehue), p. 51 del PDF',
    notaVerificacion: NOTA_RECOTEJO,
  },
  {
    ...base,
    id: I.defTomas,
    obraId: I.suma,
    cita: 'Por tanto, la obediencia es virtud especial, y su objeto especial es el mandato tácito o expreso.',
    localizacion: 'II-II, q. 104, a. 2, respondo',
    clase: 'formal',
    url: 'https://hjg.com.ar/sumat/c/c104.html',
    estado: 'por-cotejar',
    notaVerificacion:
      'La web no identifica la traducción. Recotejada el 17-12-2026 con el texto en bruto del enlace: coincide palabra por palabra (solo cambia el formato).',
  },
  {
    ...base,
    id: I.defCatecismo,
    acepcion: 'obediencia de la fe',
    obraId: I.catecismo,
    cita: 'Obedecer (ob-audire) en la fe es someterse libremente a la palabra escuchada, porque su verdad está garantizada por Dios, la Verdad misma.',
    localizacion: 'n. 144',
    clase: 'formal',
    url: 'https://www.vatican.va/archive/catechism_sp/p1s1c3a1_sp.html',
    estado: 'verificada',
    fechaVerificacion: FECHA_COTEJO,
    cotejadaCon: 'Texto del Catecismo en vatican.va (el enlace indicado)',
    notaVerificacion: NOTA_RECOTEJO,
  },
  {
    ...base,
    id: I.defVita,
    obraId: I.vita,
    cita: 'En efecto, la actitud del Hijo desvela el misterio de la libertad humana como camino de obediencia a la voluntad del Padre, y el misterio de la obediencia como camino para lograr progresivamente la verdadera libertad.',
    localizacion: 'n. 91, 2.º párrafo',
    clase: 'ensenanza',
    url: 'https://www.vatican.va/content/john-paul-ii/es/apost_exhortations/documents/hf_jp-ii_exh_25031996_vita-consecrata.html',
    estado: 'verificada',
    fechaVerificacion: FECHA_COTEJO,
    cotejadaCon: 'Texto de la exhortación en vatican.va (el enlace indicado)',
    notaVerificacion: NOTA_RECOTEJO,
  },
]

/** Los ejemplos, tabla por tabla, en el orden en que se insertan (primero aquello de lo que dependen los demás). */
export const EJEMPLOS: { [T in Tabla]: SinTiempos<RegistroPorTabla[T]>[] } = { autores, terminos, obras, ediciones, definiciones }

const ORDEN: Tabla[] = ['autores', 'terminos', 'obras', 'ediciones', 'definiciones']

function referencias(tabla: Tabla, r: Record<string, unknown>): (Id | null)[] {
  switch (tabla) {
    case 'obras':
      return [r['autorId'] as Id | null, r['promulgadoPorId'] as Id | null]
    case 'ediciones':
      return [r['obraId'] as Id]
    case 'definiciones':
      return [r['terminoId'] as Id, r['obraId'] as Id | null, r['edicionId'] as Id | null]
    default:
      return []
  }
}

export interface InformeEjemplos {
  /** Registros añadidos ahora (términos, autores, obras, ediciones y definiciones). */
  anadidos: number
  /** Definiciones de ejemplo añadidas ahora. */
  definicionesAnadidas: number
  /** Registros que ya estaban. */
  yaEstaban: number
  /** Lo que no se cargó porque está en la papelera (o depende de algo que lo está). */
  enPapelera: string[]
}

/**
 * Añade al estado `e` los ejemplos que no existan. Nunca sobrescribe ni restaura nada: lo que ya está
 * se deja como está, y lo que está en la papelera (o depende de algo que lo está) no se carga.
 * Si un ejemplo se borró definitivamente (vaciando la papelera), se vuelve a crear.
 */
export function insertarEjemplos(e: Estado, reloj: Reloj): InformeEjemplos {
  const ahora = reloj()
  const informe: InformeEjemplos = { anadidos: 0, definicionesAnadidas: 0, yaEstaban: 0, enPapelera: [] }
  const vivo = (id: Id | null): boolean => {
    if (id === null) return true
    for (const t of ORDEN) {
      const r = e[t].get(id)
      if (r) return r.borradoEn === null
    }
    return false
  }
  for (const tabla of ORDEN) {
    const mapa = e[tabla] as Map<Id, RegistroPorTabla[Tabla]>
    for (const base of EJEMPLOS[tabla] as SinTiempos<RegistroPorTabla[Tabla]>[]) {
      const existente = mapa.get(base.id)
      const registro = { ...base, creadoEn: ahora, actualizadoEn: ahora, borradoEn: null } as RegistroPorTabla[Tabla]
      if (existente) {
        if (existente.borradoEn === null) informe.yaEstaban++
        else informe.enPapelera.push(nombreRegistro(tabla, existente))
        continue
      }
      if (!referencias(tabla, base as unknown as Record<string, unknown>).every(vivo)) {
        informe.enPapelera.push(nombreRegistro(tabla, registro))
        continue
      }
      e.marcas.delete(base.id)
      mapa.set(base.id, registro)
      informe.anadidos++
      if (tabla === 'definiciones') informe.definicionesAnadidas++
    }
  }
  return informe
}
