/** Una definición que está en varios términos: hoy llega así con una copia (desde el formulario, todavía no se le ponen más). */
import { expect, test, type Page } from '@playwright/test'
import { campo, direccionDe, enElMenuDe, guardar, irA } from './ayudas'
import { A_MEDIAS, devueltaASuTermino, dosPreferidas, dosTerminos, EN_LOS_DOS, SOLO_DEL_LAGO, traer } from './ayudas-varios'

test.beforeEach(async ({ page }) => {
  await page.goto('./')
})

const tarjeta = (page: Page, definicion: string) => page.locator(`.tarjeta[data-definicion="${definicion}"]`)
const aviso = (page: Page) => page.locator('.avisos')

/** Abre el «···» de una tarjeta y pulsa lo que diga eso. */
async function enSuMenu(page: Page, definicion: string, accion: string) {
  await tarjeta(page, definicion).getByRole('button', { name: /^Más acciones de / }).click()
  await page.getByRole('dialog').getByRole('button', { name: accion, exact: true }).click()
}

test('cada ficha dice en cuáles más está, y lleva a ellas', async ({ page }) => {
  const { lago, monte, compartida, sola } = await traer(page, dosTerminos())
  await irA(page, { termino: lago })
  await expect(tarjeta(page, compartida)).toContainText(`También en: monte ficticio.`)
  await expect(tarjeta(page, sola)).not.toContainText('También en')

  await tarjeta(page, compartida).getByRole('link', { name: 'monte ficticio' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('monte ficticio')
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await expect(tarjeta(page, compartida)).toContainText('También en: lago inventado.')
  await tarjeta(page, compartida).getByRole('link', { name: 'lago inventado' }).click()
  await expect(page).toHaveURL(direccionDe({ termino: 'lago-inventado' }))
  expect(monte).not.toBe(lago)
})

test('al editarla desde una ficha, el campo es ese término: los demás se dicen al lado y se quedan', async ({ page }) => {
  const { lago, monte, compartida } = await traer(page, dosTerminos())
  await irA(page, { termino: 'monte-ficticio' })
  await enElMenuDe(tarjeta(page, compartida), 'Editar')
  await expect(page).toHaveURL(direccionDe({ definicion: compartida, deTermino: monte }))
  const termino = campo(page, 'termino').getByRole('combobox')
  await expect(termino).toHaveValue('monte ficticio')
  await expect(campo(page, 'termino')).toContainText('Esta definición también está en «lago inventado»: ahí sigue, aunque aquí cambies el término.')

  // Cambiar otra cosa: sigue en los dos, con lo nuevo.
  await page.locator('details[data-seccion="mas"] summary').click()
  await campo(page, 'miNota').getByRole('textbox').fill('Una nota inventada')
  await guardar(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('monte ficticio')
  await expect(tarjeta(page, compartida)).toContainText('Una nota inventada')
  await expect(tarjeta(page, compartida)).toContainText('También en: lago inventado.')

  // Cambiar el término: solo se cambia ese.
  await enElMenuDe(tarjeta(page, compartida), 'Editar')
  await termino.fill('valle nuevo')
  await expect(campo(page, 'termino')).toContainText('Se creará el término nuevo «valle nuevo».')
  await guardar(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('valle nuevo')
  await expect(tarjeta(page, compartida)).toContainText('También en: lago inventado.')
  await irA(page, { termino: lago })
  await expect(tarjeta(page, compartida)).toContainText('También en: valle nuevo.')
  await expect(tarjeta(page, compartida)).toContainText('Una nota inventada')
  await irA(page, { termino: monte })
  await expect(page.locator('.tarjeta')).toHaveCount(0)
})

test('la preferida lo es de una ficha: en la otra no se marca', async ({ page }) => {
  const { lago, monte, autor, compartida, sola } = await traer(page, dosTerminos())
  await irA(page, { termino: lago })
  await enSuMenu(page, compartida, 'Marcar como preferida en «lago inventado»')
  await expect(aviso(page)).toContainText('Es la preferida en «lago inventado»: sale la primera.')
  await expect(tarjeta(page, compartida).locator('.marcas')).toContainText('preferida')

  await irA(page, { termino: monte })
  await expect(tarjeta(page, compartida).locator('.marcas')).not.toContainText('preferida')
  await enSuMenu(page, compartida, 'Marcar como preferida en «monte ficticio»')
  await expect(tarjeta(page, compartida).locator('.marcas')).toContainText('preferida')
  await enSuMenu(page, compartida, 'Quitar como preferida en «monte ficticio»')
  await expect(aviso(page)).toContainText('Ya no es la preferida en «monte ficticio».')

  // En una lista de varios términos se dice de cuál, y desde ahí no se marca: no se sabría en cuál.
  await irA(page, { autor })
  await expect(tarjeta(page, compartida).locator('.marcas')).toContainText('preferida en «lago inventado»')
  await tarjeta(page, compartida).getByRole('button', { name: /^Más acciones de / }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Editar' })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: /preferida/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  // La que está en uno solo, sí; y deja de serlo la que lo era en él.
  await enSuMenu(page, sola, 'Marcar como preferida')
  await expect(tarjeta(page, sola).locator('.marcas')).toContainText('preferida')
  await expect(tarjeta(page, compartida).locator('.marcas')).not.toContainText('preferida')
})

test('en las listas sale una sola vez, con todos sus términos', async ({ page }) => {
  const { autor, compartida, borrador } = await traer(page, dosTerminos())
  // En la página de su autor
  await irA(page, { autor })
  await expect(page.getByRole('heading', { name: 'Sus definiciones (2)' })).toBeVisible()
  await expect(page.locator('.tarjeta')).toHaveCount(2)
  const susTerminos = tarjeta(page, compartida).locator('.tarjeta-termino').getByRole('link')
  await expect(susTerminos).toHaveText(['lago inventado', 'monte ficticio'])
  // Cada uno en su renglón, y se toca sin tocar el otro: seguidos, con sus flechas, parecería el camino de uno a otro.
  const [lago, monte] = await susTerminos.evaluateAll((enlaces) => enlaces.map((a) => [a.getBoundingClientRect().top, a.getBoundingClientRect().bottom] as const))
  expect(monte![0]).toBeGreaterThan(lago![1] - 1)

  // En el buscador: y se va a la ficha del término que se buscaba.
  await irA(page, 'glosario')
  const buscar = page.getByRole('searchbox')
  await buscar.fill('inventada')
  const halladas = page.locator('[data-grupo="definiciones"]')
  await expect(halladas.locator('.resultado-definicion')).toHaveCount(2)
  await expect(halladas.locator('.resultado-termino').filter({ hasText: /^lago inventado, monte ficticio$/ })).toHaveCount(1)
  await expect(halladas.locator('.resultado-termino').filter({ hasText: /^lago inventado$/ })).toHaveCount(1)
  await buscar.fill('monte cita')
  await expect(page.locator('.estado-busqueda')).toHaveText('2 resultados para «monte cita».')
  await halladas.getByRole('link').first().click()
  await expect(page).toHaveURL(direccionDe({ termino: 'monte-ficticio', definicion: compartida }))

  // En Borradores: un renglón, y en su menú, la ficha de cada uno.
  await irA(page, 'borradores')
  const fila = page.locator('.item-borrador')
  await expect(fila).toHaveCount(1)
  await expect(fila).toHaveAttribute('data-definicion', borrador)
  await expect(fila).toContainText('lago inventado, monte ficticio')
  await expect(fila).toContainText(A_MEDIAS)
  await fila.getByRole('button', { name: /^Más acciones/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Ver la ficha de «monte ficticio»' }).click()
  await expect(page).toHaveURL(direccionDe({ termino: 'monte-ficticio' }))
})

test('mandarla a la papelera la quita de los dos, y se dice antes; «Deshacer» la devuelve a los dos', async ({ page }) => {
  const { lago, monte, compartida } = await traer(page, dosTerminos())
  await irA(page, { termino: lago })
  await enElMenuDe(tarjeta(page, compartida), 'Mandar a la papelera')
  const pregunta = page.getByRole('dialog')
  await expect(pregunta.getByRole('heading')).toHaveText('¿Mandar esta definición a la papelera?')
  await expect(pregunta.locator('p')).toHaveText([
    'Está en «lago inventado» y «monte ficticio»: dejará de verse en los dos.',
    'Es la última definición documentada de «monte ficticio»: el término quedará entre los que faltan por definir.',
    'Podrás restaurarla desde la papelera (en Más).',
  ])
  await pregunta.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(aviso(page)).toContainText('Ya está en la papelera. «monte ficticio» queda solo con borradores.')
  await expect(page.locator('.tarjeta')).toHaveCount(1)

  await aviso(page).getByRole('button', { name: 'Deshacer' }).click()
  await expect(tarjeta(page, compartida)).toContainText('También en: monte ficticio.')
  await irA(page, { termino: monte })
  await expect(tarjeta(page, compartida)).toContainText(EN_LOS_DOS)
})

test('al mandar un término a la papelera, lo que está también en otro se queda en él, y se dice', async ({ page }) => {
  const { lago, monte, compartida } = await traer(page, dosTerminos())
  await irA(page, { editar: 'terminos', id: lago })
  await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
  const pregunta = page.getByRole('dialog')
  await expect(pregunta.locator('p')).toHaveText([
    'Se mandarán a la papelera «lago inventado» y 1 de sus 3 definiciones. Al restaurar el término, vuelve con él.',
    'Las otras 2 están también en «monte ficticio»: ahí se quedan.',
  ])
  await pregunta.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(aviso(page)).toContainText('Ya está en la papelera.')
  await irA(page, { termino: monte })
  await expect(tarjeta(page, compartida)).toContainText(EN_LOS_DOS)
  // El que está en la papelera no se nombra: su enlace no llevaría a ninguna parte.
  await expect(tarjeta(page, compartida)).not.toContainText('También en')
  await irA(page, 'borradores')
  await expect(page.locator('.item-borrador')).toContainText('monte ficticio')
  await expect(page.locator('.item-borrador')).not.toContainText('lago inventado')
})

test('si hay dos preferidas, cada una de un aparato, la ficha lo dice y deja elegir', async ({ page }) => {
  const { lago, compartida, sola } = await traer(page, dosPreferidas())
  await irA(page, { termino: lago })
  const letrero = page.locator('.recado')
  await expect(letrero.locator('p')).toHaveText(
    `En «lago inventado» hay más de una definición marcada como preferida: se enseña «${EN_LOS_DOS}». También: «${SOLO_DEL_LAGO}». Si prefieres otra, márcala en su menú «···».`,
  )
  await expect(tarjeta(page, compartida).locator('.marcas')).toContainText('preferida')
  await letrero.getByRole('button', { name: 'Dejar solo la que se ve' }).click()
  await expect(aviso(page)).toContainText('Queda solo esa como preferida.')
  await expect(letrero).toHaveCount(0)
  await expect(tarjeta(page, compartida).locator('.marcas')).toContainText('preferida')
  await expect(tarjeta(page, sola).locator('.marcas')).not.toContainText('preferida')
  // Y con el botón se ha ido el foco: no se queda en el aire.
  await expect(page.locator('body')).not.toBeFocused()
})

test('lo que hay que arreglar en una definición se dice en su tarjeta y en su formulario', async ({ page }) => {
  const { lago, definicion } = await traer(page, devueltaASuTermino())
  const frase = `A la definición «${EN_LOS_DOS}» se le quitaron todos sus términos: se sigue viendo en «lago inventado». Cámbiaselo si no es el suyo.`
  await irA(page, { termino: lago })
  await expect(tarjeta(page, definicion).locator('.nota')).toHaveText(frase)
  await enElMenuDe(tarjeta(page, definicion), 'Editar')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')
  await expect(page.locator('.hoja > .nota')).toHaveText(frase)
  // Cambiado, ya no hay nada que arreglar.
  await campo(page, 'termino').getByRole('combobox').fill('valle nuevo')
  await guardar(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('valle nuevo')
  await expect(tarjeta(page, definicion)).toBeVisible()
  await expect(tarjeta(page, definicion).locator('.nota')).toHaveCount(0)
})
