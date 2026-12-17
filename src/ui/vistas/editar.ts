import { clave, comparar, limpiar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type ClaseAutor, type Id } from '../../dominio/tipos'
import { vivos, type Estado } from '../../datos/estado'
import { arrastrados, ErrorOperacion, ErrorValidacion, guardarAutorEn, guardarObraEn } from '../../datos/operaciones'
import type { Reloj } from '../../datos/reloj'
import type { Repositorio } from '../../datos/repositorio'
import { describirEdicion } from '../../dominio/cita'
import { avisar, confirmar } from '../avisos'
import { campoFecha, campoTexto, casilla, estadoFechaDe, fechaDeEstado, grupoRadios, type Campo } from '../componentes/campos'
import { h, idUnico, type Hijo } from '../h'
import { enlace, ir, type TablaEditable } from '../rutas'
import { vistaNoEncontrada } from './termino'
import type { Contexto, Vista } from './tipos'

function volver(): void {
  if (history.length > 1) history.back()
  else ir({ vista: 'inicio' })
}

function autorPorNombre(e: Estado, nombre: string) {
  const k = clave(nombre)
  return k ? vivos(e, 'autores').find((a) => clave(a.nombre) === k) : undefined
}

/** Añade a las listas editables los tipos nuevos que se hayan escrito. */
async function anadirALista(repo: Repositorio, lista: 'tiposAutor' | 'tiposDocumento', valores: string[]): Promise<void> {
  const actual = repo.listas
  const conocidos = new Set(actual[lista].map(clave))
  const nuevos = valores.map(limpiar).filter((v) => v && !conocidos.has(clave(v)))
  if (nuevos.length === 0) return
  await repo.guardarListas({ ...actual, [lista]: [...actual[lista], ...nuevos] })
}

interface Formulario {
  campos: Map<string, Campo>
  guardar: () => Promise<void>
  contenido: Hijo[]
  borrar?: () => Promise<void>
}

