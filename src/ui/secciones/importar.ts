import { leerCopia } from '../../datos/formato2'
import { copiaDelFuturo, type CopiaLeida } from '../../datos/importacion'
import { resumenDe, type ResumenInstantanea } from '../../datos/instantaneas'
import { TABLAS_DEL_CRUDO } from '../../datos/nucleo/crudo'
import { vista } from '../../datos/nucleo/vista'
import type { InformeImportacion, Repositorio } from '../../datos/repositorio'
import { avisar, confirmar, enfocarAviso } from '../avisos'
import { estadoError } from '../componentes/estados'
import { botonesCopia } from '../componentes/exportar'
import { marca } from '../componentes/marca'
import { parrafos } from '../componentes/parrafos'
import { sinPartir } from '../componentes/sin-partir'
import { h, idUnico, vaciarYPoner } from '../h'
import { icono } from '../svg'
import { plural } from '../texto'
import { ARCHIVO_CAMBIADO, enumerar, lineasImportacion, PUEDES_DESHACER, textoCopiaElegida, textoHoraMalPuesta, textoSiFalla } from '../textos-ajustes'
import type { Contexto } from '../vistas/tipos'
import { focoLibre, listaAvisos, sinEstrenar } from './comun'
import type { Seccion } from './tipos'

const TAMANO_MAXIMO = 50 * 1024 * 1024

/** De qué archivo se trata, de cuándo es y qué trae: lo que se ve en él, como se vería aquí. */
function resumenCopia({ copia, archivo, trae }: CopiaElegida): HTMLElement {
  const nadaALaVista = Object.values(trae).every((n) => n === 0)
  const vacia = nadaALaVista && TABLAS_DEL_CRUDO.every((tabla) => copia.crudo[tabla].size === 0)
  return h(
    'div',
    { class: 'resumen-copia' },
    h('strong', null, archivo),
    h('p', null, sinPartir(textoCopiaElegida(copia.exportedAt, copia.appVersion)), copia.migradaDesde ? ' Es de antes de los últimos cambios de la app: se ha puesto al día al leerla.' : ''),
    copia.huella === 'no-coincide' ? marca('aviso', 'No está como la hizo la app', 'ojo') : null,
    vacia
      ? h('div', null, 'No trae nada: se hizo con el glosario vacío.')
      : nadaALaVista
        ? h('div', null, 'En ella no se ve nada: solo lleva lo que se quitó al vaciar la papelera.')
        : h(
            'ul',
            null,
            h('li', null, `${plural(trae.terminos, 'término', 'términos')} y ${plural(trae.definiciones, 'definición', 'definiciones')}`),
            h('li', null, enumerar([plural(trae.autores, 'autor u organización', 'autores y organizaciones'), plural(trae.obras, 'documento', 'documentos'), plural(trae.ediciones, 'edición', 'ediciones')])),
            trae.papelera ? h('li', null, `${trae.papelera} en la papelera`) : null,
          ),
  )
}

function informeImportacion(inf: InformeImportacion): HTMLElement {
  const [titulo, ...lineas] = lineasImportacion(inf)
  return h(
    'div',
    { class: 'informe', role: 'status', tabindex: '-1' },
    h('p', { class: inf.cambios ? 'marca bien' : 'marca' }, icono(inf.cambios ? 'hecho' : 'info', true), h('strong', null, titulo)),
    lineas.map((l) => h('p', null, l)),
    listaAvisos(inf.avisos),
    inf.duplicados
      ? h('p', null, `Hay ${inf.duplicados} ${inf.duplicados === 1 ? 'grupo' : 'grupos'} de posibles duplicados: revísalos más abajo.`)
      : '',
    inf.cambios ? h('p', { class: 'ayuda' }, PUEDES_DESHACER) : '',
  )
}

type Modo = 'fusionar' | 'reemplazar'

/** La copia elegida para importar, ya leída y comprobada. */
interface CopiaElegida {
  copia: CopiaLeida
  /** Nombre del archivo. */
  archivo: string
  /** Cuánto se ve en ella. */
  trae: ResumenInstantanea
}

