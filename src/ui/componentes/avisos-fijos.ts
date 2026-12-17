/**
 * Avisos que se ven en todas las pantallas, entre la cabecera y el contenido:
 * - «Versión de prueba: aún no guardes datos reales» (mientras dure la prueba);
 * - «Hay una versión nueva — Actualizar»;
 * - el aviso de instalación, mientras la app no esté instalada.
 */
import { TEXTO_VERSION_DE_PRUEBA, VERSION_DE_PRUEBA } from '../../configuracion'
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { avisoDesplegado, guardarPlegado, leerPlegado } from '../../pwa/aviso-instalar'
import { estadoPwa, suscribirPwa, type EstadoPwa } from '../../pwa/estado'
import { instalar } from '../../pwa/instalacion'
import { pedirActualizacion } from '../../pwa/registro'
import { avisar } from '../avisos'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace } from '../rutas'

export const AVISO_INSTALAR_TITULO = 'Instálala antes de guardar datos reales.'
export const AVISO_INSTALAR_TEXTO =
  'Sin instalar, el navegador puede borrar tus datos (Safari, tras 7 días sin usarla), y en iPhone, iPad y Mac lo que guardes en la pestaña no aparece en la app instalada.'

/** Otras cosas que pueden borrar los datos (se repiten en «Cómo instalar»). */
export const RIESGOS_DATOS = [
  'En iPhone, iPad y Mac, si quitas la app y la vuelves a instalar, puede empezar vacía: descarga antes una copia.',
  'En Android, borrar los datos de Chrome borra también el glosario.',
  'En una ventana privada o de incógnito, los datos se pierden al cerrarla.',
]

/** Pulsa «Instalar»: abre el diálogo del navegador y cuenta lo que pasó. */
export async function pulsarInstalar(boton?: HTMLElement): Promise<void> {
  const zona = boton?.closest<HTMLElement>('.zona-instalar, .estado-instalacion') ?? null
  const r = await instalar()
  if (r === 'aceptada') avisar('Instalando la app. Después, ábrela desde su icono.', 'exito')
  else if (r === 'rechazada') avisar('No se instaló. Puedes hacerlo más tarde desde «Cómo instalar».', 'info')
  else avisar('Este navegador ya no ofrece instalarla desde aquí. Mira los pasos en «Cómo instalar».', 'info')
  // El botón desaparece al usarse: el foco pasa al texto de al lado para no perderse.
  if (boton && !boton.isConnected) {
    ;(zona?.querySelector<HTMLElement>('[data-foco]') ?? document.querySelector<HTMLElement>('#contenido h1'))?.focus()
  }
}

export function botonInstalar(clase = 'boton primario'): HTMLButtonElement {
  return h(
    'button',
    {
      type: 'button',
      class: `${clase} boton-instalar`,
      onclick: (ev: Event) => void pulsarInstalar(ev.currentTarget instanceof HTMLElement ? ev.currentTarget : undefined),
    },
    'Instalar',
  )
}

/** Vuelve a pintar una zona sin perder el foco: si estaba dentro, pasa a su elemento [data-foco]. */
export function pintarSinPerderFoco(zona: HTMLElement, pintar: () => void): void {
  const teniaFoco = zona.contains(document.activeElement)
  pintar()
  if (teniaFoco && !zona.contains(document.activeElement)) zona.querySelector<HTMLElement>('[data-foco]')?.focus()
}

export interface AvisosFijos {
  /** Vuelve a calcular los avisos (tras cambiar de pantalla, p. ej., por si pasaron 7 días). */
  refrescar(): void
}

