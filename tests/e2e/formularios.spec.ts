/**
 * Formularios: lo escrito se conserva en este dispositivo (borrador local) si la app se recarga, se cierra o se
 * sale de la pantalla, y se borra al guardar, al cancelar, al descartarlo o si lo que se editaba se borró
 * definitivamente y ya no puede volver (sin prometer lo que no puede ser); volver a guardar lo recuperado no repite
 * nada (ni sustituye lo que se guardó en otra pestaña) y guarda también lo corregido después; al guardar no se
 * deshace lo que se cambió por otro lado mientras tanto (en otra pestaña, en otra pantalla o al importar); si hay
 * varios documentos con el mismo título, se pregunta cuál es; y los tipos nuevos que se escriben en «Editar…» entran
 * en su lista. Los datos son ficticios.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  avisoIncidenciaALaVista,
  borrarDefinicionDe,
  campo,
  crearDocumentada,
  descargarCopia,
  direccionDe,
  elegirCopia,
  EN_EDITAR_DEFINICION,
  enElMenuDe,
  FICTICIA,
  guardar,
  guardarComoBorrador,
  importarFusionando,
  irA,
  rellenarDefinicion,
  simularVersionNueva,
  SLUG,
  vaciarPapelera,
  type Destino,
} from './ayudas'
import { copiaConTerminos, copiaParaEditar } from './sinteticos'

const RECUPERADO = 'Se recuperó lo que estabas escribiendo la última vez.'
const EDITAR_TERMINO = { editar: 'terminos', id: 'prueba-termino-editar' } as const
const EDITAR_AUTOR_1 = { editar: 'autores', id: 'prueba-autor-1' } as const
const EDITAR_AUTOR_2 = { editar: 'autores', id: 'prueba-autor-2' } as const
const EDITAR_OBRA_1 = { editar: 'obras', id: 'prueba-obra-1' } as const
const EDITAR_OBRA_2 = { editar: 'obras', id: 'prueba-obra-2' } as const
const EDITAR_EDICION_1 = { editar: 'ediciones', id: 'prueba-edicion-1' } as const
const EDITAR_EDICION_2 = { editar: 'ediciones', id: 'prueba-edicion-2' } as const
const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const variantes = (page: Page) => page.getByLabel('Variantes (una por línea)')
const nombreTermino = (page: Page) => page.getByLabel('Término')

async function abrir(page: Page, destino: Destino, h1: string): Promise<void> {
  await irA(page, destino)
  await expect(titulo(page)).toHaveText(h1)
}

/** Otra pestaña con la app (empieza en Inicio: al guardar, «Editar…» vuelve a la pantalla anterior). */
async function otraPestana(page: Page): Promise<Page> {
  const otra = await page.context().newPage()
  await irA(otra, 'inicio')
  // Con el glosario vacío, Inicio enseña los «Primeros pasos».
  await expect(titulo(otra)).toHaveText(/^(Inicio|Primeros pasos)$/)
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

/** Restaura desde la papelera el segundo documento de copiaParaEditar, que se fue con su edición: antes se dice que vuelve también ella. */
async function restaurarLaObra2(page: Page): Promise<void> {
  await irA(page, 'papelera')
  await page.getByRole('button', { name: 'Restaurar «Tratado Inventado 2»' }).click()
  const pregunta = page.getByRole('dialog', { name: '¿Restaurar el documento «Tratado Inventado 2»?' })
  await expect(pregunta).toContainText('Vuelve también 1 edición:')
  await expect(pregunta.getByRole('listitem')).toHaveText(['«Otra Editorial Inventada»'])
  await pregunta.getByRole('button', { name: 'Restaurar' }).click()
  await expect(page.locator('.avisos')).toContainText('Restaurado.')
}

/** Sale del formulario y vuelve a él (sin recargar). */
async function salirYVolver(page: Page, destino: Destino): Promise<void> {
  await irA(page, 'ajustes')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
  await irA(page, destino)
}

const CLAVE_NUEVA = 'glosario-espiritual:formulario:nueva'

/**
 * Guarda una definición documentada, pero el formulario no llega a borrar lo anotado, como si la respuesta se hubiera
 * perdido justo después de guardar (p. ej., al cortarse la conexión en iPhone). Después se recarga. `rellenar` escribe
 * la definición (por omisión, la ficticia de siempre), y `slug` es el de su término.
 */
async function guardarSinEnterarse(page: Page, rellenar = () => rellenarDefinicion(page, FICTICIA), slug = SLUG): Promise<void> {
  await rellenar()
  await page.evaluate((clave) => {
    const quitar = Storage.prototype.removeItem
    Storage.prototype.removeItem = function (k: string) {
      if (k !== clave) quitar.call(this, k)
    }
  }, CLAVE_NUEVA)
  await guardar(page)
  await expect(page).toHaveURL(direccionDe({ termino: slug }))
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  expect(await page.evaluate((clave) => localStorage.getItem(clave), CLAVE_NUEVA)).not.toBeNull()
}

test.describe('«Añadir definición»', () => {
  test('si lo anotado ya se había guardado, no se ofrece otra vez: se dice y se enlaza (sin repetirla)', async ({ page }) => {
    await guardarSinEnterarse(page)
    await irA(page, 'nueva')
    await expect(titulo(page)).toHaveText('Añadir definición')
    await expect(page.getByText('Lo que estabas escribiendo la última vez ya se había guardado: no hace falta volver a guardarlo.')).toBeVisible()
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')
    await page.getByRole('link', { name: 'Ver la definición' }).click()
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    // Ya no queda nada anotado: al volver, el formulario está vacío y sin avisos.
    await page.reload()
    await irA(page, 'nueva')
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
    await irA(page, 'nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText('Ojo: esta definición ya se había guardado antes. Al guardar, se cambia esa misma por lo que ves aquí (no se añade otra).')).toBeVisible()
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('cap. 2')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await expect(page.locator('.tarjeta')).toContainText('cap. 2')
  })

  test('si después de guardar sin enterarse se corrigió la obra nueva, no se da por guardado: se recupera y se guarda en ella', async ({ page }) => {
    await guardarSinEnterarse(page)
    // Antes de recargar se corrigieron el autor y el tipo de documento de la obra nueva (lo anotado lo tiene).
    const ids = await page.evaluate((clave) => {
      const o = JSON.parse(localStorage.getItem(clave) ?? '{}') as Record<string, unknown>
      localStorage.setItem(clave, JSON.stringify({ ...o, autor: 'Autor Ficticio Corregido', tipoDocumento: 'Encíclica' }))
      return o['ids'] as { obra: string }
    }, CLAVE_NUEVA)
    await irA(page, 'nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText('no hace falta volver a guardarlo')).toHaveCount(0)
    await expect(page.getByText('Ojo: esta definición ya se había guardado antes.')).toBeVisible()
    await expect(page.getByText(`El documento nuevo «${FICTICIA.obra}» ya se había guardado: al guardar, queda con los datos que ves aquí.`)).toBeVisible()
    await expect(page.getByText('El autor nuevo «Autor Ficticio Corregido» ya se había guardado: al guardar, queda como lo ves aquí.')).toBeVisible()
    await expect(campo(page, 'autor').getByRole('combobox')).toHaveValue('Autor Ficticio Corregido')
    await expect(campo(page, 'tipoDocumento').getByRole('combobox')).toHaveValue('Encíclica')
    expect(await page.evaluate((clave) => localStorage.getItem(clave), CLAVE_NUEVA)).not.toBeNull()

    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    // La misma obra, con lo corregido; y el mismo autor, corregido (no queda otro con el nombre de antes).
    await abrir(page, { editar: 'obras', id: ids.obra }, 'Editar documento')
    await expect(page.getByLabel('Autor (persona u organización)')).toHaveValue('Autor Ficticio Corregido')
    await expect(page.getByLabel('Tipo de documento')).toHaveValue('Encíclica')
    await expect(page.locator('datalist option[value="Autor Ficticio"]')).toHaveCount(0)
  })

  test('si la edición nueva ya se había guardado (de una obra registrada), no sale como otra registrada: se corrige ella', async ({ page }) => {
    await crearDocumentada(page)
    const termino = 'término con edición ficticio'
    await guardarSinEnterarse(
      page,
      async () => {
        await rellenarDefinicion(page, { termino, obra: FICTICIA.obra, cita: 'Otra cita inventada.', localizacion: 'cap. 3', url: FICTICIA.url })
        await page.getByRole('radio', { name: 'Añadir la edición que usé' }).check()
        await campo(page, 'edicionNueva').getByLabel('Editorial', { exact: true }).fill('Editorial Ficticia')
      },
      'termino-con-edicion-ficticio',
    )
    // Antes de recargar se corrigió la editorial (lo anotado lo tiene).
    await page.evaluate((clave) => {
      const o = JSON.parse(localStorage.getItem(clave) ?? '{}') as Record<string, Record<string, unknown>>
      localStorage.setItem(clave, JSON.stringify({ ...o, edicionNueva: { ...o['edicionNueva'], editorial: 'Editorial Ficticia Corregida' } }))
    }, CLAVE_NUEVA)
    await irA(page, 'nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    // Es la nueva de este formulario: ni sale entre las registradas ni se ofrece «otra».
    await expect(page.getByRole('radio', { name: 'Añadir la edición que usé' })).toBeChecked()
    await expect(page.getByRole('radio', { name: /Editorial Ficticia/ })).toHaveCount(0)
    await expect(page.getByRole('radio', { name: 'Otra edición (nueva)' })).toHaveCount(0)
    await expect(campo(page, 'edicionNueva').getByLabel('Editorial', { exact: true })).toHaveValue('Editorial Ficticia Corregida')

    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'termino-con-edicion-ficticio' }))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    // La obra sigue con una sola edición: la misma, corregida.
    await irA(page, 'nueva')
    await campo(page, 'obra').getByRole('combobox').fill(FICTICIA.obra)
    await expect(campo(page, 'edicion').getByRole('radio')).toHaveCount(3)
    await expect(page.getByRole('radio', { name: 'Editorial Ficticia Corregida', exact: true })).toBeVisible()
  })

  test('en dos pestañas: si una recupera lo que se escribe en la otra, cada una guarda su definición (ninguna sustituye a la otra)', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'término escrito primero ficticio', cita: 'Cita inventada escrita primero.' })
    await expect.poll(() => page.evaluate((clave) => localStorage.getItem(clave), CLAVE_NUEVA)).not.toBeNull()

    // Otra pestaña abre «Añadir» y recupera lo de la primera (el borrador es del dispositivo); lo cambia por otra
    // definición y la guarda.
    const otra = await otraPestana(page)
    await abrir(otra, 'nueva', 'Añadir definición')
    await expect(otra.getByText(RECUPERADO)).toBeVisible()
    await expect(campo(otra, 'cita').getByRole('textbox')).toHaveValue('Cita inventada escrita primero.')
    await campo(otra, 'termino').getByRole('combobox').fill('término escrito después ficticio')
    await campo(otra, 'cita').getByRole('textbox').fill('Cita inventada escrita después.')
    await guardar(otra)
    await expect(otra).toHaveURL(direccionDe({ termino: 'termino-escrito-despues-ficticio' }))
    await expect(otra.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada escrita después.»')

    // La primera, ya al día, guarda la suya: quedan las dos.
    await expect(page.locator('.avisos')).toContainText('Los datos cambiaron en otra pestaña o ventana.')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'termino-escrito-primero-ficticio' }))
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada escrita primero.»')
    await irA(page, { termino: 'termino-escrito-despues-ficticio' })
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada escrita después.»')
  })

  test('si se corrige el título de la obra elegida con su enlace «Editar los datos del documento», al volver sigue reconocida', async ({ page }) => {
    await crearDocumentada(page)
    await rellenarDefinicion(page, { termino: 'otro término ficticio', obra: FICTICIA.obra, cita: 'Otra cita inventada.', localizacion: 'cap. 2', url: FICTICIA.url })
    await expect(page.locator('.zona-obra')).toContainText(`Documento registrado: ${FICTICIA.obra}`)
    await page.getByRole('link', { name: 'Editar los datos del documento' }).click()
    await expect(titulo(page)).toHaveText('Editar documento')
    await page.getByLabel('Título').fill('Tratado Inventado de Pruebas (corregido)')
    await guardarCambios(page)

    // «Guardar» vuelve al formulario, con lo anotado: la misma obra, con su título de ahora (no se pide crearla).
    await expect(titulo(page)).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.locator('.zona-obra')).toContainText('Documento registrado: Tratado Inventado de Pruebas (corregido)')
    await expect(campo(page, 'obra').getByRole('combobox')).toHaveValue('Tratado Inventado de Pruebas (corregido)')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'otro-termino-ficticio' }))
    await expect(page.locator('.tarjeta')).toContainText('Tratado Inventado de Pruebas (corregido)')
    // No hay otra obra con el título de antes.
    await irA(page, 'nueva')
    await expect(page.locator(`datalist option[value="${FICTICIA.obra}"]`)).toHaveCount(0)
  })

  test('con dos documentos del mismo título se pregunta cuál es: sin elegir no se guarda nada, y se guarda en el elegido', async ({ page }) => {
    const zona = page.locator('.zona-obra')
    const conEseTitulo = (termino: string, localizacion: string) =>
      rellenarDefinicion(page, { termino, obra: FICTICIA.obra, cita: `Cita inventada del ${localizacion}`, localizacion, url: FICTICIA.url })
    await crearDocumentada(page)

    // El título ya está registrado, pero es otro documento. El botón que lo dice lleva al lado cuál es el registrado.
    await conEseTitulo('segundo término ficticio', 'cap. 2')
    const esOtro = zona.getByRole('button', { name: 'Es otro con el mismo título' })
    await expect(esOtro).toHaveAccessibleDescription(`Documento registrado: ${FICTICIA.obra}`)
    await esOtro.click()
    await expect(zona).toContainText(`Se creará el documento nuevo «${FICTICIA.obra}». Completa sus datos:`)
    await campo(page, 'autor').getByRole('combobox').fill('Autora Ficticia')
    await campo(page, 'tipoDocumento').getByRole('combobox').fill('Carta')
    await campo(page, 'fechaObra').getByLabel('Precisión').selectOption('anio')
    await campo(page, 'fechaObra').getByLabel('Año', { exact: true }).fill('1950')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'segundo-termino-ficticio' }))

    // Ya hay dos. Sin decir cuál es, no se guarda nada, tampoco como borrador.
    await conEseTitulo('tercer término ficticio', 'cap. 3')
    const cual = zona.getByRole('group', { name: 'Hay varios documentos con ese título: ¿cuál es?' })
    const delAutor = `${FICTICIA.obra} — Autor Ficticio (1900)`
    const deLaAutora = `${FICTICIA.obra} — Autora Ficticia (1950)`
    await expect(cual.locator('.opcion')).toHaveText([delAutor, deLaAutora, 'Ninguno: es otro más'])
    for (const pulsar of [guardar, guardarComoBorrador]) {
      await pulsar(page)
      await expect(campo(page, 'obra').locator('.error-campo')).toHaveText('Hay varios documentos con ese título: elige cuál es.')
      await expect(page).toHaveURL(direccionDe('nueva'))
    }

    // Si no es ninguno, se piden los datos del nuevo; y desde ahí se puede volver a elegir uno de los dos.
    await cual.getByRole('radio', { name: 'Ninguno: es otro más' }).click()
    await expect(zona).toContainText(`Se creará el documento nuevo «${FICTICIA.obra}». Completa sus datos:`)
    await zona.getByRole('button', { name: 'Usar el documento ya registrado con este título' }).click()
    await cual.getByRole('radio', { name: deLaAutora }).click()
    await expect(campo(page, 'obraRegistrada')).toContainText('Autora Ficticia · Carta · 1950')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'tercer-termino-ficticio' }))
    await expect(page.locator('.tarjeta')).toContainText('Autora Ficticia')
    // Nada de más: ni un borrador, ni un tercer documento con ese título.
    await irA(page, 'copias')
    await expect(page.locator('.recuentos li')).toHaveText([
      '3 términos',
      '3 definiciones documentadas y 0 en borrador',
      '2 autores y organizaciones',
      '2 documentos y 0 ediciones',
    ])
  })

  test('«Descartar lo recuperado» vacía el formulario, y lo descartado no vuelve', async ({ page }) => {
    await rellenarDefinicion(page, { termino: 'término a medio escribir ficticio', cita: 'Cita ficticia a medias.' })
    await salirYVolver(page, 'nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término a medio escribir ficticio')

    await page.getByRole('button', { name: 'Descartar lo recuperado' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')

    // Ni al salir y volver, ni al recargar.
    await salirYVolver(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')
  })
})

const localizacion = (page: Page) => campo(page, 'localizacion').getByRole('textbox')
const miNota = (page: Page) => campo(page, 'miNota').getByRole('textbox')
const OJO_DEFINICION = 'Ojo: después de que empezaras a escribir, esta definición (o el nombre de su término o el título de su documento) se cambió por otro lado'

/** Abre en «Editar definición» la sección plegable «Más datos» (allí está «Mi nota»). */
async function abrirMasDatos(page: Page): Promise<void> {
  await page.locator('details[data-seccion="mas"]').evaluate((el) => ((el as HTMLDetailsElement).open = true))
}

/** Abre «Editar definición» desde la (única) tarjeta de la ficha de prueba y devuelve de qué definición es. */
async function abrirEditarDefinicion(page: Page): Promise<{ definicion: string }> {
  await irA(page, { termino: SLUG })
  const tarjeta = page.locator('.tarjeta')
  const editar = { definicion: (await tarjeta.getAttribute('data-definicion')) ?? '' }
  await enElMenuDe(tarjeta, 'Editar')
  await expect(titulo(page)).toHaveText('Editar definición')
  await expect(page).toHaveURL(direccionDe(editar))
  return editar
}

/** Cambia el nombre del término de la ficha (con «Editar término») y lo guarda. */
async function renombrarTermino(page: Page, slug: string, nombre: string): Promise<void> {
  await irA(page, { termino: slug })
  await page.getByRole('link', { name: 'Editar término' }).click()
  await expect(titulo(page)).toHaveText('Editar término')
  await nombreTermino(page).fill(nombre)
  await guardarCambios(page)
}

const TITULO_CORREGIDO = 'Tratado Inventado de Pruebas (corregido)'

test.describe('«Editar definición»: lo que se cambia por otro lado no se deshace al guardar', () => {
  test('en dos pestañas: guardar aquí no deshace la nota que se guardó en la otra', async ({ page }) => {
    await crearDocumentada(page)
    const editar = await abrirEditarDefinicion(page)
    const otra = await otraPestana(page)
    await abrir(otra, editar, 'Editar definición')
    await abrirMasDatos(otra)
    await miNota(otra).fill('Nota escrita en la otra pestaña (ficticia).')
    await guardar(otra)
    await expect(otra).toHaveURL(direccionDe({ termino: SLUG }))

    await expect(page.locator('.avisos')).toContainText('Los datos cambiaron en otra pestaña o ventana. Al guardar se tendrán en cuenta.')
    await localizacion(page).fill('cap. 9')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toContainText('cap. 9')
    await expect(page.locator('.tarjeta .mi-nota > span')).toHaveText('Nota escrita en la otra pestaña (ficticia).')
  })

  test('en dos pestañas: si en la otra solo se toca un ajuste, aquí no se dice que cambiaron los datos', async ({ page }) => {
    await crearDocumentada(page)
    await abrirEditarDefinicion(page)
    await localizacion(page).fill('cap. 9')
    // Hacer una copia apunta su fecha, y esta pestaña se entera (lo dice la navegación); pero lo que se está escribiendo no cambia por eso.
    const sinCopia = page.getByText('Aún no has hecho ninguna copia')
    await expect(sinCopia).toBeVisible()
    const otra = await otraPestana(page)
    await descargarCopia(otra)
    await expect(sinCopia).toHaveCount(0)
    // Saldría a la vez, y se quita solo: se mira ahora mismo, sin esperar a que no esté.
    expect(await page.locator('.avisos').textContent()).not.toContain('Los datos cambiaron')
    // Un cambio de verdad sí se dice.
    await irA(otra, { termino: SLUG })
    await enElMenuDe(otra.locator('.tarjeta'), 'Marcar como preferida')
    await expect(page.locator('.avisos')).toContainText('Los datos cambiaron en otra pestaña o ventana. Al guardar se tendrán en cuenta.')
  })

  test('en dos pestañas: si en la otra se renombra el término, la definición sigue en él (no en uno nuevo con el nombre de antes)', async ({ page }) => {
    await crearDocumentada(page)
    await abrirEditarDefinicion(page)
    const otra = await otraPestana(page)
    await renombrarTermino(otra, SLUG, 'término renombrado ficticio')

    await expect(page.locator('.avisos')).toContainText('Al guardar se tendrán en cuenta.')
    await localizacion(page).fill('cap. 9')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'termino-renombrado-ficticio' }))
    await expect(page.locator('.tarjeta')).toContainText('cap. 9')
    await abrir(page, { termino: SLUG }, 'No encontrado')
  })

  test('en dos pestañas: si en la otra se corrige el título de la obra, se guarda sin pedir sus datos', async ({ page }) => {
    await crearDocumentada(page)
    await abrirEditarDefinicion(page)
    const enlaceObra = await page.getByRole('link', { name: 'Editar los datos del documento' }).getAttribute('href')
    const otra = await otraPestana(page)
    await abrir(otra, { enlace: enlaceObra! }, 'Editar documento')
    await otra.getByLabel('Título').fill(TITULO_CORREGIDO)
    await guardarCambios(otra)

    await expect(page.locator('.avisos')).toContainText('Al guardar se tendrán en cuenta.')
    await localizacion(page).fill('cap. 9')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toContainText(TITULO_CORREGIDO)
    await expect(page.locator('.tarjeta')).toContainText('cap. 9')
  })

  test('si se corrige el título de la obra con su enlace «Editar los datos del documento», al volver sigue reconocida, con aviso', async ({ page }) => {
    await crearDocumentada(page)
    const editar = await abrirEditarDefinicion(page)
    await localizacion(page).fill('cap. 9')
    await page.getByRole('link', { name: 'Editar los datos del documento' }).click()
    await expect(titulo(page)).toHaveText('Editar documento')
    await page.getByLabel('Título').fill(TITULO_CORREGIDO)
    // Al guardar, «Editar documento» vuelve a la pantalla anterior: esta, con lo anotado.
    await guardarCambios(page)
    await expect(page).toHaveURL(direccionDe(editar))
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText(OJO_DEFINICION)).toBeVisible()
    await expect(page.locator('.zona-obra')).toContainText(`Documento registrado: ${TITULO_CORREGIDO}`)
    await expect(localizacion(page)).toHaveValue('cap. 9')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toContainText(TITULO_CORREGIDO)
    await expect(page.locator('.tarjeta')).toContainText('cap. 9')
  })

  test('si se sale, se renombra el término y se vuelve, lo recuperado lleva el nombre nuevo, con aviso', async ({ page }) => {
    await crearDocumentada(page)
    const editar = await abrirEditarDefinicion(page)
    await localizacion(page).fill('cap. 9')
    await renombrarTermino(page, SLUG, 'término corregido ficticio')
    await irA(page, { termino: 'termino-corregido-ficticio' })
    await enElMenuDe(page.locator('.tarjeta'), 'Editar')
    await expect(page).toHaveURL(direccionDe(editar))
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText(OJO_DEFINICION)).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término corregido ficticio')
    await expect(localizacion(page)).toHaveValue('cap. 9')
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: 'termino-corregido-ficticio' }))
    await expect(page.locator('.tarjeta')).toContainText('cap. 9')
    await abrir(page, { termino: SLUG }, 'No encontrado')
  })

  test('con lo recuperado, lo que llegó después al importar se ve (con aviso) y no se deshace al guardar', async ({ page }) => {
    const EDITAR = { definicion: 'prueba-definicion-editar' }
    const NOTA = 'Nota llegada de otro dispositivo (ficticia).'
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR, 'Editar definición')
    await localizacion(page).fill('cap. 9')
    // Se sale sin guardar (queda anotado) y llega, al importar, una versión más reciente de la definición, con una nota.
    await abrir(page, 'ajustes', 'Ajustes')
    expect(await page.evaluate((k) => localStorage.getItem(k), 'glosario-espiritual:formulario:prueba-definicion-editar')).not.toBeNull()
    const copia = JSON.parse(copiaParaEditar()) as { datos: { definiciones: { id: string; miNota: string; actualizadoEn: number }[] } }
    const d = copia.datos.definiciones.find((x) => x.id === 'prueba-definicion-editar')!
    d.miNota = NOTA
    d.actualizadoEn = Date.UTC(2026, 0, 2)
    await importarFusionando(page, JSON.stringify(copia))

    await abrir(page, EDITAR, 'Editar definición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByText(OJO_DEFINICION)).toBeVisible()
    await expect(localizacion(page)).toHaveValue('cap. 9')
    await abrirMasDatos(page)
    await expect(miNota(page)).toHaveValue(NOTA)
    await guardar(page)
    await expect(page).not.toHaveURL(EN_EDITAR_DEFINICION)
    await abrir(page, EDITAR, 'Editar definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(localizacion(page)).toHaveValue('cap. 9')
    await abrirMasDatos(page)
    await expect(miNota(page)).toHaveValue(NOTA)
  })
})

