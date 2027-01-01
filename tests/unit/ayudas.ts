/**
 * Ayudas para las pruebas. TODOS los datos de prueba son claramente ficticios
 * (dominios .invalid, «Autor Ficticio», «cita inventada»…): nunca se usan como contenido real.
 */
import { mapa, type Estado } from '../../src/datos/estado'
import { gestoDeFormulario, guardarEn, nuevoId, type Destino, type EntradaDefinicion, type EntradaObra, type EntradaPorTabla } from '../../src/datos/guardar-en'
import { crearConsultas } from '../../src/datos/nucleo/consultas'
import { crudoVacio } from '../../src/datos/nucleo/crudo'
import type { Efecto } from '../../src/datos/nucleo/efecto'
import { ensayarAhora, type Gesto } from '../../src/datos/nucleo/escritura'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import type { Calculo, Crudo } from '../../src/datos/nucleo/tipos'
import { vista } from '../../src/datos/nucleo/vista'
import type { Autor, Definicion, Edicion, FichaPorTabla, Id, Obra, Tabla, Termino } from '../../src/dominio/tipos'

/**
 * Los datos de un aparato, en memoria: para probar las reglas sin base de datos. Cambian por el mismo camino que en el repositorio
 * (los gestos y los formularios), pero la hora la pone la prueba.
 */
export class Aparato {
  foto: Foto
  hora: number

  constructor(crudo: Crudo = crudoVacio(), hora = Date.UTC(2026, 0, 1)) {
    this.foto = { crudo, calculo: vista(crudo) }
    this.hora = hora
  }

  get crudo(): Crudo {
    return this.foto.crudo
  }

  get calculo(): Calculo {
    return this.foto.calculo
  }

  /** Lo que se ve. */
  get e(): Estado {
    return this.foto.calculo.visto
  }

  avanzar(ms = 1000): void {
    this.hora += ms
  }

  /** Otro aparato con los mismos datos y la misma hora (el dueño le ha llevado una copia). */
  otro(): Aparato {
    return new Aparato(this.crudo, this.hora)
  }

  hacer(gesto: Gesto): Efecto {
    const { crudo, calculo, efecto } = ensayarAhora(this.crudo, this.calculo, gesto, this.hora, nuevoId)
    this.foto = { crudo, calculo }
    return efecto
  }

  guardar<T extends Tabla>(tabla: T, destino: Destino, entrada: EntradaPorTabla[T]): FichaPorTabla[T] {
    let id: Id = ''
    this.hacer(gestoDeFormulario((clon) => void (id = guardarEn[tabla](clon, destino, entrada))))
    return mapa(this.e, tabla).get(id)!
  }

  /** Los términos en los que se ve una definición y, de cada uno, si es la preferida. */
  terminosDe(definicionId: Id): { id: Id; preferida: boolean }[] {
    return crearConsultas(this.calculo)
      .enlacesDeDefinicion(definicionId)
      .map((l) => ({ id: l.terminoId, preferida: l.preferida }))
  }
}

export function definicionVacia(terminoId: Id): EntradaDefinicion {
  return {
    terminos: [{ id: terminoId, preferida: false }],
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
  }
}

export function obraFicticia(autorId: Id | null, cambios: Partial<EntradaObra> = {}): EntradaObra {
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
export function crearBasicos(a: Aparato, nombreTermino = 'término de prueba'): Basicos {
  const termino = a.guardar('terminos', null, { nombre: nombreTermino, variantes: [] })
  const autor = a.guardar('autores', null, { nombre: 'Autor Ficticio', clase: 'persona', tipos: ['Teólogo/a'], notaFechas: '' })
  const obra = a.guardar('obras', null, obraFicticia(autor.id))
  const edicion = a.guardar('ediciones', null, {
    obraId: obra.id,
    titulo: 'Edición de prueba',
    traductor: 'Traductor Ficticio',
    editorial: 'Editorial Inventada',
    lugar: 'Ciudad Imaginaria',
    anio: '2000',
    detalles: '',
    url: '',
  })
  const definicion = a.guardar('definiciones', null, {
    ...definicionVacia(termino.id),
    obraId: obra.id,
    cita: 'Cita inventada para las pruebas.',
    localizacion: 'cap. 1',
    fechaConsulta: '2026-01-01',
  })
  return { termino, autor, obra, edicion, definicion }
}

/** Un aparato con lo de crearBasicos. */
export function conBasicos(): { a: Aparato; b: Basicos } {
  const a = new Aparato()
  return { a, b: crearBasicos(a) }
}
