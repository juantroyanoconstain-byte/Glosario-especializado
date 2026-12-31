/**
 * Lo que un programa puede comprobar de la accesibilidad (nombres, papeles, orden de los títulos, contraste…), en todas las
 * pantallas y diálogos, en teléfono y en computador, en claro y en oscuro. Lo hace axe-core, que solo se usa aquí: no va en la app.
 *
 * Que no haya fallos no quiere decir que todo esté bien: el foco, lo que se oye y el teclado los miran las demás pruebas, y una persona.
 * Una pantalla o un diálogo nuevos se añaden a su lista, más abajo, y con eso se miran de las cuatro maneras.
 */
import { expect, test, type Page } from '@playwright/test'
import axe from 'axe-core'
import { abrirInstantaneas, elegirCopia, guardar, importarFusionando, irA, type Destino } from './ayudas'
import { copiaConAutoresDuplicados, copiaConTerminos, copiaCuatroFuentes, ID_FUENTES, juntarCopias, SLUG_FUENTES } from './sinteticos'
import { dosPreferidas, guardarUnaQueSeFue, todoEnUso, traer } from './ayudas-varios'

const PALABRAS = { otro: 'otro término ficticio', aMedias: 'término a medias ficticio', sinDefinir: 'término sin definir ficticio', borrado: 'término borrado ficticio' }

/** Un poco de todo: definiciones completas y a medias, un término sin ninguna, autores repetidos y algo en la papelera. */
function copiaConDeTodo(): string {
  const c = JSON.parse(juntarCopias(copiaCuatroFuentes(), copiaConAutoresDuplicados(), copiaConTerminos([PALABRAS.otro, PALABRAS.borrado], [PALABRAS.aMedias], [PALABRAS.sinDefinir]))) as {
    datos: { terminos: { id: string; nombre: string; borradoEn: number | null }[]; definiciones: { terminoId: string; borradoEn: number | null }[] }
  }
  const borrado = c.datos.terminos.find((t) => t.nombre === PALABRAS.borrado)!
  const cuando = Date.UTC(2026, 0, 2)
  borrado.borradoEn = cuando
  for (const d of c.datos.definiciones) if (d.terminoId === borrado.id) d.borradoEn = cuando
  return JSON.stringify(c)
}

/** Algo que mirar: cómo se llama y cómo se llega. */
type Vista = [nombre: string, abrir: (page: Page) => Promise<void>]

const en = (destino: Destino) => (page: Page) => irA(page, destino)
const FICHA: Destino = { termino: SLUG_FUENTES }

/** Una definición que está en dos términos, y en uno hay dos preferidas. */
const VARIOS = dosPreferidas()
/** Un término, su documento, su edición y sus autores, en la papelera, pero en uso. */
const USADO = todoEnUso()

/** Las que se ven distintas cuando todavía no hay nada. */
const VACIAS: Vista[] = [
  ['Inicio', en('inicio')],
  ['Glosario', en('glosario')],
  ['Borradores', en('borradores')],
  ['Papelera', en('papelera')],
  ['Copias', en('copias')],
  ['Añadir definición', en('nueva')],
]

