import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  campo,
  crearDocumentada,
  direccionDe,
  EN_EDITAR_DEFINICION,
  enElMenuDe,
  FICTICIA,
  guardar,
  guardarComoBorrador,
  irA,
  rellenarDefinicion,
  SLUG,
  type DatosFormulario,
} from './ayudas'

/** El título del resumen de errores cuando, al pulsar «Guardar», faltan datos. */
const NO_SE_GUARDO = 'No se guardó: faltan datos para que esté documentada'
/** Lo que el resumen aconseja entonces: como borrador, sí se guardaría. */
const CONSEJO_BORRADOR = 'Si aún no los tienes, usa «Guardar como borrador»: quedará en Borradores, sin salir en la ficha.'
/** El título cuando lo que impide guardar impide también guardarla como borrador (p. ej., sin término). */
const REVISA = 'No se guardó: revisa estos datos'

/**
 * Los mensajes exactos de lo que falta (los de faltantes, en src/dominio/validacion.ts). El del término es otro: sin
 * término, el formulario se para antes (aplicarFormulario, en src/ui/vistas/formulario.ts), porque sin él no se puede
 * guardar nada, ni siquiera un borrador.
 */
const FALTA = {
  termino: 'Escribe el término (es lo único imprescindible para guardar un borrador).',
  obra: 'Falta la obra de donde sale la cita.',
  autor: 'Falta el autor (persona u organización).',
  tipoDocumento: 'Falta el tipo de documento de la obra.',
  cita: 'Falta la cita literal.',
  localizacion: 'Falta la localización exacta (número, capítulo, cuestión y artículo, canon, página…).',
  fecha: 'Falta la fecha del texto (en la definición o en su obra). Si no se sabe, márcala como «desconocida».',
  consulta:
    'Falta dónde consultarla: una URL que lleve al texto citado (con fecha de consulta) o una edición identificada (editorial y año) con la página.',
  fechaConsulta: 'Falta la fecha de consulta de la URL.',
  edicion: 'La edición necesita editorial y año.',
  pagina: 'Falta la página (si no hay páginas fijas, el capítulo, la sección o la posición; en audio o video, el minuto).',
}

/**
 * Comprueba que no se guardó nada de `termino`, ni siquiera como borrador: Inicio sigue sin nada en la A–Z, y en
 * «Borradores» solo están los `previos` que ya había (nada de ese término, ni el término sin definiciones).
 */
async function noSeGuardo(page: Page, termino: string, previos = 0): Promise<void> {
  await irA(page, 'glosario')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Glosario')
  // No hay ningún término o, si ya había un borrador, ninguno definido.
  await expect(page.getByRole('heading', { name: previos ? 'Ningún término definido todavía' : 'Aquí estarán tus términos, de la A a la Z' })).toBeVisible()
  if (termino) await expect(page.getByText(termino)).toHaveCount(0)
  await irA(page, 'borradores')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Borradores')
  await expect(page.locator('.item-borrador')).toHaveCount(previos)
  await expect(page.locator('.sin-definiciones')).toHaveCount(0)
  if (termino) await expect(page.locator('.vista-borradores').getByText(termino)).toHaveCount(0)
}

