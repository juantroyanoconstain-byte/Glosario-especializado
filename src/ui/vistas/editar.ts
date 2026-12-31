/** Las pantallas «Editar…» de un término, un autor, un documento y una edición. (La de una definición es formulario.ts.) */
import { clave, comparar, limpiar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type Autor, type ClaseAutor, type Edicion, type Id, type Obra, type Termino } from '../../dominio/tipos'
import { ErrorValidacion } from '../../datos/error-operacion'
import { vivos, type Estado } from '../../datos/estado'
import { guardarAutorEn, guardarEdicionEn, guardarObraEn, guardarTerminoEn, registroEditable, type Clon } from '../../datos/guardar-en'
import { situacionDe } from '../../datos/nucleo/efecto'
import { AJUSTE, type Hecho, type Repositorio } from '../../datos/repositorio'
import { mandarALaPapelera } from '../a-la-papelera'
import { avisar } from '../avisos'
import {
  avisoRecuperado,
  borradorDeEdicion,
  combinar,
  llevarBorradorLocal,
  notaDeLoAnotado,
  recuperarEdicion,
  type BorradorLocal,
  type Valores,
} from '../componentes/borrador-local'
import { campoFecha, campoTexto, casilla, estadoFechaDe, fechaDeEstado, grupoRadios, leyenda, resumenErrores, type Campo } from '../componentes/campos'
import { seFueALaPapelera, zonaPapelera } from '../componentes/en-la-papelera'
import { avisosDe, sigueExistiendo, slugDe } from '../consultas'
import { tramo, tramoSinTitulo } from '../formulario/comun'
import { autorPorNombre } from '../formulario/guardar'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { loNoPedido } from '../lo-no-pedido'
import { volverDonde, volverO } from '../navegacion'
import type { Ruta, TablaEditable } from '../rutas'
import { mensajeDe } from '../texto'
import { edicionesDe, vistaEnUso } from './editar-en-uso'
import { vistaYaNoEsta } from './no-encontrada'
import type { Contexto, Vista } from './tipos'

/** Lo escrito en una pantalla «Editar…», anotado en este dispositivo (ver conBorrador). */
interface Escrito<V extends Valores> {
  /** Lo que muestra el formulario (y se cambia al escribir). */
  s: V
  /** Cómo estaba guardado al abrir la pantalla: lo que difiere de esto es lo que se cambió aquí. */
  base: V
  borrador: BorradorLocal
  /** El aviso de que se recuperó lo escrito, si es el caso. */
  aviso: Hijo
}

/**
 * Lo escrito en una pantalla «Editar…» se anota en este dispositivo mientras se edita (ver borrador-local.ts): no se
 * pierde si la app se recarga o se cierra. Al volver, se recupera junto con lo que haya guardado entonces (ver
 * recuperarEdicion). `guardado`: los valores del registro ahora; `este`: cómo nombrarlo («este término»…).
 */
function conBorrador<V extends Valores>(tabla: TablaEditable, id: Id, guardado: V, este: string): Escrito<V> {
  const claveB = `${tabla}:${id}`
  const r = recuperarEdicion(claveB, guardado)
  const borrador = llevarBorradorLocal(claveB, () => borradorDeEdicion(r.base, r.escrito), r.recuperado !== null)
  const aviso = r.recuperado
    ? avisoRecuperado(
        borrador,
        'Se volverá a la versión guardada.',
        r.recuperado.cambiadoDespues
          ? h(
              'p',
              null,
              `Ojo: después de que empezaras a escribir, ${este} se cambió por otro lado (en otra pestaña o ventana, al importar o al unir). Se mantiene lo que tú cambiaste y lo demás está al día: revísalo antes de guardar.`,
            )
          : '',
      )
    : ''
  return { s: r.escrito, base: r.base, borrador, aviso }
}

/**
 * El registro ya no existe o está en la papelera: no se puede editar (ni se resucita). Si quedó algo escrito aquí sin
 * guardar (ver conBorrador), se dice qué pasa con ello, sin prometer lo que no puede ser (ver notaDeLoAnotado).
 */
