import { expect, test, type Page } from '@playwright/test'
import { cargarCuatroFuentes, descargarCopia, direccionDe, irA } from './ayudas'
import { SLUG_FUENTES } from './sinteticos'

const TEXTO_AVISO =
  'Instálala antes de guardar datos reales. Sin instalar, el navegador puede borrar tus datos (Safari, tras 7 días sin usarla), y en iPhone, iPad y Mac lo que guardes en la pestaña no aparece en la app instalada. Más motivos'
const CLAVE_PLEGADO = 'glosario-espiritual:aviso-instalar-plegado'
const DIA = 24 * 60 * 60 * 1000

const aviso = (page: Page) => page.locator('.aviso-instalar')
/** Lo primero que dice, plegado o sin plegar. */
const frase = (page: Page) => aviso(page).locator('summary, p').first()

/** Simula que el navegador ofrece instalar la app (Chrome y Edge lanzan «beforeinstallprompt»). */
async function ofrecerInstalacion(page: Page, respuesta: 'accepted' | 'dismissed' = 'accepted'): Promise<void> {
  const prevenido = await page.evaluate((r) => {
    const ev = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>
      userChoice: Promise<{ outcome: string }>
    }
    const w = window as unknown as { dialogosInstalar: number }
    w.dialogosInstalar = 0
    ev.prompt = async () => {
      w.dialogosInstalar++
    }
    Object.defineProperty(ev, 'userChoice', { value: Promise.resolve({ outcome: r }) })
    window.dispatchEvent(ev)
    return ev.defaultPrevented
  }, respuesta)
  // La app se queda el evento para su botón (el navegador no muestra su propio aviso).
  expect(prevenido).toBe(true)
}

/** Simula que se plegó el aviso hace `dias` días. */
async function plegadoHace(page: Page, dias: number): Promise<void> {
  await page.evaluate(([clave, cuando]) => localStorage.setItem(clave, String(cuando)), [CLAVE_PLEGADO, Date.now() - dias * DIA] as const)
}

