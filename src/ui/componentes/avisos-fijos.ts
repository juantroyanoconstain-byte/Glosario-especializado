/**
 * Avisos que se ven en todas las pantallas, encima del contenido:
 * - «Versión de prueba: aún no guardes datos reales» (mientras dure la prueba);
 * - un problema con el almacenamiento que obliga a recargar («Recargar», sin perder lo escrito); si los datos
 *   del navegador desaparecieron, antes los botones para hacer una copia de lo que aún se ve («Hacer una copia» y,
 *   si el navegador lo permite, «Enviar o guardar en Archivos»), y «Recargar» pregunta si aún no se ha hecho. Lo
 *   que falle mientras tanto se dice dentro de él (ver avisar()), y también cómo fue la copia;
 * - «Hay una versión nueva.», con «Actualizar»;
 * - el recordatorio de copia (si hubo cambios desde la última copia y pasaron 7 días), menos en Copias, que empieza
 *   diciendo eso mismo y con ese mismo botón, y menos con los datos desaparecidos: ya lo pide, y con más prisa, su aviso;
 * - el aviso de instalación, mientras la app no esté instalada: en un renglón si a la vez hay que pedir una copia, que va
 *   antes. Los dos enteros no dejaban ver la pantalla en un teléfono pequeño.
 */
import { TEXTO_VERSION_DE_PRUEBA, VERSION_DE_PRUEBA } from '../../configuracion'
import { MENSAJE_CONEXION_PERDIDA, MENSAJE_VERSION_NUEVA } from '../../datos/errores'
import { guardarPospuesto, leerPospuesto, POSPONER, tocaRecordarCopia } from '../../datos/recordatorio'
import { AJUSTE, type Incidencia, type Repositorio } from '../../datos/repositorio'
import { avisoDesplegado, guardarPlegado, leerPlegado } from '../../pwa/aviso-instalar'
import { estadoPwa, suscribirPwa, type EstadoPwa } from '../../pwa/estado'
import { instalar } from '../../pwa/instalacion'
import { pedirActualizacion } from '../../pwa/registro'
import { avisar, confirmar, enfocarAviso, zonaAvisosIncidencia } from '../avisos'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { fechaHora } from '../texto'
import { botonesCopia, hayCopiaDeLoQueSeVe, type BotonesCopia } from './exportar'
import { sinPartir } from './sin-partir'

export const AVISO_INSTALAR_TITULO = 'Instálala antes de guardar datos reales.'

/** Lo que se dice si los datos guardados en el navegador desaparecen con la app abierta. */
export const AVISO_DATOS_DESAPARECIDOS =
  'Los datos guardados en este navegador se han borrado o sustituido fuera de esta ventana (por ejemplo, al borrar los datos del sitio). Lo que ves aún está en esta ventana: haz una copia ahora y guárdala. Después recarga y tráela en Copias › «Traer una copia»: con «Reemplazar» si la app sale vacía, o con «Fusionar» si ya tiene algo.'
export const AVISO_INSTALAR_TEXTO =
  'Sin instalar, el navegador puede borrar tus datos (Safari, tras 7 días sin usarla), y en iPhone, iPad y Mac lo que guardes en la pestaña no aparece en la app instalada.'