function noEncontrado(repo: Repositorio, tabla: TablaEditable, id: Id, que: string): Vista {
  const hayImportacion = repo.ajuste(AJUSTE.ultimaImportacion) != null
  return vistaYaNoEsta(que, notaDeLoAnotado(repo.estado, tabla, id, `${tabla}:${id}`, hayImportacion))
}

interface Formulario {
  tabla: TablaEditable
  id: Id
  campos: Map<string, Campo>
  /** Guarda lo escrito. Lo que no se cambió aquí se deja como esté guardado en ese momento (ver combinar). */
  guardar: () => Promise<Hecho>
  contenido: Hijo[]
  escrito: Escrito<Valores>
  /**
   * Dónde se ve lo que se edita (Inicio, si no tiene pantalla propia): adonde se sale si no hay ninguna pantalla anterior
   * de la app a la que volver.
   */
  dondeSeVe: () => Ruta
  alSalir?: () => void
}

function pantalla(repo: Repositorio, titulo: string, f: Formulario): Vista {
  const { tabla, id } = f
  const { borrador, aviso } = f.escrito
  /** Al guardar puede cambiar: si se cambia el nombre de un término, también su dirección. */
  const alEntrar = f.dondeSeVe()
  const resumen = resumenErrores()
  const botonGuardar = h('button', { type: 'submit', class: 'boton primario' }, 'Guardar')
  // Si entretanto se mandó a la papelera en otra pestaña. Una vez de vuelta, lo que se quiere es guardar.
  const enLaPapelera = zonaPapelera(repo, tabla, () => botonGuardar.focus())
  // Cancelar descarta lo escrito sin preguntar (como siempre en estas pantallas): tampoco queda anotado.
  const cancelar = () => {
    borrador.borrar()
    volverO(f.dondeSeVe(), alEntrar)
  }
  const borrar = async () => {
    if (!(await mandarALaPapelera(repo, tabla, id))) return
    // Lo escrito sin guardar se descarta: se ha borrado.
    borrador.borrar()
    // Se vuelve a donde se estaba antes de su ficha, que ya no tiene nada que enseñar.
    if (form.isConnected) volverDonde((r) => sigueExistiendo(r, repo), { vista: 'glosario' })
  }
  const form = h(
    'form',
    { class: 'formulario', novalidate: true },
    enLaPapelera.el,
    resumen.el,
    f.contenido,
    // Al final de los campos, y no en la barra: allí se llevaba el sitio más ancho, y es lo que menos se hace.
    h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton llano peligro', onclick: () => void borrar() }, 'Mandar a la papelera')),
    h('div', { class: 'acciones acciones-formulario' }, botonGuardar, h('button', { type: 'button', class: 'boton', onclick: cancelar }, 'Cancelar')),
  )
  // Hay cambios sin guardar desde que se escribe o se marca algo: se anotan en este dispositivo.
  form.addEventListener('input', () => borrador.cambio())
  form.addEventListener('change', () => borrador.cambio())
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    for (const c of f.campos.values()) c.mostrarError(null)
    resumen.quitar()
    enLaPapelera.quitar()
    botonGuardar.disabled = true
    // Por si se pierde la conexión justo después de guardar: lo escrito ya está anotado.
    if (borrador.modificado()) borrador.anotarYa()
    try {
      const hecho = await f.guardar()
      // Se mandó a la papelera entretanto y aquí no se había cambiado nada: no es un error, pero tampoco está guardado como se cree.
      if (situacionDe(hecho.despues.calculo, tabla, id) !== 'viva') return enLaPapelera.decir(id, 'sin guardar')
      borrador.borrar()
      avisar(['Cambios guardados.', ...loNoPedido(hecho)].join(' '), 'exito')
      // Si mientras se guardaba ya se había ido a otra pantalla, se queda en ella.
      if (form.isConnected) volverO(f.dondeSeVe(), alEntrar)
    } catch (err) {
      if (err instanceof ErrorValidacion) {
        const errores = err.problemas.map((p) => ({ mensaje: p.mensaje, campo: f.campos.get(p.campo) ?? f.campos.get('nombre') ?? f.campos.get('titulo') }))
        for (const { mensaje, campo } of errores) campo?.mostrarError(mensaje)
        resumen.mostrar('No se guardó: revisa estos datos', errores)
      } else if (seFueALaPapelera(err, repo.foto, tabla, id)) enLaPapelera.decir(id, 'sin guardar')
      else avisar(mensajeDe(err), 'error')
    } finally {
      botonGuardar.disabled = false
    }
  })
  return {
    titulo,
    esFormulario: true,
    tieneCambios: () => borrador.modificado(),
    el: h('section', { class: 'vista-editar' }, h('h1', { tabindex: '-1' }, titulo), aviso, form),
    destruir: () => {
      borrador.destruir()
      f.alSalir?.()
    },
  }
}

