import { expect, test } from '@playwright/test'
import { crearDocumentada, descargarCopia, elegirCopia, FICTICIA, guardar, guardarComoBorrador, rellenarDefinicion, sinFecha } from './ayudas'

test.describe('Criterio 7 (parte): copias', () => {
  test('la copia se llama glosario-AAAA-MM-DD.json y anota la fecha de la última copia', async ({ page }) => {
    await crearDocumentada(page)
    const { descarga, texto } = await descargarCopia(page)
    expect(descarga.suggestedFilename()).toMatch(/^glosario-\d{4}-\d{2}-\d{2}\.json$/)
    const copia = JSON.parse(texto)
    expect(copia).toMatchObject({ formato: 'glosario-espiritual', schemaVersion: 1 })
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
    await expect(pa).toHaveURL(/#\/termino\//)
    await rellenarDefinicion(pa, { termino: 'término en borrador', cita: 'Borrador ficticio.' })
    await guardarComoBorrador(pa)
    await expect(pa).toHaveURL(/#\/borradores$/)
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

    await pb.goto('#/')
    await expect(pb.locator('.lista-terminos a')).toHaveText(['humildad', 'oración', FICTICIA.termino])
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
    await expect(dialogo.getByRole('button', { name: 'Descargar copia de lo actual' })).toBeVisible()
    await dialogo.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(pb.locator('.informe')).toContainText('Datos reemplazados')
    await pb.goto('#/')
    await expect(pb.locator('.lista-terminos a')).toHaveText(['solo en la copia'])
    await a.close()
    await b.close()
  })
})
