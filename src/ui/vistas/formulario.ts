import { hoyISO } from '../../dominio/fechas'
import { clave, limpiar } from '../../dominio/normalizar'
import {
  NOMBRE_CLASE,
  type ClaseDefinicion,
  type Definicion,
  type EstadoVerificacion,
  type Id,
} from '../../dominio/tipos'
import type { Problema } from '../../dominio/validacion'
import { ErrorOperacion, ErrorValidacion, igual } from '../../datos/operaciones'
import { AJUSTE } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import {
  avisoRecuperado,
  borrarBorradorLocal,
  leerBorradorLocal,
  llevarBorradorLocal,
  notaDeLoAnotado,
} from '../componentes/borrador-local'
import { campoFecha, campoTexto, casilla, grupoRadios } from '../componentes/campos'
import { indice, slugDe } from '../consultas'
import { crearFormulario } from '../formulario/comun'
import { parteEdicion } from '../formulario/edicion'
import {
  conLoGuardado,
  formularioDe,
  formularioVacio,
  recuperarFormulario,
  visible,
  type Anotado,
  type EstadoFormulario,
} from '../formulario/estado'
import {
  aplicarFormulario,
  FaltanParaDocumentada,
  resolverObra,
  terminoPorNombre,
  yaGuardado,
} from '../formulario/guardar'
import { parteObra } from '../formulario/obra'
import { h, vaciarYPoner } from '../h'
import { enlace, ir, type Ruta } from '../rutas'
import type { Contexto, Vista } from './tipos'

export { conLoGuardado, formularioDe, formularioRecuperado, formularioVacio, recuperarFormulario, type EstadoFormulario } from '../formulario/estado'
export { aplicarFormulario, FaltanParaDocumentada, resolverObra, yaGuardado } from '../formulario/guardar'

// ---------------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------------