test.describe('Criterio 1: validación', () => {
  test('sin localización no se guarda como documentada y el error aparece junto al campo', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, localizacion: '' })
    await guardar(page)
    const localizacion = campo(page, 'localizacion')
    await expect(localizacion.locator('.error-campo')).toHaveText(/Falta la localización exacta/)
    await expect(localizacion.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
    // El error se ve (no basta con que su texto esté en la página) y no sale en ningún otro campo.
    await expect(localizacion.locator('.error-campo')).toBeVisible()
    await expect(page.locator('.error-campo:not([hidden])')).toHaveCount(1)
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1)
    await expect(page.locator('.resumen-errores')).toContainText('faltan datos para que esté documentada')
    // Como lo que falta es un dato, aconseja guardarla como borrador.
    await expect(page.locator('.resumen-errores')).toContainText(CONSEJO_BORRADOR)
    await expect(page).toHaveURL(direccionDe('nueva'))
    // Nada se guardó.
    await irA(page, 'glosario')
    await expect(page.getByText(FICTICIA.termino)).toHaveCount(0)
    // Ni siquiera como borrador: «Borradores» no tiene nada de ese término.
    await noSeGuardo(page, FICTICIA.termino)
  })

  test('como borrador va a «Borradores», no a la ficha, y el término no sale en la A–Z', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'término solo en borrador', localizacion: '' })
    await guardarComoBorrador(page)
    await expect(page).toHaveURL(direccionDe('borradores'))
    const borrador = page.locator('.item-borrador')
    await expect(borrador).toHaveCount(1)
    await expect(borrador).toContainText('término solo en borrador')
    await expect(borrador).toContainText('Falta la localización exacta')
    await expect(borrador).toContainText('no sale en el índice A–Z')
    await expect(borrador.locator('.etiqueta.sin-documentar')).toHaveText('sin definiciones documentadas')
    // Cada cosa pendiente cuenta una sola vez.
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Borradores 1', exact: true })).toBeVisible()
    await expect(page.locator('.sin-definiciones')).toHaveCount(0)

    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos')).toHaveCount(0)
    await expect(page.getByText('término solo en borrador')).toHaveCount(0)

    await irA(page, { termino: 'termino-solo-en-borrador' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('término solo en borrador')
    await expect(page.locator('.tarjeta')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '«término solo en borrador» todavía no tiene definiciones' })).toBeVisible()
  })

  test('con una definición documentada y otra en borrador, la ficha muestra solo la documentada y avisa del borrador', async ({ page }) => {
    await crearDocumentada(page)
    // Otra del mismo término y de la misma obra (ya registrada), sin localización: como borrador.
    const otraCita = 'Otra cita inventada para las pruebas, aún sin localización.'
    await rellenarDefinicion(page, { termino: FICTICIA.termino, obra: FICTICIA.obra, cita: otraCita, url: FICTICIA.url })
    await guardarComoBorrador(page)
    await expect(page).toHaveURL(direccionDe('borradores'))

    // La ficha: una sola tarjeta, la documentada, y el aviso de que hay un borrador.
    await irA(page, { termino: SLUG })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(FICTICIA.termino)
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${FICTICIA.cita}»`)
    await expect(page.getByText(otraCita)).toHaveCount(0)
    // Sus datos cuentan solo esa. (Con una sola no hay de quién elegir: antes salía una etiqueta «Todas (1)».)
    await expect(page.locator('.dos-datos b').first()).toHaveText('1 definición')
    await expect(page.locator('.selector-autor')).toHaveCount(0)
    const aviso = page.locator('.vista-termino > p.nota')
    await expect(aviso).toHaveText('Hay 1 borrador de este término sin completar: ver Borradores.')

    // Desde el aviso, «Borradores» lista la otra, con lo que le falta.
    await aviso.getByRole('link', { name: 'ver Borradores' }).click()
    await expect(page).toHaveURL(direccionDe('borradores'))
    const borrador = page.locator('.item-borrador')
    await expect(borrador).toHaveCount(1)
    await expect(borrador).toContainText(FICTICIA.termino)
    await expect(borrador.locator('.cita-breve')).toHaveText(`«${otraCita}»`)
    await expect(borrador.locator('.faltan li')).toHaveText([FALTA.localizacion])
    // El término sí tiene una documentada: no se avisa de que no tenga ninguna.
    await expect(borrador.locator('.etiqueta.sin-documentar')).toHaveCount(0)

    // El término sí sale en la A–Z, con su definición documentada (el borrador no cuenta).
    await irA(page, 'glosario')
    const enLaAZ = page.locator('.lista-terminos li', { hasText: FICTICIA.termino })
    await expect(enLaAZ).toHaveCount(1)
    await expect(enLaAZ.locator('.termino-nombre')).toHaveText(FICTICIA.termino)
    await expect(enLaAZ.locator('.datos > span').first()).toHaveText('1 definición')

    // El aviso de la ficha cuenta solo los borradores de ese término: uno de otro término no lo cambia.
    await rellenarDefinicion(page, { termino: 'otro término ficticio', cita: 'Cita inventada de otro término, en borrador.' })
    await guardarComoBorrador(page)
    await expect(page).toHaveURL(direccionDe('borradores'))
    await expect(page.locator('.item-borrador')).toHaveCount(2)
    await irA(page, { termino: SLUG })
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await expect(aviso).toHaveText('Hay 1 borrador de este término sin completar: ver Borradores.')
  })

  test('una definición documentada sale en la ficha y en la A–Z', async ({ page }) => {
    await crearDocumentada(page)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${FICTICIA.cita}»`)
    await expect(page.locator('.tarjeta .referencia')).toHaveText(`${FICTICIA.obra}, ${FICTICIA.localizacion} ${FICTICIA.autor} · ${FICTICIA.anio}`)
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos a', { hasText: FICTICIA.termino })).toBeVisible()
  })

  test('sin fecha del texto, pero marcada «Desconocida (a propósito)», sí se guarda como documentada', async ({ page }) => {
    // Como la fila «sin fecha del texto» de más abajo, pero con la fecha de la obra marcada desconocida a propósito.
    await rellenarDefinicion(page, { ...FICTICIA, anio: '' })
    await campo(page, 'fechaObra').getByLabel('Precisión').selectOption({ label: 'Desconocida (a propósito)' })
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    // Sin ningún año que no se haya escrito: la referencia dice que la fecha es desconocida.
    await expect(page.locator('.tarjeta .referencia')).toHaveText(`${FICTICIA.obra}, ${FICTICIA.localizacion} ${FICTICIA.autor} · fecha desconocida`)
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos a', { hasText: FICTICIA.termino })).toBeVisible()
  })

  test('una definición «tomada de» no se puede marcar como verificada', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, tomadaDe: 'Libro Ficticio de Citas, p. 7' })
    await page.locator('details[data-seccion="verificacion"]').evaluate((el) => ((el as HTMLDetailsElement).open = true))
    await campo(page, 'estado').getByLabel('Verificada').check()
    await campo(page, 'cotejadaCon').getByRole('textbox').fill('Edición ficticia')
    await guardar(page)
    await expect(campo(page, 'tomadaDe').locator('.error-campo')).toHaveText(/no puede marcarse como verificada/)
    // No es que falten datos: el resumen no lo dice, ni aconseja «Guardar como borrador», que también se rechaza.
    await expect(page.locator('.resumen-errores h2')).toHaveText(REVISA)
    await expect(page.locator('.resumen-errores')).not.toContainText('Guardar como borrador')
    await expect(page.locator('.resumen-errores')).toBeFocused()
    await expect(page).toHaveURL(direccionDe('nueva'))
    // Como borrador tampoco: es un error que impide guardar. El foco pasa antes al botón y vuelve al resumen cuando el
    // intento como borrador termina y enseña sus errores: así, lo que se mira después es seguro de ese intento y no lo
    // que dejó «Guardar» (el texto del resumen es el mismo).
    const botonBorrador = page.getByRole('button', { name: 'Guardar como borrador' })
    await botonBorrador.focus()
    await expect(botonBorrador).toBeFocused()
    await guardarComoBorrador(page)
    await expect(page.locator('.resumen-errores')).toBeFocused()
    await expect(page).toHaveURL(direccionDe('nueva'))
    await expect(campo(page, 'tomadaDe').locator('.error-campo')).toBeVisible()
    await expect(campo(page, 'tomadaDe').locator('.error-campo')).toHaveText(/no puede marcarse como verificada/)
    await expect(page.locator('.resumen-errores h2')).toHaveText(REVISA)
    // Y no se guardó nada, ni siquiera como borrador.
    await noSeGuardo(page, FICTICIA.termino)
  })

  test('lo escrito se conserva si se sale del formulario sin guardar', async ({ page }) => {
    await rellenarDefinicion(page, { termino: 'término a medio escribir', cita: 'Cita ficticia a medias.' })
    await page.waitForTimeout(500)
    await irA(page, 'ajustes')
    await irA(page, 'nueva')
    await expect(page.getByText('Se recuperó lo que estabas escribiendo')).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término a medio escribir')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita ficticia a medias.')
  })
})

