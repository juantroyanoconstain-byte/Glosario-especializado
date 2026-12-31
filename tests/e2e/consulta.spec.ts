import { expect, test, type Page } from '@playwright/test'
import {
  campo,
  cargarCuatroFuentes,
  crearDocumentada,
  descargarCopia,
  direccionDe,
  EN_UNA_FICHA,
  guardar,
  importarFusionando,
  irA,
  nombresEnLaLista,
} from './ayudas'
import {
  consultasSinteticas,
  copiaConDocumentoPromulgado,
  copiaConMuchasDefiniciones,
  copiaConTerminos,
  copiaSintetica,
  ID_FUENTES,
  ID_PROMULGADOR,
  SLUG_FUENTES,
} from './sinteticos'

/**
 * Las referencias de las cuatro fuentes ficticias, como se leen en sus tarjetas: en orden cronológico y con las fechas tal
 * como se introdujeron. Primero, el documento y el lugar; detrás, de quién es, de cuándo y de qué clase, si se sabe.
 */
const REFERENCIAS = [
  'Regla Inventada, cap. V, vv. 1–2 Santo Ficticio Antiguo · s. VI',
  'Tratado Inventado, II-II, q. 10, a. 3, respuesta Autora Ficticia Medieval · c. 1301–1305 · definición formal',
  'Catecismo Inventado, n. 144 Organización Ficticia · 1950 · definición formal',
  'Exhortación Inventada, n. 91, 2.º párrafo Papa Ficticio · 1975 · enseñanza o descripción',
]
const [REGLA = '', TRATADO = '', CATECISMO = '', EXHORTACION = ''] = REFERENCIAS

const referencias = (page: Page) => page.locator('.tarjeta .referencia')
/** Las marcas «preferida» de las tarjetas: como mucho una por término y acepción. */
const marcasPreferida = (page: Page) => page.locator('.tarjeta .marcas').getByText('preferida', { exact: true })

/** Despliega una sección plegada del formulario (p. ej. «Más datos»), como haría una persona. */
async function abrirSeccion(page: Page, seccion: string): Promise<void> {
  const d = page.locator(`details[data-seccion="${seccion}"]`)
  if (!(await d.evaluate((x) => (x as HTMLDetailsElement).open))) await d.locator('summary').click()
}

/** La ficha del término de las cuatro fuentes ficticias. */
async function abrirPalabra(page: Page): Promise<void> {
  await irA(page, { termino: SLUG_FUENTES })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia')
}

/** Despliega «Filtros», donde está también el orden, si no lo está. */
async function abrirFiltros(page: Page): Promise<void> {
  const boton = page.locator('[data-accion="filtros"]')
  if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
}

async function filtrar(page: Page, filtro: string, opcion: string): Promise<void> {
  await abrirFiltros(page)
  await page.locator(`[data-filtro="${filtro}"]`).selectOption({ label: opcion })
}

/** Escribe en el buscador de Inicio y espera a que se actualice el resultado. */
async function buscar(page: Page, texto: string): Promise<void> {
  await page.getByLabel('Buscar').fill(texto)
  await expect(page.locator('.estado-busqueda')).toContainText(`«${texto}»`)
}

const grupo = (page: Page, nombre: string) => page.locator(`.grupo-resultados[data-grupo="${nombre}"]`)
/** Los nombres de los términos encontrados, que son enlaces. (Cada uno lleva además sus dos datos.) */
const nombresHallados = (page: Page) => grupo(page, 'terminos').getByRole('link').locator('.termino-nombre')

