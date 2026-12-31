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
 */
import { TABLAS, type Id, type Tabla } from '../dominio/tipos'
import type { BaseDatos, FormularioAnotado } from './bd'

/** Lo escrito en cada formulario, con su clave detrás. No cambiarlo nunca: se perdería lo que dejó a medias la versión anterior. */
const PREFIJO = 'glosario-espiritual:formulario:'

/** Cuándo se anotó. Va aparte para que lo escrito se quede tal como lo lee y lo escribe la 1.0.0, que puede seguir abierta en otra pestaña. */
const PREFIJO_CUANDO = 'glosario-espiritual:formulario-cuando:'

/** Lo que ya no hace falta se sigue recordando un día: así no vuelve si uno de los dos almacenes se quedó atrás. */
const RECORDAR_LO_BORRADO = 24 * 60 * 60 * 1000

/** Lo escrito (null: ya no hace falta) y cuándo se anotó (0: no se sabe, lo hizo la 1.0.0). */
interface Anotado {
  texto: string | null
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

  /**
   * Con los datos ya abiertos y antes de enseñar nada: de cada formulario deja en los dos almacenes lo más reciente, y desde aquí se
   * anota también en la base. A igual fecha vale localStorage: si dice otra cosa, la escribió después la 1.0.0, que no pone fecha.
   */
  async conectar(bd: BaseDatos): Promise<void> {
    this.#bd = bd
    await this.#enLaBase(async (tabla) => {
      const atrasadas: FormularioAnotado[] = []
      const olvidadas: string[] = []
      for (const { clave, texto, cuando } of await tabla.toArray()) {
        const aqui = this.#ultimo(clave)
        if (cuando > aqui.cuando) this.#poner(clave, { texto, cuando })
        else if (texto !== aqui.texto || cuando < aqui.cuando) atrasadas.push({ clave, ...aqui })
        else if (texto === null && cuando < Date.now() - RECORDAR_LO_BORRADO) olvidadas.push(clave)
      }
      // Lo último: si en la base ya no se puede escribir, lo que tenía más reciente ya está donde lo leen los formularios.
      await tabla.bulkPut(atrasadas)
      await tabla.bulkDelete(olvidadas)
      for (const clave of olvidadas) this.#olvidar(clave)
    })
  }

  /** Lo último que se anotó con esa clave, o null si no hay nada. */
  leer(clave: string): string | null {
    return this.#ultimo(clave).texto
  }

  /**
   * Anota lo escrito; con null, que ya no hace falta. En localStorage queda en el acto; termina cuando está también en la base (o
   * cuando se ve que no puede ser). Volver a anotar lo mismo, al salir de la pantalla, no es escribir: se queda con su fecha.
   */
  async anotar(clave: string, texto: string | null): Promise<void> {
    const antes = this.#ultimo(clave)
    if (texto === null && antes.texto === null) return
    const cuando = texto === antes.texto && antes.cuando > 0 ? antes.cuando : Math.max(Date.now(), antes.cuando + 1)
    this.#poner(clave, { texto, cuando })
    await this.#enLaBase(async (tabla) => {
      // Otra pestaña con el mismo formulario puede haber anotado lo suyo después.
      if (((await tabla.get(clave))?.cuando ?? 0) <= cuando) await tabla.put({ clave, texto, cuando })
    })
  }

  /** Los que tienen algo escrito sin guardar. */
  aMedias(): FormularioAMedias[] {
    return this.#claves().flatMap((clave) => {
      const { texto, cuando } = this.#ultimo(clave)
      return texto !== null && esLegible(texto) ? [{ clave, de: deQuien(clave), cuando: cuando || null }] : []
    })
  }

  /** Los descarta todos, también los que no se puedan leer. */
  async descartarTodos(): Promise<void> {
    await Promise.all(this.#claves().map((clave) => this.anotar(clave, null)))
  }

  #claves(): string[] {
    const claves = new Set(this.#aparte.keys())
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k?.startsWith(PREFIJO)) claves.add(k.slice(PREFIJO.length))
      }
    } catch {
      // Sin localStorage: solo lo que hay aparte.
    }
    return [...claves]
  }

  #ultimo(clave: string): Anotado {
    const aparte = this.#aparte.get(clave)
    let aqui: Anotado = { texto: null, cuando: 0 }
    try {
      const cuando = Number(localStorage.getItem(PREFIJO_CUANDO + clave))
      aqui = { texto: localStorage.getItem(PREFIJO + clave), cuando: cuando > 0 ? cuando : 0 }
    } catch {
      // Sin localStorage: solo lo que hay aparte.
    }
    return aparte && aparte.cuando > aqui.cuando ? aparte : aqui
  }

  #poner(clave: string, anotado: Anotado): void {
    try {
      // La fecha, la última: si se cortara entre las dos, lo escrito parecería más viejo de lo que es, y valdría lo que diga la base.
      if (anotado.texto === null) localStorage.removeItem(PREFIJO + clave)
      else localStorage.setItem(PREFIJO + clave, anotado.texto)
      localStorage.setItem(PREFIJO_CUANDO + clave, String(anotado.cuando))
    } catch {
      this.#aparte.set(clave, anotado)
    }
  }

  #olvidar(clave: string): void {
    try {
      localStorage.removeItem(PREFIJO_CUANDO + clave)
    } catch {
      // Sin localStorage: no hay nada que olvidar.
    }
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
