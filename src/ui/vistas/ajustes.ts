import { TABLAS } from '../../dominio/tipos'
import { leerCopia, nombreArchivo, textoCopia, type Copia } from '../../datos/copias'
import { posiblesDuplicados } from '../../datos/duplicados'
import { recuentos } from '../../datos/estado'
import { AJUSTE, type InformeImportacion } from '../../datos/repositorio'
import { estadoPwa, suscribirPwa } from '../../pwa/estado'
import type { Repositorio } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import { botonCargarEjemplos, TEXTO_EJEMPLOS } from '../componentes/ejemplos'
import { indice } from '../consultas'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { plural } from '../texto'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

const TAMANO_MAXIMO = 50 * 1024 * 1024

function fechaHora(ms: number): string {
  const d = new Date(ms)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(d.getDate())}-${dos(d.getMonth() + 1)}-${d.getFullYear()} a las ${dos(d.getHours())}:${dos(d.getMinutes())}`
}

/** Descarga un archivo con el contenido indicado. Devuelve true si la descarga se inició. */
export function descargar(texto: string, nombre: string, tipo = 'application/json'): boolean {
  try {
    const blob = new Blob([texto], { type: tipo })
    const url = URL.createObjectURL(blob)
    const a = h('a', { href: url, download: nombre, class: 'oculto' })
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return true
  } catch {
    return false
  }
}

/** «Descargar copia»: genera el archivo y, si la descarga se inicia, anota la fecha de la última copia. */
export async function descargarCopia(repo: Repositorio): Promise<boolean> {
  const ahora = new Date()
  const ok = descargar(textoCopia(repo.exportar(ahora)), nombreArchivo(ahora))
  if (ok) {
    await repo.anotarCopia(ahora.getTime())
    avisar(`Copia descargada: ${nombreArchivo(ahora)}. Guárdala en un lugar de confianza (no va cifrada).`, 'exito')
  } else {
    avisar('No se pudo iniciar la descarga de la copia.', 'error')
  }
  return ok
}

function resumenCopia(c: Copia): HTMLElement {
  const vivos = (t: (typeof TABLAS)[number]) => c.datos[t].filter((r) => r.borradoEn === null).length
  const papelera = TABLAS.reduce((n, t) => n + c.datos[t].filter((r) => r.borradoEn !== null).length, 0)
  const fecha = c.exportedAt ? fechaHora(Date.parse(c.exportedAt)) : 'fecha desconocida'
  return h(
    'div',
    { class: 'resumen-copia' },
    h('p', null, `Copia del ${fecha}${c.appVersion ? ` (versión ${c.appVersion} de la app)` : ''}.`),
    h(
      'ul',
      null,
      h('li', null, plural(vivos('terminos'), 'término', 'términos')),
      h('li', null, plural(vivos('definiciones'), 'definición', 'definiciones')),
      h('li', null, plural(vivos('autores'), 'autor u organización', 'autores y organizaciones')),
      h('li', null, `${plural(vivos('obras'), 'obra', 'obras')} y ${plural(vivos('ediciones'), 'edición', 'ediciones')}`),
      h('li', null, `${plural(papelera, 'elemento', 'elementos')} en la papelera y ${plural(c.datos.marcas.length, 'marca', 'marcas')} de borrado`),
    ),
  )
}

function informeImportacion(inf: InformeImportacion): HTMLElement {
  const lineas =
    inf.modo === 'reemplazar'
      ? [`Datos reemplazados por los de la copia.`, `${inf.anadidos} registros que no tenías y ${inf.borrados} que ya no están.`]
      : [
          `Fusión terminada: ${inf.anadidos} nuevos, ${inf.actualizados} actualizados, ${inf.restaurados} restaurados y ${inf.borrados} borrados (porque el borrado era más reciente).`,
          inf.conservados ? `${inf.conservados} registros se quedaron como estaban porque tu versión era igual o más reciente.` : '',
        ]
  return h(
    'div',
    { class: 'informe', role: 'status' },
    lineas.filter(Boolean).map((l) => h('p', null, l)),
    inf.avisos.length ? [h('p', null, h('strong', null, 'Avisos:')), h('ul', null, inf.avisos.map((a) => h('li', null, a)))] : '',
    inf.duplicados
      ? h('p', null, `Hay ${inf.duplicados} ${inf.duplicados === 1 ? 'grupo' : 'grupos'} de posibles duplicados: revísalos más abajo.`)
      : '',
  )
}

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

  const importar = async (copia: Copia, modo: 'fusionar' | 'reemplazar') => {
    if (modo === 'reemplazar') {
      const ok = await confirmar({
        titulo: '¿Reemplazar todos tus datos?',
        texto: h(
          'div',
          null,
          h('p', null, 'Todo lo que tienes ahora en este dispositivo se sustituirá por el contenido de la copia.'),
          h('p', null, 'Antes, descarga una copia de lo actual por si necesitas volver atrás:'),
          h(
            'button',
            {
              type: 'button',
              class: 'boton',
              onclick: () => {
                void descargarCopia(repo)
              },
            },
            'Descargar copia de lo actual',
          ),
        ),
        aceptar: 'Reemplazar mis datos',
        peligro: true,
      })
      if (!ok) return
    }
    try {
      const informe = await repo.importar(copia, modo)
      avisar(modo === 'fusionar' ? 'Copia fusionada con tus datos.' : 'Datos reemplazados por los de la copia.', 'exito')
      vaciarYPoner(zonaImportacion, informeImportacion(informe))
    } catch (err) {
      vaciarYPoner(zonaImportacion, h('p', { class: 'error', role: 'alert' }, `No se importó nada. ${err instanceof Error ? err.message : String(err)}`))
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
        h('button', { type: 'button', class: 'boton primario', onclick: () => void importar(copia, 'fusionar') }, 'Fusionar con mis datos'),
        h('button', { type: 'button', class: 'boton peligro', onclick: () => void importar(copia, 'reemplazar') }, 'Reemplazar mis datos'),
        h('button', { type: 'button', class: 'boton', onclick: () => vaciarYPoner(zonaImportacion) }, 'Cancelar'),
      ),
    )
  })

  // --- Partes que se actualizan solas al cambiar los datos ---
  const zonaDatos = h('div')
  const zonaUltimaCopia = h('p', { class: 'ultima-copia' })
  const zonaPapelera = h('div')
  const zonaDuplicados = h('div')
  const zonaAcerca = h('div')
  const QUE = { terminos: 'Término', autores: 'Autor', obras: 'Obra' } as const
  const nombreDe = (tabla: 'terminos' | 'autores' | 'obras', id: string) => {
    if (tabla === 'obras') return repo.estado.obras.get(id)?.titulo ?? ''
    return repo.estado[tabla].get(id)?.nombre ?? ''
  }

  const pintarDatos = () => {
    const r = recuentos(repo.estado)
    const ind = indice(repo)
    const nDocumentadas = [...ind.documentadasPor.values()].reduce((n, l) => n + l.length, 0)
    const ultimaCopia = repo.ajuste<number>(AJUSTE.ultimaCopia)
    const ultimoCambio = repo.ajuste<number>(AJUSTE.ultimoCambio)
    const duplicados = posiblesDuplicados(repo.estado)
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
        ? `Última copia: ${fechaHora(ultimaCopia)}. ${ultimoCambio && ultimoCambio > ultimaCopia ? 'Hay cambios posteriores a esa copia.' : 'No hay cambios desde entonces.'}`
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
      zonaDuplicados,
      duplicados.length === 0
        ? h('p', null, 'No se encontraron posibles duplicados.')
        : h(
            'ul',
            { class: 'duplicados' },
            duplicados.map((g) => h('li', null, `${QUE[g.tabla]}: `, g.ids.map((id) => `«${nombreDe(g.tabla, id)}»`).join(', '))),
          ),
    )
    vaciarYPoner(
      zonaAcerca,
      h('p', null, `Glosario espiritual, versión ${__VERSION_APP__}.`),
      ultimoCambio ? h('p', { class: 'ayuda' }, `Último cambio: ${fechaHora(ultimoCambio)}.`) : '',
    )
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
      indicador.destruir()
      dejarPwa()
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
        h(
          'div',
          { class: 'acciones' },
          h('button', { type: 'button', class: 'boton primario', onclick: () => void descargarCopia(repo) }, 'Descargar copia'),
        ),
        h('h3', null, 'Importar una copia'),
        h('p', { class: 'ayuda' }, 'Elige un archivo de copia del glosario (.json o .txt). Antes de cambiar nada verás lo que contiene.'),
        h('div', { class: 'acciones' }, entradaArchivo, h('label', { for: idArchivo, class: 'boton' }, 'Elegir archivo de copia…')),
        zonaImportacion,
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
      h('section', { class: 'bloque' }, h('h2', null, 'Posibles duplicados'), zonaDuplicados),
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
