/**
 * Los textos del dueño que ahora dicen lo que traía la copia. Al juntar, de cada ficha se queda entera la que se cambió más tarde: si las dos se
 * habían cambiado, lo que decía la de aquí ya no está en ningún otro sitio. Por eso va el texto de antes entero, para poder copiarlo.
 */
import { fechaLarga, isoADma } from '../dominio/fechas'
import {
  NOMBRE_CLASE,
  NOMBRE_CLASE_AUTOR,
  NOMBRE_ESTADO,
  TABLAS,
  type ClaseDefinicion,
  type EstadoVerificacion,
  type Fecha,
  type Id,
  type Tabla,
} from '../dominio/tipos'
import { conMayuscula, cual, linea, lista, nombrar, segun, type Comparacion, type Linea, type TextoCambiado } from './informe-linea'
import type { Uniones } from './informe-uniones'
import { nombreDe } from './nucleo/avisos'
import { claveDeFicha } from './nucleo/crudo'
import { camposDistintos } from './nucleo/efecto'
import type { Campos } from './nucleo/escritura'
import type { Foto } from './nucleo/informe-union'
import type { Registro } from './nucleo/tipos'

/** Cómo se llama cada dato en su formulario, y en el orden en que está en él. (`contenidoEn` es una fecha interna.) */
const ETIQUETAS: { readonly [T in Tabla]: Readonly<Record<Exclude<keyof Campos<T>, 'contenidoEn'>, string>> } = {
  terminos: { nombre: 'Término', variantes: 'Variantes' },
  autores: { nombre: 'Nombre', clase: 'Persona u organización', tipos: 'Tipos', notaFechas: 'Fechas de vida o pontificado' },
  obras: {
    titulo: 'Título',
    autorId: 'Autor',
    tipoDocumento: 'Tipo de documento',
    fecha: 'Fecha',
    notaFecha: 'De dónde sale la fecha',
    url: 'Enlace general',
    promulgadoPorId: 'Promulgado por',
    idiomaOriginal: 'Idioma original',
  },
  ediciones: {
    obraId: 'Documento',
    titulo: 'Título',
    traductor: 'Traductor',
    editorial: 'Editorial',
    lugar: 'Lugar',
    anio: 'Año',
    detalles: 'Otros datos',
    url: 'Enlace',
  },
  definiciones: {
    acepcion: 'Acepción',
    cita: 'Cita literal',
    localizacion: 'Localización exacta',
    pagina: 'Página',
    clase: 'Clase',
    obraId: 'Documento',
    fecha: 'Fecha propia',
    edicionId: 'Edición',
    url: 'Enlace concreto de la cita',
    fechaConsulta: 'Fecha de consulta',
    tomadaDe: 'Tomada de',
    estado: 'Estado de verificación',
    fechaVerificacion: 'Fecha del cotejo',
    cotejadaCon: 'Cotejada con',
    notaVerificacion: 'Nota de verificación',
    textoOriginal: 'Texto en el idioma original',
    miNota: 'Mi nota',
  },
}

/** Los datos que son otra ficha: se dicen por su nombre. */
const DE_OTRA: Readonly<Record<string, Tabla>> = { autorId: 'autores', promulgadoPorId: 'autores', obraId: 'obras', edicionId: 'ediciones' }
const NOMBRES: Readonly<Record<string, string>> = { ...NOMBRE_CLASE, ...NOMBRE_CLASE_AUTOR, ...NOMBRE_ESTADO }
/** Lo que pone una definición en la que aún no se ha elegido: cambiarlo no quita nada que hubiera dicho el dueño. */
const SIN_ELEGIR: readonly unknown[] = ['sin', 'sin-verificar'] satisfies [ClaseDefinicion, EstadoVerificacion]

