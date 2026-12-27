import { clave, comparar, limpiar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type Autor, type ClaseAutor, type Edicion, type Id, type Obra, type Termino } from '../../dominio/tipos'
import { vivos, type Estado } from '../../datos/estado'
import {
  arrastrados,
  ErrorOperacion,
  ErrorValidacion,
  guardarAutorEn,
  guardarEdicionEn,
  guardarObraEn,
  guardarTerminoEn,
  registroEditable,
} from '../../datos/operaciones'
import type { Reloj } from '../../datos/reloj'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { describirEdicion } from '../../dominio/cita'
import { avisar, confirmar } from '../avisos'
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
import { campoFecha, campoTexto, casilla, estadoFechaDe, fechaDeEstado, grupoRadios, resumenErrores, type Campo } from '../componentes/campos'
import { sigueExistiendo, slugDe } from '../consultas'
import { tramo, tramoSinTitulo } from '../formulario/comun'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { volverDonde, volverO } from '../navegacion'
import { deshacerBorrado } from '../restaurar'
import { enlace, type Ruta, type TablaEditable } from '../rutas'
import { vistaNoEncontrada } from './termino'
import type { Contexto, Vista } from './tipos'

function autorPorNombre(e: Estado, nombre: string) {
  const k = clave(nombre)
  return k ? vivos(e, 'autores').find((a) => clave(a.nombre) === k) : undefined
}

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
function noEncontrado(repo: Repositorio, tabla: TablaEditable, id: Id, texto: string): Vista {
  const hayImportacion = repo.ajuste(AJUSTE.ultimaImportacion) != null
  return vistaNoEncontrada(texto, notaDeLoAnotado(repo.estado, tabla, id, `${tabla}:${id}`, hayImportacion))
}

interface Formulario {
  campos: Map<string, Campo>
  /** Guarda lo escrito. Lo que no se cambió aquí se deja como esté guardado en ese momento (ver combinar). */
  guardar: () => Promise<void>
  contenido: Hijo[]
  escrito: Escrito<Valores>
  /** Lo manda a la papelera, si se confirma. Devuelve si se hizo. */
  borrar?: () => Promise<boolean>
  /**
   * Dónde se ve lo que se edita (Inicio, si no tiene pantalla propia): adonde se sale si no hay ninguna pantalla anterior
   * de la app a la que volver.
   */
  dondeSeVe: () => Ruta
  alSalir?: () => void
}

