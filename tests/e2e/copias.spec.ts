import { expect, test, type Page } from '@playwright/test'
import {
  crearDocumentada,
  descargarCopia,
  direccionDe,
  elegirCopia,
  EN_UNA_FICHA,
  FICTICIA,
  guardar,
  guardarComoBorrador,
  irA,
  nombresEnLaLista,
  rellenarDefinicion,
  sinFecha,
} from './ayudas'
import { copiaDe, papeleraConDeTodo } from './aparatos'
import { copiaConObraEnPapelera, copiaConTerminos } from './sinteticos'

/**
 * Otra conexión ocupa la base de datos de la app con una escritura que no termina hasta `soltarBase`: mientras,
 * lo que la app quiera guardar espera (como en un teléfono lento con muchos datos).
 */
function retenerBase(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((resolver, rechazar) => {
        const w = window as unknown as { soltarBase: boolean; otraPestanaGuarda: boolean }
        w.soltarBase = false
        w.otraPestanaGuarda = false
        const peticion = indexedDB.open('glosario-espiritual')
        peticion.onerror = () => rechazar(peticion.error)
        peticion.onsuccess = () => {
          const bd = peticion.result
          const tx = bd.transaction('ajustes', 'readwrite')
          const almacen = tx.objectStore('ajustes')
          const seguir = () => {
            if (!w.soltarBase) almacen.count().onsuccess = seguir
            else if (w.otraPestanaGuarda) {
              // Como si otra pestaña hubiera guardado algo mientras tanto: la revisión de los datos sube.
              const leida = almacen.get('revision')
              leida.onsuccess = () => almacen.put({ clave: 'revision', valor: ((leida.result as { valor?: number } | undefined)?.valor ?? 0) + 1 })
            }
          }
          seguir()
          tx.oncomplete = () => bd.close()
          resolver()
        }
      }),
  )
}

/** Suelta la base retenida. Con `otraPestanaGuarda`, antes sube la revisión, como si otra pestaña hubiera guardado. */
const soltarBase = (page: Page, { otraPestanaGuarda = false } = {}) =>
  page.evaluate((otra) => {
    const w = window as unknown as { soltarBase: boolean; otraPestanaGuarda: boolean }
    w.otraPestanaGuarda = otra
    w.soltarBase = true
  }, otraPestanaGuarda)

/** Elige la copia con un documento en la papelera (su informe lleva un aviso: se usa) y pulsa «Fusionar» con la base retenida. */
async function fusionarConLaBaseRetenida(page: Page): Promise<void> {
  await elegirCopia(page, copiaConObraEnPapelera(), 'obra-en-papelera.json')
  await retenerBase(page)
  await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
  await expect(page.locator('.zona-importacion').getByText('Importando…')).toBeVisible()
}

const AVISO_EN_USO =
  'El documento «Tratado Inventado de Pruebas» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.'

/** El mensaje breve si la fusión termina fuera de Copias: dice dónde está el informe. */
const TERMINADA_FUERA = 'Copia fusionada con tus datos. En Copias tienes el informe de lo que ha cambiado.'

/** Una copia con un término ficticio y sus propios identificadores (no choca con las de copiaConTerminos). */
function copiaAparte(nombre: string, prefijo: string): string {
  return copiaConTerminos([nombre]).replaceAll('prueba-', `${prefijo}-`)
}

/** Elige la copia, pulsa «Fusionar» y espera su informe. */
async function fusionarCopia(page: Page, texto: string, archivo: string): Promise<void> {
  await elegirCopia(page, texto, archivo)
  await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
  await expect(page.locator('.zona-importacion .informe')).toContainText('Fusión terminada')
}

/** Pulsa «Deshacer la última importación» y comprueba que el diálogo nombra `archivo` (sin «Ojo»: no hubo cambios después). */
async function pedirDeshacer(page: Page, archivo: string) {
  await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toContainText(`Tus datos volverán a estar exactamente como antes de importar «${archivo}».`)
  await expect(dialogo).not.toContainText('Ojo:')
  return dialogo
}

const OTRA_IMPORTACION =
  'No se deshizo nada. Mientras tanto se importó otra copia, así que la última importación ya es otra: mírala más arriba y, si quieres deshacerla, vuelve a pulsar «Deshacer la última importación».'

