import { expect, test, type Page } from '@playwright/test'
import { ponerLoDeLaV1 } from '../datos/v1/cargar'

/**
 * Las direcciones (#/…) que daba la versión 1.0.0: las que el dueño puede tener en un marcador, en un icono o en una
 * nota. Aquí están escritas a mano, una por una y tal como las daba, con los datos que dejó (tests/datos/v1).
 *
 * ESTAS DIRECCIONES NO SE CAMBIAN NUNCA. Las demás pruebas van a las pantallas con las ayudas de ./ayudas.ts, que
 * cambian a la vez que la app (src/ui/rutas.ts): si a una pantalla se le cambia la dirección en los dos sitios, todas
 * siguen pasando, y los marcadores del dueño dejarían de abrir. Por eso esta prueba no usa esas ayudas. Si una pantalla
 * se muda, su dirección de antes tiene que seguir llevando a ella; lo que sí puede cambiar es el título que se espera.
 */
const campo = (nombre: string) => (page: Page) => page.locator(`[data-campo="${nombre}"]`).getByRole('textbox')
const termino = (page: Page) => page.locator('[data-campo="termino"]').getByRole('combobox')
const autorElegido = (page: Page) => page.locator('.selector-autor [aria-current="true"]')
const definiciones = (page: Page) => page.locator('.tarjeta')

const DE_LA_V1: { direccion: string; titulo: string; ademas?: (page: Page) => Promise<void> }[] = [
  { direccion: '#/', titulo: 'Inicio' },
  {
    direccion: '#/termino/palabra-ficticia',
    titulo: 'palabra ficticia',
    ademas: async (page) => {
      await expect.soft(autorElegido(page)).toHaveText('Todas (5)')
      await expect.soft(definiciones(page)).toHaveCount(5)
    },
  },
  {
    // Con un autor ya elegido: solo lo suyo.
    direccion: '#/termino/palabra-ficticia?autor=53c1f237-bca3-4b06-99a3-db6079938c46',
    titulo: 'palabra ficticia',
    ademas: async (page) => {
      await expect.soft(autorElegido(page)).toHaveText('Organización Ficticia · 1950')
      await expect.soft(definiciones(page)).toHaveCount(1)
    },
  },
  { direccion: '#/nueva', titulo: 'Añadir definición', ademas: (page) => expect.soft(termino(page)).toHaveValue('') },
  {
    // «Añadir definición» desde la ficha de un término: con él ya puesto.
    direccion: '#/nueva?termino=5c7933c6-8b11-4d88-b7f6-e24e621486bb',
    titulo: 'Añadir definición',
    ademas: (page) => expect.soft(termino(page)).toHaveValue('palabra ficticia'),
  },
  {
    direccion: '#/definicion/c02118a2-9c67-40fe-8bdc-622638a4904c',
    titulo: 'Editar definición',
    ademas: (page) => expect.soft(campo('cita')(page)).toHaveValue(/^Cita inventada A01/),
  },
  { direccion: '#/borradores', titulo: 'Borradores' },
  { direccion: '#/ajustes', titulo: 'Ajustes' },
  { direccion: '#/papelera', titulo: 'Papelera' },
  { direccion: '#/instalar', titulo: 'Cómo instalar' },
  { direccion: '#/autor/e810cb95-ce10-4625-b723-f21bb730beee', titulo: 'Papa Ficticio' },
  {
    direccion: '#/editar/terminos/5c7933c6-8b11-4d88-b7f6-e24e621486bb',
    titulo: 'Editar término',
    ademas: (page) => expect.soft(campo('nombre')(page)).toHaveValue('palabra ficticia'),
  },
  {
    direccion: '#/editar/autores/e810cb95-ce10-4625-b723-f21bb730beee',
    titulo: 'Editar autor u organización',
    ademas: (page) => expect.soft(campo('nombre')(page)).toHaveValue('Papa Ficticio'),
  },
  {
    direccion: '#/editar/obras/d68bc3f4-140e-4173-84ba-fc9fb312c9d3',
    titulo: 'Editar documento',
    ademas: (page) => expect.soft(campo('titulo')(page)).toHaveValue('Regla Inventada'),
  },
  {
    direccion: '#/editar/ediciones/fea61299-bed5-460b-8dec-53d7f3ccafcc',
    titulo: 'Editar edición',
    ademas: (page) => expect.soft(page.getByLabel('Editorial')).toHaveValue('Editorial Inventada'),
  },
]

test('las direcciones que daba la versión 1.0.0 (los marcadores del dueño) siguen abriendo su pantalla', async ({ page }) => {
  // Sin los formularios a medias: aquí se mira qué abre cada dirección, no lo que se quedó escrito en ella.
  await ponerLoDeLaV1(page, { localStorage: {} })
  for (const { direccion, titulo, ademas } of DE_LA_V1) {
    await test.step(direccion, async () => {
      // Como al tocar un marcador: la app se abre desde cero y directamente en esa dirección.
      await page.goto('about:blank')
      await page.goto(`./${direccion}`)
      const encabezado = page.getByRole('heading', { level: 1 })
      await expect.soft(encabezado, direccion).toHaveText(titulo)
      // (Si no es la pantalla que era, lo demás no dice nada nuevo.)
      if ((await encabezado.textContent()) === titulo) await ademas?.(page)
    })
  }
})