const valoresTermino = (t: Termino) => ({ nombre: t.nombre, variantes: t.variantes.join('\n') })

function editarTermino(repo: Repositorio, id: Id): Vista {
  const t = repo.estado.terminos.get(id)
  if (!t || t.borradoEn !== null) return noEncontrado(repo, 'terminos', id, 'Ese término')
  const escrito = conBorrador('terminos', id, valoresTermino(t), 'este término')
  const { s, base } = escrito
  const campos = new Map<string, Campo>()
  campos.set('nombre', campoTexto({ etiqueta: 'Término', valor: s.nombre, obligatorio: true, nombre: 'nombre', alCambiar: (v) => (s.nombre = v) }))
  campos.set(
    'variantes',
    campoTexto({
      etiqueta: 'Variantes (una por línea)',
      valor: s.variantes,
      multilinea: true,
      filas: 3,
      ayuda: 'Otras grafías, el término en latín… También se encuentran al buscar.',
      alCambiar: (v) => (s.variantes = v),
    }),
  )
  return pantalla(repo, 'Editar término', {
    tabla: 'terminos',
    id,
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'termino', slug: slugDe(repo.estado.terminos.get(id) ?? t, repo) }),
    contenido: [tramoSinTitulo([...campos.values()].map((c) => c.envoltorio))],
    guardar: () =>
      repo.modificar((e) => {
        const v = combinar(base, s, valoresTermino(registroEditable(e, 'terminos', id)))
        return guardarTerminoEn(e, id, { nombre: v.nombre, variantes: v.variantes.split('\n') })
      }),
  })
}

const valoresAutor = (a: Autor) => ({ nombre: a.nombre, clase: a.clase as ClaseAutor, tipos: [...a.tipos], otroTipo: '', notaFechas: a.notaFechas })