test.describe('Empieza vacía', () => {
  test('una instalación nueva no trae nada: Inicio enseña «Primeros pasos», que se van con la primera definición', async ({ page }) => {
    await page.goto('./')
    const pasos = page.locator('.primeros-pasos')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Primeros pasos')
    await expect(pasos.getByRole('heading', { level: 2 })).toHaveText(['Añade tu primera definición', 'Deja para luego lo que no sepas', 'Guarda copias'])
    // Todavía no hay nada que buscar ni nada pendiente.
    await expect(page.getByLabel('Buscar')).toBeHidden()
    await expect(page.locator('.pendientes')).toHaveCount(0)
    // No ofrece cargar nada de ejemplo, ni aquí ni en Copias.
    await expect(page.getByRole('button', { name: /ejemplo/i })).toHaveCount(0)

    // «Primeros pasos» lleva a Copias, donde está el botón que dice; allí no hay nada guardado.
    await page.locator('#contenido').getByRole('link', { name: 'Recuperar mis datos desde una copia' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Copias')
    await expect(page.locator('.recuentos li')).toHaveText([
      '0 términos',
      '0 definiciones documentadas y 0 en borrador',
      '0 autores y organizaciones',
      '0 documentos y 0 ediciones',
    ])
    await expect(page.getByText('Elegir archivo de copia…', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /ejemplo/i })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /ejemplo/i })).toHaveCount(0)
    // Tampoco en la papelera ni como borrado: la copia sale vacía del todo.
    const { datos } = JSON.parse((await descargarCopia(page)).texto) as { datos: Record<string, unknown[]> }
    const FICHAS = { terminos: [], autores: [], obras: [], ediciones: [], definiciones: [] }
    expect(datos).toEqual({ ...FICHAS, enlaces: [], versiculos: [], familias: [], expresiones: [], capitulos: [], marcas: [] })

    // Con la primera definición documentada, el término está en la A–Z y «Primeros pasos» ya no sale en Inicio.
    await crearDocumentada(page)
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['término de prueba'])
    await irA(page, 'inicio')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio')
    await expect(page.getByLabel('Buscar')).toBeVisible()
    await expect(pasos).toHaveCount(0)
  })
})

test.describe('Criterio 2: orden', () => {
  test('cronológico con las fechas tal cual, inverso y la preferida primero', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    // En la copia importada y, al recargar, en la base van por orden de identificador (catecismo, exhortación, regla,
    // tratado), y por el nombre de su autor o el título de su obra tampoco saldrían así: si se ven en orden
    // cronológico, es por sus fechas.
    await expect(referencias(page)).toHaveText(REFERENCIAS)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia')
    await expect(referencias(page)).toHaveText(REFERENCIAS)

    await abrirFiltros(page)
    await page.getByLabel('Orden').selectOption({ label: 'Recientes primero' })
    await expect(referencias(page)).toHaveText([...REFERENCIAS].reverse())

    // Marco como preferida la del catecismo: sale primero en los dos órdenes.
    await irA(page, { definicion: ID_FUENTES.defCatecismo })
    await abrirSeccion(page, 'mas')
    await page.getByLabel('Preferida para este término (y acepción)').check()
    await guardar(page)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES }))
    await abrirPalabra(page)
    await abrirFiltros(page)
    // El orden elegido se recuerda mientras sigo en el mismo término.
    await expect(page.getByLabel('Orden')).toHaveValue('inverso')
    // También en orden inverso, la preferida sigue primera y con su marca, y es la única que la lleva.
    await expect(page.locator('.tarjeta').first().locator('.marcas')).toContainText('preferida')
    await expect(marcasPreferida(page)).toHaveCount(1)
    await expect(referencias(page)).toHaveText([CATECISMO, EXHORTACION, TRATADO, REGLA])
    await page.getByLabel('Orden').selectOption({ label: 'Antiguas primero' })
    await expect(referencias(page)).toHaveText([CATECISMO, REGLA, TRATADO, EXHORTACION])
    await expect(page.locator('.tarjeta').first().locator('.marcas')).toContainText('preferida')
    await expect(marcasPreferida(page)).toHaveCount(1)
  })
})