export function montarAvisosFijos(contenedor: HTMLElement, repo: Repositorio): AvisosFijos {
  const zonaActualizacion = h('div', { class: 'zona-actualizacion', 'aria-live': 'polite' })
  const zonaInstalar = h('div', { class: 'zona-instalar' })
  vaciarYPoner(
    contenedor,
    VERSION_DE_PRUEBA ? h('p', { class: 'aviso-fijo aviso-prueba' }, h('strong', null, TEXTO_VERSION_DE_PRUEBA)) : null,
    zonaActualizacion,
    zonaInstalar,
  )

  // --- Versión nueva ---
  let ultimaActualizacion = ''
  const pintarActualizacion = (e: EstadoPwa) => {
    if (e.actualizacion === ultimaActualizacion) return
    ultimaActualizacion = e.actualizacion
    switch (e.actualizacion) {
      case 'al-dia':
        zonaActualizacion.replaceChildren()
        return
      case 'disponible':
        vaciarYPoner(
          zonaActualizacion,
          h(
            'div',
            { class: 'aviso-fijo aviso-actualizacion' },
            h('p', null, 'Hay una versión nueva — '),
            h('button', { type: 'button', class: 'boton primario', onclick: () => pedirActualizacion() }, 'Actualizar'),
          ),
        )
        return
      case 'esperando-formulario':
        vaciarYPoner(
          zonaActualizacion,
          h(
            'div',
            { class: 'aviso-fijo aviso-actualizacion' },
            h('p', null, 'Primero guarda o cancela el formulario: la app se actualizará sola al salir de él.'),
          ),
        )
        return
      case 'aplicando':
        vaciarYPoner(zonaActualizacion, h('div', { class: 'aviso-fijo aviso-actualizacion' }, h('p', null, 'Actualizando…')))
        return
    }
  }

  // --- Instalación ---
  let ultimaInstalar = ''
  const pintarInstalar = (forzar = false) => {
    const e = estadoPwa()
    if (e.instalada) {
      if (ultimaInstalar !== 'instalada') zonaInstalar.replaceChildren()
      ultimaInstalar = 'instalada'
      return
    }
    const desplegado = avisoDesplegado({
      permiteInstalar: e.permiteInstalar,
      plegadoEn: leerPlegado(),
      ultimaCopia: repo.ajuste<number>(AJUSTE.ultimaCopia) ?? null,
      ahora: Date.now(),
    })
    const clave = `${desplegado ? 'desplegado' : 'plegado'}|${e.instalable}|${e.permiteInstalar}|${e.recienInstalada}`
    if (clave === ultimaInstalar && !forzar) return
    ultimaInstalar = clave
    pintarSinPerderFoco(zonaInstalar, () => pintarAvisoInstalar(e, desplegado))
  }

  const pintarAvisoInstalar = (e: EstadoPwa, desplegado: boolean) => {
    const idTitulo = idUnico('aviso-instalar')

    if (!desplegado) {
      vaciarYPoner(
        zonaInstalar,
        h(
          'section',
          { class: 'aviso-fijo aviso-instalar plegado', 'aria-labelledby': idTitulo },
          h(
            'p',
            { id: idTitulo, tabindex: '-1', 'data-foco': '' },
            // Lo que se dice aquí es cierto aunque la app esté instalada en el dispositivo: habla de esta pestaña.
            e.recienInstalada
              ? [h('strong', null, 'App instalada.'), ' Ábrela desde su icono para usarla.']
              : [h('strong', null, 'Aquí la usas en el navegador, sin instalar:'), ' tus datos pueden borrarse.'],
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'boton boton-pequeno',
              onclick: () => {
                guardarPlegado(null)
                // El foco pasa al texto del aviso, que es lo primero que hay que leer.
                pintarInstalar()
              },
            },
            'Mostrar aviso',
          ),
        ),
      )
      return
    }

    vaciarYPoner(
      zonaInstalar,
      h(
        'section',
        { class: 'aviso-fijo aviso-instalar', 'aria-labelledby': idTitulo },
        h('p', { tabindex: '-1', 'data-foco': '' }, h('strong', { id: idTitulo }, AVISO_INSTALAR_TITULO), ' ', AVISO_INSTALAR_TEXTO),
        h(
          'details',
          { class: 'riesgos' },
          h('summary', null, 'Más cosas que pueden borrar tus datos'),
          h('ul', null, RIESGOS_DATOS.map((r) => h('li', null, r))),
          h('p', null, 'Descarga copias a menudo desde ', h('a', { href: enlace({ vista: 'ajustes' }) }, 'Ajustes'), '.'),
        ),
        h(
          'div',
          { class: 'acciones' },
          e.instalable ? botonInstalar() : null,
          h('a', { class: 'boton', href: enlace({ vista: 'instalar' }) }, 'Cómo instalar'),
          // Solo se puede plegar si el navegador no permite instalarla desde aquí.
          e.permiteInstalar
            ? null
            : h(
                'button',
                {
                  type: 'button',
                  class: 'boton boton-plegar',
                  onclick: () => {
                    guardarPlegado(Date.now())
                    pintarInstalar()
                    zonaInstalar.querySelector<HTMLElement>('button')?.focus()
                  },
                },
                'Plegar aviso',
              ),
        ),
        h('p', { class: 'ayuda' }, '¿Ya la instalaste? Ábrela desde su icono: allí este aviso no sale.'),
      ),
    )
  }

  let anterior = estadoPwa()
  suscribirPwa((e) => {
    pintarActualizacion(e)
    if (e.recienInstalada && !anterior.recienInstalada) {
      avisar('App instalada. Ábrela desde su icono.', 'exito')
      // En esta pestaña el aviso se queda plegado: la app ya está instalada.
      guardarPlegado(Date.now())
    }
    anterior = e
    pintarInstalar()
  })
  repo.suscribir(() => pintarInstalar())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pintarInstalar()
  })
  pintarActualizacion(estadoPwa())
  pintarInstalar(true)

  return { refrescar: () => pintarInstalar() }
}