function pantalla(repo: Repositorio, titulo: string, f: Formulario): Vista {
  const { borrador, aviso } = f.escrito
  /** Al guardar puede cambiar: si se cambia el nombre de un término, también su dirección. */
  const alEntrar = f.dondeSeVe()
  const resumen = resumenErrores()
  const botonGuardar = h('button', { type: 'submit', class: 'boton primario' }, 'Guardar')
  // Cancelar descarta lo escrito sin preguntar (como siempre en estas pantallas): tampoco queda anotado.
  const cancelar = () => {
    borrador.borrar()
    volverO(f.dondeSeVe(), alEntrar)
  }
  const borrar = async () => {
    // Se vuelve a donde se estaba antes de su ficha, que ya no tiene nada que enseñar.
    if ((await f.borrar?.()) && form.isConnected) volverDonde((r) => sigueExistiendo(r, repo), { vista: 'glosario' })
  }
  const form = h(
    'form',
    { class: 'formulario', novalidate: true },
    resumen.el,
    f.contenido,
    h(
      'div',
      { class: 'acciones acciones-formulario' },
      botonGuardar,
      h('button', { type: 'button', class: 'boton', onclick: cancelar }, 'Cancelar'),
      f.borrar ? h('button', { type: 'button', class: 'boton peligro', onclick: () => void borrar() }, 'Mandar a la papelera') : '',
    ),
  )
  // Hay cambios sin guardar desde que se escribe o se marca algo: se anotan en este dispositivo.
  form.addEventListener('input', () => borrador.cambio())
  form.addEventListener('change', () => borrador.cambio())
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    for (const c of f.campos.values()) c.mostrarError(null)
    resumen.quitar()
    botonGuardar.disabled = true
    // Por si se pierde la conexión justo después de guardar: lo escrito ya está anotado.
    if (borrador.modificado()) borrador.anotarYa()
    try {
      await f.guardar()
      borrador.borrar()
      avisar('Cambios guardados.', 'exito')
      // Si mientras se guardaba ya se había ido a otra pantalla, se queda en ella.
      if (form.isConnected) volverO(f.dondeSeVe(), alEntrar)
    } catch (err) {
      if (err instanceof ErrorValidacion) {
        const errores = err.problemas.map((p) => ({ mensaje: p.mensaje, campo: f.campos.get(p.campo) ?? f.campos.get('nombre') ?? f.campos.get('titulo') }))
        for (const { mensaje, campo } of errores) campo?.mostrarError(mensaje)
        resumen.mostrar('No se guardó: revisa estos datos', errores)
      } else {
        avisar(err instanceof Error ? err.message : String(err), 'error')
      }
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

/** Manda el registro a la papelera, si se confirma. Lo escrito sin guardar se descarta. Devuelve si se hizo. */
async function mandarAPapelera(
  repo: Repositorio,
  borrador: BorradorLocal,
  tabla: TablaEditable,
  id: Id,
  titulo: string,
  texto: string,
): Promise<boolean> {
  const ok = await confirmar({ titulo, texto, aceptar: 'Mandar a la papelera', peligro: true })
  if (!ok) return false
  try {
    await repo.mandarAPapelera(tabla, id)
    borrador.borrar()
    avisar('Enviado a la papelera.', 'exito', { accion: deshacerBorrado(repo, tabla, id) })
    return true
  } catch (err) {
    avisar(err instanceof ErrorOperacion ? err.message : String(err), 'error')
    return false
  }
}

const valoresTermino = (t: Termino) => ({ nombre: t.nombre, variantes: t.variantes.join('\n') })

function editarTermino(repo: Repositorio, id: Id): Vista {
  const t = repo.estado.terminos.get(id)
  if (!t || t.borradoEn !== null) return noEncontrado(repo, 'terminos', id, 'Ese término no existe o está en la papelera.')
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
  const n = arrastrados(repo.estado, 'terminos', id).length
  return pantalla(repo, 'Editar término', {
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'termino', slug: slugDe(repo.estado.terminos.get(id) ?? t, repo) }),
    contenido: [tramoSinTitulo([...campos.values()].map((c) => c.envoltorio))],
    guardar: async () => {
      await repo.modificar((e, reloj) => {
        const v = combinar(base, s, valoresTermino(registroEditable(e, 'terminos', id)))
        guardarTerminoEn(e, id, { nombre: v.nombre, variantes: v.variantes.split('\n') }, reloj)
      })
    },
    borrar: () =>
      mandarAPapelera(
        repo,
        escrito.borrador,
        'terminos',
        id,
        '¿Mandar el término a la papelera?',
        n
          ? n === 1
            ? `Se mandarán a la papelera «${t.nombre}» y su definición. Al restaurar el término, vuelve con él.`
            : `Se mandarán a la papelera «${t.nombre}» y sus ${n} definiciones. Al restaurar el término, vuelven con él.`
          : `Se mandará «${t.nombre}» a la papelera.`,
      ),
  })
}

const valoresAutor = (a: Autor) => ({ nombre: a.nombre, clase: a.clase as ClaseAutor, tipos: [...a.tipos], otroTipo: '', notaFechas: a.notaFechas })

function editarAutor(repo: Repositorio, id: Id): Vista {
  const a = repo.estado.autores.get(id)
  if (!a || a.borradoEn !== null) return noEncontrado(repo, 'autores', id, 'Ese autor no existe o está en la papelera.')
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
    h('legend', null, 'Tipos (puedes marcar varios)'),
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
    guardar: async () => {
      await repo.modificar(
        (e, reloj) => {
          const v = combinar(base, s, valoresAutor(registroEditable(e, 'autores', id)))
          const tiposFinal = limpiar(v.otroTipo) ? [...v.tipos, v.otroTipo] : v.tipos
          guardarAutorEn(e, id, { nombre: v.nombre, clase: v.clase, tipos: tiposFinal, notaFechas: v.notaFechas }, reloj)
        },
        // El tipo nuevo se añade a la lista en la misma operación (con la lista al día, por si cambió en otra pestaña).
        { tiposAutor: [s.otroTipo] },
      )
    },
    borrar: () => mandarAPapelera(repo, escrito.borrador, 'autores', id, '¿Mandar este autor a la papelera?', `Se mandará «${a.nombre}» a la papelera.`),
  })
}

const nombreDeAutor = (e: Estado, id: Id | null) => (id && e.autores.get(id)?.nombre) || ''

const valoresObra = (e: Estado, o: Obra) => ({
  titulo: o.titulo,
  autor: nombreDeAutor(e, o.autorId),
  promulgadoPor: nombreDeAutor(e, o.promulgadoPorId),
  tipoDocumento: o.tipoDocumento,
  fecha: estadoFechaDe(o.fecha),
  notaFecha: o.notaFecha,
  idiomaOriginal: o.idiomaOriginal,
  url: o.url,
})