test.describe('Una definición que ya no está: qué pasa con lo escrito sin guardar', () => {
  test('en la papelera se conserva y vuelve al restaurarla; borrada definitivamente (sin importación que deshacer), se dice y se descarta', async ({ page }) => {
    await crearDocumentada(page)
    const editar = await abrirEditarDefinicion(page)
    const anotado = () => page.evaluate((k) => localStorage.getItem(k), `glosario-espiritual:formulario:${editar.definicion}`)
    await localizacion(page).fill('cap. 9')
    // Sin guardar, se manda a la papelera desde su ficha.
    await borrarDefinicionDe(page, SLUG)
    expect(await anotado()).not.toBeNull()
    await abrir(page, editar, 'No encontrado')
    await expect(page.getByText('Esa definición no existe o está en la papelera.')).toBeVisible()
    await expect(
      page.getByText('Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este aparato. Si lo restauras desde la papelera, lo recuperarás al volver a «Editar».'),
    ).toBeVisible()

    // Al restaurarla, vuelve lo escrito.
    await irA(page, 'papelera')
    await page.locator('.lista-papelera li').filter({ hasText: FICTICIA.cita }).getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.locator('.avisos')).toContainText('Restaurado.')
    await abrir(page, editar, 'Editar definición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(localizacion(page)).toHaveValue('cap. 9')

    // Otra vez a la papelera, sin guardar, y se vacía la papelera: como no hay importación que deshacer, ya no puede
    // volver.
    await borrarDefinicionDe(page, SLUG)
    await vaciarPapelera(page)
    await abrir(page, editar, 'No encontrado')
    await expect(page.getByText('Se borró definitivamente (al vaciar la papelera), así que lo que estabas escribiendo aquí ya no se puede recuperar.')).toBeVisible()
    expect(await anotado()).toBeNull()
    // Ya no queda nada de lo que avisar.
    await page.reload()
    await expect(titulo(page)).toHaveText('No encontrado')
    await expect(page.getByText('lo que estabas escribiendo')).toHaveCount(0)
  })
})