export function vistaFormulario(ctx: Contexto, idDefinicion: Id | null, terminoInicial?: Id): Vista {
  const { repo } = ctx
  const existente = idDefinicion ? repo.estado.definiciones.get(idDefinicion) : undefined
  if (idDefinicion && (!existente || existente.borradoEn !== null)) {
    // Si quedó algo escrito aquí sin guardar, qué pasa con ello (ver notaDeLoAnotado).
    const hayImportacion = repo.ajuste(AJUSTE.ultimaImportacion) != null
    const nota = notaDeLoAnotado(repo.estado, 'definiciones', idDefinicion, idDefinicion, hayImportacion)
    return {
      titulo: 'Definición no encontrada',
      el: h(
        'section',
        null,
        h('h1', { tabindex: '-1' }, 'Definición no encontrada'),
        h('p', null, 'Puede que se haya borrado o que esté en la papelera.'),
        nota ? h('p', null, nota) : '',
        h('p', null, h('a', { href: enlace({ vista: 'inicio' }) }, 'Volver al inicio')),
      ),
    }
  }

  const claveBorrador = idDefinicion ?? 'nueva'
  const inicial = existente ? formularioDe(existente, repo.estado) : formularioVacio()
  if (!existente && terminoInicial) inicial.termino = repo.estado.terminos.get(terminoInicial)?.nombre ?? ''
  // En «Editar definición», cómo está guardada ahora: lo que difiera de esto es lo que se cambia aquí (ver conLoGuardado).
  const base = existente ? formularioDe(existente, repo.estado) : null
  const leido = recuperarFormulario(leerBorradorLocal(claveBorrador), repo.estado, idDefinicion)
  // Si lo anotado ya está guardado tal cual (se guardó, pero el formulario no llegó a enterarse), sobra. También, en
  // «Editar definición», si junto con lo guardado ahora no cambia nada.
  const yaEstaba = leido ? yaGuardado(repo.estado, leido.s, idDefinicion) : null
  const sobra = yaEstaba !== null || (leido !== null && base !== null && igual(visible(leido.s), visible(base)))
  if (sobra) borrarBorradorLocal(claveBorrador)
  const recuperado = sobra ? null : leido
  const s: EstadoFormulario = recuperado?.s ?? inicial
  // La obra elegida, con el título que tiene ahora (por si se le corrigió después de empezar a escribir).
  const obraInicial = resolverObra(repo.estado, s)
  if (obraInicial.tipo === 'existente' && clave(obraInicial.obra.titulo) !== clave(s.obra)) s.obra = obraInicial.obra.titulo
  // Lo escrito se anota en este dispositivo mientras se edita (ver borrador-local.ts), con `base` (ver Anotado).
  const borrador = llevarBorradorLocal(claveBorrador, (): Anotado => (base ? { ...s, base } : s), recuperado !== null)
  const cambio = () => borrador.cambio()

  const f = crearFormulario(repo, s, cambio)
  const { campos, registrar, texto, datalists, idListaTerminos } = f
  const edicion = parteEdicion(f)

  // --- Término -------------------------------------------------------------
  const pistaTermino = h('p', { class: 'ayuda', 'aria-live': 'polite' })
  const pintarPistaTermino = () => {
    const t = terminoPorNombre(repo.estado, s.termino)
    if (!limpiar(s.termino)) pistaTermino.textContent = ''
    else if (t) {
      const n = indice(repo).documentadasPor.get(t.id)?.length ?? 0
      pistaTermino.textContent = `Término registrado: «${t.nombre}» (${n} ${n === 1 ? 'definición documentada' : 'definiciones documentadas'}).`
    } else pistaTermino.textContent = `Se creará el término nuevo «${limpiar(s.termino)}».`
  }
  const campoTermino = campoTexto({
    etiqueta: 'Término',
    valor: s.termino,
    obligatorio: true,
    lista: idListaTerminos,
    ayuda: 'Por ejemplo: testigo. Si ya existe, se usa el registrado.',
    nombre: 'termino',
    alCambiar: (v) => {
      s.termino = v
      pintarPistaTermino()
      cambio()
    },
  })
  campoTermino.envoltorio.appendChild(pistaTermino)
  pintarPistaTermino()

  const obra = parteObra(f, edicion.pintar)

  // --- Verificación ------------------------------------------------------------
  const zonaVerificacion = h('div', { class: 'zona-verificacion' })
  const pintarVerificacion = () => {
    vaciarYPoner(
      zonaVerificacion,
      registrar(
        'estado',
        grupoRadios<EstadoVerificacion>({
          leyenda: 'Estado de verificación',
          nombre: 'estado',
          opciones: [
            { valor: 'sin-verificar', etiqueta: 'Sin verificar', ayuda: 'Aún no la comparé con la fuente.' },
            { valor: 'por-cotejar', etiqueta: 'Por cotejar', ayuda: 'Pendiente de comparar con el original o con la edición.' },
            { valor: 'verificada', etiqueta: 'Verificada', ayuda: 'La comparé palabra por palabra con la fuente.' },
          ],
          valor: s.estado,
          alCambiar: (v) => {
            s.estado = v
            if (v === 'verificada' && !s.fechaVerificacion) s.fechaVerificacion = hoyISO()
            cambio()
            pintarVerificacion()
          },
        }),
      ),
      s.estado === 'verificada'
        ? [
            registrar(
              'fechaVerificacion',
              campoTexto({
                etiqueta: 'Fecha del cotejo',
                tipo: 'date',
                valor: s.fechaVerificacion,
                nombre: 'fechaVerificacion',
                alCambiar: (v) => {
                  s.fechaVerificacion = v
                  cambio()
                },
              }),
            ),
            registrar(
              'cotejadaCon',
              campoTexto({
                etiqueta: 'Cotejada con',
                valor: s.cotejadaCon,
                ayuda: 'Con qué la comparaste: la edición impresa, el PDF, la página web…',
                nombre: 'cotejadaCon',
                alCambiar: (v) => {
                  s.cotejadaCon = v
                  cambio()
                },
              }),
            ),
          ]
        : '',
      registrar(
        'notaVerificacion',
        campoTexto({
          etiqueta: 'Nota de verificación (opcional)',
          valor: s.notaVerificacion,
          multilinea: true,
          filas: 2,
          alCambiar: (v) => {
            s.notaVerificacion = v
            cambio()
          },
        }),
      ),
    )
  }
  pintarVerificacion()

  const resumenErrores = h('div', { class: 'resumen-errores', role: 'alert', tabindex: '-1', hidden: true })
  /** Dónde se ve una definición guardada: en la ficha de su término si está documentada; si no, en «Borradores». */
  const dondeEsta = (def: Definicion): { ruta: Ruta; documentada: boolean } => {
    const termino = repo.estado.terminos.get(def.terminoId)
    const documentada = indice(repo).documentadasPor.get(def.terminoId)?.some((d) => d.id === def.id) ?? false
    return documentada && termino ? { ruta: { vista: 'termino', slug: slugDe(termino, repo) }, documentada } : { ruta: { vista: 'borradores' }, documentada: false }
  }
  // Lo recuperado en «Añadir definición» que ya se había guardado antes (y no está igual): se cambia esa misma.
  const guardadaAntes = !existente && recuperado ? repo.estado.definiciones.get(recuperado.s.ids.definicion) : undefined
  const aviso = recuperado
    ? avisoRecuperado(
        borrador,
        existente ? 'Se volverá a la versión guardada.' : 'Se borrará lo recuperado y el formulario volverá a empezar.',
        guardadaAntes && guardadaAntes.borradoEn === null
          ? h('p', null, 'Ojo: esta definición ya se había guardado antes. Al guardar, se cambia esa misma por lo que ves aquí (no se añade otra).')
          : recuperado.cambiadoDespues
            ? h(
                'p',
                null,
                'Ojo: después de que empezaras a escribir, esta definición (o el nombre de su término o el título de su obra) se cambió por otro lado (en otra pantalla, en otra pestaña o ventana, al importar o al unir). Se mantiene lo que tú cambiaste y lo demás está al día: revísalo antes de guardar.',
              )
            : '',
      )
    : yaEstaba && !existente
      ? h(
          'div',
          { class: 'nota' },
          h('p', null, 'Lo que estabas escribiendo la última vez ya se había guardado: no hace falta volver a guardarlo.'),
          h('p', null, h('a', { href: enlace(dondeEsta(yaEstaba).ruta) }, 'Ver la definición')),
        )
      : ''

  const botonGuardar = h('button', { type: 'submit', class: 'boton primario' }, 'Guardar')
  const botonBorrador = h('button', { type: 'button', class: 'boton' }, 'Guardar como borrador')
  // En el teléfono, «Cancelar» va al final del formulario para que la barra fija quepa en una fila.
  const botonCancelar = h('button', { type: 'button', class: 'boton cancelar-en-barra' }, 'Cancelar')
  const botonCancelarFinal = h('button', { type: 'button', class: 'boton cancelar-al-final' }, 'Cancelar')

  const form = h(
    'form',
    { class: 'formulario', novalidate: true },
    datalists,
    resumenErrores,
    h(
      'fieldset',
      { class: 'seccion' },
      h('legend', null, 'Término'),
      registrar('termino', campoTermino),
      texto('acepcion', 'Acepción (opcional)', { ayuda: 'Si la definición se refiere a un sentido concreto, p. ej. «testigo en un juicio».' }),
    ),
    obra.seccion(),
    h(
      'fieldset',
      { class: 'seccion' },
      h('legend', null, 'Cita'),
      texto('cita', 'Cita literal', {
        multilinea: true,
        filas: 5,
        obligatorio: true,
        ayuda: 'Copiada palabra por palabra, sin comillas. Marca los cortes con […] y los añadidos entre corchetes.',
      }),
      texto('localizacion', 'Localización exacta', {
        obligatorio: true,
        ayuda: 'Número, capítulo y versículos, cuestión y artículo, canon… p. ej. «n. 144» o «II-II, q. 104, a. 2».',
      }),
      texto('pagina', 'Página', { ayuda: 'En la edición usada. Si no hay páginas fijas: capítulo, sección o posición; en audio o video, el minuto.' }),
      registrar(
        'clase',
        grupoRadios<ClaseDefinicion>({
          leyenda: 'Clase',
          opciones: (['formal', 'ensenanza', 'sin'] as const).map((c) => ({ valor: c, etiqueta: NOMBRE_CLASE[c] })),
          valor: s.clase,
          alCambiar: (v) => {
            s.clase = v
            cambio()
          },
        }),
      ),
    ),
    h(
      'details',
      { class: 'seccion plegable', 'data-seccion': 'consulta' },
      h('summary', null, 'Dónde consultarla'),
      h('p', { class: 'ayuda' }, 'Hace falta un enlace que lleve al texto citado (con su fecha de consulta) o una edición con editorial, año y página.'),
      texto('url', 'Enlace concreto de la cita', {
        tipo: 'url',
        modoEntrada: 'url',
        ayuda: 'Si lo dejas vacío, vale el de la edición o el de la obra.',
      }),
      texto('fechaConsulta', 'Fecha de consulta', { tipo: 'date' }),
      edicion.zona,
      texto('tomadaDe', 'Tomada de (si es de segunda mano)', {
        ayuda: 'Libro, página o web de donde copiaste la cita, si no la tomaste del original.',
      }),
    ),
    h('details', { class: 'seccion plegable', 'data-seccion': 'verificacion' }, h('summary', null, 'Verificación'), zonaVerificacion),
    h(
      'details',
      { class: 'seccion plegable', 'data-seccion': 'mas' },
      h('summary', null, 'Más datos'),
      registrar(
        'fechaPropia',
        campoFecha({
          leyenda: 'Fecha propia de esta cita (opcional)',
          valor: s.fechaPropia,
          permitirVacia: true,
          ayuda: 'Solo si no coincide con la de la obra; si la pones, es la que se muestra.',
          nombre: 'fechaPropia',
          alCambiar: (v) => {
            s.fechaPropia = v
            cambio()
          },
        }),
      ),
      texto('textoOriginal', 'Texto en el idioma original (opcional)', { multilinea: true, filas: 3 }),
      texto('miNota', 'Mi nota (opcional)', {
        multilinea: true,
        filas: 3,
        ayuda: 'Tus comentarios o paráfrasis. Nunca se copian con la cita.',
      }),
      registrar(
        'preferida',
        casilla({
          etiqueta: 'Preferida para este término (y acepción)',
          valor: s.preferida,
          ayuda: 'Sale primero en la ficha. Si otra era la preferida, deja de serlo.',
          alCambiar: (v) => {
            s.preferida = v
            cambio()
          },
        }),
      ),
    ),
    h('div', { class: 'acciones acciones-formulario' }, botonGuardar, botonBorrador, botonCancelar),
    botonCancelarFinal,
  )
  obra.pintar()

  const limpiarErrores = () => {
    for (const c of campos.values()) c.mostrarError(null)
    resumenErrores.hidden = true
    resumenErrores.replaceChildren()
  }

  const ENFOQUE: Record<string, string> = {
    autor: 'autor',
    tipoDocumento: 'tipoDocumento',
    fecha: 'fechaPropia',
    consulta: 'url',
    titulo: 'obra',
  }

  // `soloFaltan`: lo único que impide guardarla es lo que falta para que esté documentada (como borrador sí se guardaría).
  const mostrarErrores = (problemas: Problema[], soloFaltan: boolean) => {
    limpiarErrores()
    const r = resolverObra(repo.estado, s)
    for (const p of problemas) {
      let destino = p.campo as string
      if (r.tipo === 'nueva' && p.campo === 'fecha') destino = 'fechaObra'
      if (r.tipo === 'existente' && (p.campo === 'autor' || p.campo === 'tipoDocumento')) destino = 'obra'
      // A la edición nueva le falta la editorial o el año: el error va junto al primero de los dos que esté vacío.
      if (p.campo === 'edicion' && s.edicion === 'nueva') {
        if (!limpiar(s.edicionNueva.editorial)) destino = 'edicion-editorial'
        else if (!limpiar(s.edicionNueva.anio)) destino = 'edicion-anio'
      }
      const c = campos.get(destino) ?? campos.get(ENFOQUE[p.campo] ?? '') ?? campos.get('obra')
      c?.mostrarError(p.mensaje)
      c?.envoltorio.closest('details')?.setAttribute('open', '')
    }
    resumenErrores.hidden = false
    vaciarYPoner(
      resumenErrores,
      h('h2', null, soloFaltan ? 'No se guardó: faltan datos para que esté documentada' : 'No se guardó: revisa estos datos'),
      h(
        'ul',
        null,
        problemas.map((p) => h('li', null, p.mensaje)),
      ),
      soloFaltan ? h('p', null, 'Si aún no los tienes, usa «Guardar como borrador»: quedará en Borradores, sin salir en la ficha.') : '',
    )
    resumenErrores.focus()
  }

  let guardando = false
  const enviar = async (modo: 'documentada' | 'borrador') => {
    if (guardando) return
    guardando = true
    botonGuardar.disabled = true
    botonBorrador.disabled = true
    borrador.anotarYa()
    try {
      // En «Editar definición», junto con lo que haya guardado ahora (por si se cambió por otro lado: ver conLoGuardado).
      const def = await repo.modificar((e, reloj) =>
        aplicarFormulario(e, reloj, base && idDefinicion ? conLoGuardado(e, idDefinicion, base, s) : s, idDefinicion, modo),
      )
      borrador.borrar()
      const { ruta, documentada } = dondeEsta(def)
      if (documentada) avisar(modo === 'borrador' ? 'Guardada. Estaba completa, así que ya sale en la ficha.' : 'Definición guardada.', 'exito')
      else avisar('Guardada como borrador: está en «Borradores» y no sale en la ficha hasta que esté completa.', 'exito')
      ir(ruta)
    } catch (err) {
      if (err instanceof ErrorValidacion) mostrarErrores(err.problemas, err instanceof FaltanParaDocumentada)
      else if (err instanceof ErrorOperacion) avisar(err.message, 'error')
      else avisar(`No se pudo guardar: ${err instanceof Error ? err.message : String(err)}`, 'error')
    } finally {
      guardando = false
      botonGuardar.disabled = false
      botonBorrador.disabled = false
    }
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    void enviar('documentada')
  })
  botonBorrador.addEventListener('click', () => {
    void enviar('borrador')
  })
  const cancelar = async () => {
    if (borrador.modificado()) {
      const ok = await confirmar({
        titulo: '¿Descartar lo escrito?',
        texto: 'Se perderá lo que no hayas guardado.',
        aceptar: 'Descartar',
        cancelar: 'Seguir editando',
        peligro: true,
      })
      if (!ok) return
    }
    borrador.borrar()
    if (history.length > 1) history.back()
    else ir({ vista: 'inicio' })
  }
  botonCancelar.addEventListener('click', () => void cancelar())
  botonCancelarFinal.addEventListener('click', () => void cancelar())

  const titulo = existente ? 'Editar definición' : 'Añadir definición'
  return {
    titulo,
    esFormulario: true,
    tieneCambios: () => borrador.modificado(),
    el: h(
      'section',
      { class: 'vista-formulario' },
      h('h1', { tabindex: '-1' }, titulo),
      aviso,
      h('p', { class: 'ayuda' }, 'Para que salga en la ficha necesita: término, obra con su autor y tipo, cita literal, localización, fecha y dónde consultarla. Lo demás es opcional.'),
      form,
    ),
    destruir: () => borrador.destruir(),
  }
}

