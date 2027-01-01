/**
 * Lo que comparten las partes de «Añadir definición» y «Editar definición» (en esta carpeta, una por archivo). La
 * pantalla (vistas/formulario.ts) lo crea una vez, al abrirse, y se lo da a cada una. Las `seccion…` devuelven su
 * sección ya montada; las `parte…`, un objeto con sus elementos y, si hace falta, cómo repintarse (y, si montan su
 * sección más tarde, `seccion`, que se llama una sola vez).
 */
import { comparar } from '../../dominio/normalizar'
import type { Id, Listas } from '../../dominio/tipos'
import { vivos } from '../../datos/estado'
import type { Repositorio } from '../../datos/repositorio'
import { campoTexto, type Campo } from '../componentes/campos'
import { h, idUnico, type Hijo } from '../h'
import type { EstadoFormulario } from './estado'

export interface Formulario {
  repo: Repositorio
  /** Lo escrito: cada campo lo cambia aquí en cuanto se escribe en él. */
  s: EstadoFormulario
  /** La definición que se edita; null, si es nueva. */
  idDefinicion: Id | null
  /** Se llama después de cambiar `s`: lo anota en este dispositivo (ver borrador-local.ts). */
  cambio: () => void
  /** Los campos por su nombre, para poner a cada uno su error. */
  campos: Map<string, Campo>
  /** Apunta un campo en `campos` y devuelve su elemento. */
  registrar: (nombre: string, c: Campo) => HTMLElement
  /** Un campo de texto que solo cambia `s[nombre]`, ya registrado con ese nombre. */
  texto: (nombre: keyof EstadoFormulario & string, etiqueta: string, extra?: Partial<Parameters<typeof campoTexto>[0]>) => HTMLElement
  /** Los tipos de autor y de documento, como estaban al abrir la pantalla. */
  listas: Listas
  /** Las sugerencias al escribir: sus elementos y el identificador de cada una, para el campo que la use. */
  datalists: HTMLElement[]
  idListaTerminos: string
  idListaObras: string
  idListaAutores: string
  idListaTipos: string
}

/**
 * Un tramo con lo que hace falta: su título (que es también el nombre del grupo, para un lector de pantalla) y sus campos,
 * siempre a la vista. Lo opcional va en un `apartado` (componentes/apartado.ts), que se despliega.
 */
export const tramo = (clave: string, titulo: string, ...dentro: Hijo[]): HTMLElement =>
  h('fieldset', { class: 'seccion', 'data-seccion': clave }, h('legend', null, h('h2', null, titulo)), h('div', { class: 'dentro' }, dentro))

/** Un tramo sin título: lo principal de una pantalla que ya se llama como él («Editar término»). */
export const tramoSinTitulo = (...dentro: Hijo[]): HTMLElement => h('div', { class: 'seccion' }, h('div', { class: 'dentro' }, dentro))

export function crearFormulario(repo: Repositorio, s: EstadoFormulario, idDefinicion: Id | null, cambio: () => void): Formulario {
  const campos = new Map<string, Campo>()

  const listas = repo.listas
  const idListaTerminos = idUnico('lista-terminos')
  const idListaObras = idUnico('lista-obras')
  const idListaAutores = idUnico('lista-autores')
  const idListaTipos = idUnico('lista-tipos')
  const nombresUnicos = (xs: string[]) => [...new Set(xs)].sort(comparar)
  const datalists = [
    h('datalist', { id: idListaTerminos }, nombresUnicos(vivos(repo.estado, 'terminos').map((t) => t.nombre)).map((n) => h('option', { value: n }))),
    h('datalist', { id: idListaObras }, nombresUnicos(vivos(repo.estado, 'obras').map((o) => o.titulo)).map((n) => h('option', { value: n }))),
    h('datalist', { id: idListaAutores }, nombresUnicos(vivos(repo.estado, 'autores').map((a) => a.nombre)).map((n) => h('option', { value: n }))),
    h('datalist', { id: idListaTipos }, listas.tiposDocumento.map((n) => h('option', { value: n }))),
  ]

  const registrar = (nombre: string, c: Campo) => {
    campos.set(nombre, c)
    return c.envoltorio
  }

  const texto = (nombre: keyof EstadoFormulario & string, etiqueta: string, extra: Partial<Parameters<typeof campoTexto>[0]> = {}) =>
    registrar(
      nombre,
      campoTexto({
        etiqueta,
        valor: String(s[nombre] ?? ''),
        nombre,
        ...extra,
        alCambiar: (v) => {
          ;(s as unknown as Record<string, unknown>)[nombre] = v
          cambio()
        },
      }),
    )

  return { repo, s, idDefinicion, cambio, campos, registrar, texto, listas, datalists, idListaTerminos, idListaObras, idListaAutores, idListaTipos }
}