/** Cómo terminó una importación: su informe o por qué no se pudo. */
type ResultadoImportacion = { informe: InformeImportacion } | { error: string }

interface Importaciones {
  /** La copia que se está importando, si hay una importación en curso. */
  enCurso: CopiaElegida | null
  /**
   * El resultado de la última, si terminó sin ninguna pantalla de Copias abierta: se ve al volver. Solo está en la
   * memoria de la página: si antes se recarga o se cierra la app, ya no está (el mensaje breve del final lo dice).
   */
  sinVer: ResultadoImportacion | null
  /** Enseña el resultado en la pantalla de Copias abierta (null si no hay ninguna). */
  pantalla: ((r: ResultadoImportacion) => void) | null
}

/**
 * Las importaciones viven fuera de la pantalla (una entrada por repositorio; la app tiene uno). Si se sale de Copias
 * mientras se importa (en el teléfono tarda: antes guarda una instantánea) y se vuelve, se ve que sigue y no se puede
 * empezar otra: la segunda ya no cambiaría nada y su informe («no cambiaba nada») taparía el de la primera, con sus
 * avisos de reparación. Al terminar, el resultado sale en la pantalla de Copias abierta; si no hay ninguna, se dice
 * en un mensaje breve y se ve al volver.
 */
const importaciones = new WeakMap<Repositorio, Importaciones>()

function importacionesDe(repo: Repositorio): Importaciones {
  let i = importaciones.get(repo)
  if (!i) {
    i = { enCurso: null, sinVer: null, pantalla: null }
    importaciones.set(repo, i)
  }
  return i
}

/**
 * El mensaje breve del final de una importación. Con Copias abierta, un error sale allí, en su sitio. Si no, se dice
 * cómo fue (un error, tampoco en silencio) y dónde se verá el informe: al volver a Copias, si antes no se recarga ni
 * se cierra la app (solo está en la memoria de la página; ver `sinVer`). Ese error llega mientras se hace otra cosa
 * (quizá escribir en un formulario): no se lleva el foco.
 */
function avisarFinImportacion(r: ResultadoImportacion, enCopias: boolean): void {
  if ('error' in r) {
    if (!enCopias) avisar(r.error, 'error', { enfocar: false })
    return
  }
  if (!r.informe.cambios) {
    avisar('La copia no cambiaba nada.', 'info')
    return
  }
  const hecho = r.informe.modo === 'fusionar' ? 'Copia fusionada con tus datos.' : 'Datos reemplazados por los de la copia.'
  avisar(enCopias ? hecho : `${hecho} Verás el informe al volver a Copias, si la app no se cierra ni se recarga antes.`, 'exito')
}

/** Empieza a importar, fuera de la pantalla (ver `importaciones`). */
function empezarImportacion(repo: Repositorio, elegida: CopiaElegida, modo: Modo): void {
  const estado = importacionesDe(repo)
  estado.enCurso = elegida
  estado.sinVer = null
  void (async () => {
    let r: ResultadoImportacion
    try {
      r = { informe: await repo.importar(elegida.copia, modo, elegida.archivo) }
    } catch (err) {
      r = { error: textoSiFalla('importar', err) }
    }
    estado.enCurso = null
    const pantalla = estado.pantalla
    avisarFinImportacion(r, pantalla !== null)
    if (pantalla) pantalla(r)
    else estado.sinVer = r
  })()
}

/** Lo que se ve en la zona de importar al terminar: el informe o por qué no se pudo (los dos pueden recibir el foco). */
function elementoResultado(r: ResultadoImportacion): HTMLElement {
  if (!('error' in r)) return informeImportacion(r.informe)
  const error = estadoError(r.error)
  error.tabIndex = -1
  return error
}

export interface OpcionesImportar {
  /** «Deshacer la última importación», que va debajo del informe: es donde se busca (ver instantaneas.ts). */
  deshacer: HTMLElement
  /** Al terminar una importación que cambió algo: lo que se dijera de deshacer la anterior ya no vale. */
  alImportar(): void
}

