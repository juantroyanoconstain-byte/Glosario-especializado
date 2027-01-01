/**
 * Lo que se está escribiendo en un formulario, sin guardar. No son datos: no viaja en las copias, y anotarlo no es un cambio. Se anota
 * en los dos almacenes del navegador:
 * - en localStorage, como hacía la 1.0.0: es inmediato, y da tiempo hasta cuando se está cerrando la pestaña. Pero el navegador lo pasa
 *   al disco cuando le parece: si se cierra de golpe (se apaga el aparato, el sistema lo mata), se pierde lo de los últimos segundos y,
 *   si se llevaba un rato escribiendo, lo del último medio minuto;
 * - en la tabla «formularios» de la base de datos, que al terminar de escribir ya no depende de que el navegador siga vivo.
 *
 * Cada anotación lleva su fecha y, al abrir los datos, vale la más reciente de las dos: se deja en localStorage, que es de donde leen
 * los formularios. Si uno de los dos almacenes falla (lleno, prohibido, sin conexión), se sigue con el otro y no se dice nada: lo
 * escrito sigue a la vista, y lo que importa es no estorbar.
 *
 * El mismo formulario puede estar abierto en varias pestañas. Entonces queda lo último de cada una: al volver a abrirlo se recupera lo
 * que se anotó más tarde y, cuando eso se guarda o se descarta, sale lo siguiente. Cada una cambia y quita solo lo suyo.
 */
import { TABLAS, type Id, type Tabla } from '../dominio/tipos'
import type { BaseDatos, FormularioAnotado } from './bd'

/** Lo escrito en cada formulario, con su clave detrás. No cambiarlo nunca: se perdería lo que dejó a medias la versión anterior. */
const PREFIJO = 'glosario-espiritual:formulario:'

/** Cuándo se anotó. Va aparte para que lo escrito se quede tal como lo lee y lo escribe la 1.0.0, que puede seguir abierta en otra pestaña. */
const PREFIJO_CUANDO = 'glosario-espiritual:formulario-cuando:'

/** Solo si hay algo de más de una pestaña: lo de todas, con lo último (que está también en su sitio de siempre) al final. */
const PREFIJO_TODOS = 'glosario-espiritual:formulario-todos:'

/** Lo que ya no hace falta se sigue recordando un día: así no vuelve si uno de los dos almacenes se quedó atrás. */
const RECORDAR_LO_BORRADO = 24 * 60 * 60 * 1000

interface Anotado {
  /** Lo escrito: de cada pestaña que tenga algo sin acabar, lo último, y al final lo que se anotó más tarde. Vacío: ya no hace falta. */
  textos: readonly string[]
  /** Cuándo se anotó; 0: no se sabe, lo hizo la 1.0.0. */
  cuando: number
}

export interface FormularioAMedias {
  /** «nueva», la definición que se edita, o «tabla:identificador». */
  clave: string
  /** Lo que se editaba; null en «Añadir definición». */
  de: { tabla: Tabla; id: Id } | null
  /** Cuándo se anotó por última vez (ms); null si no se sabe. */
  cuando: number | null
}

export class Formularios {
  #bd: BaseDatos | null = null
  /** Lo que localStorage no admitió: por lo menos, mientras siga abierta la app. Solo vale si es lo más reciente. */
  #aparte = new Map<string, Anotado>()
  /** Cuándo anotó algo esta pestaña por última vez en cada formulario. */
  #desdeAqui = new Map<string, number>()