// ---------------------------------------------------------------------------
// Cada dato obligatorio que falta: no se guarda nada y el error sale junto a su campo
// ---------------------------------------------------------------------------

/** Una edición ficticia y la página citada en ella. */
const EDICION = { traductor: 'Traductor Ficticio', editorial: 'Editorial Inventada', anio: '1950' }
const PAGINA = '12'

/** Término de la definición (en borrador) que se guarda antes solo para registrar una obra. */
const TERMINO_AUXILIAR = 'término auxiliar ficticio'

/** Abre una sección plegable del formulario («consulta», «verificacion» o «mas»). */
async function abrirSeccion(page: Page, seccion: string): Promise<void> {
  await page.locator(`details[data-seccion="${seccion}"]`).evaluate((el) => ((el as HTMLDetailsElement).open = true))
}

/** Pone a la cita una fecha propia (en «Más datos»): un año. */
async function fechaPropia(page: Page, anio: string): Promise<void> {
  await abrirSeccion(page, 'mas')
  const fecha = campo(page, 'fechaPropia')
  await fecha.getByLabel('Precisión').selectOption('anio')
  await fecha.getByLabel('Año', { exact: true }).fill(anio)
}

interface DatosEdicion {
  traductor?: string
  editorial?: string
  anio?: string
}

