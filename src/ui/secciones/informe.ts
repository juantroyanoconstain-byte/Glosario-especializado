/**
 * Qué ha cambiado al traer una copia, al deshacerlo o al volver a una instantánea: por su nombre y con un renglón por causa. Las frases vienen
 * escritas de los datos (src/datos/informe.ts). Aquí se decide en qué orden van, adónde lleva cada nombre y qué va detrás de un botón.
 */
import type { Informe, Linea, Nombrada, TextoCambiado } from '../../datos/informe'
import { conMayuscula, cual } from '../../datos/informe-linea'
import type { Repositorio } from '../../datos/repositorio'
import { estaDocumentada } from '../../dominio/validacion'
import { avisar } from '../avisos'
import { copiarTexto } from '../componentes/compartir'
import { estadoCarga, estadoError } from '../componentes/estados'
import { porTramos, type ListaPorTramos } from '../componentes/por-tramos'
import { sigueExistiendo, slugDe, terminosDeDefinicion } from '../consultas'
import { agregarHijos, h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { enlace, type Ruta } from '../rutas'
import { icono } from '../svg'
import { mensajeEnAjustes, NADA_A_LA_VISTA } from '../textos-ajustes'
import { enGrupos, repartir } from '../textos-informe'

export interface InformePintado {
  /** Para poner en su recuadro, detrás de lo primero que se dice. */
  el: HTMLElement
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
 * No se enseña `comoVolver`: habla de «Recuperar», que en los renglones todavía no está. Cómo se vuelve atrás lo dice quien lo pinta.
 *
 * Quien lo oye en vez de verlo no lo recibe entero de golpe al salir (`aria-live="off"`): oye lo primero que se dice, y va por él como por
 * cualquier texto. Pueden ser muchos renglones.
 */
export function pintarInforme(inf: Informe, repo: Repositorio): InformePintado {
  const largas: ListaPorTramos[] = []
  const lista = <T>(datos: readonly T[], renglon: (dato: T) => Hijo[]): HTMLElement => {
    const tramos = porTramos({ datos, lista: h('ul'), pintar: (dato) => h('li', null, renglon(dato)) })
    largas.push(tramos)
    return tramos.el
  }

  const conSusEnlaces = (frase: string, fichas: readonly Nombrada[]): Hijo[] =>
    repartir(frase, fichas).trozos.map(({ texto, de }) => {
      const ruta = de && dondeEsta(de, repo)
      return ruta ? h('a', { href: enlace(ruta) }, texto) : texto
    })

  const dicho = ({ frase, fichas = [], lista: demas = [], textos = [] }: Dicho): Hijo[] => {
    const deQueHabla = idUnico('dicho')
    const { sinNombrar } = repartir(frase, fichas)
    const cuales = [...sinNombrar.map((f) => conSusEnlaces(conMayuscula(cual(f)), [f])), ...demas.map((x) => [x])]
    return [
      h('span', { id: deQueHabla }, conSusEnlaces(frase, fichas)),
      cuales.length > 0 && detrasDeUnBoton('Ver cuáles', deQueHabla, () => lista(cuales, (x) => x)),
      textos.length > 0 && detrasDeUnBoton('Ver lo que decía', deQueHabla, () => textos.map(textoCambiado)),
    ]
  }
  const renglon = (l: Linea): Hijo[] => dicho({ ...l, fichas: [l, ...l.con] })

  const { lineas, reabiertos, contado } = inf
  const grupos = enGrupos(inf)
  const [noHanEntrado, nuevo] = [contado.filter((x) => x.que === 'no-han-entrado'), contado.filter((x) => x.que !== 'no-han-entrado')]
  return {
    el: h(
      'div',
      { class: 'lo-que-cambio', 'aria-live': 'off' },
      (lineas.length > 0 || reabiertos) && h('h3', null, 'Lo que ha cambiado'),
      grupos
        ? grupos.map(({ titulo, primeras, resto }) => {
            const id = idUnico('grupo')
            return [h('h4', { id }, titulo), lista(primeras, renglon), resto.length > 0 && detrasDeUnBoton(`Ver ${resto.length} más`, id, () => lista(resto, renglon))]
          })
        : lineas.length > 0 && lista(lineas, renglon),
      reabiertos && h('ul', null, h('li', null, dicho(reabiertos))),
      nuevo.length > 0 && [h('h3', null, 'Lo nuevo'), lista(nuevo, (x) => dicho({ ...x, fichas: x.terminos }))],
      noHanEntrado.map((x) => h('p', null, dicho(x))),
    ),
    destruir: () => {
      for (const l of largas) l.destruir()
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

/** Lo de dentro se hace al abrirlo: pueden ser miles de renglones, y casi nunca hacen falta. `deQueHabla`: el elemento que lo dice, para quien lo oye. */
function detrasDeUnBoton(texto: string, deQueHabla: string, dentro: () => Hijo): HTMLDetailsElement {
  const caja = h('div', { class: 'plegable-dentro' })
  const el = h('details', null, h('summary', { 'aria-describedby': deQueHabla }, texto), caja)
  el.addEventListener('toggle', () => agregarHijos(caja, [dentro()]), { once: true })
  return el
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
  let pintado: InformePintado | null = null
  /** Con qué datos está hecho lo que se ve. */
  let hechoCon: unknown = null
  let turno = 0
  const dentro = h('div', { class: 'informe' })
  const boton = h('summary', null, 'Qué cambió al importarla')
  const el = h('details', { class: 'que-cambio', open: abierto }, boton)

  const poner = (nuevo: InformePintado) => {
    const teniaElFoco = dentro.contains(document.activeElement)
    pintado?.destruir()
    pintado = nuevo
    vaciarYPoner(dentro, nuevo.el)
    if (!dentro.parentNode) el.append(dentro)
    if (teniaElFoco) boton.focus()
  }
  const soloEsto = (que: HTMLElement): InformePintado => ({ el: que, destruir: () => {} })

  const hacer = async () => {
    const suTurno = ++turno
    hechoCon = repo.foto
    let nuevo: InformePintado
    try {
      const repetido = await repo.informeDeLaUltimaImportacion()
      if (suTurno !== turno) return
      nuevo = repetido ? delRepetido(repetido.informe) : soloEsto(h('p', null, 'No se ha podido hacer la lista de lo que cambió.'))
    } catch (err) {
      if (suTurno !== turno) return
      nuevo = soloEsto(estadoError(mensajeEnAjustes(err)))
    }
    poner(nuevo)
  }
  const delRepetido = (inf: Informe): InformePintado => {
    if (inf.lineas.length > 0 || inf.reabiertos || inf.contado.length > 0) return pintarInforme(inf, repo)
    return soloEsto(h('p', null, inf.seVeIgual ? NADA_A_LA_VISTA : 'De lo que cambió entonces ya no queda nada.'))
  }

  el.addEventListener('toggle', () => {
    if (!el.open || hechoCon === repo.foto) return
    poner(soloEsto(estadoCarga('Mirando qué cambió…')))
    void hacer()
  })
  return {
    el,
    refrescar: () => {
      if (el.open && hechoCon !== repo.foto) void hacer()
    },
    destruir: () => {
      turno++
      pintado?.destruir()
    },
  }
}