test.describe('Criterio 3: elegir por autor', () => {
  test('«Papa Ficticio» muestra solo su exhortación con su fuente, y su página lista aparte el catecismo que promulgó', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    await expect(page.locator('.selector-autor .chip')).toHaveText([
      'Todas (4)',
      'Santo Ficticio Antiguo · s. VI',
      'Autora Ficticia Medieval · c. 1301–1305',
      'Organización Ficticia · 1950',
      'Papa Ficticio · 1975',
    ])

    await page.getByRole('link', { name: 'Papa Ficticio · 1975' }).click()
    await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES, autor: ID_FUENTES.papa }))
    await expect(referencias(page)).toHaveText([EXHORTACION])
    // Con su fuente completa, ya desplegada.
    const fuente = page.locator('.tarjeta .fuente')
    await expect(fuente).toBeVisible()
    await expect(fuente).toContainText('Exhortación apostólica')
    await expect(fuente).toContainText('14 de marzo de 1975')
    await expect(fuente).toContainText('consultado el 02-01-2026')
    // Su enlace lleva al texto citado: la URL de esta definición, y no la general de la obra.
    const urlCitada = 'https://ejemplo.invalid/exhortacion-inventada/91'
    await expect(fuente.getByRole('link', { name: urlCitada, exact: true })).toHaveAttribute('href', urlCitada)
    await expect(fuente.locator('a.enlace-externo')).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Papa Ficticio · 1975' })).toHaveAttribute('aria-current', 'true')

    await page.getByRole('link', { name: 'Ver la página de Papa Ficticio' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Papa Ficticio')
    // La misma, sin su nombre: aquí ya es el título.
    await expect(page.locator('.definiciones-autor .referencia')).toHaveText([EXHORTACION.replace('Papa Ficticio · ', '')])
    const promulgados = page.locator('.documentos-promulgados')
    await expect(promulgados.getByRole('heading')).toHaveText('Documentos que promulgó (1)')
    await expect(promulgados.locator('.documento-promulgado')).toHaveCount(1)
    await expect(promulgados.locator('.documento-promulgado')).toContainText('Catecismo Inventado')
  })

  test('su página no repite lo que ya dice: ni que es una persona, si lo dicen sus tipos, ni su nombre en cada definición', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, { autor: ID_FUENTES.papa })
    await expect(page.locator('.vista-autor .etiqueta')).toHaveText(['Papa', 'Santo/a'])
    await expect(page.locator('.definiciones-autor .mas-datos')).toHaveText(['1975 · enseñanza o descripción'])
    // En la fuente completa sigue estando: es la que dice de dónde sale la cita.
    await page.locator('.tarjeta summary').click()
    await expect(page.locator('.tarjeta .fuente')).toContainText('Papa Ficticio (Papa, Santo/a)')

    // Sin tipos, lo único que se sabe de él.
    await importarFusionando(page, copiaConDocumentoPromulgado(['abrigo ficticio']))
    await irA(page, { autor: ID_PROMULGADOR })
    await expect(page.locator('.vista-autor .etiqueta')).toHaveText(['Persona'])
  })

  test('de un documento que promulgó salen los términos que caben en dos renglones y, al pedirlos, todos; al volver, sigue como se dejó', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const nombres = Array.from({ length: 20 }, (_, i) => `palabra ficticia ${i + 1}`)
    await importarFusionando(page, copiaConDocumentoPromulgado(nombres))
    await irA(page, { autor: ID_PROMULGADOR })
    const terminos = page.getByRole('list', { name: 'Definiciones tomadas de este documento:' }).getByRole('link')
    await expect(terminos.first()).toBeVisible()
    expect(await terminos.count()).toBeLessThan(nombres.length)
    for (const alto of await terminos.evaluateAll((todos) => todos.map((a) => a.getBoundingClientRect().height))) expect(alto).toBeGreaterThanOrEqual(44)
    // En papel, donde no hay nada que pulsar, están todos.
    await page.emulateMedia({ media: 'print' })
    await expect(terminos).toHaveText(nombres)
    await page.emulateMedia({ media: 'screen' })

    await page.getByRole('button', { name: /^y \d+ más$/ }).click()
    await expect(terminos).toHaveText(nombres)
    await terminos.last().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia 20')
    await page.goBack()
    await expect(terminos).toHaveText(nombres)
    await expect(terminos.last()).toBeFocused()
  })

  test('«Organización Ficticia» muestra solo su catecismo', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    await page.getByRole('link', { name: 'Organización Ficticia · 1950' }).click()
    await expect(referencias(page)).toHaveText([CATECISMO])
    await page.getByRole('link', { name: 'Todas (4)' }).click()
    await expect(referencias(page)).toHaveText(REFERENCIAS)
  })

  test('desde la fuente completa se llega a la página del autor y de quien promulgó', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    const catecismo = page.locator('.tarjeta').filter({ hasText: 'Catecismo Inventado' })
    await catecismo.getByText('Ver fuente completa').click()
    await catecismo.locator('.fuente').getByRole('link', { name: 'Papa Ficticio' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Papa Ficticio')
  })
})