/** «Traer una copia». (La zona de importar no se vuelve a pintar al cambiar los datos, para no perder el informe.) */
export function seccionImportar({ repo }: Contexto, { deshacer, alImportar }: OpcionesImportar): Seccion & { olvidarInforme(): void } {
  const zonaImportacion = h('div', { class: 'zona-importacion', 'aria-live': 'polite' })
  const idArchivo = idUnico('archivo')
  const entradaArchivo = h('input', {
    id: idArchivo,
    type: 'file',
    accept: '.json,.txt,application/json,text/plain',
    class: 'visualmente-oculto',
  })
  const elegir = h('label', { for: idArchivo, class: 'boton' }, 'Elegir archivo de copia…')
  const importacion = importacionesDe(repo)

  /** Con el glosario por estrenar, elegir una copia es el paso siguiente; con una ya elegida, no. */
  const pintarElegir = () => elegir.classList.toggle('primario', sinEstrenar(repo) && !zonaImportacion.querySelector('.maneras'))

  const confirmarReemplazo = ({ copia, archivo }: CopiaElegida): Promise<boolean> => {
    const copiaAntes = botonesCopia(repo, { ayuda: false, claseDescargar: 'boton', textoDescargar: 'Hacer una copia de lo actual' })
    return confirmar({
      titulo: '¿Reemplazar todos tus datos?',
      texto: parrafos([
        copia.huella === 'no-coincide' ? ARCHIVO_CAMBIADO : '',
        `Todo lo que tienes ahora en este aparato se sustituirá por el contenido de la copia «${archivo}».`,
        'Antes, la app guarda sola una instantánea de lo actual: podrás volver atrás con «Deshacer la última importación». Aun así, conviene que tengas también una copia de lo actual fuera de la app:',
        copiaAntes.el,
      ]),
      aceptar: 'Reemplazar mis datos',
      peligro: true,
    })
  }

  /** Juntar no pregunta nada, salvo que haya algo raro en la copia. */
  const confirmarFusion = ({ copia }: CopiaElegida): boolean | Promise<boolean> => {
    const ahora = Date.now()
    const horaMal = copiaDelFuturo(copia, ahora)
    if (copia.huella !== 'no-coincide' && !horaMal) return true
    return confirmar({
      titulo: '¿Juntar esta copia con lo que ya tienes?',
      texto: parrafos([copia.huella === 'no-coincide' ? ARCHIVO_CAMBIADO : '', horaMal ? textoHoraMalPuesta(horaMal, ahora) : '']),
      aceptar: 'Seguir',
      peligro: true,
    })
  }

  /** Mientras se importa, los botones no se pueden pulsar y se dice que está trabajando (`enfocar`: si se acaba de pulsar). */
  const marcarImportando = (eleccion: HTMLElement, enfocar: boolean) => {
    for (const boton of eleccion.querySelectorAll('button')) boton.disabled = true
    entradaArchivo.disabled = true
    zonaImportacion.setAttribute('aria-busy', 'true')
    const espera = h('p', { class: 'importando', tabindex: '-1' }, h('span', { class: 'giro', 'aria-hidden': 'true' }), 'Importando…')
    eleccion.after(espera)
    // El botón pulsado queda desactivado: el foco pasa a «Importando…».
    if (enfocar) espera.focus()
  }

  /** Al terminar la importación (la empezara esta pantalla u otra de Copias): el informe o por qué no se pudo. */
  const mostrarResultado = (r: ResultadoImportacion) => {
    const resultado = elementoResultado(r)
    const llevarFoco = focoLibre(zonaImportacion)
    zonaImportacion.removeAttribute('aria-busy')
    entradaArchivo.disabled = false
    vaciarYPoner(zonaImportacion, resultado)
    pintarElegir()
    if ('informe' in r && r.informe.cambios) alImportar()
    if (llevarFoco) enfocarAviso(resultado)
  }

  // Una importación cada vez, aunque se salga de Copias y se vuelva (ver `importaciones`); y una sola pregunta aunque se
  // pulse dos veces.
  let confirmando = false
  const importar = async (elegida: CopiaElegida, modo: Modo, eleccion: HTMLElement) => {
    if (confirmando || importacion.enCurso) return
    confirmando = true
    try {
      if (!(await (modo === 'reemplazar' ? confirmarReemplazo(elegida) : confirmarFusion(elegida)))) return
    } finally {
      confirmando = false
    }
    if (importacion.enCurso) return
    marcarImportando(eleccion, true)
    empezarImportacion(repo, elegida, modo)
  }

  /** Se deja de elegir: el foco vuelve a donde se elige, porque el botón pulsado ya no está. */
  const cancelar = () => {
    vaciarYPoner(zonaImportacion)
    pintarElegir()
    entradaArchivo.focus()
  }

  /** Lo que contiene la copia elegida y las dos maneras de traerla (devuelve lo que lleva los botones). */
  const pintarEleccion = (elegida: CopiaElegida): HTMLElement => {
    const boton = (clase: string, texto: string, modo: Modo) =>
      h('button', { type: 'button', class: clase, onclick: () => void importar(elegida, modo, eleccion) }, texto)
    const manera = (titulo: string, texto: string, accion: HTMLElement) => h('div', { class: 'manera' }, h('h3', null, titulo), h('p', { class: 'ayuda' }, texto), accion)
    const eleccion: HTMLElement = h(
      'div',
      { class: 'maneras' },
      manera('Juntarla con lo que ya tienes', 'De cada cosa se queda el cambio más reciente, también si fue borrarla.', boton('boton primario', 'Fusionar con mis datos', 'fusionar')),
      manera('Quedarte solo con la copia', 'Lo que hay ahora en este aparato se cambia entero por lo de la copia.', boton('boton peligro', 'Reemplazar mis datos', 'reemplazar')),
      h('button', { type: 'button', class: 'boton llano', onclick: cancelar }, 'Cancelar'),
    )
    vaciarYPoner(zonaImportacion, resumenCopia(elegida), eleccion)
    pintarElegir()
    return eleccion
  }

  entradaArchivo.addEventListener('change', async () => {
    const archivo = entradaArchivo.files?.[0]
    entradaArchivo.value = ''
    if (!archivo) return
    if (archivo.size > TAMANO_MAXIMO) {
      vaciarYPoner(zonaImportacion, estadoError('No se importó nada: el archivo es demasiado grande para ser una copia del glosario.'))
      return
    }
    let texto: string
    try {
      texto = await archivo.text()
    } catch {
      vaciarYPoner(zonaImportacion, estadoError('No se importó nada: no se pudo leer el archivo.'))
      return
    }
    const copia = await leerCopia(texto)
    if (!copia.ok) {
      vaciarYPoner(zonaImportacion, estadoError(`No se importó nada. ${copia.error}`))
      return
    }
    pintarEleccion({ copia, archivo: archivo.name, trae: resumenDe(vista(copia.crudo).visto) })
  })

  // Si se salió de Copias mientras se importaba: se ve que sigue (y no deja empezar otra) o, si ya terminó, cómo fue.
  importacion.pantalla = mostrarResultado
  if (importacion.enCurso) marcarImportando(pintarEleccion(importacion.enCurso), false)
  else if (importacion.sinVer) {
    vaciarYPoner(zonaImportacion, elementoResultado(importacion.sinVer))
    importacion.sinVer = null
  }

  return {
    el: h(
      'section',
      { class: 'tramo' },
      h('h2', null, 'Traer una copia'),
      h(
        'div',
        { class: 'caja' },
        h('p', { class: 'ayuda' }, 'De este aparato o de otro. Antes de que cambie nada, verás lo que trae.'),
        h('div', { class: 'acciones' }, entradaArchivo, elegir),
        zonaImportacion,
        deshacer,
      ),
    ),
    refrescar: pintarElegir,
    // Solo un informe: ni lo que se está eligiendo ni una importación a medias se tocan.
    olvidarInforme: () => zonaImportacion.querySelector(':scope > .informe')?.remove(),
    destruir: () => {
      if (importacion.pantalla === mostrarResultado) importacion.pantalla = null
    },
  }
}