  /**
   * Con los datos ya abiertos y antes de enseñar nada: de cada formulario deja en los dos almacenes lo más reciente, y desde aquí se
   * anota también en la base.
   */
  async conectar(bd: BaseDatos): Promise<void> {
    this.#bd = bd
    await this.#enLaBase(async (tabla) => {
      const atrasadas: FormularioAnotado[] = []
      const olvidadas: string[] = []
      for (const fila of await tabla.toArray()) {
        const { clave } = fila
        const alli = deLaFila(fila)
        const aqui = this.#ultimo(clave)
        const vale = masReciente(alli, aqui)
        if (!esLoMismo(vale, aqui)) this.#poner(clave, vale)
        if (!esLoMismo(vale, alli)) atrasadas.push(comoFila(clave, vale))
        else if (vale === aqui && vale.textos.length === 0 && vale.cuando < Date.now() - RECORDAR_LO_BORRADO) olvidadas.push(clave)
      }
      // Lo último: si en la base ya no se puede escribir, lo que tenía más reciente ya está donde lo leen los formularios.
      await tabla.bulkPut(atrasadas)
      await tabla.bulkDelete(olvidadas)
      for (const clave of olvidadas) this.#olvidar(clave)
    })
  }

  /** Lo último que se anotó con esa clave, o null si no hay nada. */
  leer(clave: string): string | null {
    return elUltimo(this.#ultimo(clave))
  }

  /**
   * Anota lo escrito en lugar de `suyo`, lo que ya tenía anotado quien escribe (si no lo dice, lo último que haya); con null, que ya no
   * hace falta. Lo que haya además es de otras pestañas, y se queda. En localStorage queda en el acto; termina cuando está también en
   * la base (o cuando se ve que no puede ser).
   */
  async anotar(clave: string, texto: string | null, suyo: string | null = this.leer(clave)): Promise<void> {
    const ajenos = this.#ultimo(clave).textos.filter((t) => t !== suyo && t !== texto && esLegible(t))
    await this.#dejar(clave, texto === null ? ajenos : [...ajenos, texto])
  }

  /**
   * Al salir de la pantalla sin haber escrito nada más desde que se anotó `suyo`. Si nadie ha anotado nada después, se deja otra vez lo
   * que hay: no cambia, pero si la base no pudo guardarlo entonces, se vuelve a intentar. Si falta lo suyo, lo pisó o lo quitó la 1.0.0,
   * que puede seguir abierta en otra pestaña y no pone fecha: vuelve, debajo de lo que haya puesto ella. En cambio, si lo suyo falta y
   * hay algo más reciente, otra pestaña lo recuperó, y ya lo ha cambiado, guardado o descartado: no se toca nada.
   */
  async asegurar(clave: string, suyo: string): Promise<void> {
    const { textos, cuando } = this.#ultimo(clave)
    // Lo que localStorage no admitió no lo ha podido ver ninguna otra.
    const soloAqui = this.#aparte.get(clave)?.textos.includes(suyo)
    if (cuando > (this.#desdeAqui.get(clave) ?? 0) && !soloAqui) return
    await this.#dejar(clave, textos.includes(suyo) ? textos : [suyo, ...textos])
  }

  /** Los que tienen algo escrito sin guardar. Si el mismo se quedó a medias en varias pestañas, sale una vez por cada una. */
  aMedias(): FormularioAMedias[] {
    return this.#claves().flatMap((clave) => {
      const { textos, cuando } = this.#ultimo(clave)
      const legibles = [...textos].reverse().filter(esLegible)
      // Solo se sabe la fecha de lo último.
      return legibles.map((_texto, i) => ({ clave, de: deQuien(clave), cuando: (i === 0 && cuando) || null }))
    })
  }

  /** Los descarta todos, también los que no se puedan leer. */
  async descartarTodos(): Promise<void> {
    await Promise.all(this.#claves().map((clave) => this.#dejar(clave, [])))
  }

  /** Deja eso en los dos almacenes. Si es lo que ya había, no es escribir: se queda con su fecha. */
  async #dejar(clave: string, textos: readonly string[]): Promise<void> {
    const antes = this.#ultimo(clave)
    const igual = losMismos(textos, antes.textos)
    if (igual && textos.length === 0) return
    const cuando = igual && antes.cuando > 0 ? antes.cuando : Math.max(Date.now(), antes.cuando + 1)
    this.#poner(clave, { textos, cuando })
    this.#desdeAqui.set(clave, cuando)
    await this.#ponerEnLaBase(clave, { textos, cuando })
  }

  #claves(): string[] {
    const claves = new Set(this.#aparte.keys())
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        for (const prefijo of [PREFIJO, PREFIJO_TODOS]) if (k?.startsWith(prefijo)) claves.add(k.slice(prefijo.length))
      }
    } catch {
      // Sin localStorage: solo lo que hay aparte.
    }
    return [...claves]
  }

  #ultimo(clave: string): Anotado {
    const aparte = this.#aparte.get(clave)
    let aqui: Anotado = { textos: [], cuando: 0 }
    try {
      const cuando = Number(localStorage.getItem(PREFIJO_CUANDO + clave))
      const todos = leerTextos(localStorage.getItem(PREFIJO_TODOS + clave))
      aqui = { textos: conEsteAlFinal(todos, localStorage.getItem(PREFIJO + clave)), cuando: cuando > 0 ? cuando : 0 }
    } catch {
      // Sin localStorage: solo lo que hay aparte.
    }
    return aparte && aparte.cuando > aqui.cuando ? aparte : aqui
  }

  #poner(clave: string, { textos, cuando }: Anotado): void {
    try {
      // En este orden: si se cortara entre medias, no faltaría lo de nadie; y con la fecha la última, lo que quedara a medio escribir
      // parecería más viejo de lo que es, y valdría lo que diga la base.
      if (textos.length > 1) localStorage.setItem(PREFIJO_TODOS + clave, JSON.stringify(textos))
      const texto = textos.at(-1)
      if (texto === undefined) localStorage.removeItem(PREFIJO + clave)
      else localStorage.setItem(PREFIJO + clave, texto)
      if (textos.length <= 1 && localStorage.getItem(PREFIJO_TODOS + clave) !== null) localStorage.removeItem(PREFIJO_TODOS + clave)
      localStorage.setItem(PREFIJO_CUANDO + clave, String(cuando))
      this.#aparte.delete(clave)
    } catch {
      this.#aparte.set(clave, { textos, cuando })
    }
  }

  #olvidar(clave: string): void {
    try {
      localStorage.removeItem(PREFIJO_CUANDO + clave)
    } catch {
      // Sin localStorage: no hay nada que olvidar.
    }
  }

  async #ponerEnLaBase(clave: string, anotado: Anotado): Promise<void> {
    await this.#enLaBase(async (tabla) => {
      // Otra pestaña con el mismo formulario puede haber anotado lo suyo después.
      if (((await tabla.get(clave))?.cuando ?? 0) <= anotado.cuando) await tabla.put(comoFila(clave, anotado))
    })
  }

  /**
   * Si la base falla, en silencio y sin volver a abrirla: de eso se encarga quien guarda los datos, que sabe si otra pestaña la ha
   * actualizado y qué hay que decirle al dueño.
   */
  async #enLaBase(op: (tabla: BaseDatos['formularios']) => Promise<void>): Promise<void> {
    const bd = this.#bd
    try {
      await bd?.transaction('rw', bd.formularios, () => op(bd.formularios))
    } catch {
      // Queda en localStorage, como siempre.
    }
  }
}