const PANTALLAS: Vista[] = [
  ['Inicio', en('inicio')],
  ['Biblia', en('biblia')],
  ['Glosario', en('glosario')],
  ['Glosario, con los que faltan', en('glosarioConLosQueFaltan')],
  [
    'Glosario, buscando',
    async (page) => {
      await irA(page, 'glosario')
      await page.getByRole('searchbox').first().fill('ficticio')
    },
  ],
  [
    'Glosario, sin resultados',
    async (page) => {
      await irA(page, 'glosario')
      await page.getByRole('searchbox').first().fill('zzzz')
    },
  ],
  ['Ficha', en(FICHA)],
  ['Ficha, con un autor elegido', en({ termino: SLUG_FUENTES, autor: ID_FUENTES.papa })],
  ['Autor', en({ autor: ID_FUENTES.papa })],
  ['Editar definición', en({ definicion: ID_FUENTES.defRegla })],
  ['Editar término', en({ editar: 'terminos', id: ID_FUENTES.termino })],
  ['Editar autor', en({ editar: 'autores', id: ID_FUENTES.papa })],
  ['Editar documento', en({ editar: 'obras', id: ID_FUENTES.regla })],
  ['Editar edición', en({ editar: 'ediciones', id: ID_FUENTES.edicionRegla })],
  [
    'Ficha, con una definición que está también en otro término y con dos preferidas',
    async (page) => {
      await traer(page, VARIOS)
      await irA(page, { termino: VARIOS.lago })
      await expect(page.getByRole('button', { name: 'Dejar solo la que se ve' })).toBeVisible()
    },
  ],
  ['Editar definición, de dos términos', en({ definicion: VARIOS.compartida })],
  [
    'Ficha, en uso, con la fuente entera',
    async (page) => {
      await traer(page, USADO)
      await irA(page, { termino: USADO.termino })
      await page.locator('.detalles-fuente summary').click()
      await expect(page.locator('.nota-linea.en-uso')).toHaveCount(4)
    },
  ],
  ['Autor, en uso', en({ autor: USADO.autor })],
  ['Editar término, en uso', en({ editar: 'terminos', id: USADO.termino })],
  ['Editar documento, en uso', en({ editar: 'obras', id: USADO.obra })],
  ['Editar edición, en uso', en({ editar: 'ediciones', id: USADO.edicion })],
  ['Editar definición, que se ha ido a la papelera', (page) => guardarUnaQueSeFue(page, VARIOS.sola, VARIOS.lago)],
  ['Localizar', en('localizar')],
  ['Más', en('mas')],
  ['Borradores', en('borradores')],
  ['Papelera', en('papelera')],
  [
    'Copias, con las instantáneas',
    async (page) => {
      await irA(page, 'copias')
      await abrirInstantaneas(page)
    },
  ],
  ['Copias, con un archivo elegido', (page) => elegirCopia(page, copiaCuatroFuentes())],
  ['Ajustes', en('ajustes')],
  ['Cómo instalar', en('instalar')],
  ['No encontrado', en({ termino: 'un-termino-que-no-existe' })],
]

