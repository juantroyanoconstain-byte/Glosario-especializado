import { fechaCorta } from '../../dominio/fechas'
import { TABLAS, type Definicion, type Id } from '../../dominio/tipos'
import { leerCopia, type Copia } from '../../datos/copias'
import { posiblesDuplicados, type GrupoDuplicados } from '../../datos/duplicados'
import { enPapelera as enPapeleraDe, recuentos, vivos } from '../../datos/estado'
import { hayCambiosSinCopiar } from '../../datos/recordatorio'
import { AJUSTE, type InformeImportacion, type Repositorio } from '../../datos/repositorio'
import { crearReloj } from '../../datos/reloj'
import { propuestaConservar, unir, type InformeUnion, type TablaUnible } from '../../datos/unir'
import { estadoPwa, suscribirPwa } from '../../pwa/estado'
import { avisar, confirmar } from '../avisos'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { botonesCopia } from '../componentes/exportar'
import { indice } from '../consultas'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { focoLibre, listaAvisos } from '../secciones/comun'
import { seccionInstantaneas } from '../secciones/instantaneas'
import { seccionProteccion } from '../secciones/proteccion'
import { fechaHora, plural } from '../texto'
import {
  lineasImportacion,
  textoAyudaUnion,
  textoCompletados,
  textoCopiaElegida,
  textoDesdocumentadas,
  textoRecibe,
  textoSiFalla,
  textoTipos,
  textoUnion,
} from '../textos-ajustes'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

const TAMANO_MAXIMO = 50 * 1024 * 1024

function resumenCopia(c: Copia): HTMLElement {
  const vivosDe = (t: (typeof TABLAS)[number]) => c.datos[t].filter((r) => r.borradoEn === null).length
  const papelera = TABLAS.reduce((n, t) => n + c.datos[t].filter((r) => r.borradoEn !== null).length, 0)
  return h(
    'div',
    { class: 'resumen-copia' },
    h('p', null, textoCopiaElegida(c.exportedAt, c.appVersion)),
    h(
      'ul',
      null,
      h('li', null, plural(vivosDe('terminos'), 'término', 'términos')),
      h('li', null, plural(vivosDe('definiciones'), 'definición', 'definiciones')),
      h('li', null, plural(vivosDe('autores'), 'autor u organización', 'autores y organizaciones')),
      h('li', null, `${plural(vivosDe('obras'), 'obra', 'obras')} y ${plural(vivosDe('ediciones'), 'edición', 'ediciones')}`),
      h('li', null, `${plural(papelera, 'elemento', 'elementos')} en la papelera y ${plural(c.datos.marcas.length, 'marca', 'marcas')} de borrado`),
    ),
  )
}

/** El comienzo de un texto, para reconocerlo (sin cortar palabras). */
function extracto(texto: string, maximo = 60): string {
  const limpio = texto.replace(/\s+/g, ' ').trim()
  if (limpio.length <= maximo) return limpio
  const corte = limpio.slice(0, maximo)
  const espacio = corte.lastIndexOf(' ')
  return `${(espacio > maximo / 2 ? corte.slice(0, espacio) : corte).replace(/[\s,.;:]+$/u, '')}…`
}

/** Como mucho `maximo` líneas: si hay más, la última dice cuántas faltan. */
function recortarLista(lineas: string[], maximo = 3): string[] {
  return lineas.length > maximo ? [...lineas.slice(0, maximo - 1), `y ${lineas.length - (maximo - 1)} más`] : lineas
}

function informeImportacion(inf: InformeImportacion): HTMLElement {
  return h(
    'div',
    { class: 'informe', role: 'status', tabindex: '-1' },
    lineasImportacion(inf).map((l) => h('p', null, l)),
    listaAvisos(inf.avisos),
    inf.duplicados
      ? h('p', null, `Hay ${inf.duplicados} ${inf.duplicados === 1 ? 'grupo' : 'grupos'} de posibles duplicados: revísalos más abajo.`)
      : '',
  )
}

type Modo = 'fusionar' | 'reemplazar'

