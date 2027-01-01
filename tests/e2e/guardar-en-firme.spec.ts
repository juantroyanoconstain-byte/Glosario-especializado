/**
 * Que el navegador de verdad hace caso cuando la app le pide que lo guardado llegue al disco (EN_FIRME, en src/datos/bd.ts): cada escritura
 * dice cómo se va a hacer. Los datos son ficticios.
 */
import { expect, test } from '@playwright/test'
import { NOMBRE_BD } from '../../src/datos/bd'
import { nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { crearDocumentada, importarFusionando } from './ayudas'
import { copiaParaEditar } from './sinteticos'

test('lo que se guarda va al disco en el acto: los datos, lo que se está escribiendo y las instantáneas', async ({ page }) => {
  await page.addInitScript(() => {
    const escrituras: [string, string][] = []
    const deVerdad = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (...que) {
      const transaccion = deVerdad.apply(this, que)
      if (transaccion.mode === 'readwrite') escrituras.push([this.name, transaccion.durability])
      return transaccion
    }
    Object.assign(window, { escrituras })
  })
  await crearDocumentada(page)
  await importarFusionando(page, copiaParaEditar())
  const escrituras = await page.evaluate(() => (window as unknown as { escrituras: [string, string][] }).escrituras)
  expect(new Set(escrituras.map(([base]) => base))).toEqual(new Set([NOMBRE_BD, nombreBaseInstantaneas(NOMBRE_BD)]))
  expect(escrituras.filter(([, como]) => como !== 'strict')).toEqual([])
})
