import { recuentos } from '../../datos/estado'
import { hayCambiosSinCopiar } from '../../datos/recordatorio'
import { AJUSTE } from '../../datos/repositorio'
import { estadoPwa, suscribirPwa } from '../../pwa/estado'
import { botonesCopia } from '../componentes/exportar'
import { indice } from '../consultas'
import { h, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { seccionDuplicados } from '../secciones/duplicados'
import { importarCopia } from '../secciones/importar'
import { seccionInstantaneas } from '../secciones/instantaneas'
import { seccionProteccion } from '../secciones/proteccion'
import { fechaHora, plural } from '../texto'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

export function vistaAjustes(ctx: Contexto): Vista {
  const { repo } = ctx

  const importacion = importarCopia(ctx)

  // --- Hacer una copia ---
  const copia = botonesCopia(repo)

  const proteccion = seccionProteccion()

  const instantaneas = seccionInstantaneas(ctx)

  const duplicados = seccionDuplicados(ctx)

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
    duplicados.refrescar?.()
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
      importacion.destruir()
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
        importacion.elementos,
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
      duplicados.el,
      h('section', { class: 'bloque' }, h('h2', null, 'Acerca de'), zonaAcerca),
    ),
  }
}
