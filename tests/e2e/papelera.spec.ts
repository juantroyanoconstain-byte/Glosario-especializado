/**
 * La papelera: con qué se fue cada cosa, qué vuelve al restaurarla, lo que está en ella pero se sigue viendo porque algo lo usa, y lo que se
 * quita al vaciarla. Los datos son ficticios (ver papeleraConDeTodo).
 */
import { expect, test, type Page } from '@playwright/test'
import { copiaDe, PAPELERA, papeleraConDeTodo } from './aparatos'
import { importarFusionando, irA, nombresEnLaLista } from './ayudas'

const fila = (page: Page, texto: string) => page.locator('.lista-papelera li', { hasText: texto })
const apartado = (page: Page, titulo: string) => page.locator('.vista-papelera .tramo').filter({ has: page.getByRole('heading', { level: 2, name: titulo, exact: true }) })
const EN_USO = 'En la papelera, pero en uso'
const deMas = (page: Page) => page.locator('.vista-mas .enlace-fila').filter({ hasText: 'Papelera' })
const mensaje = (page: Page) => page.locator('.avisos .aviso-exito p').last()

async function abrirPapelera(page: Page): Promise<void> {
  await importarFusionando(page, await copiaDe(papeleraConDeTodo()))
  await irA(page, 'papelera')
}

test('dice con qué se fue cada cosa; aparte, lo que sigue en uso y por qué; y «Más» lo cuenta por separado', async ({ page }) => {
  await abrirPapelera(page)
  await expect(page.locator('.vista-papelera h2')).toHaveText(['Términos', 'Definiciones', 'Documentos', 'Ediciones', EN_USO])
  await expect(page.getByText('6 elementos, y 2 en uso', { exact: true })).toBeVisible()
  // La definición que se borró sola no dice con qué: solo cuándo.
  await expect(fila(page, 'Una cita inventada del monte.').locator('.ayuda')).toHaveText('Tratado Inventado de Pruebas, cap. 2 · se borró hace 8 días')
  await expect(fila(page, 'Otra cita inventada de la isla.').locator('.ayuda')).toHaveText(
    `Tratado Inventado de Pruebas, cap. 2 · se borró hace 10 días, con su término «${PAPELERA.conSusDefiniciones}»`,
  )
  await expect(fila(page, PAPELERA.edicion).locator('.ayuda')).toHaveText(`de «${PAPELERA.documento}» · se borró hace 9 días, con su documento «${PAPELERA.documento}»`)

  const enUso = apartado(page, EN_USO).locator('li')
  await expect(enUso).toHaveCount(2)
  await expect(enUso.nth(0)).toContainText(
    `El término «${PAPELERA.enUso}» se vació de la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.`,
  )
  await expect(enUso.nth(1)).toContainText(
    `El documento «${PAPELERA.documentoEnUso}» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.`,
  )

  await irA(page, 'mas')
  await expect(deMas(page).locator('b')).toHaveText('6')
  await expect(deMas(page)).toContainText('y 2 en uso')
})

test('restaurar pregunta solo si vuelve algo más, y lo nombra', async ({ page }) => {
  await abrirPapelera(page)
  const dialogo = page.getByRole('dialog')

  // Un término, con sus definiciones. Si se cancela, no pasa nada.
  const elTermino = page.getByRole('button', { name: `Restaurar «${PAPELERA.conSusDefiniciones}»` })
  await elTermino.click()
  await expect(dialogo).toHaveAccessibleName(`¿Restaurar el término «${PAPELERA.conSusDefiniciones}»?`)
  await expect(dialogo).toContainText('Vuelven también 2 definiciones:')
  await expect(dialogo.getByRole('listitem')).toHaveCount(2)
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await expect(elTermino).toBeFocused()

  // Una de sus definiciones: hace falta el término, que se ve sin volver del todo.
  await fila(page, 'Otra cita inventada de la isla.').getByRole('button').click()
  await expect(dialogo).toContainText(`También volverá a verse el término «${PAPELERA.conSusDefiniciones}», porque hace falta.`)
  await dialogo.getByRole('button', { name: 'Restaurar' }).click()
  await expect(page.getByText('4 elementos, y 3 en uso', { exact: true })).toBeVisible()
  await expect(apartado(page, EN_USO).locator('li')).toHaveCount(3)

  // Una definición de un término que sigue ahí: vuelve ella sola, y no se pregunta nada.
  await fila(page, 'Una cita inventada del monte.').getByRole('button').click()
  await expect(mensaje(page)).toHaveText('Restaurado.')
  await expect(page.getByText('3 elementos, y 3 en uso', { exact: true })).toBeVisible()

  // Y lo que estaba en uso, al restaurarlo, deja de estar en la papelera.
  await page.getByRole('button', { name: `Restaurar «${PAPELERA.enUso}»` }).click()
  await expect(page.getByText('3 elementos, y 2 en uso', { exact: true })).toBeVisible()
  await expect(fila(page, PAPELERA.enUso)).toHaveCount(0)
})

