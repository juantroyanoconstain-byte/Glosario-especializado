/**
 * Fase 4, protección de datos: instantáneas («Deshacer la última importación» y «Restaurar»), «Unir»
 * duplicados, recordatorio de copia, «Enviar o guardar en Archivos», protección del almacenamiento,
 * «Recargar» cuando otra pestaña actualiza la estructura de los datos y qué pasa si se borran los datos del
 * sitio con la app abierta. Los datos son ficticios.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
  abrirInstantaneas,
  avisoIncidenciaALaVista,
  borrarDatosDelSitio,
  borrarDefinicionDe,
  campo,
  cargarCuatroFuentes,
  compartidos,
  crearDocumentada,
  descargarCopia,
  direccionDe,
  elegirCopia,
  enElMenuDe,
  EN_UNA_FICHA,
  FICTICIA,
  guardar,
  importarFusionando,
  irA,
  nombresEnLaLista,
  rellenarDefinicion,
  respuestaShare,
  simularCompartir,
  simularVersionNueva,
  sinFecha,
  terminarShare,
} from './ayudas'
import { copiaConAutoresDuplicados, copiaConObrasDuplicadas, copiaConTerminos } from './sinteticos'

async function dosDispositivos(browser: Browser): Promise<{ a: Page; b: Page; cerrar: () => Promise<void> }> {
  const ca = await browser.newContext()
  const cb = await browser.newContext()
  return {
    a: await ca.newPage(),
    b: await cb.newPage(),
    cerrar: async () => {
      await ca.close()
      await cb.close()
    },
  }
}

const terminosDeInicio = async (page: Page) => {
  await irA(page, 'glosario')
  return nombresEnLaLista(page)
}

/**
 * Como otra pestaña con una versión más nueva de la app (la 2 de la estructura de los datos; para la base, la 20):
 * abre la base y crea sus tablas, sin datos. Devuelve la versión que tenía la base antes (0: no existía).
 * Justo después de borrar los datos del sitio, el navegador aún puede estar cerrando las conexiones a la base que
 * borra: una apertura en ese momento se cancela («AbortError: The connection was closed.») sin crear nada. Entonces
 * espera un poco y lo vuelve a intentar, como haría esa otra pestaña al abrirse un momento después.
 */
function crearBaseConVersionNueva(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const abrir = () =>
      new Promise<number>((resolver, rechazar) => {
        let anterior = -1
        const peticion = indexedDB.open('glosario-espiritual', 20)
        peticion.onupgradeneeded = (ev) => {
          anterior = ev.oldVersion
          const bd = peticion.result
          for (const tabla of ['terminos', 'autores', 'obras', 'ediciones', 'definiciones', 'marcas', 'tablaNueva'])
            if (!bd.objectStoreNames.contains(tabla)) bd.createObjectStore(tabla, { keyPath: 'id' })
          if (!bd.objectStoreNames.contains('ajustes')) bd.createObjectStore('ajustes', { keyPath: 'clave' })
        }
        peticion.onsuccess = () => {
          peticion.result.close()
          resolver(anterior)
        }
        peticion.onerror = () => rechazar(peticion.error)
      })
    for (let intento = 1; ; intento++) {
      try {
        return await abrir()
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError') || intento >= 20) throw err
        await new Promise((r) => setTimeout(r, 50))
      }
    }
  })
}

test.describe('Criterio 7: importar con «Reemplazar» y deshacer', () => {
  test('deshacer deja todo exactamente como estaba (también la papelera)', async ({ browser }) => {
    const { a, b, cerrar } = await dosDispositivos(browser)
    await crearDocumentada(a, { termino: 'solo en la copia' })
    const { texto: copia } = await descargarCopia(a)

    await crearDocumentada(b, { termino: 'solo en este dispositivo' })
    await crearDocumentada(b, { termino: 'en la papelera de este dispositivo', obra: 'Segundo Tratado Inventado', cita: 'Otra cita inventada.' })
    await borrarDefinicionDe(b, 'en-la-papelera-de-este-dispositivo')
    const { texto: antes } = await descargarCopia(b)

    await elegirCopia(b, copia, 'copia-de-a.json')
    await b.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const confirmacion = b.getByRole('dialog')
    await expect(confirmacion).toContainText('Antes, la app guarda sola una instantánea de lo actual')
    await confirmacion.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(b.locator('.informe')).toContainText('Datos reemplazados')
    await expect(b.locator('.informe')).toContainText('«Deshacer la última importación»')
    await expect(await terminosDeInicio(b)).toHaveText(['solo en la copia'])

    await irA(b, 'copias')
    await expect(b.locator('.zona-deshacer')).toContainText('Última importación: «copia-de-a.json», con «Reemplazar»')
    await expect(b.locator('.instantaneas li')).toHaveCount(1)
    await expect(b.locator('.instantaneas li').first()).toContainText('Antes de importar «copia-de-a.json» (Reemplazar)')
    await b.getByRole('button', { name: 'Deshacer la última importación' }).click()
    const dialogo = b.getByRole('dialog')
    await expect(dialogo).toContainText('Tus datos volverán a estar exactamente como antes de importar «copia-de-a.json».')
    // No hubo cambios después de importar: no hace falta avisar de nada más.
    await expect(dialogo).not.toContainText('Ojo:')
    await dialogo.getByRole('button', { name: 'Deshacer la importación' }).click()
    await expect(b.locator('.avisos')).toContainText('Importación deshecha.')
    await expect(b.locator('.resultado-instantaneas .informe')).toContainText('Listo: tus datos vuelven a estar como antes de importar')
    await expect(b.locator('.zona-deshacer')).toContainText('No hay ninguna importación que deshacer.')

    const { texto: despues } = await descargarCopia(b)
    expect(sinFecha(despues)).toEqual(sinFecha(antes))
    await expect(await terminosDeInicio(b)).toHaveText(['solo en este dispositivo'])
    await irA(b, 'papelera')
    await expect(b.locator('.lista-papelera')).toContainText('en la papelera de este dispositivo')
    await cerrar()
  })

  test('«Restaurar» una instantánea vuelve a ella; si hubo cambios tras importar, deshacer lo advierte', async ({ browser }) => {
    const { a, b, cerrar } = await dosDispositivos(browser)
    await crearDocumentada(a, { termino: 'de la copia' })
    const { texto: copia } = await descargarCopia(a)
    await crearDocumentada(b, { termino: 'de este dispositivo' })
    await importarFusionando(b, copia)
    await expect(await terminosDeInicio(b)).toHaveText(['de este dispositivo', 'de la copia'])

    // Un cambio después de importar: deshacer lo advierte (y se puede cancelar).
    await crearDocumentada(b, { termino: 'escrito después de importar', obra: 'Segundo Tratado Inventado', cita: 'Cita inventada posterior.' })
    await irA(b, 'copias')
    await b.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await expect(b.getByRole('dialog')).toContainText('Ojo: después de importar hiciste otros cambios')
    await b.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
    await expect(b.getByRole('dialog')).toHaveCount(0)
    await expect(await terminosDeInicio(b)).toHaveText(['de este dispositivo', 'de la copia', 'escrito después de importar'])

    // Restaurar la instantánea de antes de importar.
    await irA(b, 'copias')
    const instantanea = b.locator('.instantaneas li', { hasText: 'Antes de importar «glosario-prueba.json» (Fusionar)' })
    await abrirInstantaneas(b)
    await expect(instantanea).toContainText('Contiene 1 término, 1 definición')
    await instantanea.getByRole('button', { name: /^Restaurar la instantánea del / }).click()
    const dialogo = b.getByRole('dialog')
    await expect(dialogo).toContainText('Tus datos volverán a estar exactamente como en esa instantánea')
    await dialogo.getByRole('button', { name: 'Restaurar la instantánea' }).click()
    await expect(b.locator('.avisos')).toContainText('Instantánea restaurada.')
    await expect(b.locator('.resultado-instantaneas .informe')).toContainText('Listo: tus datos vuelven a estar como en la instantánea')
    await expect(await terminosDeInicio(b)).toHaveText(['de este dispositivo'])

    // Antes de restaurar se guardó cómo estaba: se puede volver a ello.
    await irA(b, 'copias')
    const deAntes = b.locator('.instantaneas li', { hasText: 'Antes de restaurar la instantánea del' })
    await abrirInstantaneas(b)
    await expect(deAntes).toContainText('Contiene 3 términos')
    await deAntes.getByRole('button', { name: /^Restaurar la instantánea del / }).click()
    await b.getByRole('dialog').getByRole('button', { name: 'Restaurar la instantánea' }).click()
    await expect(b.locator('.avisos')).toContainText('Instantánea restaurada.')
    await expect(await terminosDeInicio(b)).toHaveText(['de este dispositivo', 'de la copia', 'escrito después de importar'])
    await cerrar()
  })

  test('con 3 instantáneas guardadas, deshacer avisa de que la más antigua dejará de estar (como «Restaurar»)', async ({ page }) => {
    const AVISO = 'Solo se guardan las 3 últimas: al guardar la nueva, la más antigua dejará de estar.'
    const abrirDeshacer = async (instantaneas: number) => {
      await expect(page.locator('.instantaneas li')).toHaveCount(instantaneas)
      await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
      return page.getByRole('dialog')
    }
    await importarFusionando(page, copiaConTerminos(['primero ficticio']))
    await importarFusionando(page, copiaConTerminos(['primero ficticio', 'segundo ficticio']))
    let dialogo = await abrirDeshacer(2)
    await expect(dialogo).toContainText('Tus datos volverán a estar exactamente como antes de importar «glosario-prueba.json».')
    await expect(dialogo).not.toContainText(AVISO)
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()

    await importarFusionando(page, copiaConTerminos(['primero ficticio', 'segundo ficticio', 'tercero ficticio']))
    dialogo = await abrirDeshacer(3)
    await expect(dialogo).toContainText(AVISO)
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(page.locator('.instantaneas li')).toHaveCount(3)
  })
})

