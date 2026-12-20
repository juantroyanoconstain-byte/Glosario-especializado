import { describe, expect, it } from 'vitest'
import { crearControlActualizacion, type EstadoActualizacion } from '../../src/pwa/actualizacion'
import { avisoDesplegado, CLAVE_PLEGADO, guardarPlegado, leerPlegado, SIETE_DIAS } from '../../src/pwa/aviso-instalar'
import { sinConexion, TEXTO_SIN_CONEXION, type EstadoPwa } from '../../src/pwa/estado'
import { estaInstalada, permiteAnadirAInicio } from '../../src/pwa/instalacion'

/**
 * Simula la app: un formulario que puede estar a medias, la espera a que se guarden los datos
 * antes de recargar (inmediata o retenida a mano) y cuenta las llamadas.
 */
function escenario() {
  const r = {
    aMedias: false,
    activaciones: 0,
    esperas: 0,
    recargas: 0,
    estados: [] as EstadoActualizacion[],
    /** Si es true, la espera no termina hasta llamar a soltar(). */
    retener: false,
    /** Si es true, la espera falla. */
    fallar: false,
    soltar: () => undefined as void,
  }
  const control = crearControlActualizacion({
    formularioAMedias: () => r.aMedias,
    activar: () => {
      r.activaciones++
    },
    antesDeRecargar: () => {
      r.esperas++
      if (r.fallar) return Promise.reject(new Error('fallo al esperar'))
      if (!r.retener) return Promise.resolve()
      return new Promise<void>((resolver) => {
        r.soltar = () => resolver()
      })
    },
    recargar: () => {
      r.recargas++
    },
    alCambiar: (e) => r.estados.push(e),
  })
  return { r, control }
}

/** Deja que terminen las esperas pendientes. */
const vaciar = () => new Promise<void>((resolver) => setTimeout(resolver, 0))

