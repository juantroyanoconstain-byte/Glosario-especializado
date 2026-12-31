/**
 * Pantalla de «Añadir definición» y «Editar definición»: recupera lo que quedara a medio escribir, monta las partes del
 * formulario y lo guarda. Cada parte está en su archivo, en src/ui/formulario/ (lo que comparten, en comun.ts).
 */
import { clave, limpiar } from '../../dominio/normalizar'
import type { Id } from '../../dominio/tipos'
import { ErrorOperacion, ErrorValidacion } from '../../datos/error-operacion'
import { ErrorCambioAjeno } from '../../datos/errores'
import { iguales } from '../../datos/nucleo/crudo'
import { situacionDe } from '../../datos/nucleo/efecto'
import { idParaCrear } from '../../datos/nucleo/formularios'
import { EN_LA_PAPELERA } from '../../datos/nucleo/gestos'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { avisar, confirmar, enfocarAviso } from '../avisos'
import {
  avisoRecuperado,
  borrarBorradorLocal,
  leerBorradorLocal,
  llevarBorradorLocal,
  notaDeLoAnotado,
} from '../componentes/borrador-local'
import { queHaPasado, recadoEnLaPapelera, type Momento } from '../componentes/en-la-papelera'
import { indice, slugDe, terminosDeDefinicion } from '../consultas'
import { seccionCita } from '../formulario/cita'
import { crearFormulario } from '../formulario/comun'
import { seccionConsulta } from '../formulario/consulta'
import { parteEdicion } from '../formulario/edicion'
import { parteErrores } from '../formulario/errores'
import {
  conLoGuardado,
  formularioDe,
  formularioVacio,
  recuperarFormulario,
  visible,
  type Anotado,
  type EstadoFormulario,
} from '../formulario/estado'
import { aplicarFormulario, FaltanParaDocumentada, resolverObra, yaGuardado } from '../formulario/guardar'
import { seccionMasDatos } from '../formulario/mas-datos'
import { panelNecesario } from '../formulario/necesario'
import { parteObra } from '../formulario/obra'
import { terminoEscrito } from '../formulario/su-termino'
import { parteTermino } from '../formulario/termino'
import { seccionVerificacion } from '../formulario/verificacion'
import { h, vaciarYPoner } from '../h'
import { loNoPedido } from '../lo-no-pedido'
import { terminarEn, volverO } from '../navegacion'
import { enlace, type Ruta } from '../rutas'
import { mensajeDe } from '../texto'
import { vistaYaNoEsta } from './no-encontrada'
import type { Contexto, Vista } from './tipos'

export { conLoGuardado, formularioDe, formularioRecuperado, formularioVacio, recuperarFormulario, type EstadoFormulario } from '../formulario/estado'
export { aplicarFormulario, FaltanParaDocumentada, resolverObra, yaGuardado } from '../formulario/guardar'

/** Lo que se ve si la definición que se quería editar no está (o está en la papelera). */
function definicionNoEncontrada(repo: Repositorio, idDefinicion: Id): Vista {
  // Si quedó algo escrito aquí sin guardar, qué pasa con ello (ver notaDeLoAnotado).
  const hayImportacion = repo.ajuste(AJUSTE.ultimaImportacion) != null
  return vistaYaNoEsta('Esa definición', notaDeLoAnotado(repo.estado, 'definiciones', idDefinicion, idDefinicion, hayImportacion))
}

/**
 * Dónde se ve una definición guardada: si está documentada, en la ficha de su término; si no, en «Borradores». Si está en varios términos,
 * en la del primero de `preferidos` en el que esté.
 */
function dondeEsta(repo: Repositorio, id: Id, ...preferidos: (Id | undefined)[]): { ruta: Ruta; documentada: boolean } {
  const suyos = terminosDeDefinicion(id, repo)
  const termino = preferidos.flatMap((p) => suyos.find((t) => t.id === p) ?? [])[0] ?? suyos[0]
  if (!termino || !indice(repo).documentadas.has(id)) return { ruta: { vista: 'borradores' }, documentada: false }
  return { ruta: { vista: 'termino', slug: slugDe(termino, repo) }, documentada: true }
}