test.describe('Aviso de instalación', () => {
  test('en una pestaña sin instalar se ve el aviso, con «Cómo instalar»; sin botón de instalar se puede plegar', async ({ page }) => {
    await page.goto('./')
    await expect(aviso(page)).toBeVisible()
    await expect(frase(page)).toHaveText(TEXTO_AVISO)
    await expect(aviso(page).getByRole('button', { name: 'Instalar', exact: true })).toHaveCount(0)

    // Explica también otros riesgos.
    await frase(page).click()
    await expect(aviso(page).getByText('Más cosas que pueden borrar tus datos')).toBeVisible()
    await expect(aviso(page).locator('.riesgos li')).toHaveText([
      'En iPhone, iPad y Mac, si quitas la app y la vuelves a instalar, puede empezar vacía: haz antes una copia.',
      'En Android, borrar los datos de Chrome borra también el glosario.',
      'En una ventana privada o de incógnito, los datos se pierden al cerrarla.',
    ])

    // Se ve en todas las pantallas, también en los formularios.
    for (const pantalla of ['nueva', 'borradores', 'ajustes'] as const) {
      await irA(page, pantalla)
      await expect(aviso(page)).toContainText('Instálala antes de guardar datos reales.')
    }

    // Plegar: se queda plegado al recargar; «Mostrar aviso» lo despliega.
    await page.getByRole('button', { name: 'Plegar aviso' }).click()
    await expect(aviso(page)).toHaveText(/Aquí, sin instalar, tus datos pueden borrarse\./)
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeFocused()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeVisible()
    await page.getByRole('button', { name: 'Mostrar aviso' }).click()
    await expect(frase(page)).toHaveText(TEXTO_AVISO)
    // Al desplegarlo, el foco va al texto del aviso (lo primero que hay que leer).
    await expect(frase(page)).toBeFocused()

    await aviso(page).getByRole('link', { name: 'Cómo instalar' }).click()
    await expect(page).toHaveURL(direccionDe('instalar'))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cómo instalar')
  })

  test('en un computador, lo que se despliega lleva su palabra, y la flecha nunca baja sola de renglón', async ({ page }) => {
    await page.goto('./')
    const mas = aviso(page).getByText('Más motivos', { exact: true })
    await expect(mas).toBeVisible()
    // En estos anchos, con cada letra, la palabra llega casi al borde.
    for (const [letra, desde] of [['grande', 1040], ['muy-grande', 1156]] as const) {
      await page.evaluate((l) => (document.documentElement.dataset.letra = l), letra)
      for (let width = desde; width < desde + 24; width++) {
        await page.setViewportSize({ width, height: 800 })
        const { delTexto, conLaFlecha } = await aviso(page).locator('summary').evaluate((s) => ({
          delTexto: new Set([...s.firstElementChild!.getClientRects()].map((r) => Math.round(r.top))).size,
          conLaFlecha: Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight)),
        }))
        expect(conLaFlecha, `renglones a ${width} px, letra ${letra}`).toBe(delTexto)
      }
    }
    await mas.click()
    await expect(aviso(page).getByText('Más cosas que pueden borrar tus datos')).toBeVisible()
  })

  test('en un teléfono es una frase con sus botones: lo demás se lee al tocarla; y plegado, un renglón', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('./')
    const alto = async () => (await aviso(page).boundingBox())!.height
    const seVen = (selector: string) => aviso(page).locator(selector).filter({ visible: true })
    const porque = 'Sin instalar, el navegador puede borrar tus datos (Safari, tras 7 días sin usarla)'
    await expect(aviso(page).getByText('Instálala antes de guardar datos reales.')).toBeVisible()
    await expect(aviso(page)).not.toContainText(porque, { useInnerText: true })
    // (El de plegarlo, solo donde se puede: con él ocupa un renglón más, pero se quita de un toque.)
    await expect(seVen('.boton')).toHaveText(['Cómo instalar', 'Plegar aviso'])
    expect(await alto()).toBeLessThanOrEqual(110)

    await aviso(page).getByText('Instálala antes de guardar datos reales.').click()
    await expect(aviso(page)).toContainText(porque, { useInnerText: true })
    await expect(seVen('.riesgos li')).toHaveCount(3)
    await expect(seVen('.boton')).toHaveText(['Cómo instalar', 'Plegar aviso'])
    await page.getByRole('button', { name: 'Plegar aviso' }).click()
    expect(await alto()).toBeLessThanOrEqual(50)

    // Si se puede instalar desde aquí, el botón es ese.
    await page.getByRole('button', { name: 'Mostrar aviso' }).click()
    await ofrecerInstalacion(page)
    await expect(seVen('.boton')).toHaveText(['Instalar'])
    expect(await alto()).toBeLessThanOrEqual(80)
  })

  test('en un teléfono se puede plegar sin abrirlo', async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 })
      await page.goto('./')
      const plegar = page.getByRole('button', { name: 'Plegar aviso' })
      await expect(aviso(page).locator('.riesgos')).not.toHaveAttribute('open')
      await expect(plegar).toBeVisible()
      // En un renglón, al lado del otro.
      const [uno, otro] = await aviso(page).locator('.boton:visible').evaluateAll((botones) => botones.map((b) => b.getBoundingClientRect().top))
      expect(uno, `a ${width} px`).toBe(otro)
      await plegar.click()
      await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeFocused()
      await page.getByRole('button', { name: 'Mostrar aviso' }).click()
    }
  })

  test('mientras se pide una copia, que va antes, este se queda en un renglón, y en un teléfono pequeño se ve la pantalla', async ({ page }) => {
    // El iPhone más pequeño, en Safari: donde no se puede plegar.
    await page.setViewportSize({ width: 320, height: 568 })
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false, configurable: true }))
    await page.clock.install({ time: new Date('2026-03-01T12:00:00') })
    await cargarCuatroFuentes(page)
    await irA(page, 'borradores')
    await expect(aviso(page)).toContainText('Instálala antes de guardar datos reales.')
    await page.clock.setSystemTime(new Date('2026-03-09T12:00:00'))
    await irA(page, { termino: SLUG_FUENTES })
    const recordatorio = page.locator('.aviso-recordatorio')
    await expect(recordatorio).toBeVisible()
    await expect(frase(page)).toHaveText('Aquí, sin instalar, tus datos pueden borrarse.')
    expect((await aviso(page).boundingBox())!.height).toBeLessThanOrEqual(50)
    // El título, entero y por encima de la navegación.
    const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!
    expect(titulo.y + titulo.height).toBeLessThan((await page.locator('.nav').boundingBox())!.y)

    // Si se quiere leer entero, se lee; y aquí sí se puede volver a plegar.
    await page.getByRole('button', { name: 'Mostrar aviso' }).click()
    await expect(frase(page)).toBeFocused()
    await expect(aviso(page).getByRole('link', { name: 'Cómo instalar' })).toBeVisible()
    await page.getByRole('button', { name: 'Plegar aviso' }).click()
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeFocused()

    // En cuanto deja de pedirse la copia, vuelve a estar como siempre.
    await recordatorio.getByRole('button', { name: 'Ahora no' }).click()
    await expect(recordatorio).toHaveCount(0)
    await expect(aviso(page)).toContainText('Instálala antes de guardar datos reales.')
    await expect(page.getByRole('button', { name: 'Plegar aviso' })).toHaveCount(0)
  })

  test('plegado, vuelve si pasan 7 días sin copia; una copia reciente lo mantiene plegado', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: 'Plegar aviso' }).click()

    await plegadoHace(page, 6)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeVisible()

    await plegadoHace(page, 8)
    await page.reload()
    await expect(frase(page)).toHaveText(TEXTO_AVISO)
    await expect(page.getByRole('button', { name: 'Plegar aviso' })).toBeVisible()

    // Con una copia de hoy, aunque se plegara hace 8 días, sigue plegado.
    await descargarCopia(page)
    await plegadoHace(page, 8)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeVisible()
  })

  test('si el navegador ofrece instalar: botón «Instalar», el aviso no se pliega y, al instalar, lo dice', async ({ page }) => {
    await page.goto('./')
    await ofrecerInstalacion(page)
    await expect(aviso(page).getByRole('button', { name: 'Instalar', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Plegar aviso' })).toHaveCount(0)
    // También en la pantalla «Cómo instalar».
    await irA(page, 'instalar')
    await expect(page.locator('.vista-instalar').getByRole('button', { name: 'Instalar', exact: true })).toBeVisible()

    await aviso(page).getByRole('button', { name: 'Instalar', exact: true }).click()
    expect(await page.evaluate(() => (window as unknown as { dialogosInstalar: number }).dialogosInstalar)).toBe(1)
    await expect(page.locator('.avisos')).toContainText('Instalando la app. Después, ábrela desde su icono.')
    // El evento solo sirve una vez: el botón desaparece, y el foco no se pierde (pasa al texto del aviso).
    await expect(page.getByRole('button', { name: 'Instalar', exact: true })).toHaveCount(0)
    await expect(frase(page)).toBeFocused()

    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
    await expect(page.locator('.avisos')).toContainText('App instalada. Ábrela desde su icono.')
    // El aviso de esta pestaña se pliega y dice la verdad: la app ya está instalada.
    await expect(frase(page)).toHaveText('App instalada. Ábrela desde su icono para usarla.')
    await expect(frase(page)).toBeFocused()
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeVisible()
  })

  test('si se rechaza el diálogo de instalar, lo dice; el aviso sigue sin poder plegarse (el navegador aún deja instalarla)', async ({ page }) => {
    await page.goto('./')
    await ofrecerInstalacion(page, 'dismissed')
    await aviso(page).getByRole('button', { name: 'Instalar', exact: true }).click()
    await expect(page.locator('.avisos')).toContainText('No se instaló. Puedes hacerlo más tarde desde «Cómo instalar».')
    // El evento ya se usó: no hay botón, pero el navegador sigue permitiendo instalarla desde su menú.
    await expect(page.getByRole('button', { name: 'Instalar', exact: true })).toHaveCount(0)
    await expect(frase(page)).toHaveText(TEXTO_AVISO)
    await expect(page.getByRole('button', { name: 'Plegar aviso' })).toHaveCount(0)
    await expect(aviso(page).getByRole('link', { name: 'Cómo instalar' })).toBeVisible()
  })

  test('en iPhone o iPad (Safari, sin instalar) el aviso no se puede plegar: Safari permite «Añadir a pantalla de inicio»', async ({ page }) => {
    await page.addInitScript(
      ([clave, cuando]) => {
        // Safari de iPhone y iPad tiene navigator.standalone (false en una pestaña) y nunca lanza beforeinstallprompt.
        Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false, configurable: true })
        // Aunque se hubiera plegado ayer, se ve desplegado.
        localStorage.setItem(clave, String(cuando))
      },
      [CLAVE_PLEGADO, Date.now() - DIA] as const,
    )
    await page.goto('./')
    await expect(frase(page)).toHaveText(TEXTO_AVISO)
    await expect(page.getByRole('button', { name: 'Plegar aviso' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Instalar', exact: true })).toHaveCount(0)
    await aviso(page).getByRole('link', { name: 'Cómo instalar' }).click()
    await expect(page.locator('.estado-instalacion')).toHaveText('Ahora la estás usando en el navegador, sin instalar.')
    await expect(page.locator('.vista-instalar').getByRole('button', { name: 'Instalar', exact: true })).toHaveCount(0)
  })

  for (const como of ['display-mode: standalone', 'navigator.standalone'] as const) {
    test(`instalada (${como}): no hay aviso de instalación y Ajustes lo dice`, async ({ page }) => {
      await page.addInitScript((modo) => {
        if (modo === 'navigator.standalone') {
          Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true })
        } else {
          const original = window.matchMedia.bind(window)
          window.matchMedia = (q: string) => {
            if (q.replace(/\s/g, '') !== '(display-mode:standalone)') return original(q)
            const falsa = {
              matches: true,
              media: q,
              onchange: null,
              addEventListener: () => undefined,
              removeEventListener: () => undefined,
              addListener: () => undefined,
              removeListener: () => undefined,
              dispatchEvent: () => false,
            }
            return falsa as unknown as MediaQueryList
          }
        }
      }, como)
      await page.goto('./')
      await expect(page.locator('.vista-inicio')).toBeVisible()
      await expect(aviso(page)).toHaveCount(0)
      // Ya no hay aviso de versión de prueba (la protección de datos está terminada).
      await expect(page.locator('.aviso-prueba')).toHaveCount(0)
      await irA(page, 'ajustes')
      await expect(page.locator('.bloque.instalacion')).toContainText('La estás usando como app instalada.')
      await irA(page, 'instalar')
      await expect(page.locator('.estado-instalacion')).toContainText('Ahora la estás usando como app instalada.')
    })
  }
})

