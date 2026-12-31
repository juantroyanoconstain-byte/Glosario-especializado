/**
 * Pantalla «Cómo instalar» (#/instalar): cómo está ahora la app, los pasos de cada aparato (cada uno se despliega) y qué
 * puede borrar los datos.
 */
import { estadoPwa, sinConexion, suscribirPwa, TEXTO_SIN_CONEXION } from '../../pwa/estado'
import { permiteAnadirAInicio } from '../../pwa/instalacion'
import { apartado } from '../componentes/apartado'
import { botonInstalar, pintarSinPerderFoco, RIESGOS_DATOS } from '../componentes/avisos-fijos'
import { barra } from '../componentes/barra'
import { h, vaciarYPoner, type Hijo } from '../h'
import { enlace } from '../rutas'
import { sinEstrenar } from '../secciones/comun'
import type { Contexto, Vista } from './tipos'

/** Línea con el estado «Lista para usar sin conexión» / «Ábrela una vez con internet…». Se actualiza sola. */
export function indicadorSinConexion(): { el: HTMLElement; destruir: () => void } {
  const el = h('p', { class: 'estado-sin-conexion', role: 'status' })
  const pintar = () => {
    const s = sinConexion(estadoPwa())
    // Solo se toca (y se anuncia) cuando cambia de verdad.
    if (el.dataset.estado === s) return
    el.dataset.estado = s
    vaciarYPoner(el, h('span', { class: 'icono-estado', 'aria-hidden': 'true' }), TEXTO_SIN_CONEXION[s])
  }
  pintar()
  const dejar = suscribirPwa(pintar)
  return { el, destruir: dejar }
}

