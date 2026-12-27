/**
 * Lo que se elige en Ajustes para este aparato (los colores, la letra, el atajo del buscador). Se guarda en el navegador
 * (localStorage), no entre los datos del glosario: ni va en las copias ni cuenta como un cambio que haya que copiar.
 *
 * Nunca falla: si el navegador no deja usarlo (algunas ventanas privadas) o lo guardado no vale, es como si no se hubiera
 * elegido nada.
 */
export interface Eleccion<V extends string> {
  /** El nombre con el que se guarda. */
  readonly clave: string
  /** Lo que vale ahora. */
  valor(): V
  /** Devuelve false si el navegador no deja guardarlo: vale solo hasta que se cierre la app. */
  elegir(v: V): boolean
  /** Avisa cuando cambia, también si es en otra pestaña. Devuelve cómo dejar de escuchar. */
  suscribir(fn: () => void): () => void
}

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** `opciones`: la primera es la de siempre; elegirla es no haber elegido nada, y no deja nada guardado. */
export function eleccion<const V extends string>(
  clave: string,
  opciones: readonly [V, ...V[]],
  almacen: () => Almacen | null = () => (typeof localStorage === 'undefined' ? null : localStorage),
): Eleccion<V> {
  const [deSiempre] = opciones
  /** Lo elegido, si no se pudo guardar. */
  let sinGuardar: V | undefined
  const escuchan = new Set<() => void>()

  const leer = (): V => {
    try {
      const guardado = almacen()?.getItem(clave)
      return opciones.find((o) => o === guardado) ?? deSiempre
    } catch {
      return deSiempre
    }
  }
  const guardar = (v: V): boolean => {
    try {
      const donde = almacen()
      if (v === deSiempre) donde?.removeItem(clave)
      else donde?.setItem(clave, v)
      return Boolean(donde)
    } catch {
      return false
    }
  }

  return {
    clave,
    valor: () => sinGuardar ?? leer(),
    elegir(v) {
      sinGuardar = guardar(v) ? undefined : v
      for (const fn of escuchan) fn()
      return sinGuardar === undefined
    },
    suscribir(fn) {
      const enOtraPestana = ({ key }: StorageEvent) => {
        // Sin nombre: se ha borrado de golpe todo lo de este sitio.
        if (key === null || key === clave) fn()
      }
      escuchan.add(fn)
      window.addEventListener('storage', enOtraPestana)
      return () => {
        escuchan.delete(fn)
        window.removeEventListener('storage', enOtraPestana)
      }
    },
  }
}
