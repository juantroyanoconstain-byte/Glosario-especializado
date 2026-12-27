/**
 * Pantalla de «Añadir definición» y «Editar definición»: recupera lo que quedara a medio escribir, monta las partes del
 * formulario y lo guarda. Cada parte está en su archivo, en src/ui/formulario/ (lo que comparten, en comun.ts).
 */
import { clave, limpiar } from '../../dominio/normalizar'
import type { Definicion, Id } from '../../dominio/tipos'
import { ErrorOperacion, ErrorValidacion, igual } from '../../datos/operaciones'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import {
  avisoRecuperado,
  borrarBorradorLocal,
  leerBorradorLocal,
  llevarBorradorLocal,
  notaDeLoAnotado,
} from '../componentes/borrador-local'
import { indice, slugDe } from '../consultas'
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
import { parteTermino } from '../formulario/termino'
import { seccionVerificacion } from '../formulario/verificacion'
import { h } from '../h'
import { terminarEn, volverO } from '../navegacion'
import { enlace, type Ruta } from '../rutas'
import type { Contexto, Vista } from './tipos'

export { conLoGuardado, formularioDe, formularioRecuperado, formularioVacio, recuperarFormulario, type EstadoFormulario } from '../formulario/estado'
export { aplicarFormulario, FaltanParaDocumentada, resolverObra, yaGuardado } from '../formulario/guardar'

/** Lo que se ve si la definición que se quería editar no está (o está en la papelera). */
function definicionNoEncontrada(repo: Repositorio, idDefinicion: Id): Vista {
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

/** Dónde se ve una definición guardada: en la ficha de su término si está documentada; si no, en «Borradores». */
function dondeEsta(repo: Repositorio, def: Definicion): { ruta: Ruta; documentada: boolean } {
  const termino = repo.estado.terminos.get(def.terminoId)
  const documentada = indice(repo).documentadasPor.get(def.terminoId)?.some((d) => d.id === def.id) ?? false
  return documentada && termino ? { ruta: { vista: 'termino', slug: slugDe(termino, repo) }, documentada } : { ruta: { vista: 'borradores' }, documentada: false }
}

/** Adónde lleva «Cancelar» si no hay ninguna pantalla anterior de la app a la que volver. */
function aDondeSalir(repo: Repositorio, idDefinicion: Id | null, terminoInicial?: Id): Ruta {
  const def = idDefinicion ? repo.estado.definiciones.get(idDefinicion) : undefined
  if (def?.borradoEn === null) return dondeEsta(repo, def).ruta
  const termino = terminoInicial ? repo.estado.terminos.get(terminoInicial) : undefined
  return termino?.borradoEn === null ? { vista: 'termino', slug: slugDe(termino, repo) } : { vista: 'inicio' }
}

/** `nombreInicial`: el de un término que aún no existe, ya puesto («Añadir este término», en el buscador). */
export function vistaFormulario(ctx: Contexto, idDefinicion: Id | null, terminoInicial?: Id, nombreInicial = ''): Vista {
  const { repo } = ctx
  const existente = idDefinicion ? repo.estado.definiciones.get(idDefinicion) : undefined
  if (idDefinicion && (!existente || existente.borradoEn !== null)) {
    return definicionNoEncontrada(repo, idDefinicion)
  }

  // De dónde se viene, si es de la ficha: el término puede cambiar de nombre en otra pestaña mientras se escribe.
  const alEntrar = aDondeSalir(repo, idDefinicion, terminoInicial)

  const claveBorrador = idDefinicion ?? 'nueva'
  const inicial = existente ? formularioDe(existente, repo.estado) : formularioVacio()
  if (!existente) inicial.termino = (terminoInicial ? repo.estado.terminos.get(terminoInicial)?.nombre : limpiar(nombreInicial)) ?? ''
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
  // El término, la obra y la verificación se crean antes que las demás secciones, aunque luego cada una va en su sitio:
  // de ese orden salen los identificadores de los campos (ver idUnico, en h.ts).
  const termino = parteTermino(f)
  const edicion = parteEdicion(f)
  const obra = parteObra(f, edicion.pintar)
  const verificacion = seccionVerificacion(f)
  const errores = parteErrores(f)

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
          h('p', null, h('a', { href: enlace(dondeEsta(repo, yaEstaba).ruta) }, 'Ver la definición')),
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
    f.datalists,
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
      const { ruta, documentada } = dondeEsta(repo, def)
      if (documentada) avisar(modo === 'borrador' ? 'Guardada. Estaba completa, así que ya sale en la ficha.' : 'Definición guardada.', 'exito')
      else avisar('Guardada como borrador: está en «Borradores» y no sale en la ficha hasta que esté completa.', 'exito')
      // Si mientras se guardaba ya se había ido a otra pantalla, se queda en ella.
      if (form.isConnected) terminarEn(ruta, alEntrar)
    } catch (err) {
      if (err instanceof ErrorValidacion) errores.mostrar(err.problemas, err instanceof FaltanParaDocumentada)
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
            'Para que salga en la ficha necesita: término, obra con su autor y tipo, cita literal, localización, fecha y dónde consultarla. Lo demás es opcional.',
          ),
          form,
        ),
      ),
      panelNecesario(f),
    ),
    destruir: () => borrador.destruir(),
  }
}