/** Lo que se dice de lo escrito si se borró definitivamente y hay una importación que deshacer. */
const BORRADA_AL_IMPORTAR =
  'Se borró al vaciar la papelera. Si fue en otro aparato y llegó así al importar una copia, lo que estabas escribiendo aquí sigue anotado en este aparato: lo recuperarás si deshaces la última importación y vuelves a «Editar».'

type Editar = Extract<Destino, { editar: string }>
/** Lo que tiene anotado en este dispositivo esa pantalla «Editar…» (null si nada). */
const anotadoEn = (page: Page, { editar, id }: Editar) =>
  page.evaluate((k) => localStorage.getItem(k), `glosario-espiritual:formulario:${editar}:${id}`)

/** Las cuatro pantallas «Editar…»: un campo de cada una, su valor guardado y lo que se escribe. */
const PANTALLAS: { nombre: string; destino: Editar; h1: string; campo: (page: Page) => Locator; original: string; texto: string }[] = [
  { nombre: '«Editar término»', destino: EDITAR_TERMINO, h1: 'Editar término', campo: variantes, original: '', texto: 'variante a medias ficticia' },
  {
    nombre: '«Editar autor»',
    destino: EDITAR_AUTOR_1,
    h1: 'Editar autor u organización',
    campo: (page) => page.getByLabel('Fechas de vida o pontificado (opcional)'),
    original: '',
    texto: 'fechas a medias (ficticias)',
  },
  {
    nombre: '«Editar documento»',
    destino: EDITAR_OBRA_1,
    h1: 'Editar documento',
    campo: (page) => page.getByLabel('Idioma original (opcional)'),
    original: '',
    texto: 'idioma a medias (ficticio)',
  },
  {
    nombre: '«Editar edición»',
    destino: EDITAR_EDICION_1,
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
      await abrir(page, p.destino, p.h1)
      await p.campo(page).fill(p.texto)
      await page.reload()
      await expect(titulo(page)).toHaveText(p.h1)
      await expect(page.getByText(RECUPERADO)).toBeVisible()
      await expect(p.campo(page)).toHaveValue(p.texto)

      // «Cancelar» lo descarta: al volver, lo guardado y sin aviso.
      await page.getByRole('button', { name: 'Cancelar' }).click()
      await expect(titulo(page)).not.toHaveText(p.h1)
      await abrir(page, p.destino, p.h1)
      await expect(page.getByText(RECUPERADO)).toHaveCount(0)
      await expect(p.campo(page)).toHaveValue(p.original)

      // Se escribe otra vez, se recarga y se guarda: ya no queda nada anotado y, al volver, lo guardado, sin nada que
      // recuperar.
      await p.campo(page).fill(p.texto)
      await page.reload()
      await expect(page.getByText(RECUPERADO)).toBeVisible()
      expect(await anotadoEn(page, p.destino)).not.toBeNull()
      await guardarCambios(page)
      await expect(titulo(page)).not.toHaveText(p.h1)
      expect(await anotadoEn(page, p.destino)).toBeNull()
      await abrir(page, p.destino, p.h1)
      await expect(page.getByText(RECUPERADO)).toHaveCount(0)
      await expect(p.campo(page)).toHaveValue(p.texto)
      await page.reload()
      await expect(titulo(page)).toHaveText(p.h1)
      await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    })
  }

  test('con «Recargar» (la app se actualizó en otra pestaña), lo escrito se recupera y se puede guardar', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_OBRA_1, 'Editar documento')
    await page.getByLabel('Idioma original (opcional)').fill('latín ficticio')
    await simularVersionNueva(page)
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText('lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await avisoIncidenciaALaVista(page, 'No se guardó.')

    await aviso.getByRole('button', { name: 'Recargar' }).click()
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByLabel('Idioma original (opcional)')).toHaveValue('latín ficticio')
    await guardarCambios(page)
    await abrir(page, EDITAR_OBRA_1, 'Editar documento')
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

  test('lo que cambie después de guardar (p. ej., al importar) no vuelve a lo escrito aquí como «recuperado»', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_TERMINO, 'Editar término')
    await variantes(page).fill('variante escrita aquí ficticia')
    await guardarCambios(page)
    // Después llega, al importar, una versión más reciente del término.
    const copia = JSON.parse(copiaParaEditar()) as { datos: { terminos: { id: string; variantes: string[]; actualizadoEn: number }[] } }
    const t = copia.datos.terminos.find((x) => x.id === 'prueba-termino-editar')!
    t.variantes = ['variante importada ficticia']
    t.actualizadoEn = Date.now()
    await importarFusionando(page, JSON.stringify(copia))
    await abrir(page, EDITAR_TERMINO, 'Editar término')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(variantes(page)).toHaveValue('variante importada ficticia')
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
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await page.getByLabel('Lugar', { exact: true }).fill('Lugar Ficticio')
    // Sin guardar, se manda a la papelera su obra (y con ella esta edición, que no se usa).
    await abrir(page, EDITAR_OBRA_2, 'Editar documento')
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.avisos')).toContainText('Ya está en la papelera.')

    await abrir(page, EDITAR_EDICION_2, 'No encontrado')
    await expect(page.getByText('Esa edición no existe o está en la papelera.')).toBeVisible()
    await expect(page.getByText('Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este aparato.')).toBeVisible()

    await restaurarLaObra2(page)
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByLabel('Lugar', { exact: true })).toHaveValue('Lugar Ficticio')
    await expect(page.getByLabel('Editorial', { exact: true })).toHaveValue('Otra Editorial Inventada')
  })

  test('si lo que se editaba se borró definitivamente, no se promete la papelera; si hay una importación que deshacer, lo escrito se conserva por si llegó así', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await page.getByLabel('Lugar', { exact: true }).fill('Lugar Ficticio')
    // Sin guardar, se manda a la papelera su obra (y con ella esta edición) y se vacía la papelera.
    await abrir(page, EDITAR_OBRA_2, 'Editar documento')
    expect(await anotadoEn(page, EDITAR_EDICION_2)).not.toBeNull()
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.avisos')).toContainText('Ya está en la papelera.')
    await vaciarPapelera(page)

    // Los datos llegaron al importar, y esa importación se puede deshacer: no se da por perdido, por si se borró en
    // otro dispositivo (ver la prueba siguiente). Sin importación que deshacer, sí (ver «Una definición que ya no está»).
    await abrir(page, EDITAR_EDICION_2, 'No encontrado')
    await expect(page.getByText('Esa edición no existe o está en la papelera.')).toBeVisible()
    await expect(page.getByText(BORRADA_AL_IMPORTAR)).toBeVisible()
    await expect(page.getByText('papelera, lo recuperarás')).toHaveCount(0)
    await expect(page.getByText('ya no se puede recuperar')).toHaveCount(0)
    expect(await anotadoEn(page, EDITAR_EDICION_2)).not.toBeNull()
  })

  test('si se borró definitivamente en otro dispositivo y llegó así al importar, lo escrito se conserva y vuelve al deshacer la importación', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await page.getByLabel('Lugar', { exact: true }).fill('Lugar Ficticio')
    await abrir(page, 'ajustes', 'Ajustes')
    expect(await anotadoEn(page, EDITAR_EDICION_2)).not.toBeNull()

    // Sin guardar, se importa una copia de otro dispositivo en el que esa edición se mandó a la papelera y se vació la
    // papelera (queda su marca de borrado).
    const copia = JSON.parse(copiaParaEditar()) as { recuentos: Record<string, number>; datos: { ediciones: { id: string }[]; marcas: unknown[] } }
    copia.datos.ediciones = copia.datos.ediciones.filter((x) => x.id !== 'prueba-edicion-2')
    const cuando = Date.UTC(2026, 0, 2)
    copia.datos.marcas = [{ id: 'prueba-edicion-2', tabla: 'ediciones', borradoEn: cuando, actualizadoEn: cuando }]
    copia.recuentos = { ...copia.recuentos, ediciones: 1, marcas: 1 }
    await importarFusionando(page, JSON.stringify(copia))

    await abrir(page, EDITAR_EDICION_2, 'No encontrado')
    await expect(page.getByText(BORRADA_AL_IMPORTAR)).toBeVisible()
    await expect(page.getByText('ya no se puede recuperar')).toHaveCount(0)

    // Al deshacer la importación vuelve, y con ella lo escrito.
    await irA(page, 'copias')
    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Deshacer la importación' }).click()
    await expect(page.locator('.avisos')).toContainText('Importación deshecha.')
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByLabel('Lugar', { exact: true })).toHaveValue('Lugar Ficticio')
  })

  test('si ya no está entre los datos (al importar con «Reemplazar»), no se promete la papelera: lo escrito vuelve si vuelve', async ({ page }) => {
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await page.getByLabel('Lugar', { exact: true }).fill('Lugar Ficticio')
    // Sin guardar, se importa con «Reemplazar» una copia que no la tiene.
    await elegirCopia(page, copiaConTerminos(['término de otra copia ficticio']), 'otra-copia.json')
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(page.locator('.informe')).toContainText('Datos reemplazados')

    await abrir(page, EDITAR_EDICION_2, 'No encontrado')
    await expect(
      page.getByText('Lo que estabas escribiendo aquí sigue anotado en este aparato: si vuelve a estar entre tus datos (por ejemplo, al deshacer la última importación o al importar una copia que lo tenga), lo recuperarás al volver a «Editar».'),
    ).toBeVisible()
    await expect(page.getByText('papelera, lo recuperarás')).toHaveCount(0)

    // Al deshacer la importación vuelve, y con ella lo escrito.
    await irA(page, 'copias')
    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Deshacer la importación' }).click()
    await expect(page.locator('.avisos')).toContainText('Importación deshecha.')
    await abrir(page, EDITAR_EDICION_2, 'Editar edición')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(page.getByLabel('Lugar', { exact: true })).toHaveValue('Lugar Ficticio')
  })

  test('«Descartar lo recuperado» vuelve a lo guardado, y lo descartado no vuelve', async ({ page }) => {
    const fechas = page.getByLabel('Fechas de vida o pontificado (opcional)')
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_AUTOR_1, 'Editar autor u organización')
    await fechas.fill('fechas que se descartan (ficticias)')
    await salirYVolver(page, EDITAR_AUTOR_1)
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
    await abrir(page, EDITAR_OBRA_2, 'Editar documento')
    await page.getByLabel('Idioma original (opcional)').fill('idioma que no se guarda (ficticio)')
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.avisos')).toContainText('Ya está en la papelera.')
    await restaurarLaObra2(page)
    await abrir(page, EDITAR_OBRA_2, 'Editar documento')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(page.getByLabel('Idioma original (opcional)')).toHaveValue('')
  })
})