test.describe('Posibles duplicados: «Unir»', () => {
  test('deja uno, le pasa las definiciones del otro y manda el otro a la papelera', async ({ browser }) => {
    const { a, b, cerrar } = await dosDispositivos(browser)
    await crearDocumentada(a, { cita: 'Cita inventada en el dispositivo A.' })
    await crearDocumentada(b, { cita: 'Cita inventada en el dispositivo B.' })
    await importarFusionando(b, (await descargarCopia(a)).texto)

    await irA(b, 'copias')
    const grupo = b.getByRole('group', { name: `Término: «${FICTICIA.termino}». ¿Cuál se queda?` })
    const opciones = grupo.getByRole('radio')
    await expect(opciones).toHaveCount(2)
    // Hay una propuesta marcada, y cada candidato dice lo que tiene.
    await expect(grupo.getByRole('radio', { checked: true })).toHaveCount(1)
    await expect(grupo.locator('.ayuda').first()).toContainText('1 definición')
    // Aunque se llamen igual y se crearan a la vez, se distinguen por lo que contienen.
    const contenidoDe = async (nombre: string) =>
      (await b.getByRole('group', { name: nombre }).locator('.contenido-candidato').allInnerTexts()).sort()
    expect(await contenidoDe(`Término: «${FICTICIA.termino}». ¿Cuál se queda?`)).toEqual([
      `${FICTICIA.autor}, «${FICTICIA.obra}»: «Cita inventada en el dispositivo A.»`,
      `${FICTICIA.autor}, «${FICTICIA.obra}»: «Cita inventada en el dispositivo B.»`,
    ])
    expect(await contenidoDe(`Documento: «${FICTICIA.obra}». ¿Cuál se queda?`)).toEqual([
      `«${FICTICIA.termino}»: «Cita inventada en el dispositivo A.»`,
      `«${FICTICIA.termino}»: «Cita inventada en el dispositivo B.»`,
    ])
    expect(await contenidoDe(`Autor: «${FICTICIA.autor}». ¿Cuál se queda?`)).toEqual([`«${FICTICIA.obra}», ${FICTICIA.anio}`, `«${FICTICIA.obra}», ${FICTICIA.anio}`])
    await expect(b.getByRole('group', { name: `Documento: «${FICTICIA.obra}». ¿Cuál se queda?` }).locator('.ayuda p').first()).toContainText(
      `${FICTICIA.tipoDocumento} · ${FICTICIA.anio} · 1 definición · 0 ediciones`,
    )
    await opciones.nth(1).check()
    await grupo.getByRole('button', { name: `Unir «${FICTICIA.termino}» (términos)` }).click()
    const dialogo = b.getByRole('dialog')
    await expect(dialogo).toContainText('recibe las definiciones y las variantes del otro; el otro va a la papelera.')
    await dialogo.getByRole('button', { name: 'Unir' }).click()
    await expect(b.locator('.avisos')).toContainText(`Unidos: «${FICTICIA.termino}» recibió 1 definición; 1 término fue a la papelera.`)
    await expect(b.getByRole('group', { name: /^Término: / })).toHaveCount(0)

    const enlaces = (await terminosDeInicio(b)).filter({ hasText: FICTICIA.termino })
    await expect(enlaces).toHaveCount(1)
    await enlaces.click()
    // El orden de las tarjetas no importa aquí: solo que estén las dos.
    const citas = b.locator('.tarjeta blockquote.cita')
    await expect(citas).toHaveCount(2)
    expect((await citas.allInnerTexts()).sort()).toEqual(['«Cita inventada en el dispositivo A.»', '«Cita inventada en el dispositivo B.»'])
    await irA(b, 'papelera')
    await expect(b.locator('.lista-papelera')).toContainText(FICTICIA.termino)
    await cerrar()
  })

  test('no deja conservar la obra con URL si recibiría definiciones sin URL: lo explica en el grupo, sin abrir el diálogo', async ({ page }) => {
    await importarFusionando(page, copiaConObrasDuplicadas())
    const grupo = page.getByRole('group', { name: 'Documento: «Tratado Inventado de Pruebas». ¿Cuál se queda?' })
    // Cada obra dice si tiene enlace; se propone la que no tiene.
    const conUrl = grupo.getByRole('radio', { name: '«Tratado Inventado de Pruebas» (con enlace)' })
    const sinUrl = grupo.getByRole('radio', { name: '«Tratado Inventado de Pruebas» (sin enlace)' })
    await expect(sinUrl).toBeChecked()
    await conUrl.check()
    await grupo.getByRole('button', { name: 'Unir «Tratado Inventado de Pruebas» (documentos)' }).click()
    await expect(grupo.getByRole('alert')).toHaveText(
      'No se unió nada. No se puede conservar el que tiene enlace: 1 definición del otro documento no tiene enlace y, al pasar a este, parecería que se consultó en su enlace. Elige conservar el que no tiene enlace: las definiciones que usan un enlace lo conservarán.',
    )
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // Pulsar «Unir» otra vez no lo repite ni abre el diálogo.
    await grupo.getByRole('button', { name: 'Unir «Tratado Inventado de Pruebas» (documentos)' }).click()
    await expect(grupo.getByRole('alert')).toHaveCount(1)
    await expect(grupo.getByRole('alert')).toContainText('No se puede conservar el que tiene enlace')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // No es un aviso que se cierre solo: está en el grupo hasta que se elige otra.
    await expect(page.locator('.avisos')).not.toContainText('No se puede conservar')
    await sinUrl.check()
    await expect(grupo.getByRole('alert')).toHaveCount(0)
    // Con la que no tiene URL sí se puede: se pide confirmación.
    await grupo.getByRole('button', { name: 'Unir «Tratado Inventado de Pruebas» (documentos)' }).click()
    await expect(page.getByRole('dialog')).toContainText('No recibe el enlace del otro documento: 1 definición no tiene enlace')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('al unir autores, el diálogo y el resultado dicen qué tipos recibe el que se queda', async ({ page }) => {
    await importarFusionando(page, copiaConAutoresDuplicados())
    const grupo = page.getByRole('group', { name: 'Autor: «Autora Ficticia». ¿Cuál se queda?' })
    // Se queda la que solo es «Santo/a»: recibe «Papa» («santo/a» ya lo tiene).
    await grupo.getByRole('radio').first().check()
    await grupo.getByRole('button', { name: 'Unir «Autora Ficticia» (autores)' }).click()
    await expect(page.getByRole('dialog')).toContainText('También recibe el tipo: Papa.')
    await page.getByRole('dialog').getByRole('button', { name: 'Unir' }).click()
    await expect(page.locator('.avisos')).toContainText('Unidos: «Autora Ficticia» recibió 1 documento; 1 autor fue a la papelera. También recibió el tipo: Papa.')
  })

  test('cada obra candidata dice cuántas definiciones tiene en la papelera', async ({ page }) => {
    await importarFusionando(page, copiaConObrasDuplicadas())
    await irA(page, { termino: 'termino-de-obras-duplicadas-ficticio' })
    await enElMenuDe(page.locator('.tarjeta', { hasText: 'Cita inventada impresa.' }), 'Mandar a la papelera')
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await irA(page, 'copias')
    const grupo = page.getByRole('group', { name: 'Documento: «Tratado Inventado de Pruebas». ¿Cuál se queda?' })
    await expect(grupo.locator('.ayuda p').nth(1)).toContainText('Tratado · 1900 · 0 definiciones y 1 en la papelera · 1 edición')
  })
})

test.describe('Recordatorio de copia', () => {
  test.use({ timezoneId: 'UTC' })

  test('sale si hubo cambios sin copiar y pasaron 7 días; «Ahora no» lo pospone un día; una copia lo quita', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-03-02T10:00:00Z') })
    await crearDocumentada(page)
    const recordatorio = page.locator('.aviso-recordatorio')
    await expect(recordatorio).toHaveCount(0)

    await page.clock.setSystemTime(new Date('2026-03-08T10:00:00Z'))
    await irA(page, 'borradores')
    await expect(recordatorio).toHaveCount(0)

    await page.clock.setSystemTime(new Date('2026-03-09T10:30:00Z'))
    await irA(page, 'inicio')
    await expect(recordatorio).toContainText('Haz una copia de tus datos. Todavía no has hecho ninguna copia de lo que has guardado.')
    await recordatorio.getByRole('button', { name: 'Ahora no' }).click()
    await expect(recordatorio).toHaveCount(0)

    await page.clock.setSystemTime(new Date('2026-03-10T10:00:00Z'))
    await irA(page, 'borradores')
    await expect(recordatorio).toHaveCount(0)

    await page.clock.setSystemTime(new Date('2026-03-10T11:00:00Z'))
    await irA(page, 'inicio')
    await expect(recordatorio).toBeVisible()
    const [descarga] = await Promise.all([page.waitForEvent('download'), recordatorio.getByRole('button', { name: 'Hacer una copia' }).click()])
    expect(descarga.suggestedFilename()).toBe('glosario-2026-03-10.json')
    await expect(recordatorio).toHaveCount(0)
    // El foco no se pierde al desaparecer el aviso.
    await expect(page.locator('#contenido h1')).toBeFocused()

    // Un cambio nuevo no lo saca hasta que pasen 7 días desde la copia.
    await crearDocumentada(page, { termino: 'otro término de prueba', obra: 'Segundo Tratado Inventado' })
    await expect(recordatorio).toHaveCount(0)
    await page.clock.setSystemTime(new Date('2026-03-17T10:00:00Z'))
    await irA(page, 'inicio')
    await expect(recordatorio).toHaveCount(0)
    await page.clock.setSystemTime(new Date('2026-03-17T11:30:00Z'))
    // A otra pantalla (ir a la misma no vuelve a pintar nada).
    await irA(page, 'borradores')
    await expect(recordatorio).toContainText('Tu última copia es del 10-03-2026 a las 11:00 y desde entonces hay cambios.')
  })

  test('compara lo que lleva la copia, no la hora: si el reloj iba adelantado al copiar y se corrige, no se inventa cambios ni calla los nuevos', async ({ page }) => {
    const recordatorio = page.locator('.aviso-recordatorio')
    const ultimaCopia = page.locator('.ultima-copia')
    await page.clock.install({ time: new Date('2026-03-10T09:00:00Z') })
    await crearDocumentada(page)

    // La copia se hace con el reloj adelantado: queda anotada a las 11:00…
    await page.clock.setSystemTime(new Date('2026-03-10T11:00:00Z'))
    await descargarCopia(page)
    await expect(ultimaCopia).toHaveText('Última copia: hoy. 10-03-2026 a las 11:00. No hay cambios desde entonces.')

    // …y luego se corrige la hora (las 10:00 del mismo día): sigue sin haber cambios que no estén en la copia.
    await page.clock.setSystemTime(new Date('2026-03-10T10:00:00Z'))
    await irA(page, 'inicio')
    // El recordatorio se pinta a la vez que la pantalla.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio')
    await expect(recordatorio).toHaveCount(0)
    await irA(page, 'copias')
    await expect(ultimaCopia).toHaveText('Última copia: hoy. 10-03-2026 a las 11:00. No hay cambios desde entonces.')

    // Un cambio hecho ahora (antes de la hora anotada en la copia) no va en ella, y se dice.
    await crearDocumentada(page, { termino: 'otro término de prueba', obra: 'Segundo Tratado Inventado' })
    await page.clock.setSystemTime(new Date('2026-03-10T12:00:00Z'))
    await irA(page, 'copias')
    await expect(ultimaCopia).toHaveText('Última copia: hoy. 10-03-2026 a las 11:00. Hay cambios posteriores a esa copia.')
    // Y a los 7 días de la copia sale el recordatorio.
    await page.clock.setSystemTime(new Date('2026-03-17T12:00:00Z'))
    await irA(page, 'inicio')
    await expect(recordatorio).toContainText('Tu última copia es del 10-03-2026 a las 11:00 y desde entonces hay cambios.')
  })
})

test.describe('Enviar o guardar en Archivos (Web Share)', () => {
  test('solo cuenta como copia si el envío termina bien; cancelar no la anota', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page)
    await irA(page, 'copias')
    const enviar = page.getByRole('button', { name: 'Enviar o guardar en Archivos' })
    await expect(enviar).toBeVisible()
    await expect(page.locator('.botones-copia')).toContainText('En iPhone o iPad con la app instalada, usa «Enviar o guardar en Archivos»')

    await respuestaShare(page, 'cancelar')
    await enviar.click()
    await expect.poll(async () => (await compartidos(page)).length).toBe(1)
    await expect(page.locator('.ultima-copia')).toHaveText('Aún no has hecho ninguna copia. Lo que has guardado solo está en este aparato.')

    await respuestaShare(page, 'fallar')
    await enviar.click()
    await expect(page.locator('.avisos')).toContainText('No se pudo enviar la copia. Prueba con «Hacer una copia».')
    await expect(page.locator('.ultima-copia')).toHaveText('Aún no has hecho ninguna copia. Lo que has guardado solo está en este aparato.')

    await respuestaShare(page, 'ok')
    await enviar.click()
    await expect(page.locator('.avisos')).toContainText(/Copia enviada o guardada: glosario-\d{4}-\d{2}-\d{2}\.json\. Guárdala en un lugar de confianza/)
    await expect(page.locator('.ultima-copia')).toContainText('Última copia:')

    const envios = await compartidos(page)
    expect(envios).toHaveLength(3)
    for (const e of envios) {
      expect(e.dentroDelClic).toBe(true)
      expect(e.tipo).toBe('application/json')
      expect(e.nombre).toMatch(/^glosario-\d{4}-\d{2}-\d{2}\.json$/)
    }
    const copia = JSON.parse(envios[2]!.texto)
    expect(copia).toMatchObject({ formato: 'glosario-espiritual', recuentos: { definiciones: 1 } })
  })

  test('si con el menú de compartir abierto se guarda un cambio (aquí, en otra pestaña), la copia no cuenta como hecha', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page)
    await irA(page, 'copias')
    await expect(page.locator('.ultima-copia')).toHaveText('Aún no has hecho ninguna copia. Lo que has guardado solo está en este aparato.')
    await respuestaShare(page, 'esperar')
    await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    await expect.poll(async () => (await compartidos(page)).length).toBe(1)

    // Con el menú abierto, se guarda un término en otra pestaña, y esta se pone al día (también el archivo que
    // tenía preparado para la próxima vez).
    const otra = await page.context().newPage()
    await crearDocumentada(otra, { termino: 'cambio durante el envío', obra: 'Segundo Tratado Inventado' })
    await expect(page.locator('.recuentos')).toContainText('2 términos')
    await otra.close()

    // Se termina el envío: el archivo no lleva ese cambio, así que no cuenta como copia.
    await terminarShare(page)
    await expect(page.locator('.avisos .aviso-error')).toContainText(
      /^Copia enviada o guardada: glosario-\d{4}-\d{2}-\d{2}\.json\. Pero mientras se hacía se guardaron cambios \(aquí o en otra pestaña o ventana\) que no van en esta copia: haz otra\./,
    )
    await expect(page.locator('.ultima-copia')).toHaveText('Aún no has hecho ninguna copia. Lo que has guardado solo está en este aparato.')
    const [envio] = await compartidos(page)
    expect(envio!.texto).not.toContain('cambio durante el envío')
    expect(JSON.parse(envio!.texto).recuentos.definiciones).toBe(1)

    // Otra copia, ya con el cambio, sí cuenta.
    await respuestaShare(page, 'ok')
    await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    await expect(page.locator('.avisos .aviso-exito')).toContainText('Copia enviada o guardada')
    await expect(page.locator('.ultima-copia')).toContainText('Última copia:')
    await expect(page.locator('.ultima-copia')).toContainText('No hay cambios desde entonces.')
    const segundo = (await compartidos(page))[1]!
    expect(segundo.texto).toContain('cambio durante el envío')
  })

  test('si el navegador no acepta .json, envía la copia como .txt (con los datos de ese momento, y se puede importar)', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: false })
    await crearDocumentada(page)
    await irA(page, 'copias')
    // Un cambio con Copias abierta (llegan 4 definiciones de una copia, sin salir de la pantalla): el archivo
    // preparado se rehace con los datos de ahora.
    await cargarCuatroFuentes(page)
    await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    await expect(page.locator('.avisos')).toContainText(/Copia enviada o guardada: glosario-\d{4}-\d{2}-\d{2}\.txt\./)
    const [envio] = await compartidos(page)
    expect(envio!.tipo).toBe('text/plain')
    expect(envio!.dentroDelClic).toBe(true)
    expect(JSON.parse(envio!.texto).recuentos.definiciones).toBe(5)

    await elegirCopia(page, envio!.texto, envio!.nombre)
    await expect(page.locator('.resumen-copia')).toContainText('5 definiciones')
  })

  test('si el navegador no permite enviar archivos, solo se ofrece «Hacer una copia»', async ({ page }) => {
    await crearDocumentada(page)
    await irA(page, 'copias')
    await expect(page.getByRole('button', { name: 'Hacer una copia' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Enviar o guardar en Archivos' })).toHaveCount(0)
  })

  test('si a la hora de enviarlo resulta que no deja, se dice cómo hacerla, y no cuenta como hecha', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page)
    await irA(page, 'copias')
    const enviar = page.getByRole('button', { name: 'Enviar o guardar en Archivos' })
    await expect(enviar).toBeVisible()
    // Dijo que sí con un archivo pequeño, y con el de verdad dice que no.
    await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }))
    await enviar.click()
    await expect(page.locator('.avisos .aviso-error')).toContainText('Este navegador no permite enviar el archivo: usa «Hacer una copia».')
    expect(await compartidos(page)).toEqual([])
    await expect(page.locator('.ultima-copia')).toContainText('Aún no has hecho ninguna copia.')
  })
})