function editarObra(repo: Repositorio, id: Id): Vista {
  const o = repo.estado.obras.get(id)
  if (!o || o.borradoEn !== null) return noEncontrado(repo, 'obras', id, 'Esa obra no existe o está en la papelera.')
  const e = repo.estado
  const escrito = conBorrador('obras', id, valoresObra(e, o), 'esta obra')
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
  const ediciones = h('section', { class: 'seccion' }, h('h2', null, 'Ediciones de esta obra'), listaEdiciones)
  const pintarEdiciones = () => {
    const suyas = vivos(repo.estado, 'ediciones').filter((x) => x.obraId === id)
    ediciones.hidden = !suyas.length
    vaciarYPoner(
      listaEdiciones,
      suyas.map((x) =>
        h(
          'li',
          null,
          h(
            'a',
            { class: 'enlace-fila', href: enlace({ vista: 'editar', tabla: 'ediciones', id: x.id }) },
            h('span', null, describirEdicion(x)),
            ' ',
            h('span', { class: 'nr' }, 'Editar'),
          ),
        ),
      ),
    )
  }
  pintarEdiciones()
  const nombres = [...new Set(vivos(e, 'autores').map((a) => a.nombre))].sort(comparar)
  const los = (...nombres: string[]) => nombres.map((n) => campos.get(n)!.envoltorio)
  return pantalla(repo, 'Editar obra', {
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'inicio' }),
    contenido: [
      h('datalist', { id: idListaAutores }, nombres.map((n) => h('option', { value: n }))),
      h('datalist', { id: idListaTipos }, repo.listas.tiposDocumento.map((n) => h('option', { value: n }))),
      tramoSinTitulo(los('titulo', 'autor', 'promulgadoPor', 'tipoDocumento', 'fechaObra', 'notaFecha')),
      tramo('mas', 'Más datos', los('idiomaOriginal', 'urlObra')),
      ediciones,
    ],
    alSalir: repo.suscribir(pintarEdiciones),
    guardar: async () => {
      await repo.modificar(
        (borrador: Estado, reloj: Reloj) => {
          const v = combinar(base, s, valoresObra(borrador, registroEditable(borrador, 'obras', id)))
          const fecha = fechaDeEstado(v.fecha)
          if (fecha.error) throw new ErrorValidacion([{ campo: 'fechaObra', mensaje: fecha.error }])
          const resolver = (nombre: string): Id | null => {
            if (!limpiar(nombre)) return null
            return (autorPorNombre(borrador, nombre) ?? guardarAutorEn(borrador, null, { nombre, clase: 'persona', tipos: [], notaFechas: '' }, reloj)).id
          }
          guardarObraEn(
            borrador,
            id,
            {
              titulo: v.titulo,
              autorId: resolver(v.autor),
              promulgadoPorId: resolver(v.promulgadoPor),
              tipoDocumento: v.tipoDocumento,
              fecha: fecha.fecha,
              notaFecha: v.notaFecha,
              idiomaOriginal: v.idiomaOriginal,
              url: v.url,
            },
            reloj,
          )
        },
        // El tipo de documento se añade a la lista en la misma operación.
        { tiposDocumento: [s.tipoDocumento] },
      )
    },
    borrar: () => mandarAPapelera(repo, escrito.borrador, 'obras', id, '¿Mandar esta obra a la papelera?', `Se mandará «${o.titulo}» a la papelera (con sus ediciones sin usar).`),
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
  if (!x || x.borradoEn !== null) return noEncontrado(repo, 'ediciones', id, 'Esa edición no existe o está en la papelera.')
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
    campos,
    escrito,
    dondeSeVe: () => ({ vista: 'inicio' }),
    contenido: [obra ? h('p', null, 'Edición de ', h('cite', null, obra.titulo), '.') : '', tramoSinTitulo([...campos.values()].map((c) => c.envoltorio))],
    guardar: async () => {
      await repo.modificar((e, reloj) => {
        const actual = registroEditable(e, 'ediciones', id)
        // La obra, la que tenga ahora (no se cambia aquí).
        guardarEdicionEn(e, id, { obraId: actual.obraId, ...combinar(base, s, valoresEdicion(actual)) }, reloj)
      })
    },
    borrar: () => mandarAPapelera(repo, escrito.borrador, 'ediciones', id, '¿Mandar esta edición a la papelera?', 'Se mandará a la papelera.'),
  })
}

export function vistaEditar(ctx: Contexto, tabla: TablaEditable, id: Id): Vista {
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
