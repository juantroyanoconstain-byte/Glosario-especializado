/**
 * Lo que se pregunta antes de juntar una copia: si alguien la ha cambiado a mano, y si uno de los aparatos tiene mal la hora. Los datos son
 * ficticios.
 */
import { expect, test, type Page } from '@playwright/test'
import { copiaDe, deLosDosAparatos } from './aparatos'
import { direccionDe, elegirCopia, irA, nombresEnLaLista } from './ayudas'

const HORA = 60 * 60 * 1000
const fusionar = (page: Page) => page.getByRole('button', { name: 'Fusionar con mis datos' })
const pregunta = (page: Page) => page.getByRole('dialog', { name: '¿Juntar esta copia con lo que ya tienes?' })
const TOCADA = 'Este archivo se ha dañado, o alguien lo ha cambiado a mano: lo que trae no es lo que la app escribió en él. Si tienes otra copia, trae mejor esa.'

/** Alguien ha abierto el archivo y ha cambiado una palabra. */
const tocadaAMano = async () => (await copiaDe(deLosDosAparatos())).replace('monte ficticio', 'monte retocado')

test('una copia que alguien ha cambiado a mano: se dice, se pregunta antes de juntarla y, si se cancela, no se trae nada', async ({ page }) => {
  await elegirCopia(page, await tocadaAMano())
  await expect(page.locator('.resumen-copia')).toContainText('No está como la hizo la app')

  await fusionar(page).click()
  await expect(pregunta(page)).toContainText(TOCADA)
  // Si se pulsa Intro sin leer, no se junta.
  await expect(pregunta(page).getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(pregunta(page)).toHaveCount(0)
  await expect(fusionar(page)).toBeFocused()
  await expect(page.locator('.informe')).toHaveCount(0)

  // «Quedarte solo con la copia» también lo dice, antes que nada.
  await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
  const reemplazar = page.getByRole('dialog', { name: '¿Reemplazar todos tus datos?' })
  await expect(reemplazar.locator('p').first()).toHaveText(TOCADA)
  await reemplazar.getByRole('button', { name: 'Cancelar' }).click()

  // No se rechaza: puede ser la única que quede.
  await fusionar(page).click()
  await pregunta(page).getByRole('button', { name: 'Seguir' }).click()
  await expect(page.locator('.informe')).toContainText('Fusión terminada')
  await irA(page, 'glosario')
  await expect(nombresEnLaLista(page)).toHaveText(['isla de mentira', 'lago inventado', 'monte retocado'])
})

test('una copia de un aparato con la hora adelantada: se dice qué hora es en cada uno, y se puede dejar para luego', async ({ page }) => {
  const adelantado = deLosDosAparatos()
  adelantado.hora = Date.now() + 26 * HORA
  await elegirCopia(page, await copiaDe(adelantado))
  await expect(page.locator('.resumen-copia')).not.toContainText('No está como la hizo la app')

  await fusionar(page).click()
  await expect(pregunta(page)).toContainText(
    /La hora de uno de tus aparatos no es buena: esta copia dice que se hizo el \d{1,2}-\d{1,2}-\d{4} a las \d{2}:\d{2}, y aquí (son las|es la) \d{2}:\d{2} del \d{1,2}-\d{1,2}-\d{4}\./,
  )
  await expect(pregunta(page)).toContainText('Ponla bien en el aparato que esté mal antes de seguir')
  await expect(pregunta(page)).not.toContainText('alguien lo ha cambiado a mano')
  await pregunta(page).getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.locator('.informe')).toHaveCount(0)

  // Quedarse solo con la copia no junta nada: ahí la hora da igual, y no se habla de ella.
  await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
  await expect(page.getByRole('dialog', { name: '¿Reemplazar todos tus datos?' })).not.toContainText('La hora de uno de tus aparatos')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()

  await fusionar(page).click()
  await pregunta(page).getByRole('button', { name: 'Seguir' }).click()
  await expect(page.locator('.informe')).toContainText('Fusión terminada')
  await expect(page).toHaveURL(direccionDe('copias'))
})
