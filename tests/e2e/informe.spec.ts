/**
 * El informe de lo que ha cambiado al traer una copia: por su nombre, con un enlace a cada cosa y lo largo detrás de un botón. Y lo que se dice
 * antes de quitar algo. Los datos son ficticios, y los del otro aparato se hacen con el núcleo de la app (aparatos.ts).
 */
import { expect, test, type Page } from '@playwright/test'
import { mandarAPapelera, terminarCapitulo, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { HA_CAMBIADO } from '../../src/ui/anunciar'
import { definicionVacia, obraFicticia, type Aparato } from '../unit/ayudas'
import { apuntar, CITA_CAMBIADA, conMuchosCambios, copiaDe, deLosDosAparatos, PAPELERA, papeleraConDeTodo, queSeCruzan, terminoDe } from './aparatos'
import { abrirInstantaneas, crearDocumentada, elegirCopia, EN_EDITAR_DEFINICION, importarFusionando, irA, nombresEnLaLista, rutaDe } from './ayudas'
import { copiaConTerminos } from './sinteticos'

const reciente = (page: Page) => page.locator('.zona-importacion .informe')
/** El de la última importación, que se puede volver a ver después. */
const queCambio = (page: Page) => page.locator('.que-cambio')
/** Lo que dice cada renglón, sin lo que lleva detrás de un botón. */
const renglones = (page: Page) => page.locator('.lo-que-cambio li > span')
const IGUAL = 'Lo que ves sigue igual: solo cambia lo que hay en la papelera o en las listas de tipos.'

const LO_DE_CRUZARSE = [
  'El término «nube de algodón» y una definición suya ya no se ven: en la copia se habían vaciado de la papelera.',
  'El término «lago inventado» y una definición suya están en la papelera: en la copia, el término estaba borrado.',
  'La definición «Cita inventada: monte ficticio.» ha pasado a Borradores. Falta la localización exacta (número, capítulo, cuestión y artículo, canon, página…).',
  `La definición «${CITA_CAMBIADA.ahora}» ha cambiado por lo que traía la copia: cita literal.`,
  'La definición «Cita inventada: monte ficticio.» ha cambiado por lo que traía la copia: localización exacta.',
  'El término «colina de juguete» se ha unido a «monte ficticio», como en la copia: una definición suya se ve ahora en «monte ficticio».',
  'El término «isla de mentira» ya no tiene el versículo Lucas 1,5.',
  'Un capítulo que ya no está terminado: Lucas 2.',
  'Un término nuevo: «cueva de papel».',
  'Un término con algún dato que no tenía.',
  'Un capítulo terminado más: Lucas 3.',
]
/** Los mismos cuando el dueño ya ha cambiado algo: no se sabe qué hizo la copia y qué él. */
const SIN_DECIR_QUIEN = [
  'El término «nube de algodón» y una definición suya ya no se ven: se vaciaron de la papelera.',
  'El término «lago inventado» y una definición suya están en la papelera.',
  LO_DE_CRUZARSE[2]!,
  `La definición «${CITA_CAMBIADA.ahora}» ha cambiado: cita literal.`,
  'La definición «Cita inventada: monte ficticio.» ha cambiado: localización exacta.',
  'El término «colina de juguete» se ha unido a «monte ficticio»: una definición suya se ve ahora en «monte ficticio».',
  ...LO_DE_CRUZARSE.slice(6),
]
const COMO_VOLVER = /^Para volver a tener lo que no lleva «Recuperar», ponlo otra vez a mano o, .+ usa «Deshacer la última importación»\.$/

/** Trae lo de este aparato y, después, lo del otro. Devuelve cómo estaba este antes. */
async function cruzarse(page: Page): Promise<Aparato> {
  const { aqui, otro } = queSeCruzan()
  await importarFusionando(page, await copiaDe(aqui))
  await importarFusionando(page, await copiaDe(otro))
  await expect(renglones(page)).toHaveText(LO_DE_CRUZARSE)
  return aqui
}

/** Lo que copia la app, sin pedir permiso para leer el portapapeles de verdad. */
async function anotarLoCopiado(page: Page): Promise<() => Promise<string | null>> {
  await page.addInitScript(() => {
    const copiado: { texto: string | null } = { texto: null }
    Object.assign(window, { copiado })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void (copiado.texto = t) } })
  })
  return () => page.evaluate(() => (window as unknown as { copiado: { texto: string | null } }).copiado.texto)
}