/** Adónde lleva «Cancelar» si no hay ninguna pantalla anterior de la app a la que volver. */
function aDondeSalir(repo: Repositorio, idDefinicion: Id | null, terminoInicial?: Id): Ruta {
  if (idDefinicion && repo.estado.definiciones.get(idDefinicion)?.borradoEn === null) return dondeEsta(repo, idDefinicion, terminoInicial).ruta
  const termino = terminoInicial ? repo.estado.terminos.get(terminoInicial) : undefined
  return termino?.borradoEn === null ? { vista: 'termino', slug: slugDe(termino, repo) } : { vista: 'inicio' }
}

/** Uno vacío, con el término al que se le añade la definición o, si aún no existe, con su nombre ya puesto. */
function formularioNuevo(repo: Repositorio, terminoInicial: Id | undefined, nombreInicial: string): EstadoFormulario {
  const s = formularioVacio()
  const termino = terminoInicial ? repo.estado.terminos.get(terminoInicial) : undefined
  if (!termino) return { ...s, termino: limpiar(nombreInicial) }
  return { ...s, termino: termino.nombre, suTermino: { id: termino.id, nombre: termino.nombre } }
}

/**
 * Lo escrito, con los nombres que tienen ahora su término y su obra, si se les cambiaron después de empezar a escribir: siguen siendo ellos,
 * y con el nombre de antes no se reconocerían.
 */
function conLosNombresDeAhora(repo: Repositorio, s: EstadoFormulario): EstadoFormulario {
  const alDia = { ...s }
  const termino = terminoEscrito(repo.estado, s)
  if (termino && limpiar(s.termino) === limpiar(s.suTermino.nombre)) {
    alDia.termino = termino.nombre
    alDia.suTermino = { id: termino.id, nombre: termino.nombre }
  }
  const obra = resolverObra(repo.estado, s)
  if (obra.tipo === 'existente' && clave(obra.obra.titulo) !== clave(s.obra)) alDia.obra = obra.obra.titulo
  return alDia
}

/**
 * `terminoInicial`: al añadir, el término de la definición; al editar, el de la ficha de la que se viene, que es el que enseña el campo si
 * está en varios. `nombreInicial`: el de un término que aún no existe, ya puesto («Añadir este término», en el buscador).
 */