/** Otras cosas que pueden borrar los datos (se repiten en «Cómo instalar»). */
export const RIESGOS_DATOS = [
  'En iPhone, iPad y Mac, si quitas la app y la vuelves a instalar, puede empezar vacía: haz antes una copia.',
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

/**
 * «Recargar» cuando los datos del navegador desaparecieron: lo que se ve puede ser lo único que queda. Si desde
 * entonces no se ha descargado ni enviado una copia de todo ello, pregunta antes y deja hacerla en el mismo diálogo.
 */
async function recargarConDatosBorrados(repo: Repositorio): Promise<void> {
  if (!hayCopiaDeLoQueSeVe(repo)) {
    const ok = await confirmar({
      titulo: '¿Recargar sin guardar una copia?',
      texto: h(
        'div',
        null,
        h('p', null, 'Si recargas sin guardar antes una copia, lo que ves se perderá: ya no está guardado en este navegador. Puedes hacerla aquí mismo:'),
        botonesCopia(repo, { ayuda: true }).el,
      ),
      aceptar: 'Recargar',
      peligro: true,
    })
    if (!ok) return
  }
  location.reload()
}

/** Si el foco estaba en una zona que se vacía, pasa al título de la pantalla para no perderse. */
function vaciarSinPerderFoco(zona: HTMLElement): void {
  const teniaFoco = zona.contains(document.activeElement)
  zona.replaceChildren()
  if (teniaFoco) document.querySelector<HTMLElement>('#contenido h1')?.focus()
}

/** `alCambiarRecordatorio`: el de copia ha salido o se ha quitado sin que cambien ni la pantalla ni los datos. */
export function montarAvisosFijos(contenedor: HTMLElement, repo: Repositorio, alCambiarRecordatorio: () => void): AvisosFijos {
  const zonaIncidencia = h('div', { class: 'zona-incidencia' })
  const zonaActualizacion = h('div', { class: 'zona-actualizacion', 'aria-live': 'polite' })
  const zonaRecordatorio = h('div', { class: 'zona-recordatorio' })
  const zonaInstalar = h('div', { class: 'zona-instalar' })
  vaciarYPoner(
    contenedor,
    VERSION_DE_PRUEBA ? h('p', { class: 'aviso-fijo aviso-prueba' }, h('strong', null, TEXTO_VERSION_DE_PRUEBA)) : null,
    zonaIncidencia,
    zonaActualizacion,
    zonaRecordatorio,
    zonaInstalar,
  )

  // --- Problemas con el almacenamiento: hay que recargar (si se arreglan solos, el aviso se quita) ---
  const pintarIncidencia = (i: Incidencia | null) => {
    if (!i) {
      vaciarSinPerderFoco(zonaIncidencia)
      return
    }
    // Lo escrito en «Añadir definición» y en las pantallas «Editar…» se anota al recargar y se recupera al volver a
    // ellas (ver LO_ESCRITO_SE_CONSERVA); en las demás pantallas no hay nada escrito que conservar.
    const recargar = (clase: string, alPulsar = () => location.reload()) => h('button', { type: 'button', class: clase, onclick: alPulsar }, 'Recargar')
    // Puede recibir el foco: si algo falla mientras está a la vista, el error sale dentro, al principio, y el foco
    // viene aquí (ver avisar()). Dice cuál es, para que el error no repita lo que ya explica.
    const atributos = { class: 'aviso-fijo aviso-incidencia', role: 'alert', tabindex: '-1', 'data-foco': '', 'data-incidencia': i }
    pintarSinPerderFoco(zonaIncidencia, () =>
      vaciarYPoner(
        zonaIncidencia,
        i === 'datos-desaparecidos'
          ? h(
              'div',
              { ...atributos, class: `${atributos.class} datos-desaparecidos` },
              h('p', null, AVISO_DATOS_DESAPARECIDOS),
              // Como en Copias: «Hacer una copia» (el principal) y, si el navegador permite enviar el archivo,
              // «Enviar o guardar en Archivos» con su ayuda. Todo antes de «Recargar».
              botonesCopia(repo, { ayuda: true }).el,
              // Cómo fue la copia («Copia descargada…»): aquí, antes de «Recargar», y no abajo tapando estos botones.
              zonaAvisosIncidencia(),
              h('div', { class: 'acciones' }, recargar('boton', () => void recargarConDatosBorrados(repo))),
            )
          : h('div', atributos, h('p', null, i === 'version-nueva' ? MENSAJE_VERSION_NUEVA : MENSAJE_CONEXION_PERDIDA), recargar('boton primario')),
      ),
    )
  }
  repo.suscribirIncidencias((i) => {
    pintarIncidencia(i)
    // Si lo ha descubierto un botón del recordatorio, el foco sigue en lo mismo: en el aviso que lo sustituye.
    const aviso = i === 'datos-desaparecidos' && zonaRecordatorio.contains(document.activeElement) ? zonaIncidencia.querySelector<HTMLElement>('.aviso-incidencia') : null
    if (aviso) enfocarAviso(aviso)
    pintarRecordatorio()
    pintarInstalar()
  })
  pintarIncidencia(repo.incidencia)

  // --- Recordatorio de copia ---
  let botonesRecordatorio: BotonesCopia | null = null
  let ultimaCopiaPintada: number | null | undefined
  const pintarRecordatorio = () => {
    const ultimaCopia = repo.ajuste<number>(AJUSTE.ultimaCopia) ?? null
    const toca =
      !document.querySelector('.vista-copias') &&
      // Su aviso pide esa misma copia, con esos mismos botones. Y ya no se puede anotar cuándo se hizo: el recordatorio
      // seguiría pidiéndola después.
      repo.incidencia !== 'datos-desaparecidos' &&
      tocaRecordarCopia({
        ultimaCopia,
        ultimoCambio: repo.ajuste<number>(AJUSTE.ultimoCambio) ?? null,
        ultimoCambioCopiado: repo.ajuste<number>(AJUSTE.ultimoCambioCopiado) ?? null,
        primerCambio: repo.ajuste<number>(AJUSTE.primerCambio) ?? null,
        pospuestoHasta: leerPospuesto(),
        ahora: Date.now(),
      })
    if (!toca) {
      if (botonesRecordatorio) vaciarSinPerderFoco(zonaRecordatorio)
      botonesRecordatorio = null
      ultimaCopiaPintada = undefined
      return
    }
    if (botonesRecordatorio && ultimaCopiaPintada === ultimaCopia) {
      // Ya se ve: solo se vuelve a preparar el archivo con los datos de ahora.
      botonesRecordatorio.refrescar()
      return
    }
    ultimaCopiaPintada = ultimaCopia
    botonesRecordatorio = botonesCopia(repo, { ayuda: false })
    const idTitulo = idUnico('aviso-copia')
    pintarSinPerderFoco(zonaRecordatorio, () =>
      vaciarYPoner(
        zonaRecordatorio,
        h(
          'section',
          { class: 'aviso-fijo aviso-recordatorio', 'aria-labelledby': idTitulo },
          h(
            'p',
            { tabindex: '-1', 'data-foco': '' },
            h('strong', { id: idTitulo }, 'Haz una copia de tus datos.'),
            ' ',
            ultimaCopia
              ? sinPartir(`Tu última copia es del ${fechaHora(ultimaCopia)} y desde entonces hay cambios.`)
              : 'Todavía no has hecho ninguna copia de lo que has guardado.',
            ' Guárdala fuera de este aparato.',
          ),
          botonesRecordatorio!.el,
          h(
            'div',
            { class: 'acciones' },
            h(
              'button',
              {
                type: 'button',
                class: 'boton boton-pequeno',
                onclick: () => {
                  guardarPospuesto(Date.now() + POSPONER)
                  repasar()
                },
              },
              'Ahora no',
            ),
          ),
        ),
      ),
    )
  }

  /** Al dejarlo para luego, o al volver a la app días después. La pantalla lo sabe: Inicio dice de la última copia lo que él no diga. */
  const repasar = () => {
    const estaba = botonesRecordatorio !== null
    pintarRecordatorio()
    pintarInstalar()
    if (estaba !== (botonesRecordatorio !== null)) alCambiarRecordatorio()
  }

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
            h('p', null, 'Hay una versión nueva.'),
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

  // --- Instalación (se pinta siempre después del recordatorio, del que depende) ---
  let ultimaInstalar = ''
  /** Con el recordatorio delante, si se ha pedido ver también este entero. */
  let pedido = false
  const pintarInstalar = (forzar = false) => {
    const e = estadoPwa()
    if (e.instalada) {
      if (ultimaInstalar !== 'instalada') zonaInstalar.replaceChildren()
      ultimaInstalar = 'instalada'
      return
    }
    const cede = botonesRecordatorio !== null
    if (!cede) pedido = false
    const desplegado = cede
      ? pedido
      : avisoDesplegado({
          permiteInstalar: e.permiteInstalar,
          plegadoEn: leerPlegado(),
          ultimaCopia: repo.ajuste<number>(AJUSTE.ultimaCopia) ?? null,
          ahora: Date.now(),
        })
    // Solo se puede plegar si el navegador no permite instalarla desde aquí, o si ya estaba plegado por el recordatorio.
    const plegable = !e.permiteInstalar || cede
    const clave = `${desplegado ? 'desplegado' : 'plegado'}|${e.instalable}|${plegable}|${e.recienInstalada}`
    if (clave === ultimaInstalar && !forzar) return
    ultimaInstalar = clave
    pintarSinPerderFoco(zonaInstalar, () => pintarAvisoInstalar(e, desplegado, plegable))
  }

  const pintarAvisoInstalar = (e: EstadoPwa, desplegado: boolean, plegable: boolean) => {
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
              : [h('strong', null, 'Aquí, sin instalar,'), ' tus datos pueden borrarse.'],
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'boton llano',
              onclick: () => {
                pedido = true
                guardarPlegado(null)
                // El foco pasa a la primera frase del aviso, que es lo primero que hay que leer.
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
        // En un teléfono sale en todas las pantallas y se llevaba media: solo se ve la primera frase, con un botón, y lo
        // demás se lee al tocarla.
        h(
          'details',
          { class: 'riesgos' },
          h(
            'summary',
            { 'data-foco': '' },
            h(
              'span',
              null,
              h('strong', { id: idTitulo }, AVISO_INSTALAR_TITULO),
              h('span', { class: 'solo-computador' }, ` ${AVISO_INSTALAR_TEXTO} `, h('span', { class: 'mas-motivos' }, 'Más motivos')),
            ),
          ),
          h('p', { class: 'solo-telefono' }, AVISO_INSTALAR_TEXTO),
          h('p', null, 'Más cosas que pueden borrar tus datos:'),
          h('ul', null, RIESGOS_DATOS.map((r) => h('li', null, r))),
          h('p', null, 'Haz copias a menudo desde ', h('a', { href: enlace({ vista: 'copias' }) }, 'Copias'), '.'),
          h('p', { class: 'ayuda' }, '¿Ya la instalaste? Ábrela desde su icono: allí este aviso no sale.'),
        ),
        h(
          'div',
          { class: 'acciones' },
          e.instalable ? botonInstalar() : null,
          h('a', { class: 'boton', href: enlace({ vista: 'instalar' }) }, 'Cómo instalar'),
          plegable
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'boton llano boton-plegar',
                  onclick: () => {
                    pedido = false
                    guardarPlegado(Date.now())
                    pintarInstalar()
                    zonaInstalar.querySelector<HTMLElement>('button')?.focus()
                  },
                },
                'Plegar aviso',
              )
            : null,
        ),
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
  repo.suscribir(() => {
    pintarRecordatorio()
    pintarInstalar()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') repasar()
  })
  pintarActualizacion(estadoPwa())
  pintarRecordatorio()
  pintarInstalar(true)

  return {
    refrescar: () => {
      pintarRecordatorio()
      pintarInstalar()
    },
  }
}