function editarAutor(repo: Repositorio, id: Id): Vista {
  const a = repo.estado.autores.get(id)
  if (!a || a.borradoEn !== null) return noEncontrado(repo, 'autores', id, 'Ese autor u organización')
  const escrito = conBorrador('autores', id, valoresAutor(a), 'este autor')
  const { s, base } = escrito
  const campos = new Map<string, Campo>()
  campos.set('nombre', campoTexto({ etiqueta: 'Nombre (tal como quieres verlo)', valor: s.nombre, obligatorio: true, nombre: 'nombre', alCambiar: (v) => (s.nombre = v) }))
  campos.set(
    'clase',
    grupoRadios<ClaseAutor>({
      leyenda: '¿Persona u organización?',
      opciones: [
        { valor: 'persona', etiqueta: NOMBRE_CLASE_AUTOR.persona },
        { valor: 'organizacion', etiqueta: NOMBRE_CLASE_AUTOR.organizacion },
      ],
      valor: s.clase,
      alCambiar: (v) => (s.clase = v),
    }),
  )
  const todosTipos = [...repo.listas.tiposAutor]
  for (const t of [...a.tipos, ...s.tipos]) if (!todosTipos.some((x) => clave(x) === clave(t))) todosTipos.push(t)
  const tipos = h(
    'fieldset',
    { class: 'campo tipos' },
    leyenda('Tipos (puedes marcar varios)'),
    h(
      'div',
      { class: 'opciones-tipos' },
      todosTipos.map(
        (tipo) =>
          casilla({
            etiqueta: tipo,
            valor: s.tipos.includes(tipo),
            alCambiar: (m) => {
              s.tipos = m ? [...s.tipos, tipo] : s.tipos.filter((x) => x !== tipo)
            },
          }).envoltorio,
      ),
    ),
  )
  campos.set('otroTipo', campoTexto({ etiqueta: 'Otro tipo (se añadirá a la lista)', valor: s.otroTipo, alCambiar: (v) => (s.otroTipo = v) }))
  campos.set(
    'notaFechas',
    campoTexto({ etiqueta: 'Fechas de vida o pontificado (opcional)', valor: s.notaFechas, ayuda: 'Texto libre, p.\u00a0ej. «papa de 1978 a 2005».', alCambiar: (v) => (s.notaFechas = v) }),
  )
  return pantalla(repo, 'Editar autor u organización', {
    tabla: 'autores',
    id,
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'autor', id }),
    contenido: [
      tramoSinTitulo(
        campos.get('nombre')!.envoltorio,
        campos.get('clase')!.envoltorio,
        tipos,
        campos.get('otroTipo')!.envoltorio,
        campos.get('notaFechas')!.envoltorio,
      ),
    ],
    guardar: () =>
      repo.modificar(
        (e) => {
          const v = combinar(base, s, valoresAutor(registroEditable(e, 'autores', id)))
          const tiposFinal = limpiar(v.otroTipo) ? [...v.tipos, v.otroTipo] : v.tipos
          return guardarAutorEn(e, id, { nombre: v.nombre, clase: v.clase, tipos: tiposFinal, notaFechas: v.notaFechas })
        },
        // El tipo nuevo se añade a la lista en la misma operación (con la lista al día, por si cambió en otra pestaña).
        { tiposAutor: [s.otroTipo] },
      ),
  })
}

const nombreDeAutor = (e: Estado, id: Id | null) => (id && e.autores.get(id)?.nombre) || ''

/** Lo que enseña el formulario de un documento guardado: de su autor y de quien lo promulgó, el nombre. */
export const valoresObra = (e: Estado, o: Obra) => ({
  titulo: o.titulo,
  autor: nombreDeAutor(e, o.autorId),
  promulgadoPor: nombreDeAutor(e, o.promulgadoPorId),
  tipoDocumento: o.tipoDocumento,
  fecha: estadoFechaDe(o.fecha),
  notaFecha: o.notaFecha,
  idiomaOriginal: o.idiomaOriginal,
  url: o.url,
})
type ValoresObra = ReturnType<typeof valoresObra>

/** Guarda en `e` lo escrito en «Editar documento». `base`: lo que enseñaba el formulario (ver Escrito). */
export function aplicarObra(e: Clon, id: Id, base: ValoresObra, s: ValoresObra): Id {
  const actual = registroEditable(e, 'obras', id)
  const v = combinar(base, s, valoresObra(e, actual))
  const fecha = fechaDeEstado(v.fecha)
  if (fecha.error) throw new ErrorValidacion([{ campo: 'fechaObra', mensaje: fecha.error }])
  /**
   * Quién es el escrito. Si su nombre no se ha tocado, el que tenía, por su identificador: por el nombre podría salir otro que se escribe
   * casi igual, y guardar otra cosa del documento se lo cambiaría sin decirlo.
   */
  const quien = (campo: 'autor' | 'promulgadoPor', suyo: Id | null): Id | null => {
    const nombre = limpiar(s[campo])
    if (nombre === limpiar(base[campo])) return suyo
    if (!nombre) return null
    const registrado = autorPorNombre(e, nombre)
    if (!registrado) return guardarAutorEn(e, null, { nombre, clase: 'persona', tipos: [], notaFechas: '' })
    // Cambiar solo las mayúsculas o las tildes no lo cambia por otro, si no hay ninguno que se llame exactamente así.
    const esElSuyo = registrado.nombre !== nombre && clave(nombreDeAutor(e, suyo)) === clave(nombre)
    return esElSuyo ? suyo : registrado.id
  }
  const { titulo, tipoDocumento, notaFecha, idiomaOriginal, url } = v
  const [autorId, promulgadoPorId] = [quien('autor', actual.autorId), quien('promulgadoPor', actual.promulgadoPorId)]
  return guardarObraEn(e, id, { titulo, autorId, promulgadoPorId, tipoDocumento, fecha: fecha.fecha, notaFecha, idiomaOriginal, url })
}