test.describe('lo que ha cambiado, por su nombre', () => {
  test('un renglón por causa, con un enlace a donde está cada cosa; cuáles eran y qué decían, detrás de un botón', async ({ page }) => {
    const loCopiado = await anotarLoCopiado(page)
    const antes = await cruzarse(page)
    await expect(reciente(page)).toBeFocused()
    // Cómo se vuelve a tener lo que no se puede recuperar, una vez; y entonces no se repite que se puede deshacer.
    await expect(reciente(page).locator('.ayuda')).toHaveText(COMO_VOLVER)

    const enlaceDe = (nombre: string) => reciente(page).getByRole('link', { name: nombre, exact: true })
    await expect(enlaceDe('lago inventado')).toHaveAttribute('href', rutaDe('papelera'))
    // Lo que ya no está en ningún sitio no lleva a ninguno.
    await expect(enlaceDe('nube de algodón')).toHaveCount(0)
    // Un borrador no sale en la ficha de su término: se ve donde se pone lo que le falta.
    await expect(enlaceDe('Cita inventada: monte ficticio.').first()).toHaveAttribute('href', EN_EDITAR_DEFINICION)
    await expect(enlaceDe('isla de mentira')).toHaveAttribute('href', rutaDe({ termino: 'isla-de-mentira' }))
    await expect(enlaceDe('cueva de papel')).toHaveAttribute('href', rutaDe({ termino: 'cueva-de-papel' }))
    // El que se unió a otro está en la papelera.
    await expect(enlaceDe('colina de juguete')).toHaveAttribute('href', rutaDe('papelera'))
    const cambiada = [...antes.e.definiciones.values()].find((d) => d.cita === CITA_CAMBIADA.antes)!
    await expect(enlaceDe(CITA_CAMBIADA.ahora)).toHaveAttribute('href', rutaDe({ termino: 'isla-de-mentira', definicion: cambiada.id }))

    // Con el teclado: qué definición se fue con su término.
    const cuales = reciente(page).locator('summary', { hasText: 'Ver cuáles' }).first()
    await expect(cuales).toHaveAccessibleDescription(LO_DE_CRUZARSE[0]!)
    await cuales.focus()
    await page.keyboard.press('Enter')
    await expect(reciente(page).locator('.plegable-dentro li').first()).toHaveText('La definición «Cita inventada de la nube.»')

    // Lo que el dueño había escrito, entero y con sus renglones, y para poder copiarlo.
    await reciente(page).locator('summary', { hasText: 'Ver lo que decía' }).first().click()
    const textos = reciente(page).locator('.texto-cambiado')
    await expect(textos).toHaveCount(1)
    await expect(textos.locator('strong')).toHaveText('Cita literal')
    expect(await textos.locator('dd').evaluateAll((dichos) => dichos.map((d) => (d as HTMLElement).innerText))).toEqual([CITA_CAMBIADA.antes, CITA_CAMBIADA.ahora])
    await textos.getByRole('button', { name: 'Copiar lo de antes: Cita literal' }).click()
    await expect(page.locator('.avisos')).toContainText('Copiado lo que decía antes.')
    expect(await loCopiado()).toBe(CITA_CAMBIADA.antes)
  })

  test('al volver de uno de sus enlaces, lo que cambió sigue ahí, con el foco en él; y se puede ver otra vez cuando se quiera', async ({ page }) => {
    await cruzarse(page)
    // Recién hecho está arriba: abajo no se ofrece otra vez lo mismo.
    await expect(page.getByRole('button', { name: 'Deshacer la última importación' })).toBeVisible()
    await expect(queCambio(page)).toHaveCount(0)

    await reciente(page).getByRole('link', { name: 'isla de mentira' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('isla de mentira')
    await page.goBack()
    await expect(renglones(page)).toHaveText(LO_DE_CRUZARSE)
    await expect(reciente(page)).toHaveCount(0)
    const suEnlace = queCambio(page).getByRole('link', { name: 'isla de mentira' })
    await expect(suEnlace).toBeFocused()
    await expect(suEnlace).toBeInViewport()

    // Otro día, está cerrado y se abre.
    await irA(page, 'inicio')
    await page.reload()
    await irA(page, 'copias')
    await expect(queCambio(page)).toHaveText('Qué cambió al importarla')
    await queCambio(page).locator('summary').click()
    await expect(renglones(page)).toHaveText(LO_DE_CRUZARSE)
    // Se hace con lo de ahora: lo que se restaura ya no está entre lo que se fue.
    await irA(page, 'papelera')
    await page.getByRole('button', { name: 'Restaurar «lago inventado»' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.getByRole('button', { name: 'Restaurar «lago inventado»' })).toHaveCount(0)
    await irA(page, 'copias')
    await queCambio(page).locator('summary').click()
    await expect(renglones(page)).toHaveCount(LO_DE_CRUZARSE.length - 1)
    await expect(queCambio(page)).not.toContainText('lago inventado')
  })

  test('si se recarga con el informe a la vista, sigue a la vista', async ({ page }) => {
    await cruzarse(page)
    await page.reload()
    await expect(queCambio(page)).toHaveAttribute('open')
    await expect(renglones(page)).toHaveText(LO_DE_CRUZARSE)
  })

  test('si la copia solo trae un capítulo terminado, se dice; que todo sigue igual, solo si es verdad', async ({ page }) => {
    const aqui = deLosDosAparatos()
    aqui.hacer(mandarAPapelera('definiciones', [...aqui.e.definiciones.keys()][0]!))
    await importarFusionando(page, await copiaDe(aqui))

    const otro = aqui.otro()
    otro.avanzar()
    otro.hacer(terminarCapitulo('lucas', 3))
    await importarFusionando(page, await copiaDe(otro))
    await expect(reciente(page).locator('.marca')).toHaveText('Fusión terminada.')
    await expect(renglones(page)).toHaveText(['Un capítulo terminado más: Lucas 3.'])
    await expect(reciente(page)).not.toContainText('sigue igual')

    otro.avanzar()
    otro.hacer(vaciarPapelera())
    await importarFusionando(page, await copiaDe(otro))
    await expect(reciente(page).locator('.marca')).toHaveText(`Fusión terminada. ${IGUAL}`)
    await expect(renglones(page)).toHaveCount(1)
  })

  test('si son muchos, tres de cada clase, y los demás detrás de un botón', async ({ page }) => {
    const { aqui, otro } = await conMuchosCambios()
    await importarFusionando(page, await copiaDe(aqui))
    await importarFusionando(page, await copiaDe(otro))

    const titulos = reciente(page).locator('h4')
    await expect(titulos).toHaveText(['Está en la papelera', 'Ya no dice lo mismo'])
    await expect(renglones(page)).toHaveCount(4)
    const losDemas = reciente(page).locator('summary', { hasText: 'Ver 22 más' })
    await expect(losDemas).toHaveAccessibleDescription('Está en la papelera')
    await losDemas.click()
    await expect(renglones(page)).toHaveCount(26)
  })
})

test.describe('desde su renglón se recupera lo que se ha ido', () => {
  const boton = (page: Page, nombre: string, como = 'Recuperar') => page.locator('.lo-que-cambio').getByRole('button', { name: `${como} «${nombre}»`, exact: true })
  const elDe = (page: Page, nombre: string) => page.locator('.lo-que-cambio li').filter({ has: page.getByRole('button', { name: `Recuperar «${nombre}»` }) })
  const loDicho = (page: Page) => page.locator('.avisos .aviso p')

  test('antes dice qué va a volver; después su renglón ya no está, y se sigue por el que queda en su sitio', async ({ page }) => {
    await cruzarse(page)
    const dialogo = page.getByRole('dialog')
    await boton(page, 'nube de algodón').click()
    await expect(dialogo.getByRole('heading')).toHaveText('¿Recuperar el término «nube de algodón»?')
    await expect(dialogo.locator('.dialogo-texto p')).toHaveText(['El término «nube de algodón» y una definición suya volverán a verse.'])
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(renglones(page)).toHaveText(LO_DE_CRUZARSE)

    // Todo con el teclado, uno detrás de otro.
    await expect(boton(page, 'nube de algodón')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialogo.getByRole('button', { name: 'Recuperar' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(loDicho(page).last()).toHaveText('Recuperado.')
    await expect(renglones(page)).toHaveText(SIN_DECIR_QUIEN.slice(1))
    await expect(elDe(page, 'lago inventado')).toBeFocused()
    await expect(elDe(page, 'lago inventado')).toBeInViewport()

    for (const suyo of [page.getByRole('link', { name: 'lago inventado' }), boton(page, 'lago inventado')]) {
      await page.keyboard.press('Tab')
      await expect(suyo).toBeFocused()
    }
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(elDe(page, 'colina de juguete')).toBeFocused()

    await boton(page, 'colina de juguete').focus()
    await page.keyboard.press('Enter')
    await expect(dialogo.locator('.dialogo-texto p')).toHaveText([
      'El término «colina de juguete» volverá a verse.',
      'Una definición suya se verá otra vez en «colina de juguete», y ya no en «monte ficticio».',
    ])
    await page.keyboard.press('Enter')
    await expect(page.locator('.lo-que-cambio').getByRole('button', { name: /^Recuperar/ })).toHaveCount(0)
    await expect(reciente(page).getByRole('heading', { name: 'Lo que ha cambiado' })).toBeFocused()
    // De lo demás, cómo se vuelve.
    await expect(reciente(page).locator('.ayuda')).toHaveText(COMO_VOLVER)

    // (En la lista, los que tienen algo documentado: lo de «monte ficticio» ha pasado a Borradores, y el nuevo no tiene nada.)
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['colina de juguete', 'isla de mentira', 'lago inventado', 'nube de algodón'])
  })

  test('otro día, igual; y lo que estaba abierto sigue abierto', async ({ page }) => {
    await cruzarse(page)
    await page.reload()
    await expect(renglones(page)).toHaveText(LO_DE_CRUZARSE)
    await queCambio(page).locator('summary', { hasText: 'Ver lo que decía' }).first().click()
    await expect(queCambio(page).locator('.texto-cambiado')).toContainText(CITA_CAMBIADA.antes.split('\n')[1]!)
    await boton(page, 'lago inventado').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Recuperar' }).click()
    await expect(renglones(page)).toHaveText(SIN_DECIR_QUIEN.filter((frase) => !frase.includes('lago inventado')))
    await expect(queCambio(page).locator('.texto-cambiado')).toBeVisible()
    await expect(elDe(page, 'colina de juguete')).toBeFocused()

    await page.reload()
    await queCambio(page).locator('summary').first().click()
    await expect(boton(page, 'nube de algodón')).toBeVisible()
    await expect(boton(page, 'lago inventado')).toHaveCount(0)
  })

  test('si son muchos, los que se habían pedido siguen a la vista', async ({ page }) => {
    const { aqui, otro } = await conMuchosCambios(100)
    await importarFusionando(page, await copiaDe(aqui))
    await importarFusionando(page, await copiaDe(otro))
    await reciente(page).locator('summary', { hasText: 'Ver 97 más' }).click()
    const todos = page.locator('.lo-que-cambio li[data-registro]')
    // Una lista pinta de una vez los 80 primeros; los demás, al bajar.
    await expect(todos).toHaveCount(3 + 80)
    await todos.last().scrollIntoViewIfNeeded()
    await expect(todos).toHaveCount(100)
    const elDeAbajo = todos.nth(94)
    const elSiguiente = await todos.nth(95).getAttribute('data-registro')

    await elDeAbajo.getByRole('button').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Recuperar' }).click()
    await expect(reciente(page).locator('summary', { hasText: 'Ver 96 más' })).toBeVisible()
    await expect(todos).toHaveCount(99)
    await expect(elDeAbajo).toHaveAttribute('data-registro', elSiguiente!)
    await expect(elDeAbajo).toBeFocused()
    await expect(elDeAbajo).toBeInViewport()
  })

  test('también lo que se va al volver atrás: lo que se restauró después de importar', async ({ page }) => {
    const a = deLosDosAparatos()
    a.hacer(mandarAPapelera('terminos', terminoDe(a, 'lago inventado')))
    await importarFusionando(page, await copiaDe(a))
    await importarFusionando(page, copiaConTerminos(['roca de goma']))
    await irA(page, 'papelera')
    await page.getByRole('button', { name: 'Restaurar «lago inventado»' }).click()
    const dialogo = page.getByRole('dialog')
    await dialogo.getByRole('button', { name: 'Restaurar' }).click()
    await expect(page.getByText('La papelera está vacía')).toBeVisible()

    await irA(page, 'copias')
    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await dialogo.getByRole('button', { name: 'Deshacer la importación' }).click()
    const alDeshacer = page.locator('.deshacer .informe')
    const delLago = renglones(page).filter({ hasText: 'lago inventado' })
    await expect(delLago).toHaveText('El término «lago inventado» y una definición suya están en la papelera.')
    // Lo que vino con la copia no se puede recuperar así: ya no queda nada guardado. Se dice cómo volver a ello.
    await expect(alDeshacer).toContainText('roca de goma')
    await expect(boton(page, 'roca de goma')).toHaveCount(0)
    await expect(alDeshacer.locator('.ayuda')).toHaveText(/ restaura la instantánea más reciente\.$/)

    await boton(page, 'lago inventado').click()
    await dialogo.getByRole('button', { name: 'Recuperar' }).click()
    await expect(delLago).toHaveCount(0)
    await expect(alDeshacer).toContainText('roca de goma')
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['isla de mentira', 'lago inventado', 'monte ficticio'])
  })

  test('de lo que se sigue viendo porque algo lo usa, «Restaurar»', async ({ page }) => {
    await importarFusionando(page, await copiaDe(papeleraConDeTodo()))
    const { documentoEnUso, enUso } = PAPELERA
    await expect(renglones(page).filter({ hasText: 'pero se sigue viendo' })).toHaveCount(2)
    await boton(page, documentoEnUso, 'Restaurar').click()
    const dialogo = page.getByRole('dialog', { name: `¿Restaurar el documento «${documentoEnUso}»?` })
    await expect(dialogo.locator('.dialogo-texto p')).toHaveText([`El documento «${documentoEnUso}» ya no estará en la papelera.`])
    await dialogo.getByRole('button', { name: 'Restaurar' }).click()
    await expect(loDicho(page).last()).toHaveText('Restaurado.')
    await expect(boton(page, documentoEnUso, 'Restaurar')).toHaveCount(0)
    await expect(boton(page, enUso, 'Restaurar')).toBeVisible()
  })

  test('si ya se recuperó en otra pestaña, lo dice, y su renglón se va', async ({ page, context }) => {
    await cruzarse(page)
    const otra = await context.newPage()
    await irA(otra, 'papelera')
    await otra.getByRole('button', { name: 'Restaurar «lago inventado»' }).click()
    await otra.getByRole('dialog').getByRole('button', { name: 'Restaurar' }).click()
    await expect(otra.getByRole('button', { name: 'Restaurar «lago inventado»' })).toHaveCount(0)

    await page.bringToFront()
    await boton(page, 'lago inventado').click()
    await expect(page.locator('.avisos .aviso-error p')).toHaveText('No hace falta recuperarlo: ya se ve.')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(boton(page, 'lago inventado')).toHaveCount(0)
    await expect(renglones(page)).toHaveCount(LO_DE_CRUZARSE.length - 1)
  })
})

test.describe('antes de quitar algo se dice cuánto, también lo que hay apuntado', () => {
  /** Lo de este aparato, con algo apuntado de cada clase. */
  async function conApuntes(page: Page): Promise<Aparato> {
    const a = deLosDosAparatos()
    apuntar(a, 'lago inventado', 'isla de mentira')
    await importarFusionando(page, await copiaDe(a))
    return a
  }
  const SE_VA =
    'Se quitarán de este aparato 3 términos, 3 definiciones, un documento, una edición, un autor, 2 versículos, una familia de palabras, una expresión enlazada con sus palabras y un capítulo terminado que esa copia no tiene.'

  test('«Reemplazar», «Deshacer» y «Restaurar»: la pregunta lo cuenta y, después, el informe lo nombra', async ({ page }) => {
    await conApuntes(page)
    await elegirCopia(page, copiaConTerminos(['roca de goma']), 'pequena.json')
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText(SE_VA)
    await dialogo.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(reciente(page)).toContainText('Datos reemplazados por los de la copia.')
    await expect(renglones(page).filter({ hasText: /^El término «lago inventado»/ })).toHaveText(
      'El término «lago inventado» y una definición suya no están en la copia. Tenía 2 versículos: Lucas 1,2 y Lucas 1,5. Era de la familia de «isla de mentira». Era una de las palabras de «isla de mentira».',
    )
    await expect(renglones(page).filter({ hasText: 'Lucas 3' })).toHaveText('Un capítulo que ya no está terminado: Lucas 3.')

    // En la lista de instantáneas, lo que había se cuenta entero.
    await abrirInstantaneas(page)
    const deAntes = page.locator('.instantaneas > li').first()
    await expect(deAntes).toContainText(
      'Contiene 3 términos, 3 definiciones, 1 autor u organización, 1 documento, 1 edición, 2 versículos, 1 familia de palabras, 1 expresión enlazada y 1 capítulo terminado.',
    )

    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await expect(dialogo).toContainText('Se quitarán de este aparato un término, una definición, un documento y un autor que esa instantánea no tiene.')
    await dialogo.getByRole('button', { name: 'Deshacer la importación' }).click()
    const alDeshacer = page.locator('.deshacer .resultado-instantaneas .informe')
    await expect(alDeshacer).toContainText('Listo: tus datos vuelven a estar como antes de importar.')
    await expect(alDeshacer.getByRole('link', { name: 'lago inventado' }).first()).toHaveAttribute('href', rutaDe({ termino: 'lago-inventado' }))
    await expect(alDeshacer).toContainText('roca de goma')

    // Y volver a lo de la copia, desde la instantánea que se acaba de guardar, vuelve a quitar lo de aquí.
    await page.locator('.instantaneas > li').first().getByRole('button', { name: 'Restaurar' }).click()
    await expect(dialogo).toContainText(SE_VA.replace('copia', 'instantánea'))
    await dialogo.getByRole('button', { name: 'Restaurar la instantánea' }).click()
    const alRestaurar = page.locator('[data-apartado="instantaneas"] .resultado-instantaneas .informe')
    await expect(alRestaurar).toContainText('Listo: tus datos vuelven a estar como en la instantánea.')
    await expect(alRestaurar).toContainText('roca de goma')
  })

  /**
   * Los documentos que se proponen para unir son siempre del mismo autor, y así ninguna definición pierde el suyo. Para ver que se diría,
   * unos datos que la app no deja escribir: un autor sin nombre (solo un acento suelto), que se confunde con no tener ninguno.
   */
  test('al unir documentos: si alguna definición fuera a pasar a Borradores, se dice antes, y cuántas han pasado al terminar', async ({ page }) => {
    const a = deLosDosAparatos()
    const sinNombre = a.guardar('autores', null, { nombre: '\u0301', clase: 'persona', tipos: [], notaFechas: '' })
    const deEse = a.guardar('obras', null, obraFicticia(sinNombre.id, { titulo: 'Libro Repetido' }))
    const enElLago = { ...definicionVacia(terminoDe(a, 'lago inventado')), obraId: deEse.id, localizacion: 'cap. 4', fechaConsulta: '2026-01-01' }
    for (const cita of ['Una cita inventada del libro.', 'Otra cita inventada del libro.']) a.guardar('definiciones', null, { ...enElLago, cita })
    a.avanzar()
    a.guardar('obras', null, obraFicticia(null, { titulo: 'Libro Repetido' }))
    await importarFusionando(page, await copiaDe(a))

    const grupo = page.getByRole('group', { name: 'Documento: «Libro Repetido». ¿Cuál se queda?' })
    await grupo.getByRole('radio').nth(1).check()
    await grupo.getByRole('button', { name: 'Unir «Libro Repetido» (documentos)' }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText('Ojo: 2 definiciones del documento «Libro Repetido» pasarían a Borradores. Falta el autor (persona u organización).')
    await dialogo.getByRole('button', { name: 'Unir' }).click()
    await expect(page.locator('.avisos')).toContainText('Ojo: 2 definiciones han pasado a Borradores: ya no salen en la ficha.')
  })

  test('si no se quita nada, no se dice nada de quitar', async ({ page }) => {
    const otro = (await conApuntes(page)).otro()
    otro.avanzar()
    otro.guardar('terminos', null, { nombre: 'roca de goma', variantes: [] })
    await elegirCopia(page, await copiaDe(otro))
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(page.getByRole('dialog')).toContainText('Todo lo que tienes ahora')
    await expect(page.getByRole('dialog')).not.toContainText('Se quitará')
  })

  test('si mientras se lee la pregunta otra pestaña guarda algo, se pregunta otra vez, con lo de ahora', async ({ page, context }) => {
    await conApuntes(page)
    const otra = await context.newPage()
    const enLaOtra = (termino: string) => crearDocumentada(otra, { termino, obra: `Tratado de ${termino}`, autor: `Autora de ${termino}` })
    const dialogo = page.getByRole('dialog')

    await elegirCopia(page, copiaConTerminos(['roca de goma']))
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(dialogo).toContainText('Se quitarán de este aparato 3 términos')
    await enLaOtra('nube de algodón')
    await page.bringToFront()
    await dialogo.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(dialogo).toContainText(HA_CAMBIADO)
    await expect(dialogo).toContainText('Se quitarán de este aparato 4 términos')
    await dialogo.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(reciente(page)).toContainText('Datos reemplazados por los de la copia.')

    await abrirInstantaneas(page)
    await page.locator('.instantaneas > li').first().getByRole('button', { name: 'Restaurar' }).click()
    await expect(dialogo).toContainText('Se quitarán de este aparato un término')
    await enLaOtra('lluvia de papel')
    await page.bringToFront()
    await dialogo.getByRole('button', { name: 'Restaurar la instantánea' }).click()
    await expect(dialogo).toContainText(HA_CAMBIADO)
    await expect(dialogo).toContainText('Se quitarán de este aparato 2 términos')
    // Y se puede decir que no: no se ha hecho nada.
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['lluvia de papel', 'roca de goma'])
  })
})