/** La copia elegida para importar, ya leída y validada. */
interface CopiaElegida {
  copia: Copia
  /** Nombre del archivo. */
  archivo: string
  migradaDesde: number | null
}

/** Cómo terminó una importación: su informe o por qué no se pudo. */
type ResultadoImportacion = { informe: InformeImportacion } | { error: string }

interface Importaciones {
  /** La copia que se está importando, si hay una importación en curso. */
  enCurso: CopiaElegida | null
  /**
   * El resultado de la última, si terminó sin ninguna pantalla de Ajustes abierta: se ve al volver. Solo está en la
   * memoria de la página: si antes se recarga o se cierra la app, ya no está (el mensaje breve del final lo dice).
   */
  sinVer: ResultadoImportacion | null
  /** Enseña el resultado en la pantalla de Ajustes abierta (null si no hay ninguna). */
  pantalla: ((r: ResultadoImportacion) => void) | null
}

/**
 * Las importaciones viven fuera de la pantalla (una entrada por repositorio; la app tiene uno). Si se sale de Ajustes
 * mientras se importa (en el teléfono tarda: antes guarda una instantánea) y se vuelve, se ve que sigue y no se puede
 * empezar otra: la segunda ya no cambiaría nada y su informe («no cambiaba nada») taparía el de la primera, con sus
 * avisos de reparación. Al terminar, el resultado sale en la pantalla de Ajustes abierta; si no hay ninguna, se dice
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
 * El mensaje breve del final de una importación. Con Ajustes abierto, un error sale allí, en su sitio. Si no, se dice
 * cómo fue (un error, tampoco en silencio) y dónde se verá el informe: al volver a Ajustes, si antes no se recarga ni
 * se cierra la app (solo está en la memoria de la página; ver `sinVer`). Ese error llega mientras se hace otra cosa
 * (quizá escribir en un formulario): no se lleva el foco.
 */
function avisarFinImportacion(r: ResultadoImportacion, enAjustes: boolean): void {
  if ('error' in r) {
    if (!enAjustes) avisar(r.error, 'error', { enfocar: false })
    return
  }
  if (!r.informe.cambios) {
    avisar('La copia no cambiaba nada.', 'info')
    return
  }
  const hecho = r.informe.modo === 'fusionar' ? 'Copia fusionada con tus datos.' : 'Datos reemplazados por los de la copia.'
  avisar(enAjustes ? hecho : `${hecho} Verás el informe al volver a Ajustes, si la app no se cierra ni se recarga antes.`, 'exito')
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
  return 'error' in r ? h('p', { class: 'error', role: 'alert', tabindex: '-1' }, r.error) : informeImportacion(r.informe)
}

const QUE: Record<TablaUnible, string> = { terminos: 'Término', autores: 'Autor', obras: 'Obra' }
const TIPO: Record<TablaUnible, string> = { terminos: 'términos', autores: 'autores', obras: 'obras' }