test.describe('Tipos nuevos desde «Editar…»: se añaden a su lista', () => {
  test('«Editar autor» con «Otro tipo»: el autor lo tiene y sale después al editar otro autor', async ({ page }) => {
    const casillaNueva = page.getByRole('checkbox', { name: 'Tipo Ficticio Nuevo' })
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_AUTOR_2, 'Editar autor u organización')
    await expect(casillaNueva).toHaveCount(0)
    await abrir(page, EDITAR_AUTOR_1, 'Editar autor u organización')
    await page.getByLabel('Otro tipo (se añadirá a la lista)').fill('Tipo Ficticio Nuevo')
    await guardarCambios(page)
    await abrir(page, EDITAR_AUTOR_1, 'Editar autor u organización')
    await expect(casillaNueva).toBeChecked()
    await abrir(page, EDITAR_AUTOR_2, 'Editar autor u organización')
    await expect(casillaNueva).toHaveCount(1)
    await expect(casillaNueva).not.toBeChecked()
  })

  test('«Editar documento» con un tipo de documento nuevo: sale después en otra obra y en «Añadir definición»', async ({ page }) => {
    const opcionNueva = page.locator('datalist option[value="Tipo de Documento Ficticio"]')
    await importarFusionando(page, copiaParaEditar())
    await abrir(page, EDITAR_OBRA_2, 'Editar documento')
    await expect(opcionNueva).toHaveCount(0)
    await abrir(page, EDITAR_OBRA_1, 'Editar documento')
    await page.getByLabel('Tipo de documento').fill('Tipo de Documento Ficticio')
    await guardarCambios(page)
    await abrir(page, EDITAR_OBRA_2, 'Editar documento')
    await expect(opcionNueva).toHaveCount(1)
    await abrir(page, 'nueva', 'Añadir definición')
    await expect(opcionNueva).toHaveCount(1)
  })
})