test('si hay algo guardado que una copia no podría devolver, se dice qué es al hacerla, y esa copia no cuenta como hecha', async ({ page }) => {
  await simularCompartir(page, { aceptaJson: true })
  await crearDocumentada(page)
  // Nada de lo que se guarda desde la app puede quedar así: se estropea a mano.
  await page.evaluate(async () => {
    const esperar = <T>(p: IDBRequest<T>) => new Promise<T>((si, no) => ((p.onsuccess = () => si(p.result)), (p.onerror = () => no(p.error))))
    const bd = await esperar(indexedDB.open('glosario-espiritual'))
    const definiciones = bd.transaction('definiciones', 'readwrite').objectStore('definiciones')
    const [suya] = await esperar(definiciones.getAll())
    await esperar(definiciones.put({ ...suya, clase: 'inventada' }))
    bd.close()
  })
  await page.reload()
  await irA(page, 'copias')
  const error = page.locator('.avisos .aviso-error')
  const queFalla = 'Esta copia no ha salido bien: algo falla en la definición «'
  const conEsa = async (hecho: string) => {
    await expect(error.filter({ hasText: hecho })).toContainText(queFalla)
    await expect(error.filter({ hasText: hecho })).toContainText('mientras tanto, no borres las copias que ya tengas.')
    await expect(page.locator('.ultima-copia')).toContainText('Aún no has hecho ninguna copia.')
  }
  // El archivo se da: podría servir para recuperar lo demás.
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Hacer una copia' }).click()])
  await conEsa('Copia descargada: ')
  await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
  await conEsa('Copia enviada o guardada: ')
})