const elUltimo = ({ textos }: Anotado): string | null => textos.at(-1) ?? null
const losMismos = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((t, i) => t === b[i])
const esLoMismo = (a: Anotado, b: Anotado): boolean => a.cuando === b.cuando && losMismos(a.textos, b.textos)
const conEsteAlFinal = (textos: readonly string[], texto: string | null): string[] => (texto === null ? [...textos] : [...textos.filter((t) => t !== texto), texto])

const deLaFila = ({ texto, todos = [], cuando }: FormularioAnotado): Anotado => ({ textos: conEsteAlFinal(todos, texto), cuando })
const comoFila = (clave: string, anotado: Anotado): FormularioAnotado => ({
  clave,
  texto: elUltimo(anotado),
  cuando: anotado.cuando,
  ...(anotado.textos.length > 1 ? { todos: [...anotado.textos] } : {}),
})

/**
 * Lo que vale de lo que hay en la base y en localStorage. A igual fecha, localStorage: si dice otra cosa, la escribió después la 1.0.0 en
 * otra pestaña, que no pone fecha ni mira si pisa algo; lo que pisó queda debajo.
 */
function masReciente(enLaBase: Anotado, aqui: Anotado): Anotado {
  if (enLaBase.cuando !== aqui.cuando) return enLaBase.cuando > aqui.cuando ? enLaBase : aqui
  const pisados = aqui.textos.length > 0 ? enLaBase.textos.filter((t) => !aqui.textos.includes(t)) : []
  return pisados.length > 0 ? { textos: [...pisados, ...aqui.textos], cuando: aqui.cuando } : aqui
}

function leerTextos(guardado: string | null): string[] {
  try {
    const leido: unknown = JSON.parse(guardado ?? '[]')
    return Array.isArray(leido) ? leido.filter((t): t is string => typeof t === 'string') : []
  } catch {
    return []
  }
}

function esLegible(texto: string): boolean {
  try {
    const leido: unknown = JSON.parse(texto)
    return typeof leido === 'object' && leido !== null
  } catch {
    return false
  }
}

function deQuien(clave: string): FormularioAMedias['de'] {
  const tabla = TABLAS.find((t) => clave.startsWith(`${t}:`))
  if (tabla) return { tabla, id: clave.slice(tabla.length + 1) }
  return clave === 'nueva' ? null : { tabla: 'definiciones', id: clave }
}

/** Los de este navegador. */
export const formularios = new Formularios()
