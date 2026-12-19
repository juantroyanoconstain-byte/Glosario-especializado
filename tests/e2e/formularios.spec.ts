/**
 * Formularios: lo escrito se conserva en este dispositivo (borrador local) si la app se recarga, se cierra o se
 * sale de la pantalla, y se borra al guardar, al cancelar o al descartarlo; volver a guardar lo recuperado no repite
 * nada (ni sustituye lo que se guardó en otra pestaña); y los tipos nuevos que se escriben en «Editar…» entran en su
 * lista. Los datos son ficticios.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { campo, FICTICIA, guardar, importarFusionando, rellenarDefinicion, simularVersionNueva, SLUG } from './ayudas'
import { copiaParaEditar } from './sinteticos'

const RECUPERADO = 'Se recuperó lo que estabas escribiendo la última vez.'
const EDITAR_TERMINO = '#/editar/terminos/prueba-termino-editar'
const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const variantes = (page: Page) => page.getByLabel('Variantes (una por línea)')
const nombreTermino = (page: Page) => page.getByLabel('Término')

async function abrir(page: Page, ruta: string, h1: string): Promise<void> {
  await page.goto(ruta)
  await expect(titulo(page)).toHaveText(h1)
}

/** Otra pestaña con la app (empieza en Inicio: al guardar, «Editar…» vuelve a la pantalla anterior). */
async function otraPestana(page: Page): Promise<Page> {
  const otra = await page.context().newPage()
  await abrir(otra, '#/', 'Glosario')
  return otra
}

/**
 * Pulsa «Guardar» en una pantalla «Editar…» y espera a que, guardado, vuelva a la anterior. (No basta con el mensaje
 * «Cambios guardados.»: si la anterior también es un formulario, al abrirla se cierran los mensajes.)
 */
async function guardarCambios(page: Page): Promise<void> {
  const ruta = page.url()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page).not.toHaveURL(ruta)
}

/** Sale del formulario y vuelve a él (sin recargar). */
async function salirYVolver(page: Page, ruta: string): Promise<void> {
  await page.goto('#/ajustes')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
  await page.goto(ruta)
}

const CLAVE_NUEVA = 'glosario-espiritual:formulario:nueva'

/**
 * Guarda una definición documentada, pero el formulario no llega a borrar lo anotado, como si la respuesta se hubiera
 * perdido justo después de guardar (p. ej., al cortarse la conexión en iPhone). Después se recarga.
 */
async function guardarSinEnterarse(page: Page): Promise<void> {
  await rellenarDefinicion(page, FICTICIA)
  await page.evaluate((clave) => {
    const quitar = Storage.prototype.removeItem
    Storage.prototype.removeItem = function (k: string) {
      if (k !== clave) quitar.call(this, k)
    }
  }, CLAVE_NUEVA)
  await guardar(page)
  await expect(page).toHaveURL(new RegExp(`#/termino/${SLUG}$`))
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  expect(await page.evaluate((clave) => localStorage.getItem(clave), CLAVE_NUEVA)).not.toBeNull()
}