/** Elige «Añadir la edición que usé» y escribe sus datos (lo que no se indique, queda vacío). */
async function edicionNueva(page: Page, d: DatosEdicion): Promise<void> {
  await abrirSeccion(page, 'consulta')
  await page.getByRole('radio', { name: 'Añadir la edición que usé' }).check()
  const zona = campo(page, 'edicionNueva')
  if (d.traductor) await zona.getByLabel('Traductor', { exact: true }).fill(d.traductor)
  if (d.editorial) await zona.getByLabel('Editorial', { exact: true }).fill(d.editorial)
  if (d.anio) await zona.getByLabel('Año de la edición', { exact: true }).fill(d.anio)
}

async function escribirPagina(page: Page, pagina: string): Promise<void> {
  await campo(page, 'pagina').getByRole('textbox').fill(pagina)
}

/** Un campo de la edición nueva (con su etiqueta, su cuadro y su mensaje de error), por su etiqueta. */
function campoDeLaEdicion(page: Page, etiqueta: string): Locator {
  return campo(page, 'edicionNueva').locator('.campo', { has: page.getByLabel(etiqueta, { exact: true }) })
}

/**
 * Registra una obra (y, si se indica, una edición suya) guardando como borrador una definición de otro término. De
 * la obra, lo que no se indique queda vacío.
 */
async function registrarObra(page: Page, obra: Omit<DatosFormulario, 'termino'> & { obra: string }, edicion?: DatosEdicion): Promise<void> {
  await rellenarDefinicion(page, { termino: TERMINO_AUXILIAR, ...obra })
  if (edicion) await edicionNueva(page, edicion)
  await guardarComoBorrador(page)
  await expect(page).toHaveURL(direccionDe('borradores'))
}

/**
 * Abre «Añadir definición» y la rellena como FICTICIA (con los cambios de `d`), pero con una obra ya registrada. Su
 * título se escribe letra a letra, como lo haría una persona: mientras no está entero, el formulario la toma por una
 * obra nueva y pinta los campos de su autor, su tipo y su fecha, que desaparecen al reconocerla.
 */