export function vistaInstalar({ repo }: Contexto): Vista {
  // Interruptor de emergencia (DESACTIVAR_SIN_CONEXION en vite.config.ts): esta versión no se prepara para usarla sin
  // conexión, así que esta pantalla no lo promete. Es de la build: vale ya desde que se abre la app aquí mismo.
  const sinConexionDesactivada = __SIN_CONEXION_DESACTIVADA__
  const indicador = indicadorSinConexion()
  const zonaEstado = h('div', { class: 'estado-instalacion' })
  let ultimoEstado = ''
  const pintarEstado = () => {
    const e = estadoPwa()
    const clave = `${e.instalada}|${e.instalable}`
    if (clave === ultimoEstado) return
    ultimoEstado = clave
    pintarSinPerderFoco(zonaEstado, () =>
      vaciarYPoner(
        zonaEstado,
        h(
          'p',
          { tabindex: '-1', 'data-foco': '' },
          e.instalada ? 'Ahora la estás usando como app instalada.' : 'Ahora la estás usando en el navegador, sin instalar.',
        ),
        !e.instalada && e.instalable ? h('div', { class: 'acciones' }, botonInstalar()) : null,
      ),
    )
  }
  pintarEstado()
  const dejar = suscribirPwa(pintarEstado)

  const paso = (...partes: (string | HTMLElement)[]) => h('li', null, partes)
  const aCopias = () => h('a', { href: enlace({ vista: 'copias' }) }, 'Copias')
  // Es lo único que se sabe del aparato sin mirar el nombre del navegador (ver instalacion.ts). Solo ahí se despliega algo:
  // a los demás, lo de Safari no les toca.
  const enIphoneSinInstalar = !estadoPwa().instalada && permiteAnadirAInicio()

  /** Un renglón que se despliega: lo que hay que hacer y, debajo del título, con qué navegador o para quién es. */
  const plegado = (clave: string, titulo: string, debajo: string, abierto: boolean, ...dentro: Hijo[]) => {
    const uno = apartado(clave, titulo, dentro)
    uno.decir(debajo)
    uno.el.open = abierto
    return h('li', null, uno.el)
  }

  return {
    titulo: 'Cómo instalar',
    destruir: () => {
      indicador.destruir()
      dejar()
    },
    el: h(
      'section',
      { class: 'vista-instalar' },
      barra({ volver: { texto: 'Ajustes', ruta: { vista: 'ajustes' } }, soloTelefono: true }),
      h('h1', { tabindex: '-1' }, 'Cómo instalar'),
      h(
        'p',
        null,
        sinConexionDesactivada
          ? 'Instalada, la app se abre desde su icono como cualquier otra y el navegador cuida mejor tus datos.'
          : 'Instalada, la app se abre desde su icono como cualquier otra, funciona sin internet y el navegador cuida mejor tus datos.',
      ),
      h('div', { class: 'bloque' }, zonaEstado, indicador.el),

      h(
        'ul',
        { class: 'lista' },
        // Va lo primero, porque hay que hacerlo antes de instalarla. Y desplegado si hay ya algo que se quedaría atrás.
        plegado(
          'datos',
          'Si ya guardaste datos en la pestaña',
          'En iPhone, iPad y Mac, haz antes una copia',
          enIphoneSinInstalar && !sinEstrenar(repo),
          h(
            'p',
            null,
            'La app instalada no ve lo que guardaste en la pestaña de Safari. Haz una copia en ',
            aCopias(),
            ' y, ya en la app instalada, tráela desde esa misma pantalla.',
          ),
        ),
        plegado(
          'iphone',
          'iPhone o iPad',
          'En Safari',
          enIphoneSinInstalar,
          h(
            'ol',
            { class: 'pasos' },
            paso('Ábrela en Safari.'),
            paso('Toca ', h('strong', null, 'Compartir'), ' (en algunas versiones está dentro del botón «···»).'),
            paso('Elige ', h('strong', null, 'Añadir a pantalla de inicio'), '.'),
            paso('En iOS 26 o posterior, deja activado ', h('strong', null, '«Abrir como app web»'), '.'),
            paso('Toca ', h('strong', null, 'Añadir'), '.'),
          ),
        ),
        plegado(
          'mac',
          'Mac',
          'En Safari',
          false,
          h(
            'p',
            null,
            'Con macOS Sonoma o posterior, en Safari: menú ',
            h('strong', null, 'Archivo'),
            ' → ',
            h('strong', null, 'Añadir al Dock'),
            '.',
          ),
        ),
        plegado(
          'android',
          'Android',
          'En Chrome',
          false,
          h(
            'p',
            null,
            'Si arriba ves el botón ',
            h('strong', null, 'Instalar'),
            ', púlsalo. Si no, abre el menú de Chrome (los tres puntos) y elige la opción de instalar la app o de añadirla a la pantalla de inicio.',
          ),
        ),
        plegado(
          'windows',
          'Windows y Linux',
          'En Chrome o Edge',
          false,
          h(
            'p',
            null,
            'Si arriba ves el botón ',
            h('strong', null, 'Instalar'),
            ', púlsalo. Si no, usa la opción de instalar del propio navegador (en la barra de direcciones o en su menú).',
          ),
        ),
      ),

      h(
        'section',
        { class: 'tramo flujo' },
        h('h2', null, 'Después de instalar'),
        // Con el interruptor encendido, dice además qué hacer si, cuando vuelva la versión normal, sigue diciendo que
        // necesita internet: el navegador puede seguir abriendo unos minutos esta página de emergencia (GitHub Pages deja
        // reutilizarla hasta 10), y esta no busca versiones nuevas, así que esperar con ella abierta no sirve
        // (docs/mantenimiento.md, apartado 5).
        sinConexionDesactivada
          ? h(
              'p',
              null,
              'Por ahora necesita internet: el uso sin conexión está desactivado temporalmente. Cuando vuelva, ábrela una vez con internet y espera hasta ver ',
              h('strong', null, '«Lista para usar sin conexión»'),
              '. Si sigue diciendo que necesita internet, espera unos minutos, ciérrala del todo y vuelve a abrirla.',
            )
          : h(
              'p',
              null,
              'Ábrela una vez con internet y espera hasta ver ',
              h('strong', null, '«Lista para usar sin conexión»'),
              '. A partir de ahí funciona sin internet.',
            ),
      ),

      h(
        'section',
        { class: 'tramo flujo' },
        h('h2', null, 'Qué puede borrar tus datos'),
        h(
          'ul',
          { class: 'vinetas' },
          h('li', null, 'Sin instalar, el navegador puede borrarlos (Safari, tras 7 días sin usarla).'),
          RIESGOS_DATOS.map((r) => h('li', null, r)),
        ),
        h('p', null, 'Por eso conviene hacer una copia a menudo, en ', aCopias(), '.'),
      ),
    ),
  }
}