/** Simula `navigator.storage`: persisted/persist (con la respuesta que se elija) y estimate. */
async function simularAlmacenamiento(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { llamadasPersist: number; aceptarPersist: boolean }
    w.llamadasPersist = 0
    w.aceptarPersist = false
    let persistido = false
    const s = navigator.storage
    Object.defineProperty(s, 'persisted', { configurable: true, value: async () => persistido })
    Object.defineProperty(s, 'persist', {
      configurable: true,
      value: async () => {
        w.llamadasPersist++
        persistido = w.aceptarPersist
        return persistido
      },
    })
    Object.defineProperty(s, 'estimate', { configurable: true, value: async () => ({ usage: 1_234_567, quota: 2_000_000_000 }) })
  })
}

const llamadasPersist = (page: Page) => page.evaluate(() => (window as unknown as { llamadasPersist: number }).llamadasPersist)

test.describe('Protección de los datos', () => {
  test('pide la protección tras el primer guardado y Copias muestra la respuesta y el espacio usado, sin prometer nada', async ({ page }) => {
    await simularAlmacenamiento(page)
    await irA(page, 'copias')
    const zona = page.locator('.zona-proteccion')
    await expect(zona).toContainText('El navegador no se ha comprometido a conservar los datos')
    await expect(zona).toContainText('Espacio usado por la app y tus datos: unos 1,2 MB.')
    await expect(zona).toContainText('podría usar hasta unos 2 GB, pero no lo garantiza')
    expect(await llamadasPersist(page)).toBe(0)

    await crearDocumentada(page)
    await expect.poll(() => llamadasPersist(page)).toBe(1)
    // Solo tras el primer guardado de la sesión.
    await crearDocumentada(page, { termino: 'otro término de prueba', obra: 'Segundo Tratado Inventado' })
    expect(await llamadasPersist(page)).toBe(1)

    await irA(page, 'copias')
    await page.evaluate(() => ((window as unknown as { aceptarPersist: boolean }).aceptarPersist = true))
    await page.getByRole('button', { name: 'Pedir al navegador que los conserve' }).click()
    await expect(page.locator('.avisos')).toContainText('El navegador ha aceptado conservar los datos.')
    await expect(zona).toContainText('El navegador ha aceptado conservar los datos de esta app')
    await expect(zona).toContainText('sigue haciendo copias')
    await expect(page.getByRole('button', { name: 'Pedir al navegador que los conserve' })).toHaveCount(0)
  })
})

