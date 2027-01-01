/**
 * Qué ha cambiado al traer una copia, al deshacerlo o al volver a una instantánea: por su nombre y con un renglón por causa. Las frases vienen
 * escritas de los datos (src/datos/informe.ts). Aquí se decide en qué orden van, adónde lleva cada nombre y qué va detrás de un botón; y lo que
 * se ha ido se recupera desde su renglón.
 */
import type { Informe, Linea, Nombrada, TextoCambiado } from '../../datos/informe'
import { conMayuscula, cual } from '../../datos/informe-linea'
import { loQueVolveria } from '../../datos/informe-recuperar'
import type { Gesto } from '../../datos/nucleo/escritura'
import type { Foto } from '../../datos/nucleo/informe-union'
import type { InformeRepetido, Repositorio } from '../../datos/repositorio'
import { estaDocumentada } from '../../dominio/validacion'
import { anunciarYHacer } from '../anunciar'
import { avisar, confirmar } from '../avisos'
import { copiarTexto } from '../componentes/compartir'
import { estadoCarga, estadoError } from '../componentes/estados'
import { parrafos } from '../componentes/parrafos'
import { porTramos, type ListaPorTramos } from '../componentes/por-tramos'
import { sigueExistiendo, slugDe, terminosDeDefinicion } from '../consultas'
import { pasarA, sitioDelFoco, volverAlFoco } from '../foco'
import { agregarHijos, h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { enlace, type Ruta } from '../rutas'
import { buscarPorSenas } from '../senas'
import { icono } from '../svg'
import { mensajeEnAjustes, NADA_A_LA_VISTA } from '../textos-ajustes'
import { enGrupos, repartir } from '../textos-informe'

export interface OpcionesInforme {
  informe: Informe
  /** Cómo estaba todo antes de lo que cuenta: al recuperar algo, con eso se sabe qué volvería distinto de como era. Y cómo quedó. */
  antes: Foto
  despues: Foto
  /** El mismo, con lo de ahora: lo que ya se ha recuperado no sale. null: ya no se puede hacer. */
  rehacer(): Informe | null | Promise<Informe | null>
  /** Qué se dice si no queda nada que contar. */
  siNada?(informe: Informe): string
}

export interface InformePintado {
  /** Para poner en su recuadro, detrás de lo primero que se dice. */
  el: HTMLElement
  /** Si los datos ya no son los que cuenta, se vuelve a hacer. */
  refrescar(): Promise<void>
  /** Al quitarlo de la pantalla. */
  destruir(): void
}

/** Lo que se dice de una vez: la frase, y lo que no cabe en ella. */
interface Dicho {
  frase: string
  /** De quién habla, para llevar a donde está cada una. */
  fichas?: readonly Nombrada[]
  lista?: readonly string[]
  textos?: readonly TextoCambiado[]
}

/**
 * Al recuperar algo se vuelve a hacer entero, porque puede cambiar más de un renglón. Lo que estaba abierto sigue abierto, y el foco pasa al
 * renglón que queda en el lugar del que se ha ido: así se recuperan varios seguidos sin perder el sitio.
 *
 * Quien lo oye en vez de verlo no lo recibe entero de golpe al salir (`aria-live="off"`): oye lo primero que se dice, y va por él como por
 * cualquier texto. Pueden ser muchos renglones.
 */
export function pintarInforme(repo: Repositorio, { informe, antes, despues, rehacer, siNada }: OpcionesInforme): InformePintado {
  const el = h('div', { class: 'lo-que-cambio', 'aria-live': 'off' })
  /** Lo que tiene abierto el dueño, por su clave, y cuántos renglones había ya en cada lista. */
  const abiertos = new Set<string>()
  let cuantosHabia = new Map<string, number>()
  const largas = new Map<string, ListaPorTramos>()

  const lista = <T>(clave: string, datos: readonly T[], pintar: (dato: T) => HTMLElement): HTMLElement => {
    const tramos = porTramos({ datos, lista: h('ul'), pintar, hasta: (cuantosHabia.get(clave) ?? 0) - 1 })
    largas.set(clave, tramos)
    return tramos.el
  }

  /** Lo de dentro se hace al abrirlo: pueden ser miles de renglones, y casi nunca hacen falta. `deQueHabla`: el elemento que lo dice, para quien lo oye. */
  const detrasDeUnBoton = (clave: string, texto: string, deQueHabla: string, dentro: () => Hijo): HTMLDetailsElement => {
    const open = abiertos.has(clave)
    const caja = h('div', { class: 'plegable-dentro' }, open && dentro())
    const plegable = h('details', { open }, h('summary', { 'aria-describedby': deQueHabla }, texto), caja)
    plegable.addEventListener('toggle', () => {
      if (plegable.open) abiertos.add(clave)
      else abiertos.delete(clave)
      if (plegable.open && !caja.firstChild) agregarHijos(caja, [dentro()])
    })
    return plegable
  }

  const conSusEnlaces = (frase: string, fichas: readonly Nombrada[]): Hijo[] =>
    repartir(frase, fichas).trozos.map(({ texto, de }) => {
      const ruta = de && dondeEsta(de, repo)
      return ruta ? h('a', { href: enlace(ruta) }, texto) : texto
    })

  const dicho = (clave: string, { frase, fichas = [], lista: demas = [], textos = [] }: Dicho, boton?: HTMLElement): Hijo[] => {
    const deQueHabla = idUnico('dicho')
    const { sinNombrar } = repartir(frase, fichas)
    const cuales = [...sinNombrar.map((f) => conSusEnlaces(conMayuscula(cual(f)), [f])), ...demas.map((x) => [x])]
    const [verCuales, verTextos] = [`${clave} cuáles`, `${clave} textos`]
    return [
      h('span', { id: deQueHabla }, conSusEnlaces(frase, fichas)),
      boton,
      cuales.length > 0 && detrasDeUnBoton(verCuales, 'Ver cuáles', deQueHabla, () => lista(verCuales, cuales, (x) => h('li', null, x))),
      textos.length > 0 && detrasDeUnBoton(verTextos, 'Ver lo que decía', deQueHabla, () => textos.map(textoCambiado)),
    ]
  }

  const renglon = (l: Linea): HTMLElement => {
    const clave = `${l.clase} ${l.tabla} ${l.id}`
    const loQueDice = { ...l, fichas: [l, ...l.con] }
    const { recuperar: gesto } = l
    if (!gesto) return h('li', null, dicho(clave, loQueDice))
    // Lo de un aviso se ve porque algo lo usa: su frase dice «Restáuralo si quieres conservarlo», y el botón se llama igual.
    const como = l.clase === 'aviso' ? 'Restaurar' : 'Recuperar'
    const boton = h('button', { type: 'button', class: 'boton suave', 'aria-label': `${como} «${l.nombre}»`, onclick: () => void recuperar(l, gesto, como) }, como)
    return h('li', { 'data-registro': l.id, tabindex: '-1' }, dicho(clave, loQueDice, boton))
  }

  /** Antes dice qué va a pasar. Después su renglón ya no sale. */
  const recuperar = async (l: Linea, gesto: Gesto, como: 'Recuperar' | 'Restaurar') => {
    try {
      const hecho = await anunciarYHacer(repo, gesto, (plan, haCambiado) =>
        confirmar({ titulo: `¿${como} ${cual(l)}?`, texto: parrafos(loQueVolveria(plan, l, antes).frases, haCambiado), aceptar: como }),
      )
      if (hecho) avisar(como === 'Recuperar' ? 'Recuperado.' : 'Restaurado.', 'exito')
    } catch (err) {
      avisar(mensajeEnAjustes(err), 'error')
    }
    // Aunque no se haya hecho: si es porque ya se recuperó en otra pestaña, su renglón sobra.
    await refrescar()
  }

  const contenido = (inf: Informe): Hijo[] => {
    const { lineas, reabiertos, comoVolver, contado } = inf
    if (lineas.length === 0 && !reabiertos && contado.length === 0) return [siNada && h('p', null, siNada(inf))]
    const grupos = enGrupos(inf)
    const [noHanEntrado, nuevo] = [contado.filter((x) => x.que === 'no-han-entrado'), contado.filter((x) => x.que !== 'no-han-entrado')]
    return [
      (lineas.length > 0 || reabiertos) && h('h3', null, 'Lo que ha cambiado'),
      grupos
        ? grupos.map(({ clase, titulo, primeras, resto }) => {
            const id = idUnico('grupo')
            return [
              h('h4', { id }, titulo),
              lista(clase, primeras, renglon),
              resto.length > 0 && detrasDeUnBoton(`${clase} resto`, `Ver ${resto.length} más`, id, () => lista(`${clase} resto`, resto, renglon)),
            ]
          })
        : lineas.length > 0 && lista('todos', lineas, renglon),
      reabiertos && h('ul', null, h('li', null, dicho('reabiertos', reabiertos))),
      comoVolver && h('p', { class: 'ayuda' }, comoVolver),
      nuevo.length > 0 && [h('h3', null, 'Lo nuevo'), lista('nuevo', nuevo, (x) => h('li', null, dicho(x.que, { ...x, fichas: x.terminos })))],
      noHanEntrado.map((x) => h('p', null, dicho(x.que, x))),
    ]
  }

  const vaciar = () => {
    cuantosHabia = new Map([...largas].map(([clave, l]) => [clave, l.pintados]))
    for (const l of largas.values()) l.destruir()
    largas.clear()
  }
  const pintar = (inf: Informe) => {
    vaciar()
    vaciarYPoner(el, contenido(inf))
  }

  /** Los renglones con botón: por ellos se sigue. */
  const recuperables = () => [...el.querySelectorAll<HTMLElement>('li[data-registro]')]
  const cambiar = (inf: Informe) => {
    const conFoco = document.activeElement
    const sitio = el.contains(conFoco) ? sitioDelFoco(conFoco) : null
    const lugar = recuperables().findIndex((li) => li.contains(conFoco))
    pintar(inf)
    if (!sitio) return
    const queda = lugar < 0 || buscarPorSenas(sitio.senas, el) ? undefined : (recuperables()[lugar] ?? recuperables().at(-1))
    if (queda) pasarA(queda)
    else volverAlFoco(sitio)
  }

  let activo = true
  let hechoCon = despues
  let enMarcha: Promise<void> = Promise.resolve()
  const refrescar = (): Promise<void> => {
    const { foto } = repo
    if (hechoCon !== foto) {
      hechoCon = foto
      enMarcha = (async () => {
        const inf = await rehacer()
        // Si mientras tanto ha cambiado otra cosa, ya se está haciendo otra vez.
        if (inf && activo && hechoCon === foto) cambiar(inf)
      })().catch(() => undefined)
    }
    return enMarcha
  }

  pintar(informe)
  // Puede haber tardado en pintarse (se importó mientras se estaba en otra pantalla), y haber cambiado algo entretanto.
  void refrescar()
  return {
    el,
    refrescar,
    destruir: () => {
      activo = false
      vaciar()
    },
  }
}

/** Donde está lo que se nombra: su ficha, el formulario de lo que no la tiene o la papelera. null: ya no está en ningún sitio. */
function dondeEsta({ tabla, id, donde }: Nombrada, repo: Repositorio): Ruta | null {
  if (donde === 'no se ve') return null
  if (donde === 'papelera') return { vista: 'papelera' }
  const ruta = suPantalla(tabla, id, repo)
  // El informe puede quedarse un rato en la pantalla, y mientras tanto borrarse algo de lo que nombra.
  return ruta && sigueExistiendo(ruta, repo) ? ruta : null
}

function suPantalla(tabla: Nombrada['tabla'], id: string, repo: Repositorio): Ruta | null {
  switch (tabla) {
    case 'terminos': {
      const t = repo.estado.terminos.get(id)
      return t ? { vista: 'termino', slug: slugDe(t, repo) } : null
    }
    case 'autores':
      return { vista: 'autor', id }
    case 'obras':
    case 'ediciones':
      return { vista: 'editar', tabla, id }
    case 'definiciones': {
      const d = repo.estado.definiciones.get(id)
      const [t] = terminosDeDefinicion(id, repo)
      // Un borrador no sale en la ficha de su término: se ve en su formulario, donde se pone lo que le falta.
      return d && t && estaDocumentada(d, repo.fuentes) ? { vista: 'termino', slug: slugDe(t, repo), definicion: id } : { vista: 'definicion', id }
    }
  }
}

/** Lo más corto se vuelve a escribir antes que copiarlo. */
const LARGO = 60
const NADA = '(nada)'

/** Lo que el dueño tenía escrito y ya no está en ningún otro sitio: entero, y para poder copiarlo. */
function textoCambiado({ etiqueta, antes, despues }: TextoCambiado): HTMLElement {
  const copiar = async () => {
    if (await copiarTexto(antes)) avisar('Copiado lo que decía antes.', 'exito')
    else avisar('No se pudo copiar. Selecciona el texto y cópialo con el menú o el teclado.', 'error')
  }
  return h(
    'div',
    { class: 'texto-cambiado' },
    h('strong', null, etiqueta),
    h('dl', { class: 'fuente' }, h('dt', null, 'Antes'), h('dd', null, antes || NADA), h('dt', null, 'Ahora'), h('dd', null, despues || NADA)),
    antes.length > LARGO &&
      h('button', { type: 'button', class: 'boton llano', 'aria-label': `Copiar lo de antes: ${etiqueta}`, onclick: () => void copiar() }, icono('copiar', true), 'Copiar lo de antes'),
  )
}

export interface QueCambio {
  el: HTMLDetailsElement
  /** Han cambiado los datos: si está abierto, se vuelve a hacer. */
  refrescar(): void
  destruir(): void
}

/**
 * «Qué cambió al importarla»: el informe de la última importación, también después de recargar la app o de haber salido de Copias. Se hace al
 * abrirlo, con lo de ahora, y no antes: para saber cómo estaba todo hay que leer la instantánea entera. `abierto`: que ya salga así.
 */
export function queCambio(repo: Repositorio, abierto: boolean): QueCambio {
  let activo = true
  let pintado: InformePintado | null = null
  let haciendo = false
  const dentro = h('div', { class: 'informe' })
  const el = h('details', { class: 'que-cambio', open: abierto }, h('summary', null, 'Qué cambió al importarla'))

  const loQueSale = async (): Promise<HTMLElement> => {
    let repetido: InformeRepetido | null
    try {
      repetido = await repo.informeDeLaUltimaImportacion()
    } catch (err) {
      return estadoError(mensajeEnAjustes(err))
    }
    if (!repetido) return h('p', null, 'No se ha podido hacer la lista de lo que cambió.')
    const { informe, antes } = repetido
    const suyo = pintarInforme(repo, {
      informe,
      antes,
      despues: repo.foto,
      rehacer: async () => (repetido = await repo.informeDeLaUltimaImportacion(repetido))?.informe ?? null,
      siNada: ({ seVeIgual }) => (seVeIgual ? NADA_A_LA_VISTA : 'De lo que cambió entonces ya no queda nada.'),
    })
    if (activo) pintado = suyo
    else suyo.destruir()
    return suyo.el
  }
  const hacer = async () => {
    if (haciendo) return
    haciendo = true
    vaciarYPoner(dentro, estadoCarga('Mirando qué cambió…'))
    el.append(dentro)
    vaciarYPoner(dentro, await loQueSale())
    haciendo = false
  }

  const refrescar = () => {
    if (el.open) void pintado?.refrescar()
  }
  el.addEventListener('toggle', () => {
    if (pintado) refrescar()
    else if (el.open) void hacer()
  })
  return {
    el,
    refrescar,
    destruir: () => {
      activo = false
      pintado?.destruir()
    },
  }
}