test.describe('Criterio 4: filtros', () => {
  test('«Papa» → la exhortación; «Santo» → la regla, el tratado y la exhortación; «Siglo XX» → el catecismo y la exhortación', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)

    await filtrar(page, 'tipoAutor', 'Papa')
    await expect(referencias(page)).toHaveText([EXHORTACION])
    await filtrar(page, 'tipoAutor', 'Santo/a')
    await expect(referencias(page)).toHaveText([REGLA, TRATADO, EXHORTACION])
    await filtrar(page, 'tipoAutor', 'Todos')

    await filtrar(page, 'siglo', 'Siglo XX')
    await expect(referencias(page)).toHaveText([CATECISMO, EXHORTACION])
    await expect(page.locator('.estado-lista')).toHaveText('Se muestran 2 de 4 definiciones.')

    // Dos filtros a la vez y ninguna coincidencia: se avisa y se pueden quitar.
    await filtrar(page, 'estado', 'Por cotejar')
    await expect(page.locator('.tarjeta')).toHaveCount(0)
    await expect(page.getByText('Ninguna definición cumple estos filtros.')).toBeVisible()
    await page.locator('.definiciones').getByRole('button', { name: 'Quitar filtros' }).click()
    await expect(referencias(page)).toHaveText(REFERENCIAS)
  })

  test('filtros por tipo de documento y por clase', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    await filtrar(page, 'tipoDocumento', 'Catecismo')
    await expect(referencias(page)).toHaveText([CATECISMO])
    await filtrar(page, 'tipoDocumento', 'Todos')
    await filtrar(page, 'clase', 'Definición formal')
    await expect(referencias(page)).toHaveText([TRATADO, CATECISMO])
  })
})