test.describe('Manifest e iconos (lo que el navegador mira para dejar instalarla)', () => {
  test('en español, se abre en su dirección y como app, con iconos de 192 y 512 px, uno maskable y apple-touch-icon', async ({ page }) => {
    await page.goto('./')
    const base = new URL('./', page.url()).href
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).not.toBeNull()
    const urlManifest = new URL(href ?? '', page.url()).href
    const respuesta = await page.request.get(urlManifest)
    expect(respuesta.ok()).toBe(true)
    const m = (await respuesta.json()) as {
      lang: string
      display: string
      start_url: string
      scope: string
      icons: { src: string; sizes: string; purpose?: string }[]
    }
    expect(m.lang).toBe('es')
    expect(m.display).toBe('standalone')
    expect(new URL(m.start_url, urlManifest).href).toBe(base)
    expect(new URL(m.scope, urlManifest).href).toBe(base)
    expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(m.icons.some((i) => (i.purpose ?? '').split(' ').includes('maskable'))).toBe(true)

    // Cada icono existe, es PNG y mide lo que dice; el de Apple mide 180 px.
    const hrefApple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
    expect(hrefApple).not.toBeNull()
    const urls = [...m.icons.map((i) => new URL(i.src, urlManifest).href), new URL(hrefApple ?? '', page.url()).href]
    const medidas = await page.evaluate(
      (lista) =>
        Promise.all(
          lista.map(async (u) => {
            const r = await fetch(u)
            const imagen = await createImageBitmap(await r.blob())
            return `${r.headers.get('content-type')}|${imagen.width}x${imagen.height}`
          }),
        ),
      urls,
    )
    expect(medidas).toEqual([...m.icons.map((i) => `image/png|${i.sizes}`), 'image/png|180x180'])
  })

  test('se llama «Glosario bíblico» («Glosario», debajo del icono) y lleva los colores de la app, también en el icono', async ({ page }) => {
    await page.goto('./')
    await expect(page).toHaveTitle('Inicio · Glosario bíblico')
    await irA(page, 'ajustes')
    await expect(page).toHaveTitle('Ajustes · Glosario bíblico')
    await expect(page.locator('.vista-ajustes')).toContainText('Glosario bíblico, versión')
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Glosario')

    const urlManifest = new URL((await page.locator('link[rel="manifest"]').getAttribute('href')) ?? '', page.url()).href
    const m = (await (await page.request.get(urlManifest)).json()) as Record<string, string> & { icons: { src: string }[] }
    expect([m.name, m.short_name]).toEqual(['Glosario bíblico', 'Glosario'])
    // El nombre y los colores cambian, pero es la misma app: sin «id», al navegador se lo dice su dirección de inicio.
    expect(m).not.toHaveProperty('id')

    const color = (variable: string) => page.evaluate((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), variable)
    const fondo = await color('--fondo')
    expect([m.background_color, m.theme_color]).toEqual([fondo, fondo])

    // En los iconos se mira un punto de cerca del borde de arriba, donde no hay dibujo.
    const iconos = await page.evaluate(() => ['icon', 'apple-touch-icon'].map((rel) => document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)!.href))
    const colores = await page.evaluate(
      (lista) =>
        Promise.all(
          lista.map(async (u) => {
            const imagen = document.createElement('img')
            imagen.src = u
            await imagen.decode()
            const lienzo = document.createElement('canvas')
            lienzo.width = lienzo.height = 100
            const dibujo = lienzo.getContext('2d')!
            dibujo.drawImage(imagen, 0, 0, 100, 100)
            return `#${[...dibujo.getImageData(50, 5, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`
          }),
        ),
      [...m.icons.map((i) => new URL(i.src, urlManifest).href), ...iconos],
    )
    const acento = await color('--acento')
    expect(colores).toEqual(Array.from({ length: 5 }, () => acento))
  })
})