/** Las fichas que se veían, también en la papelera, y en las que se ha ido algo de lo que decían. */
export function losSustituidos(c: Comparacion, uniones: Uniones): Linea[] {
  return TABLAS.flatMap((tabla) => [...c.antes.calculo.visto[tabla].keys()].flatMap((id) => laSustituida(c, uniones, tabla, id)))
}

function laSustituida(c: Comparacion, uniones: Uniones, tabla: Tabla, id: Id): Linea[] {
  const [deAqui, queda]: (Registro | undefined)[] = [c.antes.crudo[tabla].get(id), c.ahora.crudo[tabla].get(id)]
  if (!deAqui || !queda || deAqui === queda) return []
  const cambian = new Set(camposDistintos(deAqui, queda))
  if (cambian.size === 0) return []

  // Lo que el dueño veía y lo que ve, no lo guardado: el dato que apunta a algo que ya no existe se ve vacío.
  const [veia, ve] = [campos(c.antes.calculo.visto[tabla].get(id)), campos(c.ahora.calculo.visto[tabla].get(id) ?? queda)]
  let sePierdeAlgo = false
  const textos: TextoCambiado[] = []
  for (const [campo, etiqueta] of Object.entries(ETIQUETAS[tabla])) {
    if (!cambian.has(campo) || esPorUnirse(uniones, campo, veia[campo], ve[campo])) continue
    const [antes, despues] = [enTexto(c, c.antes, campo, veia[campo]), enTexto(c, c.ahora, campo, ve[campo])]
    if (antes === despues) continue
    textos.push({ campo, etiqueta, antes, despues })
    sePierdeAlgo ||= quitaAlgo(veia[campo], ve[campo])
  }
  if (!sePierdeAlgo) return []

  const suya = nombrar(c, tabla, id)
  const donde = { viva: '', 'en uso': '', papelera: ', que está en la papelera,', 'no se ve': ', que ya no se ve,' }[suya.donde]
  const cuales = lista(textos.map(({ etiqueta }) => etiqueta.charAt(0).toLowerCase() + etiqueta.slice(1)))
  const frase = `${conMayuscula(cual(suya))}${donde} ha cambiado${segun(c, ' por lo que traía la copia')}: ${cuales}.`
  return [linea({ ...suya, clase: 'sustituida', frase, textos })]
}

const campos = (ficha: Registro | undefined) => ({ ...ficha }) as Readonly<Record<string, unknown>>

/** Rellenar lo que estaba vacío, o añadir algo a una lista, no quita nada. */
function quitaAlgo(antes: unknown, despues: unknown): boolean {
  if (Array.isArray(antes)) return antes.some((x) => !(Array.isArray(despues) && despues.includes(x)))
  return typeof antes === 'string' ? antes.trim() !== '' && !SIN_ELEGIR.includes(antes) : antes !== null
}

/** Era de uno que se ha unido a otro, y ahora es del otro: lo dice la línea de la unión. */
function esPorUnirse(uniones: Uniones, campo: string, antes: unknown, despues: unknown): boolean {
  const tabla = DE_OTRA[campo]
  return tabla !== undefined && typeof antes === 'string' && uniones.get(claveDeFicha(tabla, antes))?.queda === despues
}

/** Como se leía o se lee en la app, entero, y como se escribe en su formulario (las variantes, una por línea). Vacío: no dice nada. */
function enTexto(c: Comparacion, { calculo: { visto } }: Foto, campo: string, valor: unknown): string {
  if (Array.isArray(valor)) return valor.join('\n')
  if (typeof valor === 'object') return fechaLarga(valor as Fecha | null)
  const texto = String(valor ?? '')
  const tabla = DE_OTRA[campo]
  if (tabla !== undefined) return texto && (visto[tabla].has(texto) ? nombreDe(visto, tabla, texto) : nombrar(c, tabla, texto).nombre)
  if (campo === 'clase' || campo === 'estado') return NOMBRES[texto] ?? texto
  return campo === 'fechaConsulta' || campo === 'fechaVerificacion' ? isoADma(texto) : texto
}