export function vistaFormulario(ctx: Contexto, idDefinicion: Id | null, terminoInicial?: Id, nombreInicial = ''): Vista {
  const { repo } = ctx
  const existente = idDefinicion ? repo.estado.definiciones.get(idDefinicion) : undefined
  if (idDefinicion && (!existente || existente.borradoEn !== null)) {
    return definicionNoEncontrada(repo, idDefinicion)
  }

  // De dónde se viene, si es de la ficha: el término puede cambiar de nombre en otra pestaña mientras se escribe.
  const alEntrar = aDondeSalir(repo, idDefinicion, terminoInicial)

  const claveBorrador = idDefinicion ?? 'nueva'
  const leido = recuperarFormulario(leerBorradorLocal(claveBorrador), repo.estado, idDefinicion)
  // Si lo anotado ya está guardado tal cual (se guardó, pero el formulario no llegó a enterarse), sobra. También, en
  // «Editar definición», si junto con lo guardado ahora no cambia nada.
  const yaEstaba = leido ? yaGuardado(repo.foto, leido.s, idDefinicion) : null
  const sobra = yaEstaba !== null || (leido?.base != null && iguales(visible(leido.s), visible(leido.base)))
  if (sobra) borrarBorradorLocal(claveBorrador)
  const recuperado = sobra ? null : leido
  const guardada = () => (existente ? formularioDe(existente, repo.estado, terminoInicial) : null)
  // En «Editar definición», cómo está guardada ahora: lo que difiera de esto es lo que se cambia aquí (ver conLoGuardado).
  const base = recuperado ? recuperado.base : guardada()
  const s = conLosNombresDeAhora(repo, recuperado?.s ?? guardada() ?? formularioNuevo(repo, terminoInicial, nombreInicial))
  // Lo escrito se anota en este dispositivo mientras se edita (ver borrador-local.ts), con `base` (ver Anotado).
  const borrador = llevarBorradorLocal(claveBorrador, (): Anotado => (base ? { ...s, base } : s), recuperado !== null)
  const cambio = () => borrador.cambio()

  const f = crearFormulario(repo, s, idDefinicion, cambio)
  // El término, la obra y la verificación se crean antes que las demás secciones, aunque luego cada una va en su sitio:
  // de ese orden salen los identificadores de los campos (ver idUnico, en h.ts).
  const termino = parteTermino(f)
  const edicion = parteEdicion(f)
  const obra = parteObra(f, edicion.pintar)
  const verificacion = seccionVerificacion(f)
  const errores = parteErrores(f)

  const botonGuardar = h('button', { type: 'submit', class: 'boton primario' }, 'Guardar')
  /** Si lo que se quiere guardar está en la papelera: con qué se fue, y cómo traerlo. */
  const zonaPapelera = h('div', null)
  const decirEnLaPapelera = (id: Id, momento: Momento) => {
    // Si mientras se guardaba se fue a otra pantalla, ahí solo se ven los mensajes.
    if (momento !== 'al abrir' && !form.isConnected) {
      avisar(queHaPasado(repo.foto.calculo, 'definiciones', id, momento), 'error')
      return
    }
    const recado = recadoEnLaPapelera(repo, 'definiciones', id, momento, () => {
      vaciarYPoner(zonaPapelera)
      // Lo siguiente que se quiere hacer.
      botonGuardar.focus()
    })
    vaciarYPoner(zonaPapelera, recado)
    if (momento !== 'al abrir') enfocarAviso(recado)
  }

  // Lo recuperado en «Añadir definición» que ya se había guardado antes (y no está igual): se cambia esa misma. Si se fue a la papelera con
  // su término, antes hay que restaurarlo; si la mandó alguien allí, no se toca, y se añade otra.
  const idGuardada = !existente && recuperado ? recuperado.s.ids.definicion : ''
  const laGuardada = repo.estado.definiciones.get(idGuardada)
  const seCambiaEsa = laGuardada !== undefined && idParaCrear(repo.foto.crudo, idGuardada, () => '') === idGuardada
  if (laGuardada && laGuardada.borradoEn !== null && seCambiaEsa) decirEnLaPapelera(idGuardada, 'al abrir')
  const aviso = recuperado
    ? avisoRecuperado(
        borrador,
        existente ? 'Se volverá a la versión guardada.' : 'Se borrará lo recuperado y el formulario volverá a empezar.',
        laGuardada?.borradoEn === null
          ? h('p', null, 'Ojo: esta definición ya se había guardado antes. Al guardar, se cambia esa misma por lo que ves aquí (no se añade otra).')
          : laGuardada && !seCambiaEsa
            ? h('p', null, 'Ojo: esta definición ya se había guardado antes, y está en la papelera. Al guardar, se añade otra con lo que ves aquí.')
            : recuperado.cambiadoDespues
              ? h(
                  'p',
                  null,
                  'Ojo: después de que empezaras a escribir, esta definición (o el nombre de su término o el título de su documento) se cambió por otro lado (en otra pantalla, en otra pestaña o ventana, al importar o al unir). Se mantiene lo que tú cambiaste y lo demás está al día: revísalo antes de guardar.',
                )
              : '',
      )
    : yaEstaba && !existente
      ? h(
          'div',
          { class: 'nota' },
          h('p', null, 'Lo que estabas escribiendo la última vez ya se había guardado: no hace falta volver a guardarlo.'),
          h('p', null, h('a', { href: enlace(dondeEsta(repo, yaEstaba, terminoInicial).ruta) }, 'Ver la definición')),
        )
      : ''

  const botonBorrador = h('button', { type: 'button', class: 'boton' }, 'Guardar como borrador')
  // En el teléfono, «Cancelar» va al final del formulario para que la barra fija quepa en una fila.
  const botonCancelar = h('button', { type: 'button', class: 'boton cancelar-en-barra' }, 'Cancelar')
  const botonCancelarFinal = h('button', { type: 'button', class: 'boton cancelar-al-final' }, 'Cancelar')

  const form = h(
    'form',
    { class: 'formulario', novalidate: true },
    f.datalists,
    zonaPapelera,
    errores.resumen,
    termino.seccion(),
    obra.seccion(),
    seccionCita(f),
    seccionConsulta(f, edicion.zona),
    h('ul', { class: 'lista' }, h('li', null, verificacion), h('li', null, seccionMasDatos(f))),
    h('div', { class: 'acciones acciones-formulario' }, botonGuardar, botonBorrador, botonCancelar),
    botonCancelarFinal,
  )
  obra.pintar()
  const dejarDeMirar = repo.suscribir(termino.alDia)

  let guardando = false
  const enviar = async (modo: 'documentada' | 'borrador') => {
    if (guardando) return
    guardando = true
    botonGuardar.disabled = true
    botonBorrador.disabled = true
    borrador.anotarYa()
    vaciarYPoner(zonaPapelera)
    try {
      // En «Editar definición», junto con lo que haya guardado ahora (por si se cambió por otro lado: ver conLoGuardado).
      const hecho = await repo.modificar((e) =>
        aplicarFormulario(e, base && idDefinicion ? conLoGuardado(e, idDefinicion, base, s) : s, idDefinicion, modo),
      )
      const id = hecho.resultado
      if (situacionDe(hecho.despues.calculo, 'definiciones', id) === 'papelera') {
        // Ya estaba guardada, y entretanto su término se mandó a la papelera en otra pestaña: decir «guardada» sin más sería callarlo.
        decirEnLaPapelera(id, 'ya guardada')
        return
      }
      borrador.borrar()
      const suyo = terminoEscrito(repo.estado, s)?.id
      const { ruta, documentada } = dondeEsta(repo, id, terminoInicial, suyo)
      const dicho = !documentada
        ? 'Guardada como borrador: está en «Borradores» y saldrá en la ficha cuando la completes.'
        : modo === 'borrador'
          ? 'Guardada. No le faltaba nada, así que ya sale en la ficha.'
          : 'Definición guardada.'
      avisar([dicho, ...loNoPedido(hecho, { definicionId: id, terminos: [s.suTermino.id, suyo] })].join(' '), 'exito')
      // Si mientras se guardaba ya se había ido a otra pantalla, se queda en ella.
      if (form.isConnected) terminarEn(ruta, alEntrar, documentada ? id : undefined)
    } catch (err) {
      const id = idDefinicion ?? s.ids.definicion
      // Se fue a la papelera mientras se escribía, o justo al guardar: no basta con decir que está allí.
      const seFue = err instanceof ErrorCambioAjeno || (err instanceof ErrorOperacion && err.message === EN_LA_PAPELERA)
      if (err instanceof ErrorValidacion) errores.mostrar(err.problemas, err instanceof FaltanParaDocumentada)
      else if (seFue && situacionDe(repo.foto.calculo, 'definiciones', id) === 'papelera') decirEnLaPapelera(id, 'sin guardar')
      else if (err instanceof ErrorOperacion) avisar(err.message, 'error')
      else avisar(`No se pudo guardar: ${mensajeDe(err)}`, 'error')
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
    volverO(aDondeSalir(repo, idDefinicion, terminoInicial), alEntrar)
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
      { class: 'dos vista-formulario' },
      h(
        'div',
        { class: 'principal-col' },
        h(
          'div',
          { class: 'hoja' },
          h('h1', { tabindex: '-1' }, titulo),
          aviso,
          h(
            'p',
            { class: 'ayuda solo-telefono' },
            'Para que salga en la ficha necesita: término, documento con su autor y tipo, cita literal, localización, fecha y dónde consultarla. Lo demás es opcional.',
          ),
          form,
        ),
      ),
      panelNecesario(f),
    ),
    destruir: () => {
      dejarDeMirar()
      borrador.destruir()
    },
  }
}