test.describe('Criterio 5: búsqueda', () => {
  test('mayúsculas, tildes y autores', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, 'inicio')
    for (const texto of ['PALABRA', 'palábra']) {
      await buscar(page, texto)
      await expect(nombresHallados(page)).toHaveText(['palabra ficticia'])
    }
    await buscar(page, 'medieval')
    await expect(grupo(page, 'autores')).toContainText('Autora Ficticia Medieval')
    await expect(grupo(page, 'definiciones').locator('.resultado-referencia')).toHaveText([
      '— Autora Ficticia Medieval, Tratado Inventado, II-II, q. 10, a. 3, respuesta (c. 1301–1305)',
    ])
    // Elegir el resultado lleva a la ficha y, en ella, a esa definición. (Antes, a la ficha con ese autor ya elegido.)
    await grupo(page, 'definiciones').getByRole('link').click()
    await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES, definicion: ID_FUENTES.defTratado }))
    await expect(page.locator('.tarjeta.elegida .referencia')).toHaveText([TRATADO])
    await expect(page.locator('.tarjeta.elegida')).toBeFocused()
    // Al volver a Inicio se recuerda la búsqueda.
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Inicio' }).click()
    await expect(page.getByLabel('Buscar')).toHaveValue('medieval')
    await expect(grupo(page, 'autores')).toContainText('Autora Ficticia Medieval')
  })

  test('«oracion», «pingüino» y «ano»; los borradores aparte; la ñ después de la n', async ({ page }) => {
    await irA(page, 'inicio')
    await importarFusionando(page, copiaConTerminos(['oración', 'pingüino', 'año', 'nube', 'ñandú', 'ocaso'], ['término en borrador'], ['borrador sin definiciones']))
    await irA(page, 'inicio')

    await buscar(page, 'oracion')
    await expect(nombresHallados(page)).toHaveText(['oración'])
    await buscar(page, 'pinguino')
    await expect(nombresHallados(page)).toHaveText(['pingüino'])
    await buscar(page, 'pingüino')
    await expect(nombresHallados(page)).toHaveText(['pingüino'])
    await buscar(page, 'año')
    await expect(nombresHallados(page)).toHaveText(['año'])
    await buscar(page, 'ano')
    await expect(page.locator('.estado-busqueda')).toHaveText('No se encontró nada con «ano».')

    // Se encuentran también los términos que aún no tienen ninguna definición documentada, y dicen cómo van. Los borradores salen
    // aparte y marcados.
    await buscar(page, 'borrador')
    await expect(nombresHallados(page)).toHaveText(['borrador sin definiciones', 'término en borrador'])
    await expect(grupo(page, 'terminos').getByRole('listitem').first()).toContainText('sin definir')
    await expect(grupo(page, 'terminos').getByRole('listitem').last()).toContainText('solo borradores')
    const borradores = grupo(page, 'borradores')
    await expect(borradores.locator('.resultado-borrador')).toHaveCount(1)
    await expect(borradores.locator('.resultado-termino')).toHaveText(['término en borrador'], { useInnerText: true })
    await expect(borradores.locator('.etiqueta.pendiente')).toHaveText(['Borrador'])
    await expect(borradores.locator('.etiqueta.sin-documentar')).toHaveText(['solo borradores'])

    // Índice A–Z: la ñ va después de la n.
    await page.getByLabel('Buscar').fill('')
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['año', 'nube', 'ñandú', 'ocaso', 'oración', 'pingüino'])
    await expect(page.locator('.letras .letra')).toHaveText(['A', 'N', 'Ñ', 'O', 'P'])
  })

  test('con 5.000 definiciones, la mediana de 20 búsquedas queda por debajo de 300 ms', async ({ page }) => {
    test.setTimeout(180_000)
    const texto = copiaSintetica(5000)
    await irA(page, 'inicio')
    await importarFusionando(page, texto)
    // Antes de medir nada: se importaron de verdad las 5.000 definiciones, todas documentadas («En este aparato», en Copias).
    await expect(page.locator('.recuentos li')).toHaveText([
      '500 términos',
      '5000 definiciones documentadas y 0 en borrador',
      '100 autores y organizaciones',
      '300 documentos y 0 ediciones',
    ])

    // Tiempo de arranque hasta ver la A–Z (con los datos ya guardados).
    await irA(page, 'glosario')
    await page.reload()
    const arranque = await (await page.waitForFunction(() => document.querySelector('.indice-az') && performance.now())).jsonValue()
    // Los 500 términos sintéticos están en la A–Z (las 5.000 definiciones están documentadas): se pinta por tramos.
    await expect(page.locator('.indice-az + .mostrar-mas')).toContainText(/^Se ven \d+ de 500/)

    const consultas = consultasSinteticas(texto, 20)
    const resultado = await page.evaluate(async (lista) => {
      const entrada = document.querySelector<HTMLInputElement>('.entrada-busqueda')
      const estado = document.querySelector('.estado-busqueda')
      if (!entrada || !estado) throw new Error('No está el buscador')
      // Cuándo empiezan las búsquedas: para saber, al final, si el índice de búsqueda se construyó antes o durante ellas.
      const inicio = performance.now()
      const medidas: number[] = []
      const textos: string[] = []
      for (const consulta of lista) {
        const listo = new Promise<void>((resolver) => {
          const o = new MutationObserver(() => {
            o.disconnect()
            resolver()
          })
          o.observe(estado, { childList: true, characterData: true, subtree: true })
        })
        const t0 = performance.now()
        entrada.value = consulta
        entrada.dispatchEvent(new Event('input', { bubbles: true }))
        await listo
        // Espera a que los resultados se pinten: requestAnimationFrame se ejecuta justo antes de pintar, y un
        // setTimeout 0 pedido desde él, después.
        await new Promise((r) => requestAnimationFrame(() => setTimeout(() => r(null), 0)))
        medidas.push(performance.now() - t0)
        textos.push(estado.textContent ?? '')
      }
      return { inicio, medidas, textos }
    }, consultas)
    const { medidas: tiempos, textos } = resultado
    // Todas las búsquedas encontraron algo (no se mide una búsqueda vacía).
    for (const t of textos) expect(t).toMatch(/^\d+ resultados? para «/)

    // Cuánto tardó en construirse el índice de búsqueda: src/ui/busqueda.ts lo mide al construirlo (después de ver la
    // A–Z, cuando el navegador queda libre, o en la primera búsqueda). Se lee después de las 20 búsquedas, para no
    // cambiar lo medido, y lo que tardó solo se anota (sin umbral).
    const construcciones = await page.evaluate(() =>
      performance.getEntriesByName('glosario:indice', 'measure').map((m) => ({ inicio: m.startTime, duracion: m.duration })),
    )
    const construccion = construcciones[0]
    const textoIndice = construccion
      ? `construir el índice de búsqueda: ${Math.round(construccion.duracion)} ms, ${
          construccion.inicio < resultado.inicio
            ? 'en segundo plano tras ver la A–Z (antes de las búsquedas)'
            : 'durante las búsquedas (cuenta en su tiempo)'
        }`
      : 'no se midió cuánto tarda en construirse el índice de búsqueda'

    const ordenados = [...tiempos].sort((a, b) => a - b)
    const mediana = ((ordenados[9] ?? 0) + (ordenados[10] ?? 0)) / 2
    const resumen = `arranque hasta ver la A–Z: ${Math.round(Number(arranque))} ms; mediana de 20 búsquedas: ${Math.round(mediana)} ms (mín. ${Math.round(ordenados[0] ?? 0)}, máx. ${Math.round(ordenados[19] ?? 0)}; incluye la espera de ${80} ms tras la última tecla); ${textoIndice}`
    test.info().annotations.push({ type: 'rendimiento', description: resumen })
    console.log(`Rendimiento con 5.000 definiciones — ${resumen}`)
    expect(tiempos).toHaveLength(20)
    expect(mediana).toBeLessThan(300)
    // La medida está, y es una sola: cada construcción borra la anterior.
    expect(construcciones, 'medidas de la construcción del índice de búsqueda').toHaveLength(1)

    // Lo medido eran de verdad las 5.000 definiciones: tras recargar, la app las leyó de la base, y Copias cuenta
    // lo mismo que justo después de importar (si se hubieran guardado menos, la A–Z seguiría teniendo 500 términos).
    // Se mira al final, para no tocar nada entre la recarga y las búsquedas medidas.
    await irA(page, 'copias')
    await expect(page.locator('.recuentos li')).toHaveText([
      '500 términos',
      '5000 definiciones documentadas y 0 en borrador',
      '100 autores y organizaciones',
      '300 documentos y 0 ediciones',
    ])
  })
})