function editarObra(repo: Repositorio, id: Id): Vista {
  const o = repo.estado.obras.get(id)
  if (!o || o.borradoEn !== null) return noEncontrado(repo, 'obras', id, 'Ese documento')
  const e = repo.estado
  const escrito = conBorrador('obras', id, valoresObra(e, o), 'este documento')
  const { s, base } = escrito
  const idListaAutores = idUnico('autores')
  const idListaTipos = idUnico('tipos')
  const campos = new Map<string, Campo>()
  campos.set('titulo', campoTexto({ etiqueta: 'Título', valor: s.titulo, obligatorio: true, nombre: 'titulo', alCambiar: (v) => (s.titulo = v) }))
  campos.set(
    'autor',
    campoTexto({
      etiqueta: 'Autor (persona u organización)',
      valor: s.autor,
      lista: idListaAutores,
      ayuda: 'Si escribes un nombre que no existe, se crea un autor nuevo (persona); luego puedes completarlo.',
      alCambiar: (v) => (s.autor = v),
    }),
  )
  campos.set('promulgadoPor', campoTexto({ etiqueta: 'Promulgado por (opcional)', valor: s.promulgadoPor, lista: idListaAutores, alCambiar: (v) => (s.promulgadoPor = v) }))
  campos.set('tipoDocumento', campoTexto({ etiqueta: 'Tipo de documento', valor: s.tipoDocumento, lista: idListaTipos, alCambiar: (v) => (s.tipoDocumento = v) }))
  campos.set(
    'fechaObra',
    campoFecha({ leyenda: 'Fecha del texto', valor: s.fecha, permitirVacia: true, nombre: 'fechaObra', alCambiar: (v) => (s.fecha = v) }),
  )
  campos.set('notaFecha', campoTexto({ etiqueta: '¿De dónde sale esa fecha? (opcional)', valor: s.notaFecha, alCambiar: (v) => (s.notaFecha = v) }))
  campos.set('idiomaOriginal', campoTexto({ etiqueta: 'Idioma original (opcional)', valor: s.idiomaOriginal, alCambiar: (v) => (s.idiomaOriginal = v) }))
  campos.set('urlObra', campoTexto({ etiqueta: 'Enlace general (opcional)', valor: s.url, tipo: 'url', modoEntrada: 'url', nombre: 'urlObra', alCambiar: (v) => (s.url = v) }))
  // Un formulario no se vuelve a pintar cuando cambian los datos, pero esta lista solo se mira: siempre está al día (también
  // al volver de borrar una edición y pulsar «Deshacer»).
  const listaEdiciones = h('ul', { class: 'lista' })
  const ediciones = h('section', { class: 'seccion' }, h('h2', null, 'Ediciones de este documento'), listaEdiciones)
  const pintarEdiciones = () => {
    const suyas = edicionesDe(repo.estado, id)
    ediciones.hidden = suyas === null
    vaciarYPoner(listaEdiciones, suyas)
  }
  pintarEdiciones()
  const nombres = [...new Set(vivos(e, 'autores').map((a) => a.nombre))].sort(comparar)
  const los = (...nombres: string[]) => nombres.map((n) => campos.get(n)!.envoltorio)
  // Su autor, o quien lo promulgó, ya no está entre los datos: aquí se arregla.
  const leFalta = avisosDe('obras', id, repo).filter((a) => a.clase === 'sin-autor' || a.clase === 'sin-promulgador')
  return pantalla(repo, 'Editar documento', {
    tabla: 'obras',
    id,
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'inicio' }),
    contenido: [
      leFalta.map((a) => h('p', { class: 'nota' }, a.frase)),
      h('datalist', { id: idListaAutores }, nombres.map((n) => h('option', { value: n }))),
      h('datalist', { id: idListaTipos }, repo.listas.tiposDocumento.map((n) => h('option', { value: n }))),
      tramoSinTitulo(los('titulo', 'autor', 'promulgadoPor', 'tipoDocumento', 'fechaObra', 'notaFecha')),
      tramo('mas', 'Más datos', los('idiomaOriginal', 'urlObra')),
      ediciones,
    ],
    alSalir: repo.suscribir(pintarEdiciones),
    // El tipo de documento se añade a la lista en la misma operación.
    guardar: () => repo.modificar((e) => aplicarObra(e, id, base, s), { tiposDocumento: [s.tipoDocumento] }),
  })
}

