import { expect, test, type Page } from '@playwright/test'
import { campo, cargarCuatroFuentes, cargarEjemplos, guardar, importarFusionando } from './ayudas'
import { consultasSinteticas, copiaConTerminos, copiaSintetica, ID_FUENTES } from './sinteticos'

/** Referencias breves de las cuatro fuentes ficticias, en orden cronológico y con las fechas tal como se introdujeron. */
const REFERENCIAS = [
  '— Autor Ficticio Antiguo, Regla Inventada, cap. V, vv. 1–2 (s. VI)',
  '— Autora Ficticia Medieval, Tratado Inventado, II-II, q. 10, a. 3, respuesta (c. 1301–1305)',
  '— Organización Ficticia, Catecismo Inventado, n. 144 (1950)',
  '— Papa Ficticio, Exhortación Inventada, n. 91, 2.º párrafo (1975)',
]
const [REGLA = '', TRATADO = '', CATECISMO = '', EXHORTACION = ''] = REFERENCIAS

const referencias = (page: Page) => page.locator('.tarjeta .referencia')
/** Las marcas «★ Preferida» de las tarjetas: como mucho una por término y acepción. */
const marcasPreferida = (page: Page) => page.locator('.tarjeta').getByText('★ Preferida', { exact: true })

/** Despliega una sección plegada del formulario (p. ej. «Más datos»), como haría una persona. */
async function abrirSeccion(page: Page, seccion: string): Promise<void> {
  const d = page.locator(`details[data-seccion="${seccion}"]`)
  if (!(await d.evaluate((x) => (x as HTMLDetailsElement).open))) await d.locator('summary').click()
}

/** La ficha del término de las cuatro fuentes ficticias. */
async function abrirPalabra(page: Page): Promise<void> {
  await page.goto('#/termino/palabra-ficticia')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia')
}

async function filtrar(page: Page, filtro: string, opcion: string): Promise<void> {
  const filtros = page.locator('details.filtros')
  if (!(await filtros.evaluate((d) => (d as HTMLDetailsElement).open))) await filtros.locator('summary').click()
  await page.locator(`[data-filtro="${filtro}"]`).selectOption({ label: opcion })
}

/** Escribe en el buscador de Inicio y espera a que se actualice el resultado. */
async function buscar(page: Page, texto: string): Promise<void> {
  await page.getByLabel('Buscar').fill(texto)
  await expect(page.locator('.estado-busqueda')).toContainText(`«${texto}»`)
}

const grupo = (page: Page, nombre: string) => page.locator(`.grupo-resultados[data-grupo="${nombre}"]`)

