/**
 * Glosario: los términos, de la A a la Z, y la ficha del que se elija.
 *
 * Es una sola pantalla para las dos direcciones (la de la lista y la de una ficha), con las dos cosas puestas:
 * - En un computador se ven a la vez, la lista a un lado y la ficha al otro. Al pasar de una ficha a otra solo cambia la
 *   ficha: la lista sigue como estaba, con lo que se buscaba en ella y por donde se iba.
 * - En un teléfono, cada una es su pantalla: el estilo enseña la que toca (pantallas/glosario.css).
 * Así, al girar una tableta o cambiar el ancho de la ventana no hay que volver a hacer nada, y no se pierde nada.
 */
import type { Id, Termino } from '../../dominio/tipos'
import { barra } from '../componentes/barra'
import { buscadorDelGlosario } from '../componentes/buscador'
import { casilla } from '../componentes/campos'
import { estadoVacio } from '../componentes/estados'
import { saltoDeLetras } from '../componentes/letras'
import { enlaceTermino, listaTerminos, type ListaTerminos, type SitioEnLista } from '../componentes/lista-terminos'
import { pintadosDe } from '../componentes/por-tramos'
import { cuentaDe, indice, slugDe, terminosDefinidosY, terminosDeSlug, terminosQueFaltan } from '../consultas'
import { h, vaciarYPoner } from '../h'
import { alPrincipio, cambiarDireccion } from '../navegacion'
import { enlace, type Ruta } from '../rutas'
import { icono } from '../svg'
import { plural } from '../texto'
import { NO_ENCONTRADO, yaNoEsta } from './no-encontrada'
import { fichaGuardada, fichaTermino, type Ficha } from './termino'
import type { Contexto, Vista } from './tipos'

/** Lo que puede quedar entre la tira de letras y el rótulo de aquella a la que se va, y algo más (en puntos). */
const CERCA = 24

/** Las veces que se pinta la pantalla mientras se sostiene la lista donde se la ha llevado: de sobra para que se asiente. */
const CUADROS = 10

type RutaGlosario = Extract<Ruta, { vista: 'glosario' | 'termino' }>
type RutaFicha = Extract<Ruta, { vista: 'termino' }>

/** Cómo se dejó la lista. (Lo demás que va en `estado` es del buscador y de la ficha, y cada uno comprueba lo suyo.) */
interface ListaGuardada {
  /** Si se veían también los que faltan por definir. */
  faltan: boolean
  /** Si iba en su columna, al lado de la ficha, o con la página, como en un teléfono. */
  alLado: boolean
  /** Por dónde iba. Null: se veía desde el principio. */
  sitio: SitioEnLista | null
  /** Cuánto se había bajado la columna: para volver a unos resultados, que no tienen otro sitio. */
  yColumna: number
}

/** Casi todo, con números: así sigue ahí también al recargar (ver Vista.estado). */
const paraGuardar = ({ faltan, alLado, sitio, yColumna }: ListaGuardada) => ({ faltan: Number(faltan), alLado: Number(alLado), yColumna, ...sitio })

function listaGuardada(guardado: unknown): ListaGuardada | null {
  const g = guardado as Partial<Record<string, unknown>> | null | undefined
  if (typeof g?.faltan !== 'number' || typeof g.alLado !== 'number') return null
  const { id, lugar, aCuanto, yColumna } = g
  return {
    faltan: g.faltan === 1,
    alLado: g.alLado === 1,
    sitio: typeof lugar === 'number' && typeof aCuanto === 'number' ? { id: typeof id === 'string' ? id : null, lugar, aCuanto } : null,
    yColumna: typeof yColumna === 'number' ? yColumna : 0,
  }
}

/** Cambia lo que dice una casilla: el texto que va detrás de ella. */
function ponerTexto(control: HTMLInputElement, texto: string): void {
  const dice = control.parentElement?.lastChild
  if (dice) dice.textContent = texto
}

const botonAnadir = (clase = 'boton primario') => h('a', { class: clase, href: enlace({ vista: 'nueva' }) }, icono('suma', true), 'Añadir definición')