test.describe('Versión de prueba y «Cómo instalar»', () => {
  test('el aviso «Versión de prueba» ya no sale en ninguna pantalla', async ({ page }) => {
    for (const pantalla of ['al abrirla', 'nueva', 'borradores', 'ajustes', 'instalar'] as const) {
      await (pantalla === 'al abrirla' ? page.goto('./') : irA(page, pantalla))
      // Primero, que la pantalla esté pintada; después, que el aviso no esté.
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.locator('.aviso-prueba')).toHaveCount(0)
      await expect(page.getByText('Versión de prueba')).toHaveCount(0)
      await expect(page.getByText('aún no guardes datos reales')).toHaveCount(0)
    }
  })

  test('«Cómo instalar» tiene los pasos de cada dispositivo y se llega desde Ajustes', async ({ page }) => {
    await irA(page, 'ajustes')
    await page.locator('.bloque.instalacion').getByRole('link', { name: 'Cómo instalar' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cómo instalar')
    const vista = page.locator('.vista-instalar')
    // Lo de hacer antes una copia va delante de los pasos: después de instalarla ya sería tarde.
    await expect(vista.getByRole('heading', { level: 2 })).toHaveText([
      'Si ya guardaste datos en la pestaña',
      'iPhone o iPad',
      'Mac',
      'Android',
      'Windows y Linux',
      'Después de instalar',
      'Qué puede borrar tus datos',
    ])
    await expect(vista).toContainText('Añadir a pantalla de inicio')
    await expect(vista).toContainText('En iOS 26 o posterior, deja activado «Abrir como app web».')
    await expect(vista).toContainText('Con macOS Sonoma o posterior, en Safari: menú Archivo → Añadir al Dock.')
    await expect(vista).toContainText('En Chrome o Edge')
    await expect(vista).toContainText('Ábrela una vez con internet y espera hasta ver «Lista para usar sin conexión».')
    // El párrafo entero: la versión normal no lleva lo que la de emergencia dice para cuando vuelva la normal.
    await expect(vista.locator('h2:text-is("Después de instalar") + p')).toHaveText(
      'Ábrela una vez con internet y espera hasta ver «Lista para usar sin conexión». A partir de ahí funciona sin internet.',
    )
  })
})