test.describe('Copiar o compartir la cita', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('copia la cita breve o completa, sin «Mi nota»', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, { definicion: ID_FUENTES.defCatecismo })
    await abrirSeccion(page, 'mas')
    await campo(page, 'miNota').getByRole('textbox').fill('Nota personal inventada que no debe copiarse.')
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await abrirPalabra(page)
    const tarjeta = page.locator('.tarjeta').filter({ hasText: 'Catecismo Inventado' })
    // Donde se lee la nota se dice también que no sale al copiar.
    await expect(tarjeta.locator('.mi-nota')).toHaveText('Mi nota (no se copia con la cita)Nota personal inventada que no debe copiarse.')

    await tarjeta.getByRole('button', { name: /^Copiar la cita de / }).click()
    const dialogo = page.getByRole('dialog', { name: 'Copiar o compartir la cita' })
    await dialogo.getByRole('button', { name: 'Copiar', exact: true }).click()
    await expect(dialogo).toBeHidden()
    await expect(page.locator('.avisos')).toContainText('Cita copiada (formato breve).')
    const breve = await page.evaluate(() => navigator.clipboard.readText())
    expect(breve).toBe(
      '«Cita inventada del catecismo (de mentira): con ella se prueba que la app copia bien lo que se le escribe, y nada más.» — Organización Ficticia, Catecismo Inventado, n. 144 (1950).',
    )

    await tarjeta.getByRole('button', { name: /^Copiar la cita de / }).click()
    await dialogo.getByLabel(/Completa/).check()
    await expect(dialogo.locator('.vista-previa')).toContainText('Promulgado por: Papa Ficticio.')
    await dialogo.getByRole('button', { name: 'Copiar', exact: true }).click()
    const completa = await page.evaluate(() => navigator.clipboard.readText())
    expect(completa).toBe(
      [
        '«Cita inventada del catecismo (de mentira): con ella se prueba que la app copia bien lo que se le escribe, y nada más.»',
        '— Organización Ficticia, Catecismo Inventado (Catecismo; 1950), n. 144.',
        'Acepción: sentido ficticio.',
        'Promulgado por: Papa Ficticio.',
        'https://ejemplo.invalid/catecismo-inventado/144 (consultado el 02-01-2026).',
      ].join('\n'),
    )
    expect(breve + completa).not.toContain('Nota personal')
  })

  test('la fecha va corta en la cita breve y entera en la completa', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    // La exhortación tiene día, mes y año. (El catecismo, de la prueba de arriba, solo el año: ahí las dos son iguales.)
    const tarjeta = page.locator('.tarjeta').filter({ hasText: 'Exhortación Inventada' })
    const dialogo = page.getByRole('dialog', { name: 'Copiar o compartir la cita' })
    const copiar = async (formato: RegExp) => {
      await tarjeta.getByRole('button', { name: /^Copiar la cita de / }).click()
      await dialogo.getByLabel(formato).check()
      await dialogo.getByRole('button', { name: 'Copiar', exact: true }).click()
      await expect(dialogo).toBeHidden()
      return page.evaluate(() => navigator.clipboard.readText())
    }
    const cita =
      '«Cita inventada de la exhortación: una frase bastante más larga que las otras, para comprobar que en la ficha se ve entera, aunque ocupe varias líneas, y que se copia tal cual, sin perder ni una coma por el camino.»'
    expect(await copiar(/Breve/)).toBe(`${cita} — Papa Ficticio, Exhortación Inventada, n. 91, 2.º párrafo (1975).`)
    expect(await copiar(/Completa/)).toBe(
      [
        cita,
        '— Papa Ficticio, Exhortación Inventada (Exhortación apostólica; 14 de marzo de 1975), n. 91, 2.º párrafo.',
        'https://ejemplo.invalid/exhortacion-inventada/91 (consultado el 02-01-2026).',
      ].join('\n'),
    )
  })
})