test.describe('«Añadir definición»', () => {
  test('si lo anotado ya se había guardado, no se ofrece otra vez: se dice y se enlaza (sin repetirla)', async ({ page }) => {
    await guardarSinEnterarse(page)
    await page.goto('#/nueva')
    await expect(titulo(page)).toHaveText('Añadir definición')
    await expect(page.getByText('Lo que estabas escribiendo la última vez ya se había guardado: no hace falta volver a guardarlo.')).toBeVisible()
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')
    await page.getByRole('link', { name: 'Ver la definición' }).click()
    await expect(page).toHaveURL(new RegExp(`#/termino/${SLUG}$`))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    // Ya no queda nada anotado: al volver, el formulario está vacío y sin avisos.
    await page.reload()
    await page.goto('#/nueva')
    await expect(titulo(page)).toHaveText('Añadir definición')
    await expect(page.locator('.nota')).toHaveCount(0)
  })

  test('si se siguió escribiendo después de guardar sin enterarse, al guardar se cambia esa misma (no se repite)', async ({ page }) => {
    await guardarSinEnterarse(page)
    // Lo anotado tiene un cambio posterior (se siguió escribiendo antes de recargar).
    await page.evaluate((clave) => {
      const o = JSON.parse(localStorage.getItem(clave) ?? '{}') as Record<string, unknown>
      localStorage.setItem(clave, JSON.stringify({ ...o, localizacion: 'cap. 2' }))
    }, CLAVE_NUEVA)
    await page.goto('#/nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText('Ojo: esta definición ya se había guardado antes. Al guardar, se cambia esa misma por lo que ves aquí (no se añade otra).')).toBeVisible()
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('cap. 2')
    await guardar(page)
    await expect(page).toHaveURL(new RegExp(`#/termino/${SLUG}$`))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await expect(page.locator('.tarjeta')).toContainText('cap. 2')
  })

  test('en dos pestañas: si una recupera lo que se escribe en la otra, cada una guarda su definición (ninguna sustituye a la otra)', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'término escrito primero ficticio', cita: 'Cita inventada escrita primero.' })
    await expect.poll(() => page.evaluate((clave) => localStorage.getItem(clave), CLAVE_NUEVA)).not.toBeNull()

    // Otra pestaña abre «Añadir» y recupera lo de la primera (el borrador es del dispositivo); lo cambia por otra
    // definición y la guarda.
    const otra = await otraPestana(page)
    await abrir(otra, '#/nueva', 'Añadir definición')
    await expect(otra.getByText(RECUPERADO)).toBeVisible()
    await expect(campo(otra, 'cita').getByRole('textbox')).toHaveValue('Cita inventada escrita primero.')
    await campo(otra, 'termino').getByRole('combobox').fill('término escrito después ficticio')
    await campo(otra, 'cita').getByRole('textbox').fill('Cita inventada escrita después.')
    await guardar(otra)
    await expect(otra).toHaveURL(/#\/termino\/termino-escrito-despues-ficticio$/)
    await expect(otra.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada escrita después.»')

    // La primera, ya al día, guarda la suya: quedan las dos.
    await expect(page.locator('.avisos')).toContainText('Los datos cambiaron en otra pestaña o ventana.')
    await guardar(page)
    await expect(page).toHaveURL(/#\/termino\/termino-escrito-primero-ficticio$/)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada escrita primero.»')
    await page.goto('#/termino/termino-escrito-despues-ficticio')
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada escrita después.»')
  })

  test('«Descartar lo recuperado» vacía el formulario, y lo descartado no vuelve', async ({ page }) => {
    await rellenarDefinicion(page, { termino: 'término a medio escribir ficticio', cita: 'Cita ficticia a medias.' })
    await salirYVolver(page, '#/nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término a medio escribir ficticio')

    await page.getByRole('button', { name: 'Descartar lo recuperado' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')

    // Ni al salir y volver, ni al recargar.
    await salirYVolver(page, '#/nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')
  })
})

/** Las cuatro pantallas «Editar…»: un campo de cada una, su valor guardado y lo que se escribe. */
const PANTALLAS: { nombre: string; ruta: string; h1: string; campo: (page: Page) => Locator; original: string; texto: string }[] = [
  { nombre: '«Editar término»', ruta: EDITAR_TERMINO, h1: 'Editar término', campo: variantes, original: '', texto: 'variante a medias ficticia' },
  {
    nombre: '«Editar autor»',
    ruta: '#/editar/autores/prueba-autor-1',
    h1: 'Editar autor u organización',
    campo: (page) => page.getByLabel('Fechas de vida o pontificado (opcional)'),
    original: '',
    texto: 'fechas a medias (ficticias)',
  },
  {
    nombre: '«Editar obra»',
    ruta: '#/editar/obras/prueba-obra-1',
    h1: 'Editar obra',
    campo: (page) => page.getByLabel('Idioma original (opcional)'),
    original: '',
    texto: 'idioma a medias (ficticio)',
  },
  {
    nombre: '«Editar edición»',
    ruta: '#/editar/ediciones/prueba-edicion-1',
    h1: 'Editar edición',
    campo: (page) => page.getByLabel('Editorial', { exact: true }),
    original: 'Editorial Inventada',
    texto: 'Editorial a Medias Ficticia',
  },
]

test.describe('Pantallas «Editar…»: lo escrito se conserva al recargar', () => {
  for (const p of PANTALLAS) {
    test(`${p.nombre}: vuelve al recargar, con aviso; tras cancelar o guardar, ya no`, async ({ page }) => {
      await importarFusionando(page, copiaParaEditar())
      await abrir(page, p.ruta, p.h1)
      await p.campo(page).fill(p.texto)
      await page.reload()
      await expect(titulo(page)).toHaveText(p.h1)
      await expect(page.getByText(RECUPERADO)).toBeVisible()
      await expect(p.campo(page)).toHaveValue(p.texto)

      // «Cancelar» lo descarta: al volver, lo guardado y sin aviso.
      await page.getByRole('button', { name: 'Cancelar' }).click()
      await expect(titulo(page)).not.toHaveText(p.h1)
      await abrir(page, p.ruta, p.h1)
      await expect(page.getByText(RECUPERADO)).toHaveCount(0)
      await expect(p.campo(page)).toHaveValue(p.original)

      // Se escribe otra vez, se recarga y se guarda: al volver, lo guardado, sin nada que recuperar.
      await p.campo(page).fill(p.texto)
      await page.reload()
      await expect(page.getByText(RECUPERADO)).toBeVisible()
      await guardarCambios(page)
      await expect(titulo(page)).not.toHaveText(p.h1)
      await abrir(page, p.ruta, p.h1)
      await expect(page.getByText(RECUPERADO)).toHaveCount(0)
      await expect(p.campo(page)).toHaveValue(p.texto)
      await page.reload()
      await expect(titulo(page)).toHaveText(p.h1)
      await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    })
  }

  test('con «Recargar» (la app se actualizó en otra pestaña), lo escrito se recupera y se puede guardar', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, '#/editar/obras/prueba-obra-1', 'Editar obra')
    await page.getByLabel('Idioma original (opcional)').fill('latín ficticio')
    await simularVersionNueva(page)
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText('lo escrito en el formulario se conserva')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.locator('.avisos')).toContainText('La app se actualizó en otra pestaña o ventana.')

    await aviso.getByRole('button', { name: 'Recargar' }).click()
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByLabel('Idioma original (opcional)')).toHaveValue('latín ficticio')
    await guardarCambios(page)
    await abrir(page, '#/editar/obras/prueba-obra-1', 'Editar obra')
    await expect(page.getByLabel('Idioma original (opcional)')).toHaveValue('latín ficticio')
  })

  test('si se cambió en otra pestaña mientras tanto, se junta: lo tuyo se mantiene, lo demás al día, y se avisa', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_TERMINO, 'Editar término')
    // Otra pestaña cambia el nombre del término y lo guarda.
    const otra = await otraPestana(page)
    await abrir(otra, EDITAR_TERMINO, 'Editar término')
    await nombreTermino(otra).fill('término renombrado en otra pestaña ficticio')
    await guardarCambios(otra)

    // Aquí, con la pantalla abierta desde antes, se escriben las variantes y se recarga.
    await expect(page.locator('.avisos')).toContainText('Los datos cambiaron en otra pestaña o ventana.')
    await variantes(page).fill('variante de esta pestaña ficticia')
    await page.reload()
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText('Ojo: después de que empezaras a escribir, este término se cambió por otro lado')).toBeVisible()
    await expect(nombreTermino(page)).toHaveValue('término renombrado en otra pestaña ficticio')
    await expect(variantes(page)).toHaveValue('variante de esta pestaña ficticia')
    await guardarCambios(page)

    // En la otra pestaña (recargada, para leer lo guardado), están los dos cambios.
    await abrir(otra, EDITAR_TERMINO, 'Editar término')
    await otra.reload()
    await expect(titulo(otra)).toHaveText('Editar término')
    await expect(otra.getByText(RECUPERADO)).toHaveCount(0)
    await expect(nombreTermino(otra)).toHaveValue('término renombrado en otra pestaña ficticio')
    await expect(variantes(otra)).toHaveValue('variante de esta pestaña ficticia')
  })

  test('al guardar sin recargar, tampoco se deshace lo que cambió en otra pestaña', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_TERMINO, 'Editar término')
    const otra = await otraPestana(page)
    await abrir(otra, EDITAR_TERMINO, 'Editar término')
    await nombreTermino(otra).fill('término renombrado en otra pestaña ficticio')
    await guardarCambios(otra)

    await expect(page.locator('.avisos')).toContainText('Los datos cambiaron en otra pestaña o ventana. Al guardar se tendrán en cuenta.')
    await variantes(page).fill('variante de esta pestaña ficticia')
    await guardarCambios(page)
    await abrir(page, EDITAR_TERMINO, 'Editar término')
    await expect(nombreTermino(page)).toHaveValue('término renombrado en otra pestaña ficticio')
    await expect(variantes(page)).toHaveValue('variante de esta pestaña ficticia')
  })

  test('si lo que se editaba está en la papelera, no se resucita: lo escrito se conserva y vuelve al restaurarlo', async ({ page }) => {
    const EDITAR_EDICION_2 = '#/editar/ediciones/prueba-edicion-2'
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await page.getByLabel('Lugar', { exact: true }).fill('Lugar Ficticio')
    // Sin guardar, se manda a la papelera su obra (y con ella esta edición, que no se usa).
    await abrir(page, '#/editar/obras/prueba-obra-2', 'Editar obra')
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.avisos')).toContainText('Enviado a la papelera.')

    await abrir(page, EDITAR_EDICION_2, 'No encontrado')
    await expect(page.getByText('Esa edición no existe o está en la papelera.')).toBeVisible()
    await expect(page.getByText('Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este dispositivo.')).toBeVisible()

    await page.goto('#/papelera')
    await page.locator('.lista-papelera li').filter({ hasText: 'Tratado Inventado 2' }).getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.locator('.avisos')).toContainText('Restaurado.')
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByLabel('Lugar', { exact: true })).toHaveValue('Lugar Ficticio')
    await expect(page.getByLabel('Editorial', { exact: true })).toHaveValue('Otra Editorial Inventada')
  })

  test('«Descartar lo recuperado» vuelve a lo guardado, y lo descartado no vuelve', async ({ page }) => {
    const fechas = page.getByLabel('Fechas de vida o pontificado (opcional)')
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, '#/editar/autores/prueba-autor-1', 'Editar autor u organización')
    await fechas.fill('fechas que se descartan (ficticias)')
    await salirYVolver(page, '#/editar/autores/prueba-autor-1')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(fechas).toHaveValue('fechas que se descartan (ficticias)')
    await page.getByRole('button', { name: 'Descartar lo recuperado' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(fechas).toHaveValue('')
    await page.reload()
    await expect(titulo(page)).toHaveText('Editar autor u organización')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(fechas).toHaveValue('')
  })

  test('«Mandar a la papelera» desde la propia pantalla descarta lo escrito', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, '#/editar/obras/prueba-obra-2', 'Editar obra')
    await page.getByLabel('Idioma original (opcional)').fill('idioma que no se guarda (ficticio)')
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.avisos')).toContainText('Enviado a la papelera.')
    await page.goto('#/papelera')
    await page.locator('.lista-papelera li').filter({ hasText: 'Tratado Inventado 2' }).getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.locator('.avisos')).toContainText('Restaurado.')
    await abrir(page, '#/editar/obras/prueba-obra-2', 'Editar obra')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(page.getByLabel('Idioma original (opcional)')).toHaveValue('')
  })
})

