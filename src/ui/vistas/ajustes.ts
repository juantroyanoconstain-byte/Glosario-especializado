import { fechaCorta } from '../../dominio/fechas'
import { TABLAS, type Definicion, type Id } from '../../dominio/tipos'
import { leerCopia, type Copia } from '../../datos/copias'
import { posiblesDuplicados, type GrupoDuplicados } from '../../datos/duplicados'
import { enPapelera as enPapeleraDe, recuentos, vivos } from '../../datos/estado'
import { MAXIMO_INSTANTANEAS, type Instantanea, type ResumenInstantanea } from '../../datos/instantaneas'
import { consultarProteccion, pedirPersistencia, suscribirProteccion, tamanoLegible, type EstadoProteccion } from '../../datos/proteccion'
import { hayCambiosSinCopiar } from '../../datos/recordatorio'
import { AJUSTE, type InformeImportacion, type InformeRestauracion, type UltimaImportacion } from '../../datos/repositorio'
import { crearReloj } from '../../datos/reloj'
import { propuestaConservar, unir, type InformeUnion, type TablaUnible } from '../../datos/unir'
import { estadoPwa, suscribirPwa } from '../../pwa/estado'
import { avisar, confirmar } from '../avisos'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { botonCargarEjemplos, TEXTO_EJEMPLOS } from '../componentes/ejemplos'
import { botonesCopia } from '../componentes/exportar'
import { indice } from '../consultas'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { fechaHora, mensajeDe, plural } from '../texto'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

const TAMANO_MAXIMO = 50 * 1024 * 1024