export function vistaGlosario(ctx: Contexto, rutaInicial: RutaGlosario): Vista {
  const { repo } = ctx
  const ancho = window.matchMedia('(min-width: 64em)')
  const previa = listaGuardada(ctx.guardado)
  /** Cómo se dejó la pantalla a la que se ha vuelto, si se ha vuelto. */
  let vuelta = previa
  let ruta = rutaInicial
  let titulo = 'Glosario'
  let termino: Termino | null = null
  let ficha: Ficha | null = null
  let faltan = ruta.vista === 'glosario' ? ruta.faltan === true : (previa?.faltan ?? false)

  // --- La lista ---

  let lista: ListaTerminos | null = null
  /** Los que faltan por definir, con los datos de ahora. */
  let sinDefinir: readonly Termino[] = []
  /** Si lo que hay en la lista es lo de ahora: mientras no se ve, no se pinta. */
  let alDia = false
  /** El que se está viendo, si está en la lista solo por eso: aún no tiene definiciones. */
  let deInvitado: Id | null = null
  /** El último salto a una letra, y dónde dejó la lista. Las del final no llegan arriba: mientras siga ahí, se va por esa. */
  let salto: { letra: string; y: number } | null = null
  /** Cuánto se ha bajado la lista: en un computador se desplaza por su cuenta; en un teléfono, con la página. */
  const bajada = () => (ancho.matches ? panel.scrollTop : window.scrollY)
  /**
   * Por dónde va, anotado la última vez que se vio: para seguir por ahí cuando vuelva a verse (al acabar de buscar), o
   * cuando pase de ir en su columna a ir con la página, o al revés. Null: se ve desde el principio.
   */
  let sitio = previa?.sitio ?? null
  /** Si ya está en la página, por donde iba. Antes no hay nada que anotar. */
  let puesta = false

  const zonaLista = h('div', { class: 'zona-lista' })

  let sostener: (() => void) | null = null
  let cuadro = 0
  const soltar = () => {
    sostener = null
    cancelAnimationFrame(cuadro)
  }
  /**
   * Mueve la lista, y vuelve a hacerlo si al llegar cambia de tamaño. Con muchos términos, los que quedan lejos no se
   * colocan hasta que hace falta, y mientras cuentan lo que miden casi todos (ver `.larga`, en pantallas/glosario.css):
   * los que hay donde se llega pueden ocupar más, y echarían fuera de la pantalla lo que se ha ido a ver.
   */
  const llevar = (mover: () => void) => {
    soltar()
    mover()
    sostener = mover
    const contar = (quedan: number) => {
      cuadro = requestAnimationFrame(() => (quedan > 0 ? contar(quedan - 1) : soltar()))
    }
    contar(CUADROS)
  }
  // Avisa después de colocar la página y antes de que se vea: no se nota.
  const alCrecer = new ResizeObserver(() => sostener?.())
  alCrecer.observe(zonaLista)

  const letras = saltoDeLetras((letra, enfocar) => {
    const rotulo = lista?.titulo(letra)
    if (!rotulo) return
    llevar(() => {
      // En el computador se mueve solo la lista. (Con scrollIntoView se movería también la página, y con ella la ficha.)
      if (ancho.matches) panel.scrollTop += rotulo.getBoundingClientRect().top - bajoLaCabeza()
      else rotulo.scrollIntoView({ block: 'start', behavior: 'instant' })
      salto = { letra, y: bajada() }
      anotarSitio()
      // Si la lista ya estaba ahí, no avisa de que se ha movido.
      marcarLetra()
    })
    if (enfocar) rotulo.focus({ preventScroll: true })
  })
  const MOSTRAR_FALTAN = 'Mostrar también los que faltan por definir'
  const interruptor = casilla({
    etiqueta: MOSTRAR_FALTAN,
    valor: faltan,
    alCambiar: (valor) => {
      faltan = valor
      if (ruta.vista === 'glosario') cambiarRutaDeLaLista()
      ponerTerminos()
    },
  })
  interruptor.envoltorio.classList.add('interruptor')
  const zonaIndice = h('div', { class: 'zona-indice' }, interruptor.envoltorio, letras.tira, zonaLista)

  const cambiarRutaDeLaLista = () => {
    ruta = faltan ? { vista: 'glosario', faltan: true } : { vista: 'glosario' }
    cambiarDireccion(ruta)
  }

  /** Pone en la lista los términos que tocan. */
  const ponerTerminos = () => {
    soltar()
    salto = null
    const invitado = !faltan && termino && !indice(repo).documentadasPor.has(termino.id) ? termino : null
    deInvitado = invitado?.id ?? null
    const terminos = terminosDefinidosY(faltan ? sinDefinir : invitado ? [invitado] : [], repo)
    ponerTexto(interruptor.control, `${MOSTRAR_FALTAN} (${sinDefinir.length})`)
    interruptor.envoltorio.hidden = sinDefinir.length === 0
    interruptor.control.checked = faltan
    if (terminos.length === 0) {
      lista?.destruir()
      lista = null
      letras.tira.hidden = letras.desplegable.hidden = true
      vaciarYPoner(
        zonaLista,
        estadoVacio({
          titulo: 'Ningún término definido todavía',
          texto: 'Aquí salen los que ya tienen alguna definición documentada.',
          acciones: [
            h(
              'button',
              {
                type: 'button',
                class: 'boton primario',
                onclick: () => {
                  interruptor.control.click()
                  interruptor.control.focus({ preventScroll: true })
                },
              },
              sinDefinir.length === 1 ? 'Ver el que falta por definir' : `Ver los ${sinDefinir.length} que faltan por definir`,
            ),
          ],
        }),
      )
      return
    }
    if (lista) lista.cambiar(terminos)
    else {
      lista = listaTerminos(terminos, {
        enlace: (t) => enlace({ vista: 'termino', slug: slugDe(t, repo) }),
        cuenta: (t) => cuentaDe(t, repo),
        hasta: ((ruta.vista === 'glosario' ? pintadosDe(ctx.guardado) : undefined) ?? 0) - 1,
      })
      vaciarYPoner(zonaLista, lista.el)
    }
    lista.elegir(termino?.id ?? null)
    letras.poner(lista.letras)
    // Con una sola letra no hay adónde saltar.
    letras.tira.hidden = letras.desplegable.hidden = lista.letras.length < 2
  }

  /** Al otro lado de la lista, mientras no se elige ningún término (ver `resumen`). */
  const anadirAlLado = botonAnadir()
  const buscador = buscadorDelGlosario(ctx, {
    en: 'glosario',
    vacio: ancho.matches && ruta.vista === 'termino',
    alBuscar: (buscando, nada) => {
      // Si no está, la lista ofrece añadir lo que se ha buscado, y eso es lo que toca: en azul, solo uno de los dos.
      anadirAlLado.className = nada ? 'boton suave' : 'boton primario'
      if (zonaIndice.hidden === buscando) return
      zonaIndice.hidden = letras.desplegable.disabled = buscando
      // En un computador, la lista puede ir por la mitad: los resultados se ven desde el primero, y al acabar se sigue por ahí.
      if (!ancho.matches) return
      if (buscando) panel.scrollTop = 0
      else seguirPor(sitio)
    },
  })
  const cabeza = h('div', { class: 'cabeza-lista' }, buscador.el, letras.desplegable)
  const panel = h(
    'section',
    { class: 'panel lista-lado', 'aria-label': 'Términos del glosario' },
    h(
      'div',
      { class: 'hoja' },
      // En un computador no se ve: el título que se ve está al otro lado (ver `resumen`). Pero es este el que recibe el foco al
      // llegar, para que lo siguiente con el tabulador sea la lista, y no lo que va detrás de ella.
      h(
        'div',
        { class: 'cabeza-fila' },
        h('h1', { tabindex: '-1' }, 'Glosario'),
        h('a', { class: 'boton suave solo-telefono', href: enlace({ vista: 'nueva' }), 'aria-label': 'Añadir definición' }, icono('suma', true), 'Añadir'),
      ),
      cabeza,
      buscador.resultados,
      zonaIndice,
    ),
  )
  /** A qué altura empieza a verse la lista en el computador: debajo del buscador, que se queda arriba. */
  const bajoLaCabeza = () => panel.getBoundingClientRect().top + cabeza.getBoundingClientRect().height
  /** Y en un teléfono: debajo de la tira de letras, una vez que se ha quedado arriba. */
  const bajoLaTira = () => {
    const { position, top } = getComputedStyle(letras.tira)
    return !letras.tira.hidden && position === 'sticky' ? parseFloat(top) + letras.tira.offsetHeight : 0
  }

  const seVeLaLista = () => ancho.matches || ruta.vista === 'glosario'
  /** La pone al día, si se ve. */
  const ponerLista = () => {
    if (alDia || !seVeLaLista()) return
    alDia = true
    sinDefinir = terminosQueFaltan(repo)
    ponerTerminos()
    buscador.refrescar()
  }

  /** Deja a la vista en la lista el término que se está viendo, moviendo solo la lista. Si ya se ve, no la mueve. */
  const asomarElegido = () => {
    const fila = ancho.matches && termino ? lista?.fila(termino.id) : null
    if (!fila) return
    const arriba = bajoLaCabeza()
    // Con un aviso arriba, la columna sobresale por debajo de la ventana hasta que se baja un poco.
    const abajo = Math.min(panel.getBoundingClientRect().bottom, window.innerHeight)
    const suya = fila.getBoundingClientRect()
    if (suya.top >= arriba && suya.bottom <= abajo) return
    panel.scrollTop += (suya.top + suya.bottom - arriba - abajo) / 2
  }
  const mostrarElegido = () => {
    if (ancho.matches && termino && !zonaIndice.hidden) llevar(asomarElegido)
  }

  /** Pone la lista por donde iba (`donde`, como en `sitio`) y, si con eso no se ve el término que se está viendo, por él. */
  const seguirPor = (donde: SitioEnLista | null) => {
    llevar(() => {
      const fila = donde ? lista?.filaDe(donde) : null
      const cuanto = donde && fila ? fila.getBoundingClientRect().top - (ancho.matches ? bajoLaCabeza() : bajoLaTira()) - donde.aCuanto : -bajada()
      if (ancho.matches) panel.scrollTop += cuanto
      else window.scrollBy({ top: cuanto, behavior: 'instant' })
      asomarElegido()
    })
  }

  const anotarSitio = () => {
    if (!lista || !puesta || zonaIndice.hidden || !seVeLaLista()) return
    sitio = bajada() > 0 ? lista.sitioEn(ancho.matches ? bajoLaCabeza() : bajoLaTira()) : null
  }

  /** Anota por dónde va la lista y dice por qué letra: al moverla, una vez por cada vez que se pinta la pantalla. */
  let pendiente = 0
  const marcarLetra = () => {
    pendiente ||= requestAnimationFrame(() => {
      pendiente = 0
      anotarSitio()
      if (!lista || letras.tira.hidden || zonaIndice.hidden || !seVeLaLista()) return
      if (salto && Math.abs(bajada() - salto.y) > CERCA) salto = null
      letras.marcar(salto?.letra ?? lista.letraEn(CERCA + (ancho.matches ? bajoLaCabeza() : letras.tira.getBoundingClientRect().bottom)))
    })
  }

  // --- La ficha, o lo que haya al otro lado de la lista ---

  const principal = h('div', { class: 'principal-col' })
  const el = h('section', { class: 'vista-glosario dos con-lista' }, panel, principal)
  // Si nada más llevar la lista a un sitio se hace otra cosa (bajar, pulsar, escribir), ya no se la devuelve a él.
  for (const gesto of ['wheel', 'touchmove', 'pointerdown', 'keydown']) el.addEventListener(gesto, soltar, { capture: true, passive: true })

  /** Al otro lado de la lista, mientras no se elige ninguno. (En un teléfono no se ve: ahí la pantalla es la lista.) */
  const resumen = (): HTMLElement => {
    const { terminosIndice } = indice(repo)
    const porDefinir = terminosQueFaltan(repo).length
    return h(
      'div',
      { class: 'hoja' },
      // Solo para verlo: el que se lee en voz alta va delante de la lista.
      h('h1', { 'aria-hidden': 'true' }, 'Glosario'),
      h(
        'p',
        { class: 'muda' },
        plural(terminosIndice.length, 'término definido', 'términos definidos'),
        porDefinir ? ` y ${porDefinir} por definir` : '',
        '.',
      ),
      h('p', null, 'Elige un término de la lista para ver sus definiciones.'),
      h('div', { class: 'fila-botones' }, anadirAlLado),
    )
  }

  /** El glosario no tiene aún ningún término: no hay lista que enseñar. */
  const sinTerminos = (): HTMLElement =>
    h(
      'div',
      { class: 'hoja' },
      h('h1', { tabindex: '-1' }, 'Glosario'),
      estadoVacio({
        icono: 'glosario',
        titulo: 'Aquí estarán tus términos, de la A a la Z',
        texto: 'Todavía no hay ninguno. Al añadir una definición se crea su término.',
        acciones: [botonAnadir()],
      }),
    )

  /** Varios términos con el mismo enlace, porque sus nombres se escriben casi igual: que elija cuál. */
  const elegirCual = (suyos: readonly Termino[]): HTMLElement =>
    h(
      'div',
      { class: 'hoja' },
      barra({ volver: { texto: 'Glosario', ruta: { vista: 'glosario' } }, soloTelefono: true }),
      h('h1', { tabindex: '-1' }, '¿Cuál de ellos?'),
      h('p', null, `Hay ${suyos.length} términos que se escriben casi igual. Elige el que quieres ver.`),
      h(
        'ul',
        { class: 'lista' },
        suyos.map((t) =>
          h(
            'li',
            null,
            enlaceTermino({
              href: enlace({ vista: 'termino', slug: t.id }),
              nombre: t.nombre,
              cuenta: cuentaDe(t, repo),
              ...(t.variantes.length ? { detalle: `también: ${t.variantes.join(', ')}` } : {}),
            }),
          ),
        ),
      ),
    )

  /** El término de una ficha: si se vuelve a ella, el mismo, aunque entretanto haya cambiado de nombre. */
  const terminosDe = (r: RutaFicha, guardado: unknown): readonly Termino[] => {
    const id = fichaGuardada(guardado)?.terminoId
    const elDeAntes = id === undefined ? undefined : repo.estado.terminos.get(id)
    return elDeAntes?.borradoEn === null ? [elDeAntes] : terminosDeSlug(r.slug, repo)
  }

  /** Pone la ficha de la dirección de ahora (o lo que toque) en su columna. */
  const ponerPrincipal = (guardado: unknown) => {
    ficha?.destruir()
    ficha = null
    termino = null
    titulo = 'Glosario'
    const hayTerminos = indice(repo).porSlug.size > 0
    let contenido: HTMLElement
    if (ruta.vista === 'glosario') contenido = hayTerminos ? resumen() : sinTerminos()
    else {
      const suyos = terminosDe(ruta, guardado)
      const [suyo] = suyos
      if (!suyo) {
        titulo = NO_ENCONTRADO
        // Sin barra de volver, como las demás de «No encontrado»: «Ir al Glosario» ya está debajo.
        contenido = h('div', { class: 'hoja' }, yaNoEsta('Ese término'))
      } else if (suyos.length > 1) {
        titulo = '¿Cuál de ellos?'
        contenido = elegirCual(suyos)
      } else {
        termino = suyo
        titulo = suyo.nombre
        const deLaDireccion = terminosDeSlug(ruta.slug, repo)
        if (deLaDireccion.length !== 1 || deLaDireccion[0] !== suyo) {
          // Se le cambió el nombre mientras se veía, o antes de volver a él: la dirección, la de ahora.
          ruta = { ...ruta, slug: slugDe(suyo, repo) }
          cambiarDireccion(ruta)
        }
        ficha = fichaTermino(repo, suyo, { autor: ruta.autor, definicion: ruta.definicion, guardada: fichaGuardada(guardado) })
        contenido = ficha.el
      }
    }
    vaciarYPoner(principal, contenido)
    el.classList.toggle('con-ficha', ruta.vista === 'termino')
    el.classList.toggle('sin-terminos', !hayTerminos)
  }

  /** En la lista, señala el término que se ve; y si aún no tiene definiciones, lo pone mientras se ve. */
  const senalarEnLaLista = () => {
    const invitado = !faltan && termino && !indice(repo).documentadasPor.has(termino.id) ? termino.id : null
    if (alDia && invitado !== deInvitado) ponerTerminos()
    lista?.elegir(termino?.id ?? null)
    mostrarElegido()
    marcarLetra()
  }

  ponerPrincipal(ctx.guardado)
  ponerLista()
  // Aún no está en la página: esto avisa en cuanto la lista tiene sitio en ella, antes de que se vea.
  const alPonerla = new ResizeObserver(() => {
    alPonerla.disconnect()
    puesta = true
    // En un teléfono va con la página, y esa la pone la navegación.
    if (ancho.matches) {
      if (zonaIndice.hidden) panel.scrollTop = previa?.yColumna ?? 0
      else seguirPor(sitio)
    }
    marcarLetra()
  })
  alPonerla.observe(panel)

  const alCambiarAncho = () => {
    soltar()
    salto = null
    ponerLista()
    // La lista iba con la página y ahora va en su columna: la página, que se ha quedado sin nada que bajar, arriba.
    if (ancho.matches && ruta.vista === 'glosario') window.scrollTo({ top: 0, behavior: 'instant' })
    if (seVeLaLista() && !zonaIndice.hidden) seguirPor(sitio)
    marcarLetra()
  }
  ancho.addEventListener('change', alCambiarAncho)
  window.addEventListener('scroll', marcarLetra, { passive: true })
  panel.addEventListener('scroll', marcarLetra, { passive: true })

  return {
    get titulo() {
      return titulo
    },
    el,
    estado: () => ({
      ...ficha?.estado(),
      ...buscador.estado(),
      ...paraGuardar({ faltan, alLado: ancho.matches, sitio, yColumna: panel.scrollTop }),
      ...(ruta.vista === 'glosario' ? { pintados: lista?.pintados } : {}),
    }),
    colocar: () => {
      if (ruta.vista !== 'glosario' || !vuelta || vuelta.alLado === ancho.matches) return false
      // En un computador, la lista ya está en su columna, por donde iba; y la página, arriba.
      if (ancho.matches || zonaIndice.hidden) window.scrollTo({ top: 0, behavior: 'instant' })
      else seguirPor(vuelta.sitio)
      return true
    },
    alCambiarDatos: () => {
      alDia = false
      ponerPrincipal(ficha?.estado())
      ponerLista()
      senalarEnLaLista()
    },
    cambiarRuta: (nueva, guardado, soloFiltro) => {
      if (nueva.vista !== 'glosario' && nueva.vista !== 'termino') return false
      ruta = nueva
      vuelta = listaGuardada(guardado)
      if (soloFiltro && nueva.vista === 'termino' && ficha) {
        ficha.elegir(nueva.autor)
        return true
      }
      ponerPrincipal(guardado)
      if (nueva.vista === 'glosario') {
        const quiere = nueva.faltan === true
        if (quiere !== faltan && (quiere || vuelta)) {
          faltan = quiere
          alDia = false
        } else if (quiere !== faltan) {
          // Se llega por la navegación con los que faltan a la vista: siguen, y la dirección lo dice.
          cambiarRutaDeLaLista()
        }
        buscador.poner(guardado)
      }
      ponerLista()
      senalarEnLaLista()
      const pintados = nueva.vista === 'glosario' ? pintadosDe(guardado) : undefined
      if (pintados) lista?.pintarHasta(pintados - 1)
      // Si se vuelve a ella, la altura y el foco los pone la navegación.
      if (guardado === undefined) alPrincipio()
      return true
    },
    llegada: () => (ruta.vista === 'termino' && ruta.definicion ? (ficha?.senalar(ruta.definicion) ?? null) : null),
    ensenar: (definicion) => {
      const suya = ficha?.senalar(definicion) ?? null
      if (ruta.vista === 'termino' && ruta.autor && !ficha?.autor) {
        // Es de otro autor que el de la etiqueta, que ya no está puesta: la dirección, tampoco la lleva.
        const { autor, ...sinEtiqueta } = ruta
        ruta = sinEtiqueta
        cambiarDireccion(ruta)
      }
      return suya
    },
    destruir: () => {
      ancho.removeEventListener('change', alCambiarAncho)
      window.removeEventListener('scroll', marcarLetra)
      cancelAnimationFrame(pendiente)
      soltar()
      alPonerla.disconnect()
      alCrecer.disconnect()
      buscador.destruir()
      lista?.destruir()
      ficha?.destruir()
    },
  }
}