test('al imprimir, o al guardar la página en un PDF, sale todo: la lista y la ficha enteras, en claro y sin lo que solo sirve para tocar', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos(Array.from({ length: 200 }, (_, i) => `término ficticio ${String(i + 1).padStart(3, '0')}`)))
  // (Con otros identificadores: si no, sería el primero de esos doscientos.)
  await importarFusionando(page, copiaConMuchasDefiniciones('palabra con muchas', 60).replaceAll('prueba-', 'otra-'))
  await irA(page, 'ajustes')
  await page.getByRole('radio', { name: 'Oscuro' }).check()
  const fondo = () => page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor)
  const oscuro = await fondo()
  const tarjetas = page.locator('article.tarjeta')
  const titulo = page.getByRole('heading', { level: 1 })
  for (const pantalla of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(pantalla)
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page).first()).toBeVisible()
    await page.pdf()
    await expect(nombresEnLaLista(page)).toHaveCount(201)
    await irA(page, { termino: 'palabra-con-muchas' })
    await expect(titulo).toHaveText('palabra con muchas')
    await page.pdf()
    await expect(tarjetas).toHaveCount(60)
    // Después, la pantalla sigue como estaba.
    expect(await fondo()).toBe(oscuro)

    // Lo que va al papel, visto como lo ve la impresora.
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    expect(await fondo()).toBe('rgb(255, 255, 255)')
    await expect(page.locator('.nav, .avisos-fijos, .barra, .boton, .chip').filter({ visible: true })).toHaveCount(0)
    await expect(titulo).toBeVisible()
    await expect(tarjetas.last()).toBeVisible()
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    await page.emulateMedia({ media: null })
  }
})