test.describe('Criterio 10 y ejemplos', () => {
  /** Referencias breves de los 4 ejemplos, en orden cronológico. */
  const REFERENCIAS_EJEMPLOS = [
    '— San Benito de Nursia, Regla, cap. V, vv. 1–2 (s. VI)',
    '— Santo Tomás de Aquino, Suma Teológica, II-II, q. 104, a. 2, respondo (c. 1271–1272)',
    '— Iglesia Católica, Catecismo de la Iglesia Católica, n. 144 (1992)',
    '— San Juan Pablo II, Vita consecrata, n. 91, 2.º párrafo (1996)',
  ]

  async function abrirObediencia(page: Page): Promise<void> {
    await page.goto('#/termino/obediencia')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('obediencia')
  }

  test('«Cargar ejemplos» añade los 4 una sola vez y no sobrescribe lo que cambié', async ({ page }) => {
    await cargarEjemplos(page)
    // Cambio mi nota en uno de ellos: volver a cargar los ejemplos no debe tocarla.
    await page.goto('#/definicion/ejemplo-definicion-regla-5')
    await abrirSeccion(page, 'mas')
    await campo(page, 'miNota').getByRole('textbox').fill('Nota personal inventada para la prueba.')
    await guardar(page)
    await expect(page).toHaveURL(/#\/termino\//)

    await page.goto('#/ajustes')
    await page.getByRole('button', { name: 'Cargar ejemplos' }).click()
    await expect(page.locator('.avisos')).toContainText('Ya tenías todos los ejemplos: no se cambió nada.')
    await abrirObediencia(page)
    await expect(referencias(page)).toHaveText(REFERENCIAS_EJEMPLOS)
    await page.locator('.tarjeta').first().getByText('Ver fuente completa').click()
    await expect(page.locator('.tarjeta').first().locator('.mi-nota')).toHaveText('Nota personal inventada para la prueba.')
  })

  test('un ejemplo en la papelera no se restaura al volver a cargarlos', async ({ page }) => {
    await cargarEjemplos(page)
    await abrirObediencia(page)
    await page.locator('.tarjeta').filter({ hasText: 'Vita consecrata' }).getByRole('button', { name: 'Borrar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.tarjeta')).toHaveCount(3)

    await page.goto('#/ajustes')
    await page.getByRole('button', { name: 'Cargar ejemplos' }).click()
    await expect(page.locator('.avisos')).toContainText('No se cargó lo que está en la papelera')
    await abrirObediencia(page)
    await expect(page.locator('.tarjeta')).toHaveCount(3)
  })
})

test.describe('Criterio 2: orden', () => {
  test('cronológico con las fechas tal cual, inverso y la preferida primero', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    // En la copia importada y, al recargar, en la base van por orden de identificador (catecismo, exhortación, regla,
    // tratado): si se ven en orden cronológico, es por sus fechas.
    await expect(referencias(page)).toHaveText(REFERENCIAS)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia')
    await expect(referencias(page)).toHaveText(REFERENCIAS)

    await page.getByLabel('Orden').selectOption({ label: 'De la más reciente a la más antigua' })
    await expect(referencias(page)).toHaveText([...REFERENCIAS].reverse())

    // Marco como preferida la del catecismo: sale primero en los dos órdenes.
    await page.goto(`#/definicion/${ID_FUENTES.defCatecismo}`)
    await abrirSeccion(page, 'mas')
    await page.getByLabel('Preferida para este término (y acepción)').check()
    await guardar(page)
    await expect(page).toHaveURL(/#\/termino\/palabra-ficticia/)
    await abrirPalabra(page)
    // El orden elegido se recuerda mientras sigo en el mismo término.
    await expect(page.getByLabel('Orden')).toHaveValue('inverso')
    // También en orden inverso, la preferida sigue primera y con su marca, y es la única que la lleva.
    await expect(page.locator('.tarjeta').first()).toContainText('★ Preferida')
    await expect(marcasPreferida(page)).toHaveCount(1)
    await expect(referencias(page)).toHaveText([CATECISMO, EXHORTACION, TRATADO, REGLA])
    await page.getByLabel('Orden').selectOption({ label: 'De la más antigua a la más reciente' })
    await expect(referencias(page)).toHaveText([CATECISMO, REGLA, TRATADO, EXHORTACION])
    await expect(page.locator('.tarjeta').first()).toContainText('★ Preferida')
    await expect(marcasPreferida(page)).toHaveCount(1)
  })
})

test.describe('Criterio 3: elegir por autor', () => {
  test('«Papa Ficticio» muestra solo su exhortación con su fuente, y su página lista aparte el catecismo que promulgó', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await abrirPalabra(page)
    await expect(page.locator('.selector-autor .chip')).toHaveText([
      'Todas (4)',
      'Autor Ficticio Antiguo · s. VI',
      'Autora Ficticia Medieval · c. 1301–1305',
      'Organización Ficticia · 1950',
      'Papa Ficticio · 1975',
    ])

    await page.getByRole('link', { name: 'Papa Ficticio · 1975' }).click()
    await expect(page).toHaveURL(new RegExp(`\\?autor=${ID_FUENTES.papa}$`))
    await expect(referencias(page)).toHaveText([EXHORTACION])
    // Con su fuente completa, ya desplegada.
    const fuente = page.locator('.tarjeta .fuente')
    await expect(fuente).toBeVisible()
    await expect(fuente).toContainText('Exhortación apostólica')
    await expect(fuente).toContainText('3 de marzo de 1975')
    await expect(fuente).toContainText('consultado el 02-01-2026')
    // Su enlace lleva al texto citado: la URL de esta definición, y no la general de la obra.
    const urlCitada = 'https://ejemplo.invalid/exhortacion-inventada/91'
    await expect(fuente.getByRole('link', { name: urlCitada, exact: true })).toHaveAttribute('href', urlCitada)
    await expect(fuente.locator('a.enlace-externo')).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Papa Ficticio · 1975' })).toHaveAttribute('aria-current', 'true')

    await page.getByRole('link', { name: 'Ver la página de Papa Ficticio' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Papa Ficticio')
    await expect(page.locator('.definiciones-autor .referencia')).toHaveText([EXHORTACION])
    const promulgados = page.locator('.documentos-promulgados')
    await expect(promulgados.getByRole('heading')).toHaveText('Documentos que promulgó (1)')
    await expect(promulgados.locator('.documento-promulgado')).toHaveCount(1)
    await expect(promulgados.locator('.documento-promulgado')).toContainText('Catecismo Inventado')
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
    await page.locator('.lista-definiciones').getByRole('button', { name: 'Quitar filtros' }).click()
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
    await page.goto('#/')
    for (const texto of ['PALABRA', 'palábra']) {
      await buscar(page, texto)
      await expect(grupo(page, 'terminos').getByRole('link')).toHaveText(['palabra ficticia'])
    }
    await buscar(page, 'medieval')
    await expect(grupo(page, 'autores')).toContainText('Autora Ficticia Medieval')
    await expect(grupo(page, 'definiciones').locator('.resultado-referencia')).toHaveText([TRATADO])
    // Elegir el resultado lleva a la ficha con ese autor ya elegido.
    await grupo(page, 'definiciones').getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`#/termino/palabra-ficticia\\?autor=${ID_FUENTES.medieval}$`))
    await expect(referencias(page)).toHaveText([TRATADO])
    // Al volver a Inicio se recuerda la búsqueda.
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Inicio' }).click()
    await expect(page.getByLabel('Buscar')).toHaveValue('medieval')
    await expect(grupo(page, 'autores')).toContainText('Autora Ficticia Medieval')
  })

  test('«oracion», «pingüino» y «ano»; los borradores aparte; la ñ después de la n', async ({ page }) => {
    await page.goto('#/')
    await importarFusionando(page, copiaConTerminos(['oración', 'pingüino', 'año', 'nube', 'ñandú', 'ocaso'], ['término en borrador'], ['borrador sin definiciones']))
    await page.goto('#/')

    await buscar(page, 'oracion')
    await expect(grupo(page, 'terminos').getByRole('link')).toHaveText(['oración'])
    await buscar(page, 'pinguino')
    await expect(grupo(page, 'terminos').getByRole('link')).toHaveText(['pingüino'])
    await buscar(page, 'pingüino')
    await expect(grupo(page, 'terminos').getByRole('link')).toHaveText(['pingüino'])
    await buscar(page, 'año')
    await expect(grupo(page, 'terminos').getByRole('link')).toHaveText(['año'])
    await buscar(page, 'ano')
    await expect(page.locator('.estado-busqueda')).toHaveText('No se encontró nada con «ano».')

    // Los borradores salen aparte y marcados: una definición en borrador y un término sin definiciones.
    await buscar(page, 'borrador')
    await expect(grupo(page, 'terminos')).toHaveCount(0)
    const borradores = grupo(page, 'borradores')
    await expect(borradores.locator('.resultado-borrador')).toHaveCount(2)
    await expect(borradores.locator('.resultado-termino')).toHaveText(['borrador sin definiciones', 'término en borrador'], {
      useInnerText: true,
    })
    await expect(borradores.locator('.etiqueta.pendiente')).toHaveText(['Borrador', 'Borrador'])
    await expect(borradores.locator('.etiqueta.sin-documentar')).toHaveText(['sin definiciones documentadas', 'sin definiciones documentadas'])

    // Índice A–Z: la ñ va después de la n.
    await page.getByLabel('Buscar').fill('')
    await expect(page.locator('.lista-terminos a')).toHaveText(['año', 'nube', 'ñandú', 'ocaso', 'oración', 'pingüino'])
    await expect(page.locator('.letras .letra')).toHaveText(['A', 'N', 'Ñ', 'O', 'P'])
  })

  test('con 5.000 definiciones, la mediana de 20 búsquedas queda por debajo de 300 ms', async ({ page }) => {
    test.setTimeout(180_000)
    const texto = copiaSintetica(5000)
    await page.goto('#/')
    await importarFusionando(page, texto)
    // Antes de medir nada: se importaron de verdad las 5.000 definiciones, todas documentadas («Tus datos», en Ajustes).
    await expect(page.locator('.recuentos li')).toHaveText([
      '500 términos',
      '5000 definiciones documentadas y 0 en borrador',
      '100 autores y organizaciones',
      '300 obras y 0 ediciones',
    ])

    // Tiempo de arranque hasta ver la A–Z (con los datos ya guardados).
    await page.goto('#/')
    await page.reload()
    const arranque = await (await page.waitForFunction(() => document.querySelector('.indice-az') && performance.now())).jsonValue()
    // Los 500 términos sintéticos están en la A–Z (las 5.000 definiciones están documentadas).
    await expect(page.locator('.lista-terminos li')).toHaveCount(500)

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

    // Lo medido eran de verdad las 5.000 definiciones: tras recargar, la app las leyó de la base, y «Tus datos» cuenta
    // lo mismo que justo después de importar (si se hubieran guardado menos, la A–Z seguiría teniendo 500 términos).
    // Se mira al final, para no tocar nada entre la recarga y las búsquedas medidas.
    await page.goto('#/ajustes')
    await expect(page.locator('.recuentos li')).toHaveText([
      '500 términos',
      '5000 definiciones documentadas y 0 en borrador',
      '100 autores y organizaciones',
      '300 obras y 0 ediciones',
    ])
  })
})