export function vistaAjustes(ctx: Contexto): Vista {
  const { repo } = ctx

  // --- Importar (esta zona no se vuelve a pintar al cambiar los datos, para no perder el informe) ---
  const zonaImportacion = h('div', { class: 'zona-importacion', 'aria-live': 'polite' })
  const idArchivo = idUnico('archivo')
  const entradaArchivo = h('input', {
    id: idArchivo,
    type: 'file',
    accept: '.json,.txt,application/json,text/plain',
    class: 'visualmente-oculto',
  })
  const importacion = importacionesDe(repo)

  const confirmarReemplazo = (archivo: string): Promise<boolean> => {
    const copiaAntes = botonesCopia(repo, { ayuda: false, claseDescargar: 'boton', textoDescargar: 'Descargar copia de lo actual' })
    return confirmar({
      titulo: '¿Reemplazar todos tus datos?',
      texto: h(
        'div',
        null,
        h('p', null, `Todo lo que tienes ahora en este dispositivo se sustituirá por el contenido de la copia «${archivo}».`),
        h(
          'p',
          null,
          'Antes, la app guarda sola una instantánea de lo actual: podrás volver atrás con «Deshacer la última importación». Aun así, conviene que tengas también una copia de lo actual fuera de la app:',
        ),
        copiaAntes.el,
      ),
      aceptar: 'Reemplazar mis datos',
      peligro: true,
    })
  }

  /** Mientras se importa, los botones no se pueden pulsar y se dice que está trabajando (`enfocar`: si se acaba de pulsar). */
  const marcarImportando = (acciones: HTMLElement, enfocar: boolean) => {
    for (const boton of acciones.querySelectorAll('button')) boton.disabled = true
    entradaArchivo.disabled = true
    zonaImportacion.setAttribute('aria-busy', 'true')
    const espera = h('p', { class: 'importando', tabindex: '-1' }, 'Importando…')
    acciones.after(espera)
    // El botón pulsado queda desactivado: el foco pasa a «Importando…».
    if (enfocar) espera.focus()
  }

  /** Al terminar la importación (la empezara esta pantalla u otra de Ajustes): el informe o por qué no se pudo. */
  const mostrarResultado = (r: ResultadoImportacion) => {
    const resultado = elementoResultado(r)
    const llevarFoco = focoLibre(zonaImportacion)
    zonaImportacion.removeAttribute('aria-busy')
    entradaArchivo.disabled = false
    vaciarYPoner(zonaImportacion, resultado)
    if (llevarFoco) resultado.focus()
  }

  // Una importación cada vez, aunque se salga de Ajustes y se vuelva (ver `importaciones`); y un solo diálogo de
  // «Reemplazar» aunque se pulse dos veces.
  let confirmando = false
  const importar = async (elegida: CopiaElegida, modo: Modo, acciones: HTMLElement) => {
    if (confirmando || importacion.enCurso) return
    if (modo === 'reemplazar') {
      confirmando = true
      try {
        if (!(await confirmarReemplazo(elegida.archivo))) return
      } finally {
        confirmando = false
      }
      if (importacion.enCurso) return
    }
    marcarImportando(acciones, true)
    empezarImportacion(repo, elegida, modo)
  }

  /** Lo que contiene la copia elegida y los botones para importarla (los devuelve). */
  const pintarEleccion = (elegida: CopiaElegida): HTMLElement => {
    const acciones: HTMLElement = h('div', { class: 'acciones' })
    acciones.append(
      h('button', { type: 'button', class: 'boton primario', onclick: () => void importar(elegida, 'fusionar', acciones) }, 'Fusionar con mis datos'),
      h('button', { type: 'button', class: 'boton peligro', onclick: () => void importar(elegida, 'reemplazar', acciones) }, 'Reemplazar mis datos'),
      h('button', { type: 'button', class: 'boton', onclick: () => vaciarYPoner(zonaImportacion) }, 'Cancelar'),
    )
    vaciarYPoner(
      zonaImportacion,
      h('p', null, h('strong', null, elegida.archivo), elegida.migradaDesde ? ` (convertida desde el formato ${elegida.migradaDesde})` : ''),
      resumenCopia(elegida.copia),
      h(
        'p',
        { class: 'ayuda' },
        '«Fusionar» junta la copia con lo que ya tienes: por cada elemento se queda el cambio más reciente, sin duplicar ni resucitar lo borrado. «Reemplazar» deja exactamente lo de la copia.',
      ),
      acciones,
    )
    return acciones
  }

  entradaArchivo.addEventListener('change', async () => {
    const archivo = entradaArchivo.files?.[0]
    entradaArchivo.value = ''
    if (!archivo) return
    if (archivo.size > TAMANO_MAXIMO) {
      vaciarYPoner(zonaImportacion, h('p', { class: 'error', role: 'alert' }, 'No se importó nada: el archivo es demasiado grande para ser una copia del glosario.'))
      return
    }
    let texto: string
    try {
      texto = await archivo.text()
    } catch {
      vaciarYPoner(zonaImportacion, h('p', { class: 'error', role: 'alert' }, 'No se pudo leer el archivo.'))
      return
    }
    const lectura = leerCopia(texto)
    if (!lectura.ok) {
      vaciarYPoner(zonaImportacion, h('p', { class: 'error', role: 'alert' }, `No se importó nada. ${lectura.error}`))
      return
    }
    pintarEleccion({ copia: lectura.copia, archivo: archivo.name, migradaDesde: lectura.migradaDesde })
  })

  // Si se salió de Ajustes mientras se importaba: se ve que sigue (y no deja empezar otra) o, si ya terminó, cómo fue.
  importacion.pantalla = mostrarResultado
  if (importacion.enCurso) marcarImportando(pintarEleccion(importacion.enCurso), false)
  else if (importacion.sinVer) {
    vaciarYPoner(zonaImportacion, elementoResultado(importacion.sinVer))
    importacion.sinVer = null
  }

  // --- Hacer una copia ---
  const copia = botonesCopia(repo)

  const proteccion = seccionProteccion()

  const instantaneas = seccionInstantaneas(ctx)

  // --- Posibles duplicados, con «Unir» ---
  const zonaDuplicados = h('div', { class: 'zona-duplicados' })
  const tituloDuplicados = h('h2', { tabindex: '-1' }, 'Posibles duplicados')
  /** El que eligió quedarse en cada grupo (si cambió la propuesta), para no perderlo al repintar. */
  const elegidos = new Map<string, Id>()
  let firmaDuplicados = ''

  const nombreDe = (tabla: TablaUnible, id: Id) => {
    if (tabla === 'obras') return repo.estado.obras.get(id)?.titulo ?? ''
    return repo.estado[tabla].get(id)?.nombre ?? ''
  }

  /** Cómo se llama cada candidato al elegir. Las obras de un grupo se llaman igual: se dice si tienen URL (de eso depende cuál se puede conservar). */
  const etiquetaCandidato = (tabla: TablaUnible, id: Id): string => {
    const nombre = `«${nombreDe(tabla, id)}»`
    if (tabla !== 'obras') return nombre
    return `${nombre} (${repo.estado.obras.get(id)?.url ? 'con URL' : 'sin URL'})`
  }

  /** Lo que distingue a cada candidato: lo que tiene y cuándo se añadió. */
  const detalleCandidato = (tabla: TablaUnible, id: Id): string => {
    const e = repo.estado
    switch (tabla) {
      case 'terminos': {
        const t = e.terminos.get(id)
        if (!t) return ''
        const n = vivos(e, 'definiciones').filter((d) => d.terminoId === id).length
        return [plural(n, 'definición', 'definiciones'), t.variantes.length ? `variantes: ${t.variantes.join(', ')}` : '', `añadido el ${fechaHora(t.creadoEn)}`]
          .filter(Boolean)
          .join(' · ')
      }
      case 'autores': {
        const a = e.autores.get(id)
        if (!a) return ''
        const n = vivos(e, 'obras').filter((o) => o.autorId === id || o.promulgadoPorId === id).length
        return [plural(n, 'obra', 'obras'), a.tipos.join(', '), a.notaFechas, `añadido el ${fechaHora(a.creadoEn)}`].filter(Boolean).join(' · ')
      }
      case 'obras': {
        const o = e.obras.get(id)
        if (!o) return ''
        const n = vivos(e, 'definiciones').filter((d) => d.obraId === id).length
        // También las de la papelera: cuentan al unir (al restaurarlas, vuelven a esta obra).
        const enPapelera = enPapeleraDe(e, 'definiciones').filter((d) => d.obraId === id).length
        const m = vivos(e, 'ediciones').filter((x) => x.obraId === id).length
        return [
          o.tipoDocumento,
          fechaCorta(o.fecha),
          `${plural(n, 'definición', 'definiciones')}${enPapelera ? ` y ${enPapelera} en la papelera` : ''}`,
          plural(m, 'edición', 'ediciones'),
          `añadida el ${fechaHora(o.creadoEn)}`,
        ]
          .filter(Boolean)
          .join(' · ')
      }
    }
  }

  /** De quién y de dónde es una definición, y cómo empieza su cita. */
  const resumenDefinicion = (d: Definicion, conTermino: boolean): string => {
    const e = repo.estado
    const obra = d.obraId ? e.obras.get(d.obraId) : undefined
    const autor = obra?.autorId ? e.autores.get(obra.autorId) : undefined
    const termino = conTermino ? e.terminos.get(d.terminoId)?.nombre : undefined
    const origen = conTermino ? (termino ? `«${termino}»` : '') : [autor?.nombre, obra ? `«${obra.titulo}»` : ''].filter(Boolean).join(', ')
    const cita = d.cita.trim() ? `«${extracto(d.cita)}»` : 'sin cita'
    return origen ? `${origen}: ${cita}` : cita
  }

  /** Lo que contiene cada candidato, para reconocerlo aunque tengan el mismo nombre y la misma fecha. */
  const contenidoCandidato = (tabla: TablaUnible, id: Id): string[] => {
    const e = repo.estado
    const porFecha = <T extends { creadoEn: number }>(lista: T[]) => [...lista].sort((x, y) => x.creadoEn - y.creadoEn)
    switch (tabla) {
      case 'terminos':
        return recortarLista(porFecha(vivos(e, 'definiciones').filter((d) => d.terminoId === id)).map((d) => resumenDefinicion(d, false)))
      case 'autores':
        return recortarLista(
          porFecha(vivos(e, 'obras').filter((o) => o.autorId === id || o.promulgadoPorId === id)).map((o) =>
            [`«${o.titulo}»`, fechaCorta(o.fecha), o.autorId === id ? '' : 'la promulgó'].filter(Boolean).join(', '),
          ),
        )
      case 'obras':
        return recortarLista(porFecha(vivos(e, 'definiciones').filter((d) => d.obraId === id)).map((d) => resumenDefinicion(d, true)))
    }
  }

  const unirGrupo = async (g: GrupoDuplicados, grupo: HTMLElement, claveGrupo: string, rechazo: HTMLElement) => {
    const elegido = grupo.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.value
    if (!elegido || !g.ids.includes(elegido)) return
    const otros = g.ids.filter((id) => id !== elegido)
    const nombre = nombreDe(g.tabla, elegido)
    vaciarYPoner(rechazo)
    // Ensayo (sin guardar nada) para decir antes qué datos recibe y avisar si algo dejara de estar documentado.
    // Si así no se puede unir (p. ej., una obra con URL recibiría definiciones sin URL), se explica sin preguntar,
    // dentro del grupo y sin que se cierre solo (dice a cuál cambiar).
    let ensayo: InformeUnion
    try {
      ensayo = unir(repo.estado, g.tabla, elegido, otros, crearReloj()).informe
    } catch (err) {
      vaciarYPoner(rechazo, h('p', { class: 'error', role: 'alert' }, textoSiFalla('unir', err)))
      return
    }
    const completados = textoCompletados(ensayo.completados, 'recibe')
    const tipos = textoTipos(ensayo.tipos, 'recibe')
    const desdocumentadas = textoDesdocumentadas(ensayo.desdocumentadas)
    const ok = await confirmar({
      titulo: '¿Unir estos duplicados?',
      texto: h(
        'div',
        null,
        h('p', null, `Se queda «${nombre}» (${detalleCandidato(g.tabla, elegido)}).`),
        h('p', null, textoRecibe(g.tabla, nombre, otros.length)),
        completados ? h('p', null, completados) : '',
        tipos ? h('p', null, tipos) : '',
        ensayo.avisos.map((a) => h('p', null, a)),
        desdocumentadas ? h('p', null, h('strong', null, desdocumentadas)) : '',
        h('p', { class: 'ayuda' }, textoAyudaUnion(g.tabla, otros.length)),
      ),
      aceptar: 'Unir',
    })
    if (!ok) return
    try {
      const inf = await repo.unir(g.tabla, elegido, otros)
      elegidos.delete(claveGrupo)
      avisar(textoUnion(g.tabla, nombre, inf), 'exito')
      tituloDuplicados.focus()
    } catch (err) {
      avisar(textoSiFalla('unir', err), 'error')
    }
  }

  const grupoDuplicados = (g: GrupoDuplicados): HTMLElement => {
    const claveGrupo = `${g.tabla}:${g.ids.join(',')}`
    const previo = elegidos.get(claveGrupo)
    const conservar = previo && g.ids.includes(previo) ? previo : propuestaConservar(repo.estado, g)
    const nombreRadios = idUnico('duplicado')
    // Aquí sale por qué no se puede unir así (se quita al elegir otro).
    const rechazo = h('div', { class: 'rechazo-union' })
    const grupo = h(
      'fieldset',
      { class: 'grupo-duplicados' },
      h('legend', null, `${QUE[g.tabla]}: «${g.nombre}». ¿Cuál se queda?`),
      g.ids.map((id) => {
        const idOpcion = idUnico('candidato')
        const idDetalle = idUnico('candidato-detalle')
        const contenido = contenidoCandidato(g.tabla, id)
        return h(
          'div',
          { class: 'opcion' },
          h(
            'label',
            { for: idOpcion },
            h('input', {
              type: 'radio',
              id: idOpcion,
              name: nombreRadios,
              value: id,
              checked: id === conservar,
              'aria-describedby': idDetalle,
              onchange: () => {
                elegidos.set(claveGrupo, id)
                vaciarYPoner(rechazo)
              },
            }),
            etiquetaCandidato(g.tabla, id),
          ),
          h(
            'div',
            { class: 'ayuda', id: idDetalle },
            h('p', null, detalleCandidato(g.tabla, id)),
            contenido.length ? h('ul', { class: 'contenido-candidato' }, contenido.map((c) => h('li', null, c))) : null,
          ),
        )
      }),
      h(
        'div',
        { class: 'acciones' },
        h(
          'button',
          { type: 'button', class: 'boton', 'aria-label': `Unir «${g.nombre}» (${TIPO[g.tabla]})`, onclick: () => void unirGrupo(g, grupo, claveGrupo, rechazo) },
          'Unir',
        ),
      ),
      rechazo,
    )
    return grupo
  }

  const pintarDuplicados = () => {
    const grupos = posiblesDuplicados(repo.estado)
    const firma = JSON.stringify(
      grupos.map((g) => [g.tabla, g.nombre, g.ids.map((id) => [id, etiquetaCandidato(g.tabla, id), detalleCandidato(g.tabla, id), contenidoCandidato(g.tabla, id)])]),
    )
    if (firma === firmaDuplicados) return
    firmaDuplicados = firma
    pintarSinPerderFoco(zonaDuplicados, () =>
      vaciarYPoner(
        zonaDuplicados,
        grupos.length === 0
          ? h('p', { tabindex: '-1', 'data-foco': '' }, 'No se encontraron posibles duplicados.')
          : [
              h(
                'p',
                { class: 'ayuda', tabindex: '-1', 'data-foco': '' },
                'Tienen el mismo nombre (las obras, el mismo título y autor). Si de verdad son el mismo, elige cuál se queda y pulsa «Unir»: ese recibe lo que tenían los otros, y los otros van a la papelera. Si son distintos, déjalos como están.',
              ),
              grupos.map(grupoDuplicados),
            ],
      ),
    )
  }

  // --- Partes que se actualizan solas al cambiar los datos ---
  const zonaDatos = h('div')
  const zonaUltimaCopia = h('p', { class: 'ultima-copia' })
  const zonaPapelera = h('div')
  const zonaAcerca = h('div')

  const pintarDatos = () => {
    const r = recuentos(repo.estado)
    const ind = indice(repo)
    const nDocumentadas = [...ind.documentadasPor.values()].reduce((n, l) => n + l.length, 0)
    const ultimaCopia = repo.ajuste<number>(AJUSTE.ultimaCopia)
    const ultimoCambio = repo.ajuste<number>(AJUSTE.ultimoCambio)
    vaciarYPoner(
      zonaDatos,
      h(
        'ul',
        { class: 'recuentos' },
        h('li', null, plural(r.terminos, 'término', 'términos')),
        h('li', null, `${plural(nDocumentadas, 'definición documentada', 'definiciones documentadas')} y ${ind.borradores.length} en borrador`),
        h('li', null, plural(r.autores, 'autor u organización', 'autores y organizaciones')),
        h('li', null, `${plural(r.obras, 'obra', 'obras')} y ${plural(r.ediciones, 'edición', 'ediciones')}`),
      ),
    )
    vaciarYPoner(
      zonaUltimaCopia,
      ultimaCopia
        ? `Última copia: ${fechaHora(ultimaCopia)}. ${
            hayCambiosSinCopiar({
              ultimaCopia,
              ultimoCambio: ultimoCambio ?? null,
              ultimoCambioCopiado: repo.ajuste<number>(AJUSTE.ultimoCambioCopiado) ?? null,
              ahora: Date.now(),
            })
              ? 'Hay cambios posteriores a esa copia.'
              : 'No hay cambios desde entonces.'
          }`
        : `Aún no has hecho ninguna copia${ultimoCambio ? ' de tus datos' : ''}.`,
    )
    vaciarYPoner(
      zonaPapelera,
      h(
        'p',
        null,
        `${plural(r.enPapelera, 'elemento', 'elementos')} en la papelera. `,
        h('a', { href: enlace({ vista: 'papelera' }) }, 'Abrir la papelera'),
      ),
    )
    vaciarYPoner(
      zonaAcerca,
      h('p', null, `Glosario espiritual, versión ${__VERSION_APP__}.`),
      ultimoCambio ? h('p', { class: 'ayuda' }, `Último cambio: ${fechaHora(ultimoCambio)}.`) : '',
    )
    pintarDuplicados()
    copia.refrescar()
    instantaneas.refrescar?.()
    proteccion.refrescar?.()
  }
  pintarDatos()

  const indicador = indicadorSinConexion()
  const zonaInstalacion = h('div')
  const pintarInstalacion = () =>
    vaciarYPoner(
      zonaInstalacion,
      h('p', null, estadoPwa().instalada ? 'La estás usando como app instalada.' : 'La estás usando en el navegador, sin instalar.'),
    )
  pintarInstalacion()
  const dejarPwa = suscribirPwa(pintarInstalacion)

  return {
    titulo: 'Ajustes',
    alCambiarDatos: pintarDatos,
    destruir: () => {
      instantaneas.destruir?.()
      if (importacion.pantalla === mostrarResultado) importacion.pantalla = null
      indicador.destruir()
      dejarPwa()
      proteccion.destruir?.()
    },
    el: h(
      'section',
      { class: 'vista-ajustes' },
      h('h1', { tabindex: '-1' }, 'Ajustes'),
      h(
        'section',
        { class: 'bloque' },
        h('h2', null, 'Tus datos'),
        zonaDatos,
        h('p', { class: 'ayuda' }, 'Tus datos se guardan solo en este dispositivo, en este navegador. No hay cuentas ni nube.'),
      ),
      h(
        'section',
        { class: 'bloque' },
        h('h2', null, 'Copias de seguridad'),
        zonaUltimaCopia,
        h(
          'p',
          { class: 'ayuda' },
          'La copia es un archivo de texto sin cifrar: guárdalo en un lugar de confianza. Sirve también para pasar tus datos a otro dispositivo (impórtalo allí con «Fusionar»).',
        ),
        copia.el,
        h('h3', null, 'Importar una copia'),
        h('p', { class: 'ayuda' }, 'Elige un archivo de copia del glosario (.json o .txt). Antes de cambiar nada verás lo que contiene.'),
        h('div', { class: 'acciones' }, entradaArchivo, h('label', { for: idArchivo, class: 'boton' }, 'Elegir archivo de copia…')),
        zonaImportacion,
      ),
      proteccion.el,
      instantaneas.el,
      h(
        'section',
        { class: 'bloque instalacion' },
        h('h2', null, 'Instalar y usar sin conexión'),
        zonaInstalacion,
        indicador.el,
        h('div', { class: 'acciones' }, h('a', { class: 'boton', href: enlace({ vista: 'instalar' }) }, 'Cómo instalar')),
      ),
      h('section', { class: 'bloque' }, h('h2', null, 'Papelera'), zonaPapelera),
      h('section', { class: 'bloque' }, tituloDuplicados, zonaDuplicados),
      h('section', { class: 'bloque' }, h('h2', null, 'Acerca de'), zonaAcerca),
    ),
  }
}