test.describe('Tipos nuevos desde «Editar…»: se añaden a su lista', () => {
  test('«Editar autor» con «Otro tipo»: el autor lo tiene y sale después al editar otro autor', async ({ page }) => {
    const casillaNueva = page.getByRole('checkbox', { name: 'Tipo Ficticio Nuevo' })
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, '#/editar/autores/prueba-autor-2', 'Editar autor u organización')
    await expect(casillaNueva).toHaveCount(0)
    await abrir(page, '#/editar/autores/prueba-autor-1', 'Editar autor u organización')
    await page.getByLabel('Otro tipo (se añadirá a la lista)').fill('Tipo Ficticio Nuevo')
    await guardarCambios(page)
    await abrir(page, '#/editar/autores/prueba-autor-1', 'Editar autor u organización')
    await expect(casillaNueva).toBeChecked()
    await abrir(page, '#/editar/autores/prueba-autor-2', 'Editar autor u organización')
    await expect(casillaNueva).toHaveCount(1)
    await expect(casillaNueva).not.toBeChecked()
  })

  test('«Editar obra» con un tipo de documento nuevo: sale después en otra obra y en «Añadir definición»', async ({ page }) => {
    const opcionNueva = page.locator('datalist option[value="Tipo de Documento Ficticio"]')
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, '#/editar/obras/prueba-obra-2', 'Editar obra')
    await expect(opcionNueva).toHaveCount(0)
    await abrir(page, '#/editar/obras/prueba-obra-1', 'Editar obra')
    await page.getByLabel('Tipo de documento').fill('Tipo de Documento Ficticio')
    await guardarCambios(page)
    await abrir(page, '#/editar/obras/prueba-obra-2', 'Editar obra')
    await expect(opcionNueva).toHaveCount(1)
    await abrir(page, '#/nueva', 'Añadir definición')
    await expect(opcionNueva).toHaveCount(1)
  })
})