const valoresEdicion = (x: Edicion) => ({
  titulo: x.titulo,
  traductor: x.traductor,
  editorial: x.editorial,
  lugar: x.lugar,
  anio: x.anio,
  detalles: x.detalles,
  url: x.url,
})

function editarEdicion(repo: Repositorio, id: Id): Vista {
  const x = repo.estado.ediciones.get(id)
  if (!x || x.borradoEn !== null) return noEncontrado(repo, 'ediciones', id, 'Esa edición')
  const escrito = conBorrador('ediciones', id, valoresEdicion(x), 'esta edición')
  const { s, base } = escrito
  const campos = new Map<string, Campo>()
  const texto = (k: 'titulo' | 'traductor' | 'editorial' | 'lugar' | 'anio' | 'detalles' | 'url', etiqueta: string, nombre?: string) =>
    campos.set(
      nombre ?? k,
      campoTexto({ etiqueta, valor: s[k], tipo: k === 'url' ? 'url' : undefined, nombre, alCambiar: (v) => (s[k] = v) }),
    )
  texto('titulo', 'Título de la edición (si difiere)', 'edicion')
  texto('traductor', 'Traductor')
  texto('editorial', 'Editorial')
  texto('lugar', 'Lugar')
  texto('anio', 'Año de la edición')
  texto('detalles', 'Otros datos (número de edición, tomo…)')
  texto('url', 'Enlace (opcional)', 'urlEdicion')
  const obra = repo.estado.obras.get(x.obraId)
  return pantalla(repo, 'Editar edición', {
    tabla: 'ediciones',
    id,
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'inicio' }),
    contenido: [obra ? h('p', null, 'Edición de ', h('cite', null, obra.titulo), '.') : '', tramoSinTitulo([...campos.values()].map((c) => c.envoltorio))],
    guardar: () =>
      repo.modificar((e) => {
        const actual = registroEditable(e, 'ediciones', id)
        // El documento, el que tenga ahora (no se cambia aquí).
        return guardarEdicionEn(e, id, { obraId: actual.obraId, ...combinar(base, s, valoresEdicion(actual)) })
      }),
  })
}

export function vistaEditar(ctx: Contexto, tabla: TablaEditable, id: Id): Vista {
  // Lo que está en la papelera y se sigue viendo, porque algo lo usa, no se cambia sin restaurarlo antes.
  if (situacionDe(ctx.repo.foto.calculo, tabla, id) === 'en uso') return vistaEnUso(ctx.repo, tabla, id)
  switch (tabla) {
    case 'terminos':
      return editarTermino(ctx.repo, id)
    case 'autores':
      return editarAutor(ctx.repo, id)
    case 'obras':
      return editarObra(ctx.repo, id)
    case 'ediciones':
      return editarEdicion(ctx.repo, id)
  }
}