describe('«Hay una versión nueva — Actualizar» (criterio 8)', () => {
  it('sin versión nueva no hay nada que actualizar', () => {
    const { control } = escenario()
    expect(control.estado).toBe('al-dia')
  })

  it('sin formulario a medias: activa la versión nueva y recarga cuando toma el control', async () => {
    const { r, control } = escenario()
    control.versionNuevaEsperando()
    expect(control.estado).toBe('disponible')
    expect(control.actualizar()).toBe('aplicando')
    expect(r.activaciones).toBe(1)
    expect(r.recargas).toBe(0)
    control.versionNuevaControla()
    await vaciar()
    expect(r.esperas).toBe(1)
    expect(r.recargas).toBe(1)
  })

  it('con un formulario a medias NO recarga: espera a que se guarde o cancele', async () => {
    const { r, control } = escenario()
    control.versionNuevaEsperando()
    r.aMedias = true
    expect(control.actualizar()).toBe('esperando-formulario')
    expect(r.activaciones).toBe(0)
    expect(r.recargas).toBe(0)

    // Sigue en el formulario (o pasa a otra pantalla con otro formulario a medias): nada.
    control.alCambiarPantalla()
    control.alCambiarPantalla()
    expect(r.activaciones).toBe(0)
    expect(r.recargas).toBe(0)
    expect(control.estado).toBe('esperando-formulario')

    // Guarda o cancela: ahora sí.
    r.aMedias = false
    control.alCambiarPantalla()
    expect(r.activaciones).toBe(1)
    expect(r.recargas).toBe(0)
    control.versionNuevaControla()
    await vaciar()
    expect(r.recargas).toBe(1)
  })

  it('si empieza a escribir mientras la versión nueva se activa, tampoco recarga', async () => {
    const { r, control } = escenario()
    control.versionNuevaEsperando()
    control.actualizar()
    expect(r.activaciones).toBe(1)
    r.aMedias = true
    control.versionNuevaControla()
    await vaciar()
    expect(r.recargas).toBe(0)
    expect(control.estado).toBe('esperando-formulario')
    r.aMedias = false
    control.alCambiarPantalla()
    await vaciar()
    expect(r.recargas).toBe(1)
    // No vuelve a activar: la versión nueva ya controla la página.
    expect(r.activaciones).toBe(1)
  })

  it('si otra pestaña activa la versión nueva, esta no se recarga sola', async () => {
    const { r, control } = escenario()
    r.aMedias = true
    control.versionNuevaControla()
    await vaciar()
    expect(r.recargas).toBe(0)
    expect(control.estado).toBe('disponible')
    // Al salir del formulario tampoco: no lo pidió.
    r.aMedias = false
    control.alCambiarPantalla()
    await vaciar()
    expect(r.recargas).toBe(0)
    // Al pulsar «Actualizar» con un formulario a medias, sigue esperando.
    r.aMedias = true
    control.actualizar()
    await vaciar()
    expect(r.recargas).toBe(0)
    r.aMedias = false
    control.alCambiarPantalla()
    await vaciar()
    expect(r.recargas).toBe(1)
    expect(r.activaciones).toBe(0)
  })

  it('no repite la activación ni la recarga', async () => {
    const { r, control } = escenario()
    control.versionNuevaEsperando()
    control.actualizar()
    control.actualizar()
    expect(r.activaciones).toBe(1)
    control.versionNuevaControla()
    control.versionNuevaControla()
    control.actualizar()
    control.alCambiarPantalla()
    await vaciar()
    control.versionNuevaControla()
    control.actualizar()
    await vaciar()
    expect(r.esperas).toBe(1)
    expect(r.recargas).toBe(1)
  })

  it('antes de recargar espera a que terminen de guardarse los datos', async () => {
    const { r, control } = escenario()
    r.retener = true
    control.versionNuevaEsperando()
    control.actualizar()
    control.versionNuevaControla()
    await vaciar()
    expect(r.esperas).toBe(1)
    expect(r.recargas).toBe(0)
    expect(control.estado).toBe('aplicando')
    r.soltar()
    await vaciar()
    expect(r.recargas).toBe(1)
  })

  it('si mientras espera abre un formulario y escribe, NO recarga: vuelve a mirar justo antes', async () => {
    const { r, control } = escenario()
    r.retener = true
    control.versionNuevaEsperando()
    control.actualizar()
    control.versionNuevaControla()
    await vaciar()
    // Durante la espera la app sigue en uso: abre un formulario y escribe.
    r.aMedias = true
    // Mientras tanto, cambiar de pantalla o volver a pulsar no repite la espera ni recarga.
    control.alCambiarPantalla()
    control.actualizar()
    control.versionNuevaControla()
    expect(r.esperas).toBe(1)
    r.soltar()
    await vaciar()
    expect(r.recargas).toBe(0)
    expect(control.estado).toBe('esperando-formulario')
    // Al guardar o cancelar, vuelve a esperar a que se guarde y recarga.
    r.retener = false
    r.aMedias = false
    control.alCambiarPantalla()
    await vaciar()
    expect(r.esperas).toBe(2)
    expect(r.recargas).toBe(1)
  })

  it('si la espera falla, recarga igual (sin formulario a medias)', async () => {
    const { r, control } = escenario()
    r.fallar = true
    control.versionNuevaEsperando()
    control.actualizar()
    control.versionNuevaControla()
    await vaciar()
    expect(r.recargas).toBe(1)
  })

  it('cambiar de pantalla sin haber pulsado «Actualizar» no hace nada', () => {
    const { r, control } = escenario()
    control.versionNuevaEsperando()
    control.alCambiarPantalla()
    expect(r.activaciones).toBe(0)
    expect(r.recargas).toBe(0)
    expect(r.estados).toEqual(['disponible'])
  })
})