test.describe('Otra pestaña actualiza la estructura de los datos', () => {
  test('avisa con «Recargar», no guarda nada y lo escrito se recupera al recargar', async ({ page }) => {
    const cita = 'Cita inventada que no debe perderse.'
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito antes de recargar', cita })
    await simularVersionNueva(page)
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText(
      'La app se actualizó en otra pestaña o ventana. Recarga esta para seguir: lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva.',
    )
    await guardar(page)
    // Lo que pasó sale dentro del aviso de arriba (que ya explica el porqué), no repetido abajo.
    await avisoIncidenciaALaVista(page, 'No se guardó.')
    await expect(page).toHaveURL(direccionDe('nueva'))

    await aviso.getByRole('button', { name: 'Recargar' }).click()
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue(cita)
    await expect(page.locator('.aviso-incidencia')).toHaveCount(0)
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${cita}»`)
  })

  test('en Inicio, el aviso dice dónde se conserva lo escrito: no promete «Buscar», que no se conserva', async ({ page }) => {
    // Con algo en el glosario: vacío, no hay nada que buscar.
    await crearDocumentada(page)
    await irA(page, 'inicio')
    await page.getByLabel('Buscar').fill('texto buscado ficticio')
    await simularVersionNueva(page)
    // Antes decía «lo escrito en el formulario se conserva», y lo de «Buscar» se pierde al recargar.
    await expect(page.locator('.aviso-incidencia > p')).toHaveText(
      'La app se actualizó en otra pestaña o ventana. Recarga esta para seguir: lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva.',
    )
  })
})

test.describe('Se borran los datos del sitio con la app abierta', () => {
  test('lo dice, no guarda nada, «Hacer una copia» lleva lo que se veía y, tras recargar, esa copia lo recupera', async ({ page }) => {
    await crearDocumentada(page, { termino: 'guardado antes de borrar' })
    // Como «Borrar datos del sitio» en los ajustes del navegador, con la app abierta.
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'indexeddb' })

    const cita = 'Cita inventada escrita después de borrar los datos.'
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito después de borrar', obra: 'Segundo Tratado Inventado', cita })
    await guardar(page)
    const aviso = page.locator('.aviso-incidencia')
    // Dice dónde importar la copia después y con qué; y habla de «ventana» (en la app instalada no hay pestañas).
    await expect(aviso.locator('p').first()).toHaveText(
      'Los datos guardados en este navegador se han borrado o sustituido fuera de esta ventana (por ejemplo, al borrar los datos del sitio). Lo que ves aún está en esta ventana: haz una copia ahora y guárdala. Después recarga y tráela en Copias › «Traer una copia»: con «Reemplazar» si la app sale vacía, o con «Fusionar» si ya tiene algo.',
    )
    await expect(aviso).not.toContainText('pestaña')
    // Lo que pasó sale dentro del aviso, al principio (sin repetir lo que explica), no abajo tapando sus botones.
    await avisoIncidenciaALaVista(page, 'No se guardó.')
    await expect(page).toHaveURL(direccionDe('nueva'))

    // La copia se hace con lo que la pestaña aún tiene en memoria.
    const [descarga] = await Promise.all([page.waitForEvent('download'), aviso.getByRole('button', { name: 'Hacer una copia' }).click()])
    const copia = await readFile(await descarga.path(), 'utf8')
    expect(copia).toContain('guardado antes de borrar')
    // Lo dice dentro del aviso, antes de «Recargar» (abajo, en un teléfono, taparía sus botones).
    await expect(aviso.locator('.avisos-incidencia')).toContainText(`Copia descargada: ${descarga.suggestedFilename()}.`)

    // Ya hay copia de lo que se ve: «Recargar» recarga sin preguntar. La app sale vacía (los datos se borraron de
    // verdad); lo escrito en el formulario sigue.
    await aviso.getByRole('button', { name: 'Recargar' }).click()
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue(cita)
    await expect(page.locator('.aviso-incidencia')).toHaveCount(0)
    await expect(await terminosDeInicio(page)).toHaveCount(0)

    // Esa copia, importada con «Reemplazar», lo devuelve todo; y lo escrito ya se puede guardar.
    await elegirCopia(page, copia, descarga.suggestedFilename())
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(page.locator('.informe')).toContainText('Datos reemplazados')
    await expect(await terminosDeInicio(page)).toHaveText(['guardado antes de borrar'])
    await irA(page, 'nueva')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue(cita)
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(await terminosDeInicio(page)).toHaveText(['escrito después de borrar', 'guardado antes de borrar'])
  })

  test('si el navegador permite enviar archivos, el aviso también ofrece «Enviar o guardar en Archivos», antes de «Recargar»', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page, { termino: 'guardado antes de borrar' })
    const aviso = await borrarDatosDelSitio(page)

    // «Hacer una copia» es el principal; después, «Enviar o guardar en Archivos» con su ayuda, y al final «Recargar».
    await expect(aviso.getByRole('button')).toHaveText(['Hacer una copia', 'Enviar o guardar en Archivos', 'Recargar'])
    await expect(aviso.getByRole('button', { name: 'Hacer una copia' })).toHaveClass(/\bprimario\b/)
    expect(await aviso.locator('button, .ayuda').allTextContents()).toEqual([
      'Hacer una copia',
      'Enviar o guardar en Archivos',
      'En iPhone o iPad con la app instalada, usa «Enviar o guardar en Archivos» y elige «Guardar en Archivos».',
      'Recargar',
    ])

    // Envía lo que la pestaña aún tiene en memoria, preparado antes del toque.
    await aviso.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    await expect(aviso.locator('.avisos-incidencia')).toContainText(/Copia enviada o guardada: glosario-\d{4}-\d{2}-\d{2}\.json\./)
    const [envio] = await compartidos(page)
    expect(envio!.dentroDelClic).toBe(true)
    expect(envio!.texto).toContain('guardado antes de borrar')
  })

  test('«Recargar» pregunta antes si aún no se ha hecho una copia de lo que se ve, y deja hacerla en el mismo diálogo', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page, { termino: 'guardado antes de borrar' })
    // Una copia de antes de que desaparecieran los datos no cuenta: el aviso pide hacerla ahora.
    await descargarCopia(page)
    const aviso = await borrarDatosDelSitio(page)
    await page.evaluate(() => ((window as unknown as { sinRecargar: boolean }).sinRecargar = true))
    const sinRecargar = () => page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar === true)

    await aviso.getByRole('button', { name: 'Recargar' }).click()
    const dialogo = page.getByRole('dialog', { name: '¿Recargar sin guardar una copia?' })
    await expect(dialogo).toContainText('Si recargas sin guardar antes una copia, lo que ves se perderá')
    await expect(dialogo.getByRole('button')).toHaveText(['Hacer una copia', 'Enviar o guardar en Archivos', 'Recargar', 'Cancelar'])
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(await sinRecargar()).toBe(true)
    await expect(aviso).toBeVisible()

    // Otra vez: la copia se envía desde el propio diálogo (el mensaje sale en él) y después se recarga.
    await aviso.getByRole('button', { name: 'Recargar' }).click()
    await dialogo.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    await expect(dialogo.locator('.aviso-exito')).toContainText(/Copia enviada o guardada: glosario-\d{4}-\d{2}-\d{2}\.json\./)
    await expect(aviso.locator('.avisos-incidencia')).toBeEmpty()
    const [envio] = await compartidos(page)
    expect(envio!.texto).toContain('guardado antes de borrar')
    expect(await sinRecargar()).toBe(true)
    await Promise.all([page.waitForEvent('load'), dialogo.getByRole('button', { name: 'Recargar' }).click()])
    expect(await sinRecargar()).toBe(false)
    await expect(page.locator('.aviso-incidencia')).toHaveCount(0)
  })

  test('si después otra pestaña abre una versión más nueva, el aviso sigue ofreciendo la copia y «Recargar» sigue preguntando', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page, { termino: 'guardado antes de borrar' })
    const aviso = await borrarDatosDelSitio(page)
    await page.evaluate(() => ((window as unknown as { sinRecargar: boolean }).sinRecargar = true))

    // Lo que se ve sigue siendo lo único que queda: el aviso no se cambia por el de «La app se actualizó…».
    await simularVersionNueva(page)
    await expect(aviso).toContainText('Los datos guardados en este navegador se han borrado o sustituido')
    await expect(aviso).not.toContainText('La app se actualizó')
    await expect(aviso.getByRole('button')).toHaveText(['Hacer una copia', 'Enviar o guardar en Archivos', 'Recargar'])
    await aviso.getByRole('button', { name: 'Recargar' }).click()
    const dialogo = page.getByRole('dialog', { name: '¿Recargar sin guardar una copia?' })
    await expect(dialogo).toBeVisible()
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar === true)).toBe(true)
  })

  test('si antes de que lo note otra pestaña con una versión más nueva crea la base de nuevo, el aviso es el de los datos borrados', async ({ page }) => {
    await crearDocumentada(page, { termino: 'guardado antes de borrar' })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'indexeddb' })
    // «Otra pestaña» con una versión más nueva de la app (la 2 de la estructura; para la base, la 20): la base ya no
    // existe (esta pestaña aún no la ha vuelto a abrir), así que la crea de nuevo, vacía.
    expect(await crearBaseConVersionNueva(page)).toBe(0)

    await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito después de borrar', obra: 'Segundo Tratado Inventado', cita: 'Cita inventada escrita después de borrar.' })
    await guardar(page)
    // Lo que se ve es lo único que queda: el aviso es el de los datos borrados, con la copia, y no el de recargar sin más.
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText('Los datos guardados en este navegador se han borrado o sustituido')
    await expect(aviso).not.toContainText('La app se actualizó')
    await expect(aviso).toHaveAttribute('data-incidencia', 'datos-desaparecidos')
    await avisoIncidenciaALaVista(page, 'No se guardó.')

    // «Recargar» pregunta antes, y la copia que se hace en el diálogo lleva lo que se veía.
    await page.evaluate(() => ((window as unknown as { sinRecargar: boolean }).sinRecargar = true))
    await aviso.getByRole('button', { name: 'Recargar' }).click()
    const dialogo = page.getByRole('dialog', { name: '¿Recargar sin guardar una copia?' })
    await expect(dialogo).toBeVisible()
    const [descarga] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: 'Hacer una copia' }).click()])
    expect(await readFile(await descarga.path(), 'utf8')).toContain('guardado antes de borrar')
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar === true)).toBe(true)
  })

  test('el recordatorio de copia se quita (el aviso ya la pide) y, si lo descubre su botón, el foco pasa a ese aviso', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-03-02T10:00:00Z') })
    await crearDocumentada(page, { termino: 'guardado antes de borrar' })
    await page.clock.setSystemTime(new Date('2026-03-12T10:00:00Z'))
    await irA(page, 'borradores')
    const recordatorio = page.locator('.aviso-recordatorio')
    await expect(recordatorio).toBeVisible()
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'indexeddb' })

    const [descarga] = await Promise.all([page.waitForEvent('download'), recordatorio.getByRole('button', { name: 'Hacer una copia' }).click()])
    expect(await readFile(await descarga.path(), 'utf8')).toContain('guardado antes de borrar')
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toBeFocused()
    await expect(aviso.locator('.avisos-incidencia')).toContainText(`Copia descargada: ${descarga.suggestedFilename()}.`)
    // Un solo sitio para hacerla: dos avisos con el mismo botón no dicen cuál hay que atender. Tampoco vuelve al cambiar
    // de pantalla (como la fecha de esa copia no se puede anotar, seguiría pidiéndola).
    await expect(recordatorio).toHaveCount(0)
    await irA(page, 'ajustes')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
    await expect(recordatorio).toHaveCount(0)
    await expect(aviso).toBeVisible()
  })

  for (const forma of ['Hacer una copia', 'Enviar o guardar en Archivos'] as const) {
    test(`si es la copia («${forma}») lo que descubre que se borraron, cuenta como copia de lo que se ve`, async ({ page }) => {
      await simularCompartir(page, { aceptaJson: true })
      await crearDocumentada(page, { termino: 'guardado antes de borrar' })
      await irA(page, 'copias')
      await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
      // Como «Borrar datos del sitio» en los ajustes del navegador, con la app abierta: aún no lo ha notado.
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'indexeddb' })
      await expect(page.locator('.aviso-incidencia')).toHaveCount(0)

      // La copia lleva lo que se ve; al ir a anotar su fecha, la app descubre que los datos se borraron.
      const boton = page.locator('#contenido').getByRole('button', { name: forma })
      if (forma === 'Hacer una copia') {
        const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()])
        expect(await readFile(await descarga.path(), 'utf8')).toContain('guardado antes de borrar')
      } else {
        await boton.click()
        await expect.poll(async () => (await compartidos(page)).length).toBe(1)
        expect((await compartidos(page))[0]!.texto).toContain('guardado antes de borrar')
      }
      const aviso = page.locator('.aviso-incidencia')
      await expect(aviso).toContainText('Los datos guardados en este navegador se han borrado o sustituido')

      // Esa copia ya está hecha y lo lleva todo: se dice como cualquier otra (dentro del aviso, junto a sus botones de
      // copia), sin pedir que se haga…
      await expect(aviso.locator('.avisos-incidencia p')).toHaveText(
        /^Copia (descargada|enviada o guardada): glosario-\d{4}-\d{2}-\d{2}\.json\. Guárdala en un lugar de confianza \(no va cifrada\)\.$/,
      )
      await expect(page.locator('.aviso-error, .error-incidencia')).toHaveCount(0)
      // …y «Recargar» recarga sin preguntar.
      await page.evaluate(() => ((window as unknown as { sinRecargar: boolean }).sinRecargar = true))
      await Promise.all([page.waitForEvent('load'), aviso.getByRole('button', { name: 'Recargar' }).click()])
      expect(await page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar === true)).toBe(false)
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
  }
})

/**
 * Prepara el corte de iPhone y iPad al volver del segundo plano. Se instala antes de abrir la app,
 * porque la biblioteca de la base de datos guarda la función `transaction` al abrir la conexión.
 * Con `base`, solo se corta la conexión con esa base de datos (las instantáneas se guardan en otra).
 */
async function prepararCorte(page: Page, base: string | null = null): Promise<void> {
  await page.addInitScript((soloBase) => {
    const w = window as unknown as { intentos: number; fallosPendientes: number }
    const original = IDBDatabase.prototype.transaction
    w.intentos = 0
    w.fallosPendientes = 0
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
      if (soloBase !== null && this.name !== soloBase) return original.apply(this, args)
      w.intentos++
      if (w.fallosPendientes > 0) {
        w.fallosPendientes--
        throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError')
      }
      return original.apply(this, args)
    } as IDBDatabase['transaction']
  }, base)
}

/** Desde ahora, las siguientes `fallos` transacciones fallan con «Connection to Indexed Database server lost». */
const cortarConexion = (page: Page, fallos: number) =>
  page.evaluate((n) => {
    const w = window as unknown as { intentos: number; fallosPendientes: number }
    w.intentos = 0
    w.fallosPendientes = n
  }, fallos)

const intentos = (page: Page) => page.evaluate(() => (window as unknown as { intentos: number }).intentos)

/**
 * Retiene la base de las instantáneas (como otra pestaña con una escritura larga): una importación espera a poder
 * guardar su instantánea, como en un teléfono lento con muchos datos, hasta que se llama a soltarInstantaneas.
 */
function retenerInstantaneas(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((resolver, rechazar) => {
        const w = window as unknown as { soltarInstantaneas: boolean }
        w.soltarInstantaneas = false
        const peticion = indexedDB.open('glosario-espiritual-instantaneas')
        peticion.onerror = () => rechazar(peticion.error)
        peticion.onsuccess = () => {
          const bd = peticion.result
          const tx = bd.transaction(['instantaneas', 'contenidos'], 'readwrite')
          const almacen = tx.objectStore('instantaneas')
          const seguir = () => {
            if (!w.soltarInstantaneas) almacen.count().onsuccess = seguir
          }
          seguir()
          tx.oncomplete = () => bd.close()
          resolver()
        }
      }),
  )
}

const soltarInstantaneas = (page: Page) => page.evaluate(() => ((window as unknown as { soltarInstantaneas: boolean }).soltarInstantaneas = true))

test.describe('Se pierde la conexión con el almacenamiento (iPhone o iPad al volver del segundo plano)', () => {
  test('si se recupera al reintentar, guarda sin que se note', async ({ page }) => {
    const cita = 'Cita inventada guardada tras un corte breve.'
    await prepararCorte(page)
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'guardado tras un corte', cita })
    await cortarConexion(page, 1)
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${cita}»`)
    expect(await intentos(page)).toBeGreaterThan(1)
    await expect(page.locator('.aviso-incidencia')).toHaveCount(0)
  })

  test('si no se recupera, no guarda, ofrece «Recargar» y lo escrito sigue ahí al recargar', async ({ page }) => {
    const cita = 'Cita inventada escrita antes de perder la conexión.'
    await prepararCorte(page)
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito sin conexión con la base', cita })
    await cortarConexion(page, 1000)
    await guardar(page)
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText(
      'La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar»: lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva.',
    )
    // Lo que pasó sale dentro del aviso: tras cortarse la conexión, no se sabe si se llegó a guardar.
    await avisoIncidenciaALaVista(page, 'No se sabe si se llegó a guardar.')
    // Lo intentó más de una vez antes de rendirse, y no salió del formulario.
    expect(await intentos(page)).toBeGreaterThan(1)
    await expect(page).toHaveURL(direccionDe('nueva'))

    // Al recargar, la página nueva ya no tiene el corte: lo escrito sigue y se guarda bien.
    await aviso.getByRole('button', { name: 'Recargar' }).click()
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue(cita)
    await expect(page.locator('.aviso-incidencia')).toHaveCount(0)
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${cita}»`)
  })

  test('en Copias, si se pierde al importar, no asegura que no se importó nada: dice que no se sabe y qué hacer', async ({ page }) => {
    // La instantánea de antes de importar se guarda bien (va en otra base); lo que falla es guardar lo importado.
    await prepararCorte(page, 'glosario-espiritual')
    await elegirCopia(page, copiaConTerminos(['importado sin saber si llegó']))
    await cortarConexion(page, 1000)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
    const zona = page.locator('.zona-importacion')
    await expect(zona.getByRole('alert')).toHaveText(
      'No se sabe si se llegó a importar: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se importó y no lo querías, usa «Deshacer la última importación».',
    )
    // Lo que pasó recibe el foco (estaba en «Importando…») y ya no se está importando: se puede elegir otra copia.
    await expect(zona.getByRole('alert')).toBeFocused()
    await expect(zona).not.toHaveAttribute('aria-busy', 'true')
    await expect(zona.getByText('Importando…')).toHaveCount(0)
    await expect(page.locator('input[type="file"]')).toBeEnabled()
    expect(await intentos(page)).toBeGreaterThan(1)
    await expect(page.locator('.aviso-incidencia')).toContainText('La app perdió el acceso a los datos guardados en este navegador.')
  })

  // Lo mismo tras confirmar «Deshacer la última importación», «Restaurar» o «Unir»: puede que sí se hiciera.
  test('en Copias, si se pierde al deshacer la última importación, no asegura que no se deshizo: dice que no se sabe y qué hacer', async ({ page }) => {
    await prepararCorte(page, 'glosario-espiritual')
    await importarFusionando(page, copiaConTerminos(['importado antes del corte ficticio']))
    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    // La instantánea de antes de deshacer se guarda bien (va en otra base); lo que falla es guardar lo deshecho.
    await cortarConexion(page, 1000)
    await page.getByRole('dialog').getByRole('button', { name: 'Deshacer la importación' }).click()
    await expect(page.locator('.resultado-instantaneas').getByRole('alert')).toHaveText(
      'No se sabe si se llegó a deshacer la importación: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se deshizo y no lo querías, restaura la instantánea «Antes de deshacer la importación…».',
    )
    expect(await intentos(page)).toBeGreaterThan(1)
    await expect(page.locator('.aviso-incidencia')).toContainText('La app perdió el acceso a los datos guardados en este navegador.')
  })

  test('en Copias, si se pierde al restaurar una instantánea, no asegura que no se restauró: dice que no se sabe y qué hacer', async ({ page }) => {
    await prepararCorte(page, 'glosario-espiritual')
    await importarFusionando(page, copiaConTerminos(['importado antes del corte ficticio']))
    await abrirInstantaneas(page)
    await page.locator('.instantaneas li').getByRole('button', { name: /^Restaurar la instantánea del / }).click()
    await cortarConexion(page, 1000)
    await page.getByRole('dialog').getByRole('button', { name: 'Restaurar la instantánea' }).click()
    await expect(page.locator('.resultado-instantaneas').getByRole('alert')).toHaveText(
      'No se sabe si se llegó a restaurar la instantánea: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se restauró y no lo querías, restaura la instantánea «Antes de restaurar…», que se guardó justo antes.',
    )
    expect(await intentos(page)).toBeGreaterThan(1)
    await expect(page.locator('.aviso-incidencia')).toContainText('La app perdió el acceso a los datos guardados en este navegador.')
  })

  test('en Copias, si se pierde al unir duplicados, no asegura que no se unieron: lo dice en el aviso de arriba, con «Recargar»', async ({ page }) => {
    await prepararCorte(page, 'glosario-espiritual')
    await importarFusionando(page, copiaConAutoresDuplicados())
    const grupo = page.getByRole('group', { name: 'Autor: «Autora Ficticia». ¿Cuál se queda?' })
    await grupo.getByRole('button', { name: 'Unir «Autora Ficticia» (autores)' }).click()
    await cortarConexion(page, 1000)
    await page.getByRole('dialog').getByRole('button', { name: 'Unir' }).click()
    await avisoIncidenciaALaVista(
      page,
      'No se sabe si se llegaron a unir: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos antes de volver a intentarlo.',
    )
    expect(await intentos(page)).toBeGreaterThan(1)
  })

  test('una importación que falla mientras se escribe en otra pantalla no se lleva el foco del campo (el aviso lo dice igual)', async ({ page }) => {
    await prepararCorte(page, 'glosario-espiritual')
    await elegirCopia(page, copiaConTerminos(['importado mientras se escribe']))
    await retenerInstantaneas(page)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
    await expect(page.locator('.zona-importacion').getByText('Importando…')).toBeVisible()

    // Mientras se importa, se va a «Añadir definición» y se escribe.
    await irA(page, 'nueva')
    const termino = campo(page, 'termino').getByRole('combobox')
    await termino.click()
    await page.keyboard.type('obediencia ficticia')
    await expect(termino).toBeFocused()

    // La importación sigue y no puede guardar (se perdió la conexión): falla mientras se sigue escribiendo.
    await cortarConexion(page, 1000)
    await soltarInstantaneas(page)
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText('La app perdió el acceso a los datos guardados en este navegador.')
    await expect(aviso).toHaveAttribute('role', 'alert')
    await expect(aviso.locator('.error-incidencia')).toHaveText(
      'No se sabe si se llegó a importar: la app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar» y mira tus datos; si se importó y no lo querías, usa «Deshacer la última importación».',
    )
    // El foco sigue en el campo y lo que se escribe entra en él.
    await expect(termino).toBeFocused()
    await page.keyboard.type(' y algo más')
    await expect(termino).toHaveValue('obediencia ficticia y algo más')
  })

  test('en Copias (sin nada escrito), al descargar la copia, el aviso y su error no hablan de un formulario', async ({ page }) => {
    await prepararCorte(page)
    await crearDocumentada(page, { termino: 'término de la copia ficticio' })
    await irA(page, 'copias')
    await expect(page.getByRole('button', { name: 'Hacer una copia' })).toBeVisible()
    await cortarConexion(page, 1000)
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Hacer una copia' }).click()])
    const conexion =
      'La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar»: lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva.'
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso.locator('> p')).toHaveText(conexion)
    // La copia se descargó; lo que no se pudo es anotar su fecha.
    await expect(aviso.locator('.error-incidencia')).toHaveText(
      `Copia descargada: ${descarga.suggestedFilename()}. Guárdala en un lugar de confianza (no va cifrada). No se pudo anotar la fecha de la copia: ${conexion}`,
    )
  })

  test('en Copias, si no se pueden leer las instantáneas, lo dice sin hablar del formulario', async ({ page }) => {
    await prepararCorte(page, 'glosario-espiritual-instantaneas')
    await irA(page, 'inicio')
    await cortarConexion(page, 1000)
    await irA(page, 'copias')
    await expect(page.locator('.zona-instantaneas')).toHaveText(
      'No se pudieron leer las instantáneas. La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar».',
    )
  })

  test('si la conexión vuelve sola, al guardar bien se quita el aviso', async ({ page }) => {
    const cita = 'Cita inventada guardada cuando volvió la conexión.'
    await prepararCorte(page)
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'guardado cuando volvió la conexión', cita })
    await cortarConexion(page, 1000)
    await guardar(page)
    await expect(page.locator('.aviso-incidencia')).toContainText('La app perdió el acceso a los datos guardados en este navegador.')
    await cortarConexion(page, 0)
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${cita}»`)
    await expect(page.locator('.aviso-incidencia')).toHaveCount(0)
  })
})

test.describe('Al arrancar', () => {
  test('si otra pestaña (suspendida) impide terminar de actualizar los datos, se explica qué hacer y sigue sola al cerrarse', async ({ page }) => {
    await page.addInitScript(() => {
      // Como una pestaña suspendida con una versión anterior: tiene la base abierta y no atiende el aviso de cerrarla.
      const r = indexedDB.open('glosario-espiritual', 5)
      r.onsuccess = () => {
        ;(window as unknown as { suspendida: IDBDatabase }).suspendida = r.result
      }
    })
    await irA(page, 'inicio')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falta un paso para terminar de actualizar')
    await expect(page.locator('#contenido')).toContainText('deben cerrarse las otras pestañas o ventanas donde la tengas abierta')
    await expect(page.getByRole('button', { name: 'Recargar' })).toBeVisible()
    await page.evaluate(() => (window as unknown as { suspendida: IDBDatabase }).suspendida.close())
    await expect(page.locator('.nav')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Falta un paso para terminar de actualizar' })).toHaveCount(0)
  })
})