async function conObraRegistrada(page: Page, titulo: string, d: Partial<DatosFormulario> = {}): Promise<void> {
  await rellenarDefinicion(page, { ...FICTICIA, ...d, obra: '' })
  await campo(page, 'obra').getByRole('combobox').pressSequentially(titulo)
  await expect(campo(page, 'obraRegistrada')).toContainText(`Obra registrada: ${titulo}`)
}

/** El cuadro donde se escribe el dato. */
const cuadroDeTexto = (c: Locator) => c.locator('input, textarea')
/** En una fecha, lo primero que se elige en ella (siempre está; el día, el mes o el año, según cuál sea). */
const suPrecision = (c: Locator) => c.getByRole('combobox', { name: 'Precisión' })
/** En un grupo de opciones, cada una de ellas: un grupo no puede estar «no válido», y nadie lo oiría. */
const susOpciones = (c: Locator) => c.getByRole('radio')

interface CasoFaltante {
  /** Qué falta (empieza el título de la prueba). */
  falta: string
  /** La etiqueta del campo junto al que sale el error (para el título). */
  junto: string
  /** Rellena «Añadir definición» con todo lo necesario para que esté documentada, salvo ese dato. */
  rellenar: (page: Page) => Promise<void>
  /** El mensaje exacto del error. */
  mensaje: string
  /** El campo (con su etiqueta, su cuadro y su mensaje de error) junto al que sale. */
  campo: (page: Page) => Locator
  /** Lo que queda marcado como no válido (aria-invalid) en ese campo. */
  cuadro: (campo: Locator) => Locator
  /** Cuántos son (si no, uno). */
  cuadros?: number
  /** El término de la definición (si no, el de FICTICIA). */
  termino?: string
  /**
   * Si tampoco se puede guardar como borrador (sin término): el resumen no dice que falten datos para que esté
   * documentada (dice REVISA) ni aconseja «Guardar como borrador».
   */
  niComoBorrador?: boolean
  /** Los borradores que ya había: los que se guardaron para registrar la obra. */
  previos?: number
}