test('vaciar quita lo que enseña y nombra lo que se queda, que sigue en el glosario y en su apartado', async ({ page }) => {
  await abrirPapelera(page)
  await page.getByRole('button', { name: 'Vaciar la papelera' }).click()
  const dialogo = page.getByRole('dialog', { name: '¿Vaciar la papelera?' })
  await expect(dialogo).toContainText('Dejarán de verse 6 elementos, aquí y en tus otros aparatos cuando les pases la copia. No se podrán restaurar desde la papelera.')
  await expect(dialogo).toContainText(`Se quedan, porque están en uso: el término «${PAPELERA.enUso}» y el documento «${PAPELERA.documentoEnUso}».`)
  await dialogo.getByRole('button', { name: 'Vaciar la papelera' }).click()
  await expect(mensaje(page)).toHaveText('Papelera vaciada: 6 elementos ya no se ven.')

  const soloEnUso = async () => {
    await expect(page.locator('.vista-papelera h2')).toHaveText([EN_USO])
    await expect(page.locator('.lista-papelera li')).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Vaciar la papelera' })).toHaveCount(0)
    await expect(page.getByText('La papelera está vacía')).toHaveCount(0)
  }
  await soloEnUso()
  await page.reload()
  await soloEnUso()
  await irA(page, 'mas')
  await expect(deMas(page).locator('b')).toHaveCount(0)
  await expect(deMas(page)).toContainText('2 en uso')
  await irA(page, 'glosario')
  await expect(nombresEnLaLista(page).filter({ hasText: PAPELERA.enUso })).toHaveCount(1)
})

test('si mientras se lee la pregunta otra pestaña cambia algo, no se hace nada y se vuelve a preguntar con lo de ahora', async ({ page, context }) => {
  await abrirPapelera(page)
  await page.getByRole('button', { name: 'Vaciar la papelera' }).click()
  const dialogo = page.getByRole('dialog', { name: '¿Vaciar la papelera?' })
  await expect(dialogo).toContainText('Dejarán de verse 6 elementos')

  const otra = await context.newPage()
  await irA(otra, 'papelera')
  await fila(otra, 'Una cita inventada del monte.').getByRole('button').click()
  await expect(otra.getByText('5 elementos, y 2 en uso', { exact: true })).toBeVisible()

  await dialogo.getByRole('button', { name: 'Vaciar la papelera' }).click()
  await expect(dialogo).toContainText('Mientras leías esto, algo cambió en tus datos y no se ha hecho nada. Así quedaría ahora:')
  await expect(dialogo).toContainText('Dejarán de verse 5 elementos')
  await dialogo.getByRole('button', { name: 'Vaciar la papelera' }).click()
  await expect(mensaje(page)).toHaveText('Papelera vaciada: 5 elementos ya no se ven.')
  // Lo que se restauró en la otra pestaña no se ha perdido.
  await irA(page, 'glosario')
  await expect(nombresEnLaLista(page).filter({ hasText: PAPELERA.conUnaMenos })).toHaveCount(1)
})

test('con el teclado: tras restaurar se sigue en la siguiente, y tras vaciar, arriba', async ({ page }) => {
  await abrirPapelera(page)
  await fila(page, 'Una cita inventada del monte.').getByRole('button').focus()
  await page.keyboard.press('Enter')
  await expect(fila(page, 'Una cita inventada del monte.')).toHaveCount(0)
  expect(await page.evaluate(() => document.activeElement?.closest('.lista-papelera li') !== null)).toBe(true)

  await page.getByRole('button', { name: 'Vaciar la papelera' }).focus()
  await page.keyboard.press('Enter')
  // En lo que quita algo, el foco va a «Cancelar».
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(mensaje(page)).toHaveText('Papelera vaciada: 5 elementos ya no se ven.')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})
