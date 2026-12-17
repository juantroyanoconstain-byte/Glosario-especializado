/**
 * Ayudas para las pruebas. TODOS los datos de prueba son claramente ficticios
 * (dominios .invalid, «Autor Ficticio», «cita inventada»…): nunca se usan como contenido real.
 */
import { estadoVacio, type Estado } from '../../src/datos/estado'
import {
  guardarAutorEn,
  guardarDefinicionEn,
  guardarEdicionEn,
  guardarObraEn,
  guardarTerminoEn,
  type EntradaDefinicion,
  type EntradaObra,
} from '../../src/datos/operaciones'
import { crearReloj, type Reloj } from '../../src/datos/reloj'
import type { Autor, Definicion, Edicion, Obra, Termino } from '../../src/dominio/tipos'

export function relojDePrueba(inicio = Date.UTC(2026, 0, 1)): { reloj: Reloj; avanzar: (ms?: number) => void; ahora: () => number } {
  let t = inicio
  return {
    reloj: crearReloj(() => t),
    avanzar(ms = 1000) {
      t += ms
    },
    ahora: () => t,
  }
}

export function definicionVacia(terminoId: string): EntradaDefinicion {
  return {
    terminoId,
    acepcion: '',
    obraId: null,
    edicionId: null,
    cita: '',
    textoOriginal: '',
    localizacion: '',
    pagina: '',
    fecha: null,
    clase: 'sin',
    url: '',
    fechaConsulta: '',
    tomadaDe: '',
    estado: 'sin-verificar',
    fechaVerificacion: '',
    cotejadaCon: '',
    notaVerificacion: '',
    miNota: '',
    preferida: false,
  }
}

export function obraFicticia(autorId: string | null, cambios: Partial<EntradaObra> = {}): EntradaObra {
  return {
    titulo: 'Tratado Inventado de Pruebas',
    autorId,
    promulgadoPorId: null,
    tipoDocumento: 'Tratado',
    fecha: { precision: 'anio', anio: 1900 },
    notaFecha: '',
    idiomaOriginal: '',
    url: 'https://ejemplo.invalid/tratado',
    ...cambios,
  }
}

export interface Basicos {
  termino: Termino
  autor: Autor
  obra: Obra
  edicion: Edicion
  definicion: Definicion
}

/** Un término, un autor, una obra, una edición y una definición documentada, todo ficticio. */
export function crearBasicos(e: Estado, reloj: Reloj, nombreTermino = 'término de prueba'): Basicos {
  const termino = guardarTerminoEn(e, null, { nombre: nombreTermino, variantes: [] }, reloj)
  const autor = guardarAutorEn(e, null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '' }, reloj)
  const obra = guardarObraEn(e, null, obraFicticia(autor.id), reloj)
  const edicion = guardarEdicionEn(
    e,
    null,
    {
      obraId: obra.id,
      titulo: 'Edición de prueba',
      traductor: 'Traductor Ficticio',
      editorial: 'Editorial Inventada',
      lugar: 'Ciudad Imaginaria',
      anio: '2000',
      detalles: '',
      url: '',
    },
    reloj,
  )
  const definicion = guardarDefinicionEn(
    e,
    null,
    {
      ...definicionVacia(termino.id),
      obraId: obra.id,
      cita: 'Cita inventada para las pruebas.',
      localizacion: 'cap. 1',
      fechaConsulta: '2026-01-01',
    },
    reloj,
  )
  return { termino, autor, obra, edicion, definicion }
}

export function estadoConBasicos(): { e: Estado; b: Basicos; reloj: Reloj; avanzar: (ms?: number) => void } {
  const { reloj, avanzar } = relojDePrueba()
  const e = estadoVacio()
  const b = crearBasicos(e, reloj)
  return { e, b, reloj, avanzar }
}