const CASOS: CasoFaltante[] = [
  {
    falta: 'sin término',
    junto: 'Término',
    rellenar: (page) => rellenarDefinicion(page, { ...FICTICIA, termino: '' }),
    mensaje: FALTA.termino,
    campo: (page) => campo(page, 'termino'),
    cuadro: cuadroDeTexto,
    termino: '',
    niComoBorrador: true,
  },
  {
    falta: 'sin obra',
    junto: 'Obra',
    rellenar: async (page) => {
      await rellenarDefinicion(page, { ...FICTICIA, obra: '' })
      // Sin obra tampoco está su fecha: se pone una propia, para que solo falte la obra.
      await fechaPropia(page, FICTICIA.anio)
    },
    mensaje: FALTA.obra,
    campo: (page) => campo(page, 'obra'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'sin autor (obra nueva)',
    junto: 'Autor (persona u organización)',
    rellenar: (page) => rellenarDefinicion(page, { ...FICTICIA, autor: '' }),
    mensaje: FALTA.autor,
    campo: (page) => campo(page, 'autor'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'sin tipo de documento (obra nueva)',
    junto: 'Tipo de documento',
    rellenar: (page) => rellenarDefinicion(page, { ...FICTICIA, tipoDocumento: '' }),
    mensaje: FALTA.tipoDocumento,
    campo: (page) => campo(page, 'tipoDocumento'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'sin cita literal',
    junto: 'Cita literal',
    rellenar: (page) => rellenarDefinicion(page, { ...FICTICIA, cita: '' }),
    mensaje: FALTA.cita,
    campo: (page) => campo(page, 'cita'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'sin fecha del texto (ni propia ni de la obra nueva, y sin marcar «Desconocida (a propósito)»)',
    junto: 'Fecha del texto',
    rellenar: (page) => rellenarDefinicion(page, { ...FICTICIA, anio: '' }),
    mensaje: FALTA.fecha,
    campo: (page) => campo(page, 'fechaObra'),
    cuadro: suPrecision,
  },
  {
    falta: 'sin dónde consultarla (ni URL ni edición)',
    junto: 'Enlace concreto de la cita',
    rellenar: (page) => rellenarDefinicion(page, { ...FICTICIA, url: '' }),
    mensaje: FALTA.consulta,
    campo: (page) => campo(page, 'url'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'sin fecha de consulta (con URL)',
    junto: 'Fecha de consulta',
    rellenar: async (page) => {
      await rellenarDefinicion(page, FICTICIA)
      // Viene puesta la de hoy: se borra.
      await campo(page, 'fechaConsulta').locator('input').fill('')
    },
    mensaje: FALTA.fechaConsulta,
    campo: (page) => campo(page, 'fechaConsulta'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'con una edición nueva sin editorial (y sin URL)',
    junto: 'Editorial',
    rellenar: async (page) => {
      await rellenarDefinicion(page, { ...FICTICIA, url: '' })
      await edicionNueva(page, { traductor: EDICION.traductor, anio: EDICION.anio })
      await escribirPagina(page, PAGINA)
    },
    mensaje: FALTA.edicion,
    campo: (page) => campoDeLaEdicion(page, 'Editorial'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'con una edición nueva sin año (y sin URL)',
    junto: 'Año de la edición',
    rellenar: async (page) => {
      await rellenarDefinicion(page, { ...FICTICIA, url: '' })
      await edicionNueva(page, { editorial: EDICION.editorial })
      await escribirPagina(page, PAGINA)
    },
    mensaje: FALTA.edicion,
    campo: (page) => campoDeLaEdicion(page, 'Año de la edición'),
    cuadro: cuadroDeTexto,
  },
  // Si le faltan los dos, el error va junto al primero («Editorial»), no de vuelta bajo las opciones de la edición.
  {
    falta: 'con una edición nueva sin editorial ni año (y sin URL)',
    junto: 'Editorial',
    rellenar: async (page) => {
      await rellenarDefinicion(page, { ...FICTICIA, url: '' })
      await edicionNueva(page, { traductor: EDICION.traductor })
      await escribirPagina(page, PAGINA)
    },
    mensaje: FALTA.edicion,
    campo: (page) => campoDeLaEdicion(page, 'Editorial'),
    cuadro: cuadroDeTexto,
  },
  {
    falta: 'sin página (con edición y sin URL)',
    junto: 'Página',
    rellenar: async (page) => {
      await rellenarDefinicion(page, { ...FICTICIA, url: '' })
      await edicionNueva(page, { editorial: EDICION.editorial, anio: EDICION.anio })
    },
    mensaje: FALTA.pagina,
    campo: (page) => campo(page, 'pagina'),
    cuadro: cuadroDeTexto,
  },
  // Con una obra ya registrada, sus datos no están en el formulario: si le falta el autor o el tipo, el error va
  // junto a «Obra»; si le falta la fecha, junto a la fecha propia de la cita.
  {
    falta: 'sin autor (obra ya registrada)',
    junto: 'Obra',
    rellenar: async (page) => {
      await registrarObra(page, { obra: 'Obra Inventada Sin Autor', tipoDocumento: FICTICIA.tipoDocumento, anio: FICTICIA.anio })
      await conObraRegistrada(page, 'Obra Inventada Sin Autor')
    },
    mensaje: FALTA.autor,
    campo: (page) => campo(page, 'obra'),
    cuadro: cuadroDeTexto,
    previos: 1,
  },
  {
    falta: 'sin tipo de documento (obra ya registrada)',
    junto: 'Obra',
    rellenar: async (page) => {
      await registrarObra(page, { obra: 'Obra Inventada Sin Tipo', autor: FICTICIA.autor, anio: FICTICIA.anio })
      await conObraRegistrada(page, 'Obra Inventada Sin Tipo')
    },
    mensaje: FALTA.tipoDocumento,
    campo: (page) => campo(page, 'obra'),
    cuadro: cuadroDeTexto,
    previos: 1,
  },
  {
    falta: 'sin fecha del texto (ni propia ni de la obra ya registrada)',
    junto: 'Fecha propia de esta cita',
    rellenar: async (page) => {
      await registrarObra(page, { obra: 'Obra Inventada Sin Fecha', autor: FICTICIA.autor, tipoDocumento: FICTICIA.tipoDocumento })
      await conObraRegistrada(page, 'Obra Inventada Sin Fecha')
    },
    mensaje: FALTA.fecha,
    campo: (page) => campo(page, 'fechaPropia'),
    cuadro: suPrecision,
    previos: 1,
  },
  // Con una edición ya registrada, sus datos tampoco están en el formulario (se cambian en «Editar edición»): el
  // error va junto a la edición elegida.
  {
    falta: 'con una edición ya registrada sin editorial ni año (y sin URL)',
    junto: 'Edición o traducción que usaste',
    rellenar: async (page) => {
      const obra = { obra: 'Obra Inventada Con Edición', autor: FICTICIA.autor, tipoDocumento: FICTICIA.tipoDocumento, anio: FICTICIA.anio }
      await registrarObra(page, obra, { traductor: EDICION.traductor })
      await conObraRegistrada(page, obra.obra, { url: '' })
      await abrirSeccion(page, 'consulta')
      await page.getByRole('radio', { name: `trad. ${EDICION.traductor}`, exact: true }).check()
      await escribirPagina(page, PAGINA)
    },
    mensaje: FALTA.edicion,
    campo: (page) => campo(page, 'edicion'),
    cuadro: susOpciones,
    cuadros: 3, // «No indicar edición», la registrada y «Otra edición (nueva)»
    previos: 1,
  },
]

test.describe('Criterio 1: si falta un dato obligatorio, no se guarda nada y el error aparece junto a su campo', () => {
  for (const c of CASOS) {
    test(`${c.falta}: el error aparece junto a «${c.junto}»`, async ({ page }) => {
      await c.rellenar(page)
      await guardar(page)
      // El error, con su mensaje exacto, junto al campo del dato que falta, con su cuadro marcado como no válido; y
      // en ningún otro campo.
      const junto = c.campo(page)
      await expect(junto.locator('.error-campo')).toHaveText(c.mensaje)
      await expect(junto.locator('.error-campo')).toBeVisible()
      const cuantos = c.cuadros ?? 1
      await expect(c.cuadro(junto)).toHaveCount(cuantos)
      for (const uno of await c.cuadro(junto).all()) {
        await expect(uno).toHaveAttribute('aria-invalid', 'true')
        // Con el foco en él, se lee el error (y, detrás, su ayuda, si la tiene).
        await expect(uno).toHaveAccessibleDescription(new RegExp(`^${c.mensaje.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
      }
      await expect(page.locator('[aria-invalid="true"]')).toHaveCount(cuantos)
      // Ni un mensaje de error más en la página, tampoco donde no se marca aria-invalid (el recuadro de la edición
      // nueva tiene su propio mensaje de error).
      await expect(page.locator('.error-campo:not([hidden])')).toHaveCount(1)
      // Arriba, el resumen: no se guardó, y solo falta ese dato. Si como borrador sí se guardaría, lo aconseja; sin
      // término no se puede, y no lo aconseja.
      await expect(page.locator('.resumen-errores h2')).toHaveText(c.niComoBorrador ? REVISA : NO_SE_GUARDO)
      await expect(page.locator('.resumen-errores li')).toHaveText([c.mensaje])
      if (c.niComoBorrador) await expect(page.locator('.resumen-errores')).not.toContainText('Guardar como borrador')
      else await expect(page.locator('.resumen-errores')).toContainText(CONSEJO_BORRADOR)
      await expect(page).toHaveURL(direccionDe('nueva'))
      await noSeGuardo(page, c.termino ?? FICTICIA.termino, c.previos)
    })
  }
})

// ---------------------------------------------------------------------------
// Lo mismo en «Editar definición»: si a una definición documentada se le quita un dato obligatorio, no se guarda
// ---------------------------------------------------------------------------

/** Lo que se vacía al editar la definición documentada: el campo, su etiqueta, lo que tenía y el mensaje exacto. */
const VACIADOS: { campo: 'localizacion' | 'cita'; etiqueta: string; valor: string; mensaje: string }[] = [
  { campo: 'localizacion', etiqueta: 'Localización exacta', valor: FICTICIA.localizacion, mensaje: FALTA.localizacion },
  { campo: 'cita', etiqueta: 'Cita literal', valor: FICTICIA.cita, mensaje: FALTA.cita },
]

/** La ficha del término ficticio, con su única definición tal como se creó (con crearDocumentada). */
async function fichaComoSeCreo(page: Page): Promise<void> {
  await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(FICTICIA.termino)
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${FICTICIA.cita}»`)
  await expect(page.locator('.tarjeta .referencia')).toHaveText(`${FICTICIA.obra}, ${FICTICIA.localizacion} ${FICTICIA.autor} · ${FICTICIA.anio}`)
}

test.describe('Criterio 1 en «Editar definición»: si se vacía un dato obligatorio, no se guarda y la definición sigue como estaba', () => {
  for (const v of VACIADOS) {
    test(`sin «${v.etiqueta}»: el error aparece junto al campo y, al salir sin guardar, la ficha no cambia`, async ({ page }) => {
      await crearDocumentada(page)
      await enElMenuDe(page.locator('.tarjeta'), 'Editar')
      await expect(page).toHaveURL(EN_EDITAR_DEFINICION)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')
      const junto = campo(page, v.campo)
      // Viene con lo guardado: se vacía y se pulsa «Guardar».
      await expect(junto.getByRole('textbox')).toHaveValue(v.valor)
      await junto.getByRole('textbox').fill('')
      await guardar(page)

      // El error, con el mensaje exacto de faltantes, junto a ese campo y en ningún otro.
      await expect(junto.locator('.error-campo')).toHaveText(v.mensaje)
      await expect(junto.locator('.error-campo')).toBeVisible()
      await expect(junto.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
      await expect(page.locator('.error-campo:not([hidden])')).toHaveCount(1)
      await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1)
      // Arriba, el resumen: no se guardó, y solo falta ese dato (como borrador sí se guardaría: lo aconseja).
      await expect(page.locator('.resumen-errores h2')).toHaveText(NO_SE_GUARDO)
      await expect(page.locator('.resumen-errores li')).toHaveText([v.mensaje])
      await expect(page.locator('.resumen-errores')).toContainText(CONSEJO_BORRADOR)
      // Sigue en el formulario.
      await expect(page).toHaveURL(EN_EDITAR_DEFINICION)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')

      // Se sale sin guardar: como hay algo escrito, pregunta antes de descartarlo. (El formulario lleva dos «Cancelar»,
      // el de la barra de botones y el del final, pero en cada tamaño de pantalla se ve uno solo: se pulsa ese.)
      await page.getByRole('button', { name: 'Cancelar', exact: true }).first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
      // La ficha sigue mostrando la definición como estaba (también al recargar: no se guardó nada).
      await fichaComoSeCreo(page)
      await page.reload()
      await fichaComoSeCreo(page)
      // Y no pasó a «Borradores».
      await irA(page, 'borradores')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Borradores')
      await expect(page.locator('.item-borrador')).toHaveCount(0)
      await expect(page.locator('.sin-definiciones')).toHaveCount(0)
      await expect(page.locator('.vista-borradores').getByText(FICTICIA.termino)).toHaveCount(0)
    })
  }
})