function resumenCopia(c: Copia): HTMLElement {
  const vivosDe = (t: (typeof TABLAS)[number]) => c.datos[t].filter((r) => r.borradoEn === null).length
  const papelera = TABLAS.reduce((n, t) => n + c.datos[t].filter((r) => r.borradoEn !== null).length, 0)
  const fecha = c.exportedAt ? fechaHora(Date.parse(c.exportedAt)) : 'fecha desconocida'
  return h(
    'div',
    { class: 'resumen-copia' },
    h('p', null, `Copia del ${fecha}${c.appVersion ? ` (versión ${c.appVersion} de la app)` : ''}.`),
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

function listaAvisos(avisos: string[]): HTMLElement[] {
  return avisos.length ? [h('p', null, h('strong', null, 'Avisos:')), h('ul', null, avisos.map((a) => h('li', null, a)))] : []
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

const PUEDES_DESHACER = 'Si algo no te convence, puedes volver atrás con «Deshacer la última importación» (en «Instantáneas», más abajo).'

function informeImportacion(inf: InformeImportacion): HTMLElement {
  let lineas: string[]
  if (!inf.cambios)
    lineas = [
      inf.modo === 'reemplazar'
        ? 'Tus datos ya eran iguales a los de la copia: no se cambió nada.'
        : 'Fusión terminada: la copia no cambiaba nada (tus datos ya tenían todo lo que trae).',
    ]
  else if (inf.modo === 'reemplazar')
    lineas = [
      `Datos reemplazados por los de la copia.`,
      `${inf.anadidos} registros que no tenías, ${inf.actualizados} con otro contenido y ${inf.borrados} que ya no están.`,
      PUEDES_DESHACER,
    ]
  else
    lineas = [
      `Fusión terminada: ${inf.anadidos} nuevos, ${inf.actualizados} actualizados, ${inf.restaurados} restaurados y ${inf.borrados} borrados (porque el borrado era más reciente).`,
      inf.conservados ? `${inf.conservados} registros se quedaron como estaban porque tu versión era igual o más reciente.` : '',
      PUEDES_DESHACER,
    ]
  return h(
    'div',
    { class: 'informe', role: 'status' },
    lineas.filter(Boolean).map((l) => h('p', null, l)),
    listaAvisos(inf.avisos),
    inf.duplicados
      ? h('p', null, `Hay ${inf.duplicados} ${inf.duplicados === 1 ? 'grupo' : 'grupos'} de posibles duplicados: revísalos más abajo.`)
      : '',
  )
}

/** Lo que pasó al deshacer una importación o restaurar una instantánea. */
function informeRestauracion(inf: InformeRestauracion, como: string): HTMLElement {
  const partes = [
    inf.anadidos ? plural(inf.anadidos, 'elemento vuelve o aparece', 'elementos vuelven o aparecen') : '',
    inf.modificados ? plural(inf.modificados, 'elemento cambia', 'elementos cambian') : '',
    inf.borrados ? plural(inf.borrados, 'elemento desaparece', 'elementos desaparecen') : '',
  ].filter(Boolean)
  return h(
    'div',
    { class: 'informe', role: 'status' },
    h(
      'p',
      null,
      inf.cambios
        ? `Listo: tus datos vuelven a estar ${como}${partes.length ? ` (${enumerar(partes)})` : ''}.`
        : 'Tus datos ya estaban exactamente así: no se cambió nada.',
    ),
    inf.cambios ? h('p', { class: 'ayuda' }, 'Cómo estaban justo antes quedó guardado en la instantánea más reciente.') : '',
    listaAvisos(inf.avisos),
  )
}

function textoResumen(r: ResumenInstantanea): string {
  const partes = [
    plural(r.terminos, 'término', 'términos'),
    plural(r.definiciones, 'definición', 'definiciones'),
    plural(r.autores, 'autor u organización', 'autores y organizaciones'),
    plural(r.obras, 'obra', 'obras'),
    plural(r.ediciones, 'edición', 'ediciones'),
  ]
  return `${partes.join(', ')} y ${plural(r.papelera, 'elemento', 'elementos')} en la papelera.`
}

function textoProteccion(e: EstadoProteccion): string {
  if (e.persistente === true)
    return 'El navegador ha aceptado conservar los datos de esta app: no debería borrarlos por su cuenta aunque le falte espacio. Aun así, se pierden si borras los datos del navegador o quitas la app, así que sigue haciendo copias.'
  if (e.persistente === false)
    return 'El navegador no se ha comprometido a conservar los datos: si le falta espacio, podría borrarlos. Haz copias a menudo.'
  return 'Este navegador no informa de si conservará los datos. Haz copias a menudo.'
}

function textoEspacio(e: EstadoProteccion): string {
  if (e.uso === null) return 'El navegador no informa del espacio que usa la app.'
  const cuota = e.cuota ? ` El navegador calcula que podría usar hasta unos ${tamanoLegible(e.cuota)}, pero no lo garantiza.` : ''
  return `Espacio usado por la app y tus datos: unos ${tamanoLegible(e.uso)}.${cuota}`
}

const QUE: Record<TablaUnible, string> = { terminos: 'Término', autores: 'Autor', obras: 'Obra' }
const TIPO: Record<TablaUnible, string> = { terminos: 'términos', autores: 'autores', obras: 'obras' }

/** «recibe las definiciones del otro; el otro va a la papelera». */
function textoRecibe(tabla: TablaUnible, nombre: string, otros: number): string {
  const uno = otros === 1
  if (tabla === 'obras')
    return `«${nombre}» recibe las definiciones y las ediciones ${uno ? 'de la otra; la otra va' : 'de las otras; las otras van'} a la papelera.`
  const que = tabla === 'terminos' ? 'las definiciones y las variantes' : 'las obras'
  return `«${nombre}» recibe ${que} ${uno ? 'del otro; el otro va' : 'de los otros; los otros van'} a la papelera.`
}

/** «a», «a y b», «a, b y c». */
function enumerar(partes: string[]): string {
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/** «También recibe los datos que le faltan: fecha y URL.» (vacío si no recibe ninguno). */
function textoCompletados(completados: string[], tiempo: 'recibe' | 'recibió'): string {
  if (!completados.length) return ''
  return tiempo === 'recibe'
    ? `También recibe los datos que le faltan: ${enumerar(completados)}.`
    : `También recibió los datos que le faltaban: ${enumerar(completados)}.`
}

/** Aviso (no debería hacer falta nunca) si alguna definición documentada dejara de estarlo al unir. */
function textoDesdocumentadas(n: number): string {
  if (!n) return ''
  return `Ojo: ${plural(n, 'definición documentada pasa', 'definiciones documentadas pasan')} a «Borradores» (dejarían de salir en la ficha).`
}

function textoUnion(tabla: TablaUnible, nombre: string, inf: InformeUnion): string {
  let texto: string
  switch (tabla) {
    case 'terminos':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.definiciones, 'definición', 'definiciones')}; ${plural(inf.aPapelera, 'término fue', 'términos fueron')} a la papelera.`
      break
    case 'autores':
      texto = `Unidos: «${nombre}» recibió ${plural(inf.obras, 'obra', 'obras')}; ${plural(inf.aPapelera, 'autor fue', 'autores fueron')} a la papelera.`
      break
    case 'obras':
      texto = `Unidas: «${nombre}» recibió ${plural(inf.definiciones, 'definición', 'definiciones')} y ${plural(inf.ediciones, 'edición', 'ediciones')}; ${plural(inf.aPapelera, 'obra fue', 'obras fueron')} a la papelera.`
      break
  }
  return [texto, textoCompletados(inf.completados, 'recibió'), ...inf.avisos, textoDesdocumentadas(inf.desdocumentadas)].filter(Boolean).join(' ')
}

export function vistaAjustes(ctx: Contexto): Vista {
  const { repo } = ctx
  let activa = true

  // --- Importar (esta zona no se vuelve a pintar al cambiar los datos, para no perder el informe) ---
  const zonaImportacion = h('div', { class: 'zona-importacion', 'aria-live': 'polite' })
  const idArchivo = idUnico('archivo')
  const entradaArchivo = h('input', {
    id: idArchivo,
    type: 'file',
    accept: '.json,.txt,application/json,text/plain',
    class: 'visualmente-oculto',
  })

  const importar = async (copia: Copia, modo: 'fusionar' | 'reemplazar', archivo: string) => {
    if (modo === 'reemplazar') {
      const copiaAntes = botonesCopia(repo, { ayuda: false, claseDescargar: 'boton', textoDescargar: 'Descargar copia de lo actual' })
      const ok = await confirmar({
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
      if (!ok) return
    }
    try {
      const informe = await repo.importar(copia, modo, archivo)
      if (!informe.cambios) avisar('La copia no cambiaba nada.', 'info')
      else avisar(modo === 'fusionar' ? 'Copia fusionada con tus datos.' : 'Datos reemplazados por los de la copia.', 'exito')
      vaciarYPoner(zonaImportacion, informeImportacion(informe))
    } catch (err) {
      vaciarYPoner(zonaImportacion, h('p', { class: 'error', role: 'alert' }, `No se importó nada. ${mensajeDe(err)}`))
    }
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
    const copia = lectura.copia
    vaciarYPoner(
      zonaImportacion,
      h('p', null, h('strong', null, archivo.name), lectura.migradaDesde ? ` (convertida desde el formato ${lectura.migradaDesde})` : ''),
      resumenCopia(copia),
      h(
        'p',
        { class: 'ayuda' },
        '«Fusionar» junta la copia con lo que ya tienes: por cada elemento se queda el cambio más reciente, sin duplicar ni resucitar lo borrado. «Reemplazar» deja exactamente lo de la copia.',
      ),
      h(
        'div',
        { class: 'acciones' },
        h('button', { type: 'button', class: 'boton primario', onclick: () => void importar(copia, 'fusionar', archivo.name) }, 'Fusionar con mis datos'),
        h('button', { type: 'button', class: 'boton peligro', onclick: () => void importar(copia, 'reemplazar', archivo.name) }, 'Reemplazar mis datos'),
        h('button', { type: 'button', class: 'boton', onclick: () => vaciarYPoner(zonaImportacion) }, 'Cancelar'),
      ),
    )
  })

  // --- Hacer una copia ---
  const copia = botonesCopia(repo)

  // --- Protección de los datos (persist y estimate) ---
  const zonaProteccion = h('div', { class: 'zona-proteccion' })
  let turnoProteccion = 0
  let firmaProteccion = ''
  const pedirProteccion = async () => {
    const r = await pedirPersistencia()
    if (r === true) avisar('El navegador ha aceptado conservar los datos.', 'exito')
    else if (r === false)
      avisar('El navegador no lo ha aceptado por ahora. Puede depender de si la app está instalada o de cuánto la usas. Sigue haciendo copias.', 'info')
    else avisar('El navegador no ha contestado. Sigue haciendo copias.', 'info')
  }
  const pintarProteccion = async () => {
    const turno = ++turnoProteccion
    const e = await consultarProteccion()
    if (!activa || turno !== turnoProteccion) return
    const firma = JSON.stringify([e.sePuedePedir, e.persistente, e.uso === null ? null : tamanoLegible(e.uso), e.cuota === null ? null : tamanoLegible(e.cuota)])
    if (firma === firmaProteccion) return
    firmaProteccion = firma
    pintarSinPerderFoco(zonaProteccion, () =>
      vaciarYPoner(
        zonaProteccion,
        h('p', { class: 'estado-proteccion', tabindex: '-1', 'data-foco': '' }, textoProteccion(e)),
        h('p', { class: 'espacio-usado' }, textoEspacio(e)),
        e.sePuedePedir && e.persistente !== true
          ? h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: () => void pedirProteccion() }, 'Pedir al navegador que los conserve'))
          : null,
      ),
    )
  }
  const dejarProteccion = suscribirProteccion(() => void pintarProteccion())

  // --- Instantáneas: «Deshacer la última importación» y «Restaurar instantánea» ---
  const zonaDeshacer = h('div', { class: 'zona-deshacer' })
  const zonaInstantaneas = h('div', { class: 'zona-instantaneas' })
  const zonaResultadoInstantaneas = h('div', { class: 'resultado-instantaneas', 'aria-live': 'polite' })
  let turnoInstantaneas = 0
  let firmaInstantaneas = ''

  const deshacer = async (ultima: UltimaImportacion) => {
    const nombre = ultima.archivo ? `«${ultima.archivo}»` : 'la copia'
    const ok = await confirmar({
      titulo: '¿Deshacer la última importación?',
      texto: h(
        'div',
        null,
        h('p', null, `Tus datos volverán a estar exactamente como antes de importar ${nombre}.`),
        repo.cambiosDespuesDe(ultima)
          ? h('p', null, h('strong', null, 'Ojo:'), ' después de importar hiciste otros cambios, y también se desharán (aunque quedan en la instantánea que se guarda antes).')
          : null,
        h('p', null, 'Antes se guarda una instantánea de cómo están ahora, por si quieres volver a ello.'),
      ),
      aceptar: 'Deshacer la importación',
      peligro: true,
    })
    if (!ok) return
    try {
      const inf = await repo.deshacerUltimaImportacion()
      avisar('Importación deshecha.', 'exito')
      vaciarYPoner(zonaResultadoInstantaneas, informeRestauracion(inf, 'como antes de importar'))
    } catch (err) {
      vaciarYPoner(zonaResultadoInstantaneas, h('p', { class: 'error', role: 'alert' }, `No se deshizo nada. ${mensajeDe(err)}`))
    }
    void pintarInstantaneas()
  }

  const restaurar = async (i: Instantanea, total: number) => {
    const cuando = fechaHora(i.creadaEn)
    const ok = await confirmar({
      titulo: '¿Restaurar esta instantánea?',
      texto: h(
        'div',
        null,
        h('p', null, h('strong', null, `Instantánea del ${cuando}.`), ` ${i.detalle}.`),
        h(
          'p',
          null,
          'Tus datos volverán a estar exactamente como en esa instantánea: se deshará lo que hayas cambiado después. Antes se guarda una instantánea de cómo están ahora, por si quieres volver a ello.',
        ),
        total >= MAXIMO_INSTANTANEAS
          ? h('p', { class: 'ayuda' }, `Solo se guardan las ${MAXIMO_INSTANTANEAS} últimas: al guardar la nueva, la más antigua dejará de estar.`)
          : null,
      ),
      aceptar: 'Restaurar la instantánea',
      peligro: true,
    })
    if (!ok) return
    try {
      const inf = await repo.restaurarInstantanea(i.id, `Antes de restaurar la instantánea del ${cuando}`)
      avisar('Instantánea restaurada.', 'exito')
      vaciarYPoner(zonaResultadoInstantaneas, informeRestauracion(inf, 'como en la instantánea'))
    } catch (err) {
      vaciarYPoner(zonaResultadoInstantaneas, h('p', { class: 'error', role: 'alert' }, `No se restauró nada. ${mensajeDe(err)}`))
    }
    void pintarInstantaneas()
  }

  const pintarInstantaneas = async () => {
    const turno = ++turnoInstantaneas
    let lista: Instantanea[]
    let ultima: UltimaImportacion | null
    try {
      ;[lista, ultima] = await Promise.all([repo.instantaneas(), repo.ultimaImportacion()])
    } catch (err) {
      if (!activa || turno !== turnoInstantaneas) return
      firmaInstantaneas = ''
      vaciarYPoner(zonaDeshacer)
      vaciarYPoner(zonaInstantaneas, h('p', { class: 'error' }, `No se pudieron leer las instantáneas. ${mensajeDe(err)}`))
      return
    }
    if (!activa || turno !== turnoInstantaneas) return
    const firma = JSON.stringify([lista.map((i) => i.id), ultima])
    if (firma === firmaInstantaneas) return
    firmaInstantaneas = firma
    pintarSinPerderFoco(zonaDeshacer, () =>
      vaciarYPoner(
        zonaDeshacer,
        ultima
          ? [
              h(
                'p',
                { tabindex: '-1', 'data-foco': '' },
                `Última importación: ${ultima.archivo ? `«${ultima.archivo}»` : 'una copia'}, con «${ultima.modo === 'fusionar' ? 'Fusionar' : 'Reemplazar'}», el ${fechaHora(ultima.cuando)}.`,
              ),
              h(
                'div',
                { class: 'acciones' },
                h('button', { type: 'button', class: 'boton', onclick: () => void deshacer(ultima) }, 'Deshacer la última importación'),
              ),
            ]
          : h('p', { class: 'ayuda', tabindex: '-1', 'data-foco': '' }, 'No hay ninguna importación que deshacer.'),
      ),
    )
    pintarSinPerderFoco(zonaInstantaneas, () =>
      vaciarYPoner(
        zonaInstantaneas,
        lista.length === 0
          ? h('p', { class: 'ayuda', tabindex: '-1', 'data-foco': '' }, 'Todavía no hay ninguna instantánea.')
          : h(
              'ul',
              { class: 'instantaneas', tabindex: '-1', 'data-foco': '' },
              lista.map((i) =>
                h(
                  'li',
                  null,
                  h('p', null, h('strong', null, fechaHora(i.creadaEn)), ` · ${i.detalle}`),
                  h('p', { class: 'ayuda' }, `Contiene ${textoResumen(i.resumen)}`),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'boton',
                      'aria-label': `Restaurar la instantánea del ${fechaHora(i.creadaEn)}`,
                      onclick: () => void restaurar(i, lista.length),
                    },
                    'Restaurar',
                  ),
                ),
              ),
            ),
      ),
    )
  }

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
      vaciarYPoner(rechazo, h('p', { class: 'error', role: 'alert' }, `No se unió nada. ${mensajeDe(err)}`))
      return
    }
    const completados = textoCompletados(ensayo.completados, 'recibe')
    const desdocumentadas = textoDesdocumentadas(ensayo.desdocumentadas)
    const ok = await confirmar({
      titulo: '¿Unir estos duplicados?',
      texto: h(
        'div',
        null,
        h('p', null, `Se queda «${nombre}» (${detalleCandidato(g.tabla, elegido)}).`),
        h('p', null, textoRecibe(g.tabla, nombre, otros.length)),
        completados ? h('p', null, completados) : '',
        ensayo.avisos.map((a) => h('p', null, a)),
        desdocumentadas ? h('p', null, h('strong', null, desdocumentadas)) : '',
        h('p', { class: 'ayuda' }, 'Desde la papelera se pueden restaurar, pero lo que recibió el que se queda no vuelve a ellos.'),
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
      avisar(`No se unió nada. ${mensajeDe(err)}`, 'error')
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
    void pintarInstantaneas()
    void pintarProteccion()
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
      activa = false
      indicador.destruir()
      dejarPwa()
      dejarProteccion()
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
      h(
        'section',
        { class: 'bloque proteccion' },
        h('h2', null, 'Protección de tus datos'),
        zonaProteccion,
        h(
          'p',
          { class: 'ayuda' },
          'Pase lo que pase, la única protección segura es tener copias recientes fuera de este dispositivo.',
        ),
      ),
      h(
        'section',
        { class: 'bloque' },
        h('h2', null, 'Instantáneas'),
        h(
          'p',
          { class: 'ayuda' },
          `Antes de importar una copia, de deshacer, de restaurar o de actualizar la estructura de los datos, la app guarda aquí sola una instantánea completa de tus datos. Se conservan las ${MAXIMO_INSTANTANEAS} últimas, en este mismo dispositivo: no sustituyen a las copias.`,
        ),
        h('h3', null, 'Deshacer la última importación'),
        zonaDeshacer,
        h('h3', null, 'Restaurar una instantánea'),
        zonaInstantaneas,
        zonaResultadoInstantaneas,
      ),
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
      h(
        'section',
        { class: 'bloque ejemplos' },
        h('h2', null, 'Ejemplos'),
        h('p', { class: 'ayuda' }, TEXTO_EJEMPLOS),
        h('div', { class: 'acciones' }, botonCargarEjemplos(repo)),
      ),
      h('section', { class: 'bloque' }, h('h2', null, 'Acerca de'), zonaAcerca),
    ),
  }
}