test.describe('Criterio 7 (parte): copias', () => {
  test('la copia se llama glosario-AAAA-MM-DD.json y anota la fecha de la última copia', async ({ page }) => {
    await crearDocumentada(page)
    const { descarga, texto } = await descargarCopia(page)
    expect(descarga.suggestedFilename()).toMatch(/^glosario-\d{4}-\d{2}-\d{2}\.json$/)
    const copia = JSON.parse(texto)
    expect(copia).toMatchObject({ formato: 'glosario-espiritual', schemaVersion: 2 })
    expect(copia.recuentos.definiciones).toBe(1)
    await expect(page.locator('.ultima-copia')).toContainText('Última copia:')
  })

  test('exportar e importar en otro «dispositivo» reproduce exactamente los datos', async ({ browser }) => {
    const a = await browser.newContext()
    const pa = await a.newPage()
    await crearDocumentada(pa)
    // Obra nueva del mismo autor: el autor se reutiliza.
    await crearDocumentada(pa, { termino: 'oración', obra: 'Segundo Tratado Inventado', cita: 'Otra cita inventada.' })
    // La misma obra que la primera: el formulario la reconoce y no vuelve a pedir sus datos.
    await rellenarDefinicion(pa, {
      termino: 'humildad',
      obra: FICTICIA.obra,
      cita: 'Tercera cita inventada.',
      localizacion: 'n. 3',
      url: 'https://ejemplo.invalid/tratado#n3',
    })
    await expect(pa.locator('[data-campo="obraRegistrada"]')).toContainText(FICTICIA.autor)
    await guardar(pa)
    await expect(pa).toHaveURL(EN_UNA_FICHA)
    await rellenarDefinicion(pa, { termino: 'término en borrador', cita: 'Borrador ficticio.' })
    await guardarComoBorrador(pa)
    await expect(pa).toHaveURL(direccionDe('borradores'))
    const { texto: copiaA } = await descargarCopia(pa)
    const datosA = JSON.parse(copiaA)
    expect(datosA.recuentos).toMatchObject({ terminos: 4, autores: 1, obras: 2, definiciones: 4 })

    const b = await browser.newContext()
    const pb = await b.newPage()
    await elegirCopia(pb, copiaA)
    await expect(pb.locator('.resumen-copia')).toContainText('4 términos')
    await expect(pb.locator('.resumen-copia')).toContainText('4 definiciones')
    await pb.getByRole('button', { name: 'Fusionar con mis datos' }).click()
    await expect(pb.locator('.informe')).toContainText('Fusión terminada')
    const { texto: copiaB } = await descargarCopia(pb)
    expect(sinFecha(copiaB)).toEqual(sinFecha(copiaA))

    await irA(pb, 'glosario')
    await expect(nombresEnLaLista(pb)).toHaveText(['humildad', 'oración', FICTICIA.termino])
    await a.close()
    await b.close()
  })

  test('un archivo dañado o de una versión futura se rechaza sin cambiar nada', async ({ page }) => {
    await crearDocumentada(page)
    const { texto: antes } = await descargarCopia(page)

    await elegirCopia(page, antes.slice(0, Math.floor(antes.length / 2)), 'cortado.json')
    await expect(page.getByRole('alert')).toContainText('No se importó nada')

    const futura = JSON.parse(antes)
    futura.schemaVersion = 99
    await elegirCopia(page, JSON.stringify(futura), 'futura.json')
    await expect(page.getByRole('alert')).toContainText('versión más nueva de la app')

    const conEnlacePeligroso = JSON.parse(antes)
    conEnlacePeligroso.datos.obras[0].url = 'javascript:alert(1)'
    await elegirCopia(page, JSON.stringify(conEnlacePeligroso), 'peligrosa.json')
    await expect(page.getByRole('alert')).toContainText('enlace no permitido')

    const { texto: despues } = await descargarCopia(page)
    expect(sinFecha(despues)).toEqual(sinFecha(antes))
  })

  test('una copia sin fecha, o con una fecha que no lo es (editada a mano), dice «Copia de fecha desconocida» y se puede importar', async ({ page }) => {
    const fecha = page.locator('.resumen-copia > p')
    // Tal como la hace la app: con la fecha y la hora.
    await elegirCopia(page, await copiaDe(papeleraConDeTodo()))
    await expect(fecha).toHaveText(/^Copia del \d{2}-\d{2}-\d{4} a las \d{2}:\d{2} \(versión pruebas de la app\)\.$/)
    // Como la hacía la versión anterior: además, dice que es de antes.
    const copia = JSON.parse(copiaConTerminos(['término con la fecha de la copia estropeada ficticio'])) as Record<string, unknown>
    const DE_ANTES = 'Es de antes de los últimos cambios de la app: se ha puesto al día al leerla.'
    await elegirCopia(page, JSON.stringify(copia))
    await expect(fecha).toHaveText(new RegExp(`^Copia del \\d{2}-\\d{2}-\\d{4} a las \\d{2}:\\d{2} \\(versión pruebas de la app\\)\\. ${DE_ANTES}$`))
    // Sin fecha ni versión.
    await elegirCopia(page, JSON.stringify({ ...copia, exportedAt: undefined, appVersion: undefined }))
    await expect(fecha).toHaveText(`Copia de fecha desconocida. ${DE_ANTES}`)
    // Con algo que no es una fecha: no se rechaza por eso.
    await elegirCopia(page, JSON.stringify({ ...copia, exportedAt: 'no es una fecha' }))
    await expect(fecha).toHaveText(`Copia de fecha desconocida (versión pruebas de la app). ${DE_ANTES}`)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
    await expect(page.locator('.informe')).toContainText('Fusión terminada')
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['término con la fecha de la copia estropeada ficticio'])
  })

  test('«Fusionar» pulsado dos veces seguidas importa una vez: mientras dura dice «Importando…» y no deja pulsar nada', async ({ page }) => {
    await elegirCopia(page, copiaConObraEnPapelera(), 'obra-en-papelera.json')
    await retenerBase(page)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).dblclick()
    const zona = page.locator('.zona-importacion')
    await expect(zona.getByText('Importando…')).toBeVisible()
    await expect(zona).toHaveAttribute('aria-busy', 'true')
    for (const nombre of ['Fusionar con mis datos', 'Reemplazar mis datos', 'Cancelar']) await expect(zona.getByRole('button', { name: nombre })).toBeDisabled()
    await expect(page.locator('input[type="file"]')).toBeDisabled()

    await soltarBase(page)
    // El informe es el de la importación que cambió los datos, con su aviso: no el de una segunda que ya no cambiaría nada.
    const informe = zona.locator('.informe')
    await expect(informe).toContainText('Fusión terminada: 4 nuevos')
    await expect(informe).toContainText(AVISO_EN_USO)
    await expect(informe).toBeFocused()
    await expect(zona).not.toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('input[type="file"]')).toBeEnabled()
    await expect(page.locator('.avisos')).toContainText('Copia fusionada con tus datos.')
    await expect(page.locator('.avisos')).not.toContainText('no cambiaba nada')
  })

  test('con el teclado, el foco pasa a «Importando…» mientras dura y después al informe', async ({ page }) => {
    await elegirCopia(page, copiaConObraEnPapelera(), 'obra-en-papelera.json')
    await retenerBase(page)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).press('Enter')
    await page.keyboard.press('Enter')
    const zona = page.locator('.zona-importacion')
    await expect(zona.getByText('Importando…')).toBeFocused()
    await soltarBase(page)
    await expect(zona.locator('.informe')).toContainText('Fusión terminada: 4 nuevos')
    await expect(zona.locator('.informe')).toBeFocused()
    await expect(page.locator('.avisos')).not.toContainText('no cambiaba nada')
  })

  test('«Reemplazar»: tras confirmar, dice «Importando…» y no deja pulsar nada; al terminar, el foco pasa al informe', async ({ page }) => {
    await elegirCopia(page, copiaConObraEnPapelera(), 'obra-en-papelera.json')
    await retenerBase(page)
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const zona = page.locator('.zona-importacion')
    await expect(zona.getByText('Importando…')).toBeFocused()
    await expect(zona).toHaveAttribute('aria-busy', 'true')
    for (const nombre of ['Fusionar con mis datos', 'Reemplazar mis datos', 'Cancelar']) await expect(zona.getByRole('button', { name: nombre })).toBeDisabled()
    await expect(page.locator('input[type="file"]')).toBeDisabled()
    await soltarBase(page)
    await expect(zona.locator('.informe')).toContainText('Datos reemplazados por los de la copia.')
    await expect(zona.locator('.informe')).toBeFocused()
    await expect(page.locator('input[type="file"]')).toBeEnabled()
  })

  test('si se sale de Copias mientras se importa y se vuelve, sigue diciendo «Importando…», no deja empezar otra y al terminar enseña su informe', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'inicio')
    await irA(page, 'copias')
    // La importación sigue (la base sigue retenida): la pantalla nueva lo dice y no deja elegir otra copia ni importar.
    const zona = page.locator('.zona-importacion')
    await expect(zona).toContainText('obra-en-papelera.json')
    await expect(zona.getByText('Importando…')).toBeVisible()
    await expect(zona).toHaveAttribute('aria-busy', 'true')
    for (const nombre of ['Fusionar con mis datos', 'Reemplazar mis datos', 'Cancelar']) await expect(zona.getByRole('button', { name: nombre })).toBeDisabled()
    await expect(page.locator('input[type="file"]')).toBeDisabled()

    await soltarBase(page)
    // Al terminar, su informe (con su aviso) sale en la pantalla nueva y recibe el foco.
    const informe = zona.locator('.informe')
    await expect(informe).toContainText('Fusión terminada: 4 nuevos')
    await expect(informe).toContainText(AVISO_EN_USO)
    await expect(informe).toBeFocused()
    await expect(zona).not.toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('input[type="file"]')).toBeEnabled()
    await expect(page.locator('.avisos')).toContainText('Copia fusionada con tus datos.')
    await expect(page.locator('.avisos')).not.toContainText('tienes el informe')
  })

  test('si termina mientras se está en otra pantalla, lo dice y su informe espera en Copias', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'inicio')
    await soltarBase(page)
    // El mensaje breve dice dónde está el informe…
    await expect(page.locator('.avisos .aviso-exito p')).toHaveText(TERMINADA_FUERA)
    // …y allí está, con su aviso.
    await irA(page, 'copias')
    const zona = page.locator('.zona-importacion')
    await expect(zona.locator('.informe')).toContainText('Fusión terminada: 4 nuevos')
    await expect(zona.locator('.informe')).toContainText(AVISO_EN_USO)
    await expect(page.locator('input[type="file"]')).toBeEnabled()
    // Ya se ha visto: como tras cualquier importación, al volver otra vez la zona está vacía.
    await irA(page, 'inicio')
    await irA(page, 'copias')
    await expect(zona).toBeEmpty()
  })

  test('si, antes de volver a ver el informe, se arregla lo que avisa, ya no lo avisa', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'papelera')
    await soltarBase(page)
    await page.getByRole('button', { name: 'Restaurar «Tratado Inventado de Pruebas»' }).click()
    await expect(page.locator('.avisos .aviso-exito p').last()).toHaveText('Restaurado.')
    await irA(page, 'copias')
    const informe = page.locator('.zona-importacion .informe')
    await expect(informe).toContainText('Fusión terminada: 4 nuevos')
    await expect(informe).toContainText('Lo nuevo')
    await expect(informe).not.toContainText('se sigue viendo')
  })

  test('si se recarga antes de volver a Copias, la importación sigue ahí y lo que cambió, también', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'inicio')
    await soltarBase(page)
    await expect(page.locator('.avisos .aviso-exito p')).toHaveText(TERMINADA_FUERA)
    await page.reload()
    await irA(page, 'copias')
    // El informe recién hecho solo estaba en la memoria de la página, pero se vuelve a hacer cuando se pide.
    await expect(page.locator('.zona-deshacer')).toContainText('Última importación: «obra-en-papelera.json», con «Fusionar»')
    await expect(page.locator('.zona-importacion')).toBeEmpty()
    await page.getByText('Qué cambió al importarla').click()
    await expect(page.locator('.que-cambio .informe')).toContainText(AVISO_EN_USO)
  })

  test('si falla mientras se está en otra pantalla, no pasa en silencio: lo dice, y en Copias se ve por qué', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'inicio')
    await soltarBase(page, { otraPestanaGuarda: true })
    const error =
      'No se importó nada. Mientras se guardaba, los datos cambiaron en otra pestaña o ventana, así que no se guardó nada. Ya ves los datos al día: vuelve a intentarlo.'
    await expect(page.locator('.avisos .aviso-error p')).toHaveText(error)
    await irA(page, 'copias')
    await expect(page.locator('.zona-importacion').getByRole('alert')).toHaveText(error)
    await expect(page.locator('input[type="file"]')).toBeEnabled()
  })

  test('si se sale y se vuelve varias veces mientras importa, siempre dice «Importando…» (una vez) y al final hay un solo informe y un solo mensaje', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    const zona = page.locator('.zona-importacion')
    for (const otra of ['inicio', 'borradores', 'papelera'] as const) {
      await irA(page, otra)
      await irA(page, 'copias')
      await expect(zona.getByText('Importando…')).toHaveCount(1)
      await expect(zona).toHaveAttribute('aria-busy', 'true')
      await expect(page.locator('input[type="file"]')).toBeDisabled()
      for (const nombre of ['Fusionar con mis datos', 'Reemplazar mis datos', 'Cancelar']) await expect(zona.getByRole('button', { name: nombre })).toBeDisabled()
    }
    await soltarBase(page)
    await expect(zona.locator('.informe')).toContainText('Fusión terminada: 4 nuevos')
    await expect(zona.locator('.informe')).toContainText(AVISO_EN_USO)
    await expect(zona.getByText('Importando…')).toHaveCount(0)
    await expect(page.locator('.avisos .aviso-exito')).toHaveCount(1)
    await expect(page.locator('.avisos .aviso-exito p')).toHaveText('Copia fusionada con tus datos.')
  })

  test('dos importaciones seguidas que terminan en otra pantalla: cada informe se ve una vez, y el segundo no es el primero', async ({ page }) => {
    const zona = page.locator('.zona-importacion')
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'inicio')
    await soltarBase(page)
    await expect(page.locator('.avisos .aviso-exito p')).toHaveText(TERMINADA_FUERA)
    await irA(page, 'copias')
    await expect(zona.locator('.informe')).toContainText('Fusión terminada: 4 nuevos')

    // La segunda, con otra copia (y otros identificadores), también termina en otra pantalla.
    await elegirCopia(page, copiaAparte('segundo término ficticio', 'segunda'), 'segunda.json')
    await retenerBase(page)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
    await expect(zona.getByText('Importando…')).toBeVisible()
    await irA(page, 'borradores')
    await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
    await soltarBase(page)
    await expect(page.locator('.avisos .aviso-exito p')).toHaveText(TERMINADA_FUERA)
    await irA(page, 'copias')
    await expect(zona.locator('.informe')).toContainText('Fusión terminada: 4 nuevos')
    await expect(zona.locator('.informe')).not.toContainText(AVISO_EN_USO)
    await irA(page, 'inicio')
    await irA(page, 'copias')
    await expect(zona).toBeEmpty()
  })

  test('si falla después de salir y volver, el error sale en Copias (y no además abajo), sin «Importando…», y se puede elegir otra copia', async ({ page }) => {
    const zona = page.locator('.zona-importacion')
    await fusionarConLaBaseRetenida(page)
    await irA(page, 'inicio')
    await irA(page, 'copias')
    await expect(zona.getByText('Importando…')).toBeVisible()
    await soltarBase(page, { otraPestanaGuarda: true })
    await expect(zona.getByRole('alert')).toHaveText(
      'No se importó nada. Mientras se guardaba, los datos cambiaron en otra pestaña o ventana, así que no se guardó nada. Ya ves los datos al día: vuelve a intentarlo.',
    )
    await expect(zona.getByText('Importando…')).toHaveCount(0)
    await expect(zona).not.toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('input[type="file"]')).toBeEnabled()
    await expect(page.locator('.avisos .aviso-error')).toHaveCount(0)
  })

  test('si se recarga mientras importa, nada se queda en «Importando…», y la importación no se hizo (ni a medias)', async ({ page }) => {
    await fusionarConLaBaseRetenida(page)
    await page.reload()
    await irA(page, 'copias')
    await expect(page.locator('.zona-importacion')).toBeEmpty()
    await expect(page.locator('input[type="file"]')).toBeEnabled()
    // Se cortó antes de guardar: los datos y la «última importación» se guardan juntos, así que no hay ninguna.
    await expect(page.locator('.zona-instantaneas')).toHaveText('Todavía no hay ninguna instantánea.')
    await expect(page.locator('.zona-deshacer')).toBeEmpty()
  })

  test('«Reemplazar» pide confirmación y deja exactamente lo de la copia', async ({ browser }) => {
    const a = await browser.newContext()
    const pa = await a.newPage()
    await crearDocumentada(pa, { termino: 'solo en la copia' })
    const { texto: copia } = await descargarCopia(pa)

    const b = await browser.newContext()
    const pb = await b.newPage()
    await crearDocumentada(pb, { termino: 'solo en este dispositivo' })
    await elegirCopia(pb, copia)
    await pb.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = pb.getByRole('dialog')
    await expect(dialogo).toContainText('¿Reemplazar todos tus datos?')
    await expect(dialogo.getByRole('button', { name: 'Hacer una copia de lo actual' })).toBeVisible()
    await dialogo.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(pb.locator('.informe')).toContainText('Datos reemplazados')
    await irA(pb, 'glosario')
    await expect(nombresEnLaLista(pb)).toHaveText(['solo en la copia'])
    await a.close()
    await b.close()
  })
})