test.describe('Copiar o compartir la cita', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('copia la cita breve o completa, sin «Mi nota»', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await page.goto(`#/definicion/${ID_FUENTES.defCatecismo}`)
    await abrirSeccion(page, 'mas')
    await campo(page, 'miNota').getByRole('textbox').fill('Nota personal inventada que no debe copiarse.')
    await guardar(page)
    await expect(page).toHaveURL(/#\/termino\//)
    await abrirPalabra(page)
    const tarjeta = page.locator('.tarjeta').filter({ hasText: 'Catecismo Inventado' })

    await tarjeta.getByRole('button', { name: 'Copiar o compartir' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Copiar o compartir la cita' })
    await dialogo.getByRole('button', { name: 'Copiar', exact: true }).click()
    await expect(dialogo).toBeHidden()
    await expect(page.locator('.avisos')).toContainText('Cita copiada (formato breve).')
    const breve = await page.evaluate(() => navigator.clipboard.readText())
    expect(breve).toBe(
      '«Cita inventada del catecismo (de mentira): con ella se prueba que la app copia bien lo que se le escribe, y nada más.» — Organización Ficticia, Catecismo Inventado, n. 144 (1950).',
    )

    await tarjeta.getByRole('button', { name: 'Copiar o compartir' }).click()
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
})