describe('aviso de instalación', () => {
  const ahora = Date.UTC(2026, 11, 17, 12)
  const dia = 24 * 60 * 60 * 1000

  it('si el navegador permite instalarla desde aquí, no se puede plegar', () => {
    expect(avisoDesplegado({ permiteInstalar: true, plegadoEn: ahora - dia, ultimaCopia: ahora, ahora })).toBe(true)
  })

  it('sin plegar, se ve desplegado', () => {
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn: null, ultimaCopia: ahora, ahora })).toBe(true)
  })

  it('plegado, vuelve si pasan 7 días sin copia', () => {
    const plegadoEn = ahora - 6 * dia
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn, ultimaCopia: null, ahora })).toBe(false)
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn, ultimaCopia: null, ahora: plegadoEn + SIETE_DIAS - 1 })).toBe(false)
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn, ultimaCopia: null, ahora: plegadoEn + SIETE_DIAS })).toBe(true)
  })

  it('una copia más reciente que el plegado vuelve a contar los 7 días desde ella', () => {
    const plegadoEn = ahora - 10 * dia
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn, ultimaCopia: ahora - 2 * dia, ahora })).toBe(false)
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn, ultimaCopia: ahora - 7 * dia, ahora })).toBe(true)
    // Una copia antigua (anterior al plegado) no lo retrasa.
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn: ahora - dia, ultimaCopia: ahora - 30 * dia, ahora })).toBe(false)
  })

  it('una fecha en el futuro (reloj adelantado y luego corregido) no deja el aviso escondido', () => {
    // Se plegó con el reloj un año adelantado: vuelve a verse.
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn: ahora + 365 * dia, ultimaCopia: null, ahora })).toBe(true)
    // Una copia con fecha futura no cuenta: manda el plegado (hace 8 días).
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn: ahora - 8 * dia, ultimaCopia: ahora + 365 * dia, ahora })).toBe(true)
    // …y si el plegado es reciente, sigue plegado.
    expect(avisoDesplegado({ permiteInstalar: false, plegadoEn: ahora - dia, ultimaCopia: ahora + 365 * dia, ahora })).toBe(false)
  })

  it('recuerda cuándo se plegó y tolera un almacenamiento que falla', () => {
    const datos = new Map<string, string>()
    const almacen = {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
      removeItem: (k: string) => void datos.delete(k),
    }
    expect(leerPlegado(almacen)).toBeNull()
    guardarPlegado(ahora, almacen)
    expect(datos.get(CLAVE_PLEGADO)).toBe(String(ahora))
    expect(leerPlegado(almacen)).toBe(ahora)
    guardarPlegado(null, almacen)
    expect(leerPlegado(almacen)).toBeNull()
    datos.set(CLAVE_PLEGADO, 'basura')
    expect(leerPlegado(almacen)).toBeNull()

    const roto = {
      getItem: () => {
        throw new Error('sin acceso')
      },
      setItem: () => {
        throw new Error('sin acceso')
      },
      removeItem: () => {
        throw new Error('sin acceso')
      },
    }
    expect(leerPlegado(roto)).toBeNull()
    expect(() => guardarPlegado(ahora, roto)).not.toThrow()
  })
})

describe('¿está instalada?', () => {
  const ventana = (standaloneMedia: boolean, standaloneIos?: boolean) =>
    ({
      matchMedia: (q: string) => ({ matches: standaloneMedia && q === '(display-mode: standalone)' }),
      navigator: standaloneIos === undefined ? {} : { standalone: standaloneIos },
    }) as unknown as Window

  it('por display-mode: standalone', () => {
    expect(estaInstalada(ventana(true))).toBe(true)
  })
  it('por navigator.standalone (Safari en iPhone y iPad)', () => {
    expect(estaInstalada(ventana(false, true))).toBe(true)
  })
  it('en una pestaña normal, no', () => {
    expect(estaInstalada(ventana(false))).toBe(false)
    expect(estaInstalada(ventana(false, false))).toBe(false)
  })
  it('Safari en iPhone y iPad permite «Añadir a pantalla de inicio» (existe navigator.standalone)', () => {
    expect(permiteAnadirAInicio(ventana(false, false))).toBe(true)
    expect(permiteAnadirAInicio(ventana(false))).toBe(false)
  })
})

describe('indicador «Lista para usar sin conexión»', () => {
  const base: EstadoPwa = {
    desactivada: false,
    soportado: true,
    controlada: false,
    precargaLista: false,
    actualizacion: 'al-dia',
    instalada: false,
    instalable: false,
    permiteInstalar: false,
    recienInstalada: false,
  }
  it('solo «lista» si el service worker controla la página y terminó la precarga', () => {
    expect(sinConexion(base)).toBe('preparando')
    expect(sinConexion({ ...base, controlada: true })).toBe('preparando')
    expect(sinConexion({ ...base, precargaLista: true })).toBe('preparando')
    expect(sinConexion({ ...base, controlada: true, precargaLista: true })).toBe('lista')
  })
  it('sin service worker en este navegador, lo dice', () => {
    expect(sinConexion({ ...base, soportado: false, controlada: true, precargaLista: true })).toBe('no-disponible')
  })
  it('con el interruptor de emergencia encendido, dice que por ahora necesita internet, pase lo que pase', () => {
    expect(TEXTO_SIN_CONEXION.desactivada).toBe('Uso sin conexión desactivado temporalmente: por ahora necesita internet')
    expect(sinConexion({ ...base, desactivada: true })).toBe('desactivada')
    expect(sinConexion({ ...base, desactivada: true, controlada: true, precargaLista: true })).toBe('desactivada')
    expect(sinConexion({ ...base, desactivada: true, soportado: false })).toBe('desactivada')
  })
})