/** Los diálogos, abiertos. (Después de mirarlos se cierran con Escape.) */
const DIALOGOS: Vista[] = [
  [
    'Más acciones de una tarjeta',
    async (page) => {
      await irA(page, FICHA)
      await page.locator('.tarjeta').first().getByRole('button', { name: /^Más acciones de / }).click()
    },
  ],
  [
    'Mandar una definición a la papelera',
    async (page) => {
      await irA(page, FICHA)
      await page.locator('.tarjeta').first().getByRole('button', { name: /^Más acciones de / }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera', exact: true }).click()
      await expect(page.getByRole('dialog', { name: '¿Mandar esta definición a la papelera?' })).toBeVisible()
    },
  ],
  [
    'Mandar a la papelera una definición que está en dos términos',
    async (page) => {
      await traer(page, VARIOS)
      await irA(page, { termino: VARIOS.lago })
      await page.locator(`.tarjeta[data-definicion="${VARIOS.compartida}"]`).getByRole('button', { name: /^Más acciones de / }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera', exact: true }).click()
      await expect(page.getByRole('dialog')).toContainText('monte ficticio')
    },
  ],
  [
    'Mandar a la papelera un término, con sus definiciones',
    async (page) => {
      await irA(page, { editar: 'terminos', id: VARIOS.lago })
      await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    },
  ],
  [
    'Restaurar un término en uso, con lo que vuelve con él',
    async (page) => {
      await traer(page, USADO)
      await irA(page, { termino: USADO.termino })
      await page.locator('.recado.en-uso').getByRole('button').click()
    },
  ],
  [
    'Copiar o compartir la cita',
    async (page) => {
      await irA(page, FICHA)
      await page.locator('.tarjeta').first().getByRole('button', { name: /^Copiar la cita de / }).click()
    },
  ],
  [
    'Vaciar la papelera',
    async (page) => {
      await irA(page, 'papelera')
      await page.getByRole('button', { name: 'Vaciar la papelera' }).click()
    },
  ],
  [
    'Reemplazar todos los datos',
    async (page) => {
      await elegirCopia(page, copiaCuatroFuentes())
      await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    },
  ],
]

const TAMANOS = { 'en un teléfono': { width: 390, height: 844 }, 'en un computador': { width: 1280, height: 800 } }
const COLORES = { 'en claro': 'light', 'en oscuro': 'dark' } as const

/** Lo que se tiene que haber comprobado como poco: si la pantalla no se viera, tampoco habría fallos. */
const EN_UNA_PANTALLA = ['color-contrast', 'link-name', 'page-has-heading-one']
/** Con un diálogo abierto se mira solo el diálogo: lo de detrás no se puede usar, y para un lector de pantalla no está. */
const EN_UN_DIALOGO = ['color-contrast', 'button-name']

/**
 * A axe le parece tapado todo lo de una página si su punto medio cae debajo de una barra de las que se quedan quietas (la de arriba, la de
 * abajo): depende de lo larga que sea y de por dónde vaya, y entonces no puede comprobar ningún color. Si toca, se mueve la página.
 */
const queNoParezcaTapada = (page: Page) =>
  page.evaluate(() => {
    const { scrollHeight, clientHeight, clientWidth } = document.documentElement
    const [x, y] = [clientWidth / 2, scrollHeight / 2 - scrollY]
    const laTapa = (e: Element) => {
      const { left, top, right, bottom } = e.getBoundingClientRect()
      return /fixed|sticky/.test(getComputedStyle(e).position) && left <= x && x <= right && top <= y && y <= bottom
    }
    if ([...document.querySelectorAll('body *:not(dialog, dialog *)')].some(laTapa)) scrollTo(0, (scrollHeight - clientHeight) / 2)
  })

/** Los fallos de lo que se ve ahora, uno por renglón: qué regla, qué pide y en qué elementos. */
async function fallos(page: Page, donde: string, comoPoco = EN_UNA_PANTALLA): Promise<string[]> {
  await queNoParezcaTapada(page)
  // Se le pide al navegador desde fuera de la página: la app no puede cargar nada que no sea suyo (seguridad.spec.ts).
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(axe.source)
  const { bien, mal } = await page.evaluate(async () => {
    const { passes, violations } = await (window as unknown as { axe: typeof axe }).axe.run(document, { resultTypes: ['violations'] })
    return {
      bien: passes.map((v) => v.id),
      mal: violations.map((v) => ({ regla: v.id, pide: v.help, en: v.nodes.map((n) => `${n.target.join(' ')} (${n.any.concat(n.all, n.none)[0]?.message ?? ''})`) })),
    }
  })
  expect(bien.concat(mal.map((v) => v.regla)), `${donde}: lo que se ha comprobado`).toEqual(expect.arrayContaining(comoPoco))
  return mal.map((v) => `${donde} · ${v.regla}: ${v.pide}\n    ${v.en.join('\n    ')}`)
}

async function mirarPantallas(page: Page, vistas: readonly Vista[]): Promise<string> {
  const todos: string[] = []
  for (const [nombre, abrir] of vistas) {
    await abrir(page)
    // (La lista del Glosario, que en un teléfono no se ve desde una ficha, tiene también su título.)
    await expect(page.locator('h1').filter({ visible: true }).first()).toBeVisible()
    todos.push(...(await fallos(page, nombre)))
  }
  return todos.join('\n')
}

async function mirarDialogos(page: Page, vistas: readonly Vista[]): Promise<string> {
  const todos: string[] = []
  for (const [nombre, abrir] of vistas) {
    await abrir(page)
    await expect(page.getByRole('dialog')).toBeVisible()
    todos.push(...(await fallos(page, nombre, EN_UN_DIALOGO)))
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  return todos.join('\n')
}

for (const [tamano, viewport] of Object.entries(TAMANOS)) {
  for (const [color, colorScheme] of Object.entries(COLORES)) {
    test.describe(`Sin fallos automáticos de accesibilidad, ${tamano} y ${color}`, () => {
      test.use({ viewport, colorScheme, contextOptions: { reducedMotion: 'reduce' } })

      test('las pantallas vacías', async ({ page }) => {
        await page.goto('./')
        expect(await mirarPantallas(page, VACIAS)).toBe('')
      })

      test('las pantallas con datos', async ({ page }) => {
        await importarFusionando(page, copiaConDeTodo())
        expect(await mirarPantallas(page, PANTALLAS)).toBe('')
      })

      test('el formulario de una definición, abierto entero y con lo que falta', async ({ page }) => {
        await importarFusionando(page, copiaConDeTodo())
        await irA(page, 'nueva')
        await page.locator('form details, .formulario details').evaluateAll((todos) => todos.forEach((d) => ((d as HTMLDetailsElement).open = true)))
        const delFormulario = await fallos(page, 'Abierto entero')
        await guardar(page)
        await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible()
        delFormulario.push(...(await fallos(page, 'Con lo que falta')))
        expect(delFormulario.join('\n')).toBe('')
      })

      test('los diálogos', async ({ page }) => {
        await importarFusionando(page, copiaConDeTodo())
        expect(await mirarDialogos(page, DIALOGOS)).toBe('')
      })
    })
  }
}
