/**
 * Si el glosario no se puede abrir al arrancar, pero lo guardado se puede leer, se ofrece una copia: así no hay que esperar a que se arregle
 * para tener a salvo lo suyo. Los datos son los congelados de la 1.0.0 (tests/datos/v1), ficticios.
 */
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { NOMBRE_BD } from '../../src/datos/bd'
import { basesV1, copiaV1, leerBases, ponerLoDeLaV1 } from '../datos/v1/cargar'
import { leerCopia as leerCopia100 } from '../datos/v1/codigo/datos/copias'
import { compartidos, importarFusionando, irA, liberarEspacio, nombresEnLaLista, simularCompartir, sinEspacioParaLaInstantanea } from './ayudas'

const enOrden = (datos: object) =>
  Object.fromEntries(Object.entries(datos as Record<string, { id: string }[]>).map(([t, filas]) => [t, [...filas].sort((a, b) => (a.id < b.id ? -1 : 1))]))

const guardar = (page: Page) => page.getByRole('button', { name: 'Guardar una copia', exact: true })

test('al actualizar desde la 1.0.0 no cabe la instantánea: no se toca nada, se puede guardar una copia que lee la 1.0.0 y se trae en otro aparato, y con espacio se abre', async ({
  page,
  browser,
}) => {
  await ponerLoDeLaV1(page)
  await sinEspacioParaLaInstantanea(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No se pudo abrir el glosario')
  await expect(page.locator('#contenido')).toContainText('No queda espacio en este aparato para abrir tus datos con seguridad, así que no se ha tocado nada.')
  await expect(page.locator('#contenido')).toContainText('No borres los datos del navegador: ahí está tu glosario.')
  // Aparece cuando ya se ha leído, y un lector de pantalla lo dice.
  await expect(page.locator('#contenido').getByRole('status')).toHaveText(/^Antes de nada, guarda una copiaTus datos siguen aquí y se pueden leer\./)

  const bajada = page.waitForEvent('download')
  await guardar(page).click()
  const archivo = await bajada
  expect(archivo.suggestedFilename()).toMatch(/^glosario-\d{4}-\d{2}-\d{2}\.json$/)
  await expect(page.locator('.avisos .aviso-exito p')).toHaveText(`Copia descargada: ${archivo.suggestedFilename()}. Guárdala en un lugar de confianza (no va cifrada).`)

  // La lee la 1.0.0, con todo.
  const texto = await readFile(await archivo.path(), 'utf8')
  const enLa1 = leerCopia100(texto)
  expect(enLa1.ok && enOrden(enLa1.copia.datos)).toEqual(enOrden(copiaV1().datos))

  // Y esta, en otro aparato.
  const otro = await (await browser.newContext({ locale: 'es-ES' })).newPage()
  await importarFusionando(otro, texto)
  await irA(otro, 'glosario')
  const nombres = await nombresEnLaLista(otro).allTextContents()
  expect(nombres).toContain('palabra ficticia')
  await otro.context().close()

  // Aquí sigue todo como estaba; y en cuanto hay sitio, se abre.
  const deLosDatos = (bases: { nombre: string }[]) => bases.filter((b) => b.nombre === NOMBRE_BD)
  expect(deLosDatos((await page.evaluate(leerBases as () => Promise<never>)) as { nombre: string }[])).toEqual(deLosDatos(basesV1()))
  await liberarEspacio(page)
  await page.getByRole('button', { name: 'Recargar' }).click()
  await irA(page, 'glosario')
  await expect(nombresEnLaLista(page)).toHaveText(nombres)
})

test('si el navegador deja enviar el archivo, también desde ahí, dentro del toque', async ({ page }) => {
  await simularCompartir(page, { aceptaJson: false })
  await ponerLoDeLaV1(page)
  await sinEspacioParaLaInstantanea(page)
  await page.goto('./')
  await expect(guardar(page)).toBeVisible()
  await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
  await expect(page.locator('.avisos .aviso-exito p')).toContainText('Copia enviada o guardada: glosario-')
  const [enviado] = await compartidos(page)
  expect(enviado).toMatchObject({ tipo: 'text/plain', dentroDelClic: true })
  const leida = leerCopia100(enviado!.texto)
  expect(leida.ok && enOrden(leida.copia.datos)).toEqual(enOrden(copiaV1().datos))
})

test('si lo guardado tampoco se puede leer, no se ofrece ninguna copia: solo «Recargar»', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { intentos: number }
    w.intentos = 0
    IDBFactory.prototype.open = () => {
      w.intentos++
      throw new DOMException('fallo ficticio', 'UnknownError')
    }
  })
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No se pudo abrir el glosario')
  // Ya se ha intentado leer (es lo segundo que se prueba), y se ha pintado lo que saliera.
  await expect.poll(() => page.evaluate(() => (window as unknown as { intentos: number }).intentos)).toBeGreaterThan(1)
  await page.evaluate(() => new Promise((ya) => requestAnimationFrame(() => setTimeout(ya))))
  await expect(page.getByRole('button')).toHaveText(['Recargar'])
  await expect(page.locator('#contenido')).not.toContainText('copia')
})