function pantalla(titulo: string, f: Formulario): Vista {
  const resumen = h('div', { class: 'resumen-errores', role: 'alert', tabindex: '-1', hidden: true })
  const botonGuardar = h('button', { type: 'submit', class: 'boton primario' }, 'Guardar')
  const form = h(
    'form',
    { class: 'formulario', novalidate: true },
    resumen,
    f.contenido,
    h(
      'div',
      { class: 'acciones acciones-formulario' },
      botonGuardar,
      h('button', { type: 'button', class: 'boton', onclick: volver }, 'Cancelar'),
      f.borrar ? h('button', { type: 'button', class: 'boton peligro', onclick: () => void f.borrar?.() }, 'Mandar a la papelera') : '',
    ),
  )
  // Hay cambios sin guardar desde que se escribe o se marca algo.
  let cambiado = false
  form.addEventListener('input', () => {
    cambiado = true
  })
  form.addEventListener('change', () => {
    cambiado = true
  })
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    for (const c of f.campos.values()) c.mostrarError(null)
    resumen.hidden = true
    botonGuardar.disabled = true
    try {
      await f.guardar()
      cambiado = false
      avisar('Cambios guardados.', 'exito')
      volver()
    } catch (err) {
      if (err instanceof ErrorValidacion) {
        for (const p of err.problemas) (f.campos.get(p.campo) ?? f.campos.get('nombre') ?? f.campos.get('titulo'))?.mostrarError(p.mensaje)
        resumen.replaceChildren(h('h2', null, 'No se guardó: revisa estos datos'), h('ul', null, err.problemas.map((p) => h('li', null, p.mensaje))))
        resumen.hidden = false
        resumen.focus()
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
    tieneCambios: () => cambiado,
    el: h('section', { class: 'vista-editar' }, h('h1', { tabindex: '-1' }, titulo), form),
  }
}

async function mandarAPapelera(repo: Repositorio, tabla: TablaEditable, id: Id, titulo: string, texto: string, despues: () => void) {
  const ok = await confirmar({ titulo, texto, aceptar: 'Mandar a la papelera', peligro: true })
  if (!ok) return
  try {
    await repo.mandarAPapelera(tabla, id)
    avisar('Enviado a la papelera.', 'exito')
    despues()
  } catch (err) {
    avisar(err instanceof ErrorOperacion ? err.message : String(err), 'error')
  }
}

function editarTermino(repo: Repositorio, id: Id): Vista {
  const t = repo.estado.terminos.get(id)
  if (!t || t.borradoEn !== null) return vistaNoEncontrada('Ese término no existe o está en la papelera.')
  const s = { nombre: t.nombre, variantes: t.variantes.join('\n') }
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
  return pantalla('Editar término', {
    campos,
    contenido: [...campos.values()].map((c) => c.envoltorio),
    guardar: async () => {
      await repo.guardar('terminos', id, { nombre: s.nombre, variantes: s.variantes.split('\n') })
    },
    borrar: () =>
      mandarAPapelera(
        repo,
        'terminos',
        id,
        '¿Mandar el término a la papelera?',
        n
          ? `Se mandarán a la papelera «${t.nombre}» y sus ${n} ${n === 1 ? 'definición' : 'definiciones'}. Al restaurar el término, vuelven con él.`
          : `Se mandará «${t.nombre}» a la papelera.`,
        () => ir({ vista: 'inicio' }),
      ),
  })
}

function editarAutor(repo: Repositorio, id: Id): Vista {
  const a = repo.estado.autores.get(id)
  if (!a || a.borradoEn !== null) return vistaNoEncontrada('Ese autor no existe o está en la papelera.')
  const s = { nombre: a.nombre, clase: a.clase as ClaseAutor, tipos: [...a.tipos], otroTipo: '', notaFechas: a.notaFechas }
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
  for (const t of a.tipos) if (!todosTipos.some((x) => clave(x) === clave(t))) todosTipos.push(t)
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
  campos.set('otroTipo', campoTexto({ etiqueta: 'Otro tipo (se añadirá a la lista)', valor: '', alCambiar: (v) => (s.otroTipo = v) }))
  campos.set(
    'notaFechas',
    campoTexto({ etiqueta: 'Fechas de vida o pontificado (opcional)', valor: s.notaFechas, ayuda: 'Texto libre, p. ej. «papa de 1978 a 2005».', alCambiar: (v) => (s.notaFechas = v) }),
  )
  return pantalla('Editar autor u organización', {
    campos,
    contenido: [campos.get('nombre')!.envoltorio, campos.get('clase')!.envoltorio, tipos, campos.get('otroTipo')!.envoltorio, campos.get('notaFechas')!.envoltorio],
    guardar: async () => {
      const tiposFinal = limpiar(s.otroTipo) ? [...s.tipos, s.otroTipo] : s.tipos
      await repo.guardar('autores', id, { nombre: s.nombre, clase: s.clase, tipos: tiposFinal, notaFechas: s.notaFechas })
      if (limpiar(s.otroTipo)) await anadirALista(repo, 'tiposAutor', [s.otroTipo])
    },
    borrar: () => mandarAPapelera(repo, 'autores', id, '¿Mandar este autor a la papelera?', `Se mandará «${a.nombre}» a la papelera.`, () => ir({ vista: 'inicio' })),
  })
}

function editarObra(repo: Repositorio, id: Id): Vista {
  const o = repo.estado.obras.get(id)
  if (!o || o.borradoEn !== null) return vistaNoEncontrada('Esa obra no existe o está en la papelera.')
  const e = repo.estado
  const s = {
    titulo: o.titulo,
    autor: (o.autorId && e.autores.get(o.autorId)?.nombre) || '',
    promulgadoPor: (o.promulgadoPorId && e.autores.get(o.promulgadoPorId)?.nombre) || '',
    tipoDocumento: o.tipoDocumento,
    fecha: estadoFechaDe(o.fecha),
    notaFecha: o.notaFecha,
    idiomaOriginal: o.idiomaOriginal,
    url: o.url,
  }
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
  const ediciones = vivos(e, 'ediciones').filter((x) => x.obraId === id)
  const nombres = [...new Set(vivos(e, 'autores').map((a) => a.nombre))].sort(comparar)
  return pantalla('Editar obra', {
    campos,
    contenido: [
      h('datalist', { id: idListaAutores }, nombres.map((n) => h('option', { value: n }))),
      h('datalist', { id: idListaTipos }, repo.listas.tiposDocumento.map((n) => h('option', { value: n }))),
      ...[...campos.values()].map((c) => c.envoltorio),
      ediciones.length
        ? h(
            'section',
            { class: 'bloque' },
            h('h2', null, 'Ediciones de esta obra'),
            h(
              'ul',
              null,
              ediciones.map((x) => h('li', null, describirEdicion(x), ' ', h('a', { href: enlace({ vista: 'editar', tabla: 'ediciones', id: x.id }) }, 'Editar'))),
            ),
          )
        : '',
    ],
    guardar: async () => {
      const fecha = fechaDeEstado(s.fecha)
      if (fecha.error) throw new ErrorValidacion([{ campo: 'fechaObra', mensaje: fecha.error }])
      await repo.modificar((borrador: Estado, reloj: Reloj) => {
        const resolver = (nombre: string): Id | null => {
          if (!limpiar(nombre)) return null
          return (autorPorNombre(borrador, nombre) ?? guardarAutorEn(borrador, null, { nombre, clase: 'persona', tipos: [], notaFechas: '' }, reloj)).id
        }
        guardarObraEn(
          borrador,
          id,
          {
            titulo: s.titulo,
            autorId: resolver(s.autor),
            promulgadoPorId: resolver(s.promulgadoPor),
            tipoDocumento: s.tipoDocumento,
            fecha: fecha.fecha,
            notaFecha: s.notaFecha,
            idiomaOriginal: s.idiomaOriginal,
            url: s.url,
          },
          reloj,
        )
      })
      if (limpiar(s.tipoDocumento)) await anadirALista(repo, 'tiposDocumento', [s.tipoDocumento])
    },
    borrar: () => mandarAPapelera(repo, 'obras', id, '¿Mandar esta obra a la papelera?', `Se mandará «${o.titulo}» a la papelera (con sus ediciones sin usar).`, () => ir({ vista: 'inicio' })),
  })
}

function editarEdicion(repo: Repositorio, id: Id): Vista {
  const x = repo.estado.ediciones.get(id)
  if (!x || x.borradoEn !== null) return vistaNoEncontrada('Esa edición no existe o está en la papelera.')
  const s = { ...x }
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
  return pantalla('Editar edición', {
    campos,
    contenido: [obra ? h('p', null, 'Edición de ', h('cite', null, obra.titulo), '.') : '', ...[...campos.values()].map((c) => c.envoltorio)],
    guardar: async () => {
      await repo.guardar('ediciones', id, {
        obraId: s.obraId,
        titulo: s.titulo,
        traductor: s.traductor,
        editorial: s.editorial,
        lugar: s.lugar,
        anio: s.anio,
        detalles: s.detalles,
        url: s.url,
      })
    },
    borrar: () => mandarAPapelera(repo, 'ediciones', id, '¿Mandar esta edición a la papelera?', 'Se mandará a la papelera.', volver),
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