test.describe('«Deshacer la última importación» deshace la que nombra el diálogo, o nada', () => {
  test('si se pide mientras se importa otra copia, al llegarle el turno no deshace esa: no deshace nada y dice por qué', async ({ page }) => {
    await fusionarCopia(page, copiaAparte('término de la copia A ficticio', 'a'), 'copia-a.json')
    await expect(page.locator('.zona-deshacer')).toContainText('Última importación: «copia-a.json»')

    // Otra importación (B), que tarda: mientras dice «Importando…», se pide deshacer la de A, la que nombra el diálogo.
    await elegirCopia(page, copiaAparte('término de la copia B ficticio', 'b'), 'copia-b.json')
    await retenerBase(page)
    await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
    await expect(page.locator('.zona-importacion').getByText('Importando…')).toBeVisible()
    const dialogo = await pedirDeshacer(page, 'copia-a.json')
    await dialogo.getByRole('button', { name: 'Deshacer la importación' }).click()
    await soltarBase(page)

    // Al terminar B, la última importación ya no es A: no se deshace nada (tampoco B) y se dice por qué.
    await expect(page.locator('.zona-importacion .informe')).toContainText('Fusión terminada')
    await expect(page.locator('.resultado-instantaneas').getByRole('alert')).toHaveText(OTRA_IMPORTACION)
    await expect(page.locator('.zona-deshacer')).toContainText('Última importación: «copia-b.json»')
    await expect(page.locator('.instantaneas li').first()).toContainText('Antes de importar «copia-b.json» (Fusionar)')
    await expect(page.locator('.avisos')).not.toContainText('Importación deshecha.')
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['término de la copia A ficticio', 'término de la copia B ficticio'])
  })

  test('si con el diálogo abierto otra pestaña importa otra copia, no deshace ninguna', async ({ context, page }) => {
    await fusionarCopia(page, copiaAparte('término de la copia A ficticio', 'a'), 'copia-a.json')
    const dialogo = await pedirDeshacer(page, 'copia-a.json')

    const otra = await context.newPage()
    await fusionarCopia(otra, copiaAparte('término de la copia B ficticio', 'b'), 'copia-b.json')
    // Esta pestaña se entera (detrás del diálogo ya se ve B), pero el diálogo nombra A.
    await expect(page.locator('.zona-deshacer')).toContainText('Última importación: «copia-b.json»')
    await dialogo.getByRole('button', { name: 'Deshacer la importación' }).click()

    await expect(page.locator('.resultado-instantaneas').getByRole('alert')).toHaveText(OTRA_IMPORTACION)
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['término de la copia A ficticio', 'término de la copia B ficticio'])
  })

  test('si con el diálogo abierto (sin «Ojo») otra pestaña cambia los datos, no deshace nada: no avisó de esos cambios', async ({ context, page }) => {
    await fusionarCopia(page, copiaAparte('término de la copia A ficticio', 'a'), 'copia-a.json')
    await expect(page.locator('.recuentos li').first()).toHaveText('1 término')
    const dialogo = await pedirDeshacer(page, 'copia-a.json')

    // Otra pestaña guarda una definición de otro término: esta se entera (detrás del diálogo ya cuenta 2 términos).
    const otra = await context.newPage()
    await crearDocumentada(otra, { obra: 'Tratado Inventado de Otra Pestaña', autor: 'Autora Ficticia de Otra Pestaña' })
    await expect(page.locator('.recuentos li').first()).toHaveText('2 términos')
    await expect(dialogo).not.toContainText('Ojo:')
    await dialogo.getByRole('button', { name: 'Deshacer la importación' }).click()

    await expect(page.locator('.resultado-instantaneas').getByRole('alert')).toHaveText(
      'No se deshizo nada. Mientras tanto cambiaron tus datos (quizá en otra pestaña o ventana), y deshacer la importación también desharía esos cambios. Si aun así quieres hacerlo, vuelve a pulsar «Deshacer la última importación».',
    )
    // Al volver a pulsarlo, el diálogo ya avisa de esos cambios.
    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await expect(page.getByRole('dialog')).toContainText('Ojo: después de importar hiciste otros cambios')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['término de la copia A ficticio', 'término de prueba'])
  })
})
