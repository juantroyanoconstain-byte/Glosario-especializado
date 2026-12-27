#!/usr/bin/env node
/**
 * Fabrica los datos congelados de la versión 1.0.0 (ver LEEME.md, en esta misma carpeta).
 *
 * NO forma parte de «npm run verificar» y NO se vuelve a lanzar sobre esta carpeta: lo que hay en ella es la foto
 * de lo que dejaba la 1.0.0 y no se regenera nunca (el programa se niega a escribir encima). Se guarda para que
 * conste cómo se hizo cada archivo.
 *
 * Qué hace: construye la app que haya en la copia de trabajo (tiene que ser la 1.0.0: lo comprueba app-1.0.0.mjs), la
 * sirve en local y la maneja con Playwright como la manejaría una persona, repartido en varios días ficticios (con el
 * reloj de Playwright): formularios, papelera, «Unir», importar, deshacer… Al final pulsa «Descargar copia» y lee, tal
 * cual, todo lo que hay en IndexedDB y en localStorage. Nada de eso se escribe a mano.
 *
 * Los gestos de abrirAparato y la forma de leer y de escribir los archivos los usa también generar-b.mjs (la foto «b»).
 *
 * Todos los datos son inventados y lo parecen («Autor Ficticio…», «Regla Inventada», ejemplo.invalid).
 *
 * Uso (desde la raíz del repositorio, con el código de la 1.0.0 y las dependencias instaladas):
 *   PUERTO_E2E=4273 node tests/datos/v1/generar.mjs <carpeta de salida>
 */
import { existsSync, realpathSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { conLaApp, URL_APP } from './app-1.0.0.mjs'

const ESPERA = 20_000

export const NOMBRE_BD = 'glosario-espiritual'
export const PREFIJO_FORMULARIOS = 'glosario-espiritual:formulario:'

/** Los días ficticios en que «pasa» cada cosa (hora UTC; el navegador va en UTC). */
const DIA = {
  telefono: '2026-01-10T18:00:00Z',
  uno: '2026-01-05T10:00:00Z',
  dos: '2026-01-06T10:00:00Z',
  tres: '2026-01-12T16:00:00Z',
  cuatro: '2026-01-13T10:00:00Z',
  cinco: '2026-01-20T16:30:00Z',
  seis: '2026-01-27T10:00:00Z',
  siete: '2026-02-03T10:00:00Z',
}

export const enlaceFicticio = (ruta) => `https://ejemplo.invalid/${ruta}`

/** Las citas, todas inventadas. Cada una empieza por su código, que no se repite: así se reconocen en pantalla. */
const CITA = {
  A01: 'Cita inventada A01: la palabra ficticia nombra una cosa que no existe.',
  A01corregida: 'Cita inventada A01, corregida después del cotejo: la palabra ficticia nombra una cosa que no existe.',
  A02: 'Cita inventada A02: se llama palabra ficticia a la que solo sirve para hacer pruebas.',
  A03: 'Cita inventada A03: en sentido figurado, la palabra ficticia es un ejemplo sin contenido real.',
  A04: 'Cita inventada A04: esta frase es de mentira y solo comprueba que la app guarda bien.',
  A05: 'Cita inventada A05: otra frase de relleno, con fecha propia, para el sentido figurado.',
  A06: 'Cita inventada A06: el vocablo imaginario aparece aquí citado de una edición impresa de mentira.',
  A07: 'Cita inventada A07: frase de relleno […] de un libro que nadie ha escrito.\n\nSegundo párrafo inventado, con signos que se guardan tal cual: <b>&amp;</b> \\ «ñandú» "100 %" — fin.',
  A08: 'Cita inventada A08: frase copiada de un manual que tampoco existe.',
  A09: 'Cita inventada A09: verso de relleno de un himno sin fecha conocida.',
  A10: 'Cita inventada A10: frase de relleno de un diálogo antiguo de mentira.',
  A11: 'Cita inventada A11: borrador al que le falta la localización.',
  A12: 'Cita inventada A12: frase de relleno que acabará sola en la papelera.',
  A13: 'Cita inventada A13: borrador sin obra.',
  A14: 'Cita inventada A14: borrador de unos apuntes sin autor ni fecha.',
  A15: 'Cita inventada A15: primera de las tres definiciones del término que irá entero a la papelera.',
  A16: 'Cita inventada A16: segunda de las tres, la que se borra a mano antes que el término.',
  A17: 'Cita inventada A17: tercera de las tres definiciones del término que irá entero a la papelera.',
  A18: 'Cita inventada A18: se queda en la papelera cuando su compañera se restaura.',
  A19: 'Cita inventada A19: se restaura sola y trae de vuelta su término.',
  A20: 'Cita inventada A20: frase de relleno que se borrará del todo al vaciar la papelera.',
  A21: 'Cita inventada A21: borrador que se borrará del todo al vaciar la papelera.',
  A22: 'Cita inventada A22: frase de relleno del sermón repetido, apuntada en el computador.',
  A23: 'Cita inventada A23: otra frase de relleno del sermón repetido, apuntada en el computador.',
  A24: 'Cita inventada A24: frase de relleno citada de otra edición de la misma regla de mentira.',
  A25: 'Cita inventada A25: frase de relleno de un folleto que irá a la papelera con su edición.',
  T01: 'Cita inventada T01: frase de relleno del sermón repetido, apuntada en el teléfono.',
  T02: 'Cita inventada T02: otra frase de relleno apuntada en el teléfono, que irá a la papelera.',
  T03: 'Cita inventada T03: frase de relleno del vocablo imaginario, apuntada en el teléfono.',
  T04: 'Cita inventada T04: frase de relleno del término de muestra, apuntada en el teléfono.',
  medias: 'Cita inventada a medias: texto de relleno que se quedó sin guardar.',
}

/** La de un código que no está ahí arriba (las de generar-b.mjs). */
const citaDeRelleno = (codigo) => `Cita inventada ${codigo}: frase de relleno que no dice nada, escrita para las pruebas.`

const TERMINO = {
  palabra: 'palabra ficticia',
  vocablo: 'vocablo imaginario',
  muestra: 'término de muestra',
  soloBorradores: 'término solo con borradores ficticio',
  tres: 'término de tres definiciones ficticio',
  aMedias: 'término restaurado a medias ficticio',
  borradoDelTodo: 'término borrado del todo ficticio',
  sinDefiniciones: 'término sin ninguna definición ficticio',
  telefono: 'término traído del teléfono ficticio',
  muestraEnElTelefono: 'Término de Muestra',
}

const NOMBRE_CLASE = { formal: 'Definición formal', ensenanza: 'Enseñanza o descripción', sin: 'Sin clasificar' }
const NOMBRE_ESTADO = { verificada: 'Verificada', 'por-cotejar': 'Por cotejar', 'sin-verificar': 'Sin verificar' }

// ---------------------------------------------------------------------------------------------------------------
// La copia con registros «ejemplo-…» (huella vi). Sus identificadores son los que ponía el botón de los ejemplos de
// la 1.0.0: así se puede probar que una versión nueva no borra lo que alguien tenga cargado con ellos, ni buscando
// esos identificadores uno a uno ni por cómo empiezan. El contenido es INVENTADO de principio a fin: no es el de
// aquellos ejemplos. La app la recibe con «Fusionar con mis datos».
// ---------------------------------------------------------------------------------------------------------------

function copiaConEjemplosInventados() {
  const t0 = Date.UTC(2025, 11, 20, 9, 0, 0)
  let n = 0
  const tiempo = () => {
    const t = t0 + n++
    return { creadoEn: t, actualizadoEn: t, borradoEn: null }
  }
  const terminos = [{ id: 'ejemplo-termino-obediencia', nombre: 'palabra de ejemplo inventada', variantes: ['voz de ejemplo ficticia'], ...tiempo() }]
  const autor = (id, nombre, clase, tipos, notaFechas = '') => ({ id, nombre, clase, tipos, notaFechas, ...tiempo() })
  const autores = [
    autor('ejemplo-autor-benito-de-nursia', 'Autor Ficticio de Ejemplo Uno', 'persona', ['Santo/a']),
    autor('ejemplo-autor-tomas-de-aquino', 'Autor Ficticio de Ejemplo Dos', 'persona', ['Santo/a', 'Doctor/a de la Iglesia']),
    autor('ejemplo-autor-iglesia-catolica', 'Organización Ficticia de Ejemplo', 'organizacion', ['Magisterio']),
    autor('ejemplo-autor-juan-pablo-ii', 'Papa Ficticio de Ejemplo', 'persona', ['Papa', 'Santo/a'], 'papa imaginario de 1901 a 1902'),
  ]
  const obra = (id, titulo, autorId, tipoDocumento, fecha, url, promulgadoPorId = null) => ({
    id,
    titulo,
    autorId,
    promulgadoPorId,
    tipoDocumento,
    fecha,
    notaFecha: '',
    idiomaOriginal: '',
    url,
    ...tiempo(),
  })
  const obras = [
    obra('ejemplo-obra-regla', 'Regla Inventada de Ejemplo', 'ejemplo-autor-benito-de-nursia', 'Regla', { precision: 'siglo', siglo: 7 }, ''),
    obra(
      'ejemplo-obra-suma-teologica',
      'Compendio Inventado de Ejemplo',
      'ejemplo-autor-tomas-de-aquino',
      'Tratado',
      { precision: 'intervalo', anio: 1310, anioFin: 1312, aprox: true },
      enlaceFicticio('compendio-de-ejemplo'),
    ),
    obra(
      'ejemplo-obra-catecismo',
      'Manual Inventado de Ejemplo',
      'ejemplo-autor-iglesia-catolica',
      'Catecismo',
      { precision: 'anio', anio: 1901 },
      enlaceFicticio('manual-de-ejemplo'),
      'ejemplo-autor-juan-pablo-ii',
    ),
    obra(
      'ejemplo-obra-vita-consecrata',
      'Carta Inventada de Ejemplo',
      'ejemplo-autor-juan-pablo-ii',
      'Exhortación apostólica',
      { precision: 'dia', anio: 1902, mes: 2, dia: 2 },
      enlaceFicticio('carta-de-ejemplo'),
    ),
  ]
  const ediciones = [
    {
      id: 'ejemplo-edicion-regla-2008',
      obraId: 'ejemplo-obra-regla',
      titulo: '',
      traductor: 'Traductor Ficticio de Ejemplo',
      editorial: 'Editorial Inventada de Ejemplo',
      lugar: 'Ciudad Imaginaria',
      anio: '2008',
      detalles: '',
      url: '',
      ...tiempo(),
    },
  ]
  const definicion = (id, obraId, cita, localizacion, clase, cambios = {}) => ({
    id,
    terminoId: 'ejemplo-termino-obediencia',
    acepcion: '',
    obraId,
    edicionId: null,
    cita,
    textoOriginal: '',
    localizacion,
    pagina: '',
    fecha: null,
    clase,
    url: '',
    fechaConsulta: '2025-12-20',
    tomadaDe: '',
    estado: 'verificada',
    fechaVerificacion: '2025-12-20',
    cotejadaCon: 'un texto de ejemplo inventado',
    notaVerificacion: '',
    miNota: '',
    preferida: false,
    ...cambios,
    ...tiempo(),
  })
  const definiciones = [
    definicion('ejemplo-definicion-regla-5', 'ejemplo-obra-regla', 'Cita inventada de ejemplo uno: texto de relleno sin contenido real.', 'cap. 1', 'sin', {
      edicionId: 'ejemplo-edicion-regla-2008',
      pagina: '10',
      fechaConsulta: '',
    }),
    definicion('ejemplo-definicion-suma-104-2', 'ejemplo-obra-suma-teologica', 'Cita inventada de ejemplo dos: texto de relleno sin contenido real.', 'parte 1, art. 2', 'formal'),
    definicion('ejemplo-definicion-catecismo-144', 'ejemplo-obra-catecismo', 'Cita inventada de ejemplo tres: texto de relleno sin contenido real.', 'n. 3', 'formal', {
      acepcion: 'sentido de ejemplo ficticio',
    }),
    definicion('ejemplo-definicion-vita-consecrata-91', 'ejemplo-obra-vita-consecrata', 'Cita inventada de ejemplo cuatro: texto de relleno sin contenido real.', 'n. 4', 'ensenanza'),
  ]
  const datos = { terminos, autores, obras, ediciones, definiciones, marcas: [] }
  const copia = {
    formato: 'glosario-espiritual',
    schemaVersion: 1,
    exportedAt: new Date(t0 + 60_000).toISOString(),
    appVersion: '1.0.0',
    recuentos: { terminos: 1, autores: 4, obras: 4, ediciones: 1, definiciones: 4, marcas: 0 },
    listas: null,
    datos,
  }
  return { nombre: 'copia-con-ejemplos-inventados.json', texto: `${JSON.stringify(copia, null, 2)}\n`, datos }
}

// ---------------------------------------------------------------------------------------------------------------
// Manejar la app
// ---------------------------------------------------------------------------------------------------------------

/** Lo que se ejecuta dentro de la página para leer IndexedDB tal cual (sin Dexie ni código de la app). */
async function leerBasesEnLaPagina() {
  const pedir = (p) =>
    new Promise((resolver, rechazar) => {
      p.onsuccess = () => resolver(p.result)
      p.onerror = () => rechazar(p.error)
    })
  // ¿Se puede escribir en JSON sin perder nada? (undefined, fechas, NaN… no se podrían.)
  const problemas = []
  const revisar = (v, donde) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) problemas.push(`${donde}: número no finito`)
      return
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => revisar(x, `${donde}[${i}]`))
      return
    }
    if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      for (const [k, x] of Object.entries(v)) revisar(x, `${donde}.${k}`)
      return
    }
    problemas.push(`${donde}: ${v === undefined ? 'undefined' : Object.prototype.toString.call(v)}`)
  }
  const bases = []
  const lista = (await indexedDB.databases()).sort((a, b) => (a.name < b.name ? -1 : 1))
  for (const { name } of lista) {
    const db = await pedir(indexedDB.open(name))
    const nombres = [...db.objectStoreNames].sort()
    const almacenes = []
    if (nombres.length > 0) {
      const tx = db.transaction(nombres, 'readonly')
      for (const n of nombres) {
        const almacen = tx.objectStore(n)
        const indices = [...almacen.indexNames].sort().map((i) => {
          const indice = almacen.index(i)
          return { nombre: indice.name, rutaDeClave: indice.keyPath, unico: indice.unique, multiEntrada: indice.multiEntry }
        })
        const [claves, valores] = await Promise.all([pedir(almacen.getAllKeys()), pedir(almacen.getAll())])
        const filas = claves.map((clave, i) => ({ clave, valor: valores[i] }))
        filas.forEach((f, i) => revisar(f, `${name}/${n}[${i}]`))
        almacenes.push({ nombre: n, rutaDeClave: almacen.keyPath, autoincremento: almacen.autoIncrement, indices, filas })
      }
    }
    bases.push({ nombre: name, version: db.version, almacenes })
    db.close()
  }
  return { bases, problemas }
}

/** Todo lo que el aparato tiene en IndexedDB y en localStorage, leído tal cual en el mismo momento. */
export async function leerAparato(page) {
  const { bases, problemas } = await page.evaluate(leerBasesEnLaPagina)
  const almacenLocal = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])))
  if (problemas.length > 0) throw new Error(`En IndexedDB hay valores que no caben en JSON:\n${problemas.join('\n')}`)
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(bases)), bases)) throw new Error('El volcado cambiaría al escribirlo en JSON.')
  return { bases, almacenLocal }
}

/** Abre la app en un navegador «nuevo» (un aparato), con el reloj en el día ficticio indicado. */
export async function abrirAparato(navegador, cuando) {
  const contexto = await navegador.newContext({ baseURL: URL_APP, locale: 'es-ES', timezoneId: 'UTC', acceptDownloads: true })
  const page = await contexto.newPage()
  page.setDefaultTimeout(ESPERA)
  await page.clock.install({ time: new Date(cuando) })
  await page.goto('./')
  await page.getByRole('heading', { level: 1 }).waitFor()

  const campo = (nombre) => page.locator(`[data-campo="${nombre}"]`)
  const dialogo = () => page.getByRole('dialog')
  const quitarAvisos = () => page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
  const esperarAviso = (texto) => page.locator('.avisos .aviso', { hasText: texto }).first().waitFor()
  const abrirSeccion = (nombre) => page.locator(`details[data-seccion="${nombre}"]`).evaluate((el) => (el.open = true))

  /** Las filas de un almacén de la base principal (o de otra), leídas tal cual. */
  const filas = (almacen, base = NOMBRE_BD) =>
    page.evaluate(
      ([bd, nombre]) =>
        new Promise((resolver, rechazar) => {
          const peticion = indexedDB.open(bd)
          peticion.onerror = () => rechazar(peticion.error)
          peticion.onsuccess = () => {
            const db = peticion.result
            const todas = db.transaction(nombre, 'readonly').objectStore(nombre).getAll()
            todas.onerror = () => rechazar(todas.error)
            todas.onsuccess = () => {
              db.close()
              resolver(todas.result)
            }
          }
        }),
      [base, almacen],
    )

  const uno = async (almacen, condicion, que) => {
    const hallados = (await filas(almacen)).filter(condicion)
    if (hallados.length !== 1) throw new Error(`Se esperaba 1 registro (${que}) en «${almacen}» y hay ${hallados.length}.`)
    return hallados[0]
  }
  const definicion = (codigo) => uno('definiciones', (d) => d.cita.startsWith(`Cita inventada ${codigo}`), `cita ${codigo}`)
  const termino = (nombre) => uno('terminos', (t) => t.nombre === nombre && t.borradoEn === null, nombre)
  const autorVivo = (nombre) => uno('autores', (a) => a.nombre === nombre && a.borradoEn === null, nombre)
  const obraViva = (titulo) => uno('obras', (o) => o.titulo === titulo && o.borradoEn === null, titulo)

  async function ponerFecha(zona, f) {
    await zona.getByLabel('Precisión').selectOption(f.precision)
    const mes = () => zona.getByLabel('Mes', { exact: true }).selectOption(String(f.mes))
    // Los años y los siglos negativos son de antes de Cristo: se escriben sin signo y se marca su «a. C.» (en un intervalo hay dos).
    const conEra = async (etiqueta, valor, cual = 0) => {
      await zona.getByLabel(etiqueta, { exact: true }).fill(String(Math.abs(valor)))
      if (valor < 0) await zona.getByLabel('a. C.').nth(cual).check()
    }
    switch (f.precision) {
      case 'dia':
        await zona.getByLabel('Día', { exact: true }).fill(String(f.dia))
        await mes()
        await conEra('Año', f.anio)
        break
      case 'mes':
        await mes()
        await conEra('Año', f.anio)
        break
      case 'anio':
        await conEra('Año', f.anio)
        if (f.aprox) await zona.getByLabel('Aproximada (c.)').check()
        break
      case 'intervalo':
        await conEra('Desde el año', f.anio)
        await conEra('hasta el año', f.anioFin, 1)
        if (f.aprox) await zona.getByLabel('Aproximado (c.)').check()
        break
      case 'antes':
      case 'despues':
        await conEra('Año', f.anio)
        break
      case 'siglo':
        await conEra(/^Siglo/, f.siglo)
        break
      case 'desconocida':
        break
      default:
        throw new Error(`Precisión desconocida: ${f.precision}`)
    }
    const vista = (await zona.locator('.vista-previa').textContent()) ?? ''
    if (!vista.startsWith('Se mostrará:')) throw new Error(`La fecha no quedó bien escrita: «${vista}»`)
  }

  /** Escribe en el formulario de definición lo que diga `d` (lo que no diga, no se toca). */
  async function rellenar(d) {
    if (d.termino !== undefined) await campo('termino').getByRole('combobox').fill(d.termino)
    if (d.acepcion !== undefined) await campo('acepcion').getByRole('textbox').fill(d.acepcion)
    if (d.obra !== undefined) {
      const o = d.obra
      await campo('obra').getByRole('combobox').fill(o.titulo)
      if (o.registrada || o.otraIgual) await campo('obraRegistrada').waitFor()
      if (o.otraIgual) await page.getByRole('button', { name: 'Es otra obra con el mismo título' }).click()
      if (o.autor !== undefined) await campo('autor').getByRole('combobox').fill(o.autor)
      if (o.autorNuevo) {
        if (o.autorNuevo.clase === 'organizacion') await page.locator('.zona-autor').getByRole('radio', { name: 'Organización', exact: true }).check()
        for (const tipo of o.autorNuevo.tipos ?? []) await page.locator('.zona-autor fieldset.tipos').getByLabel(tipo, { exact: true }).check()
      }
      if (o.tipoDocumento !== undefined) await campo('tipoDocumento').getByRole('combobox').fill(o.tipoDocumento)
      if (o.fecha) await ponerFecha(campo('fechaObra'), o.fecha)
      if (o.notaFecha) await page.getByLabel('¿De dónde sale esa fecha?').fill(o.notaFecha)
      if (o.url) await campo('urlObra').getByRole('textbox').fill(o.url)
      if (o.promulgadoPor || o.idioma) {
        const mas = page.locator('details.mas')
        await mas.evaluate((el) => (el.open = true))
        if (o.promulgadoPor) await mas.getByLabel('Promulgado por').fill(o.promulgadoPor)
        if (o.idioma) await mas.getByLabel('Idioma original').fill(o.idioma)
      }
    }
    if (d.cita !== undefined) await campo('cita').getByRole('textbox').fill(d.cita)
    if (d.localizacion !== undefined) await campo('localizacion').getByRole('textbox').fill(d.localizacion)
    if (d.pagina !== undefined) await campo('pagina').getByRole('textbox').fill(d.pagina)
    if (d.clase) await page.getByRole('group', { name: 'Clase', exact: true }).getByLabel(NOMBRE_CLASE[d.clase], { exact: true }).check()
    if (d.url !== undefined || d.fechaConsulta !== undefined || d.edicion !== undefined || d.tomadaDe !== undefined) {
      await abrirSeccion('consulta')
      if (d.url !== undefined) await campo('url').getByRole('textbox').fill(d.url)
      if (d.fechaConsulta !== undefined) await campo('fechaConsulta').locator('input').fill(d.fechaConsulta)
      if (d.edicion !== undefined) {
        const nueva = typeof d.edicion === 'object'
        const etiqueta = nueva ? (d.edicion.otra ? 'Otra edición (nueva)' : 'Añadir la edición que usé') : d.edicion
        await campo('edicion').getByLabel(etiqueta, { exact: true }).check()
        if (nueva) {
          const zona = campo('edicionNueva')
          const e = d.edicion
          if (e.titulo) await zona.getByLabel('Título de la edición').fill(e.titulo)
          if (e.traductor) await zona.getByLabel('Traductor').fill(e.traductor)
          if (e.editorial) await zona.getByLabel('Editorial').fill(e.editorial)
          if (e.lugar) await zona.getByLabel('Lugar').fill(e.lugar)
          if (e.anio) await zona.getByLabel('Año de la edición').fill(e.anio)
          if (e.detalles) await zona.getByLabel('Otros datos').fill(e.detalles)
          if (e.url) await zona.getByLabel('Enlace de la edición').fill(e.url)
        }
      }
      if (d.tomadaDe !== undefined) await campo('tomadaDe').getByRole('textbox').fill(d.tomadaDe)
    }
    if (d.estado || d.cotejadaCon !== undefined || d.notaVerificacion !== undefined) {
      await abrirSeccion('verificacion')
      if (d.estado) await campo('estado').getByLabel(NOMBRE_ESTADO[d.estado], { exact: true }).check()
      if (d.fechaVerificacion !== undefined) await campo('fechaVerificacion').locator('input').fill(d.fechaVerificacion)
      if (d.cotejadaCon !== undefined) await campo('cotejadaCon').getByRole('textbox').fill(d.cotejadaCon)
      if (d.notaVerificacion !== undefined) await page.getByLabel('Nota de verificación').fill(d.notaVerificacion)
    }
    if (d.fechaPropia || d.textoOriginal !== undefined || d.miNota !== undefined || d.preferida !== undefined) {
      await abrirSeccion('mas')
      if (d.fechaPropia) await ponerFecha(campo('fechaPropia'), d.fechaPropia)
      if (d.textoOriginal !== undefined) await campo('textoOriginal').getByRole('textbox').fill(d.textoOriginal)
      if (d.miNota !== undefined) await campo('miNota').getByRole('textbox').fill(d.miNota)
      if (d.preferida !== undefined) await page.getByLabel('Preferida para este término').setChecked(d.preferida)
    }
  }

  /** Pulsa «Guardar» (o «Guardar como borrador») y espera a que la app diga que lo guardó. */
  async function guardarDefinicion(borrador) {
    await quitarAvisos()
    if (borrador) {
      await page.getByRole('button', { name: 'Guardar como borrador' }).click()
      await esperarAviso('Guardada como borrador')
    } else {
      await page.getByRole('button', { name: 'Guardar', exact: true }).click()
      try {
        await esperarAviso('Definición guardada.')
      } catch (err) {
        const resumen = await page.locator('.resumen-errores').textContent().catch(() => '')
        throw new Error(`No se guardó la definición. ${resumen}\n${err.message}`)
      }
    }
  }

  const app = {
    page,
    contexto,
    filas,
    definicion,
    termino,
    autorVivo,
    obraViva,
    ponerFecha,
    rellenar,
    quitarAvisos,
    esperarAviso,

    /** Pasa a otro día ficticio y vuelve a Inicio (como abrir la app otro día). */
    async otroDia(cuando) {
      await page.clock.setSystemTime(new Date(cuando))
      await page.goto('#/ajustes')
      await page.getByRole('heading', { level: 1, name: 'Ajustes' }).waitFor()
      await page.goto('#/')
      await page.getByRole('heading', { level: 1 }).waitFor()
    },

    /** «Añadir definición»: rellena y guarda. `codigo` es el de su cita (A01…). */
    async anadir(codigo, d, { borrador = false } = {}) {
      await page.goto('#/nueva')
      await page.getByRole('heading', { level: 1, name: 'Añadir definición' }).waitFor()
      await rellenar({ ...d, cita: CITA[codigo] ?? citaDeRelleno(codigo) })
      await guardarDefinicion(borrador)
      return (await definicion(codigo)).id
    },

    /** «Editar definición»: cambia lo que diga `cambios` y guarda. */
    async editar(codigo, cambios) {
      const { id } = await definicion(codigo)
      await page.goto(`#/definicion/${id}`)
      await page.getByRole('heading', { level: 1, name: 'Editar definición' }).waitFor()
      await rellenar(cambios)
      await guardarDefinicion(false)
    },

    /** Manda a la papelera una definición documentada, desde la ficha de su término. */
    async borrarDefinicion(codigo) {
      const d = await definicion(codigo)
      await page.goto(`#/termino/${d.terminoId}`)
      await quitarAvisos()
      await page.locator(`.tarjeta[data-definicion="${d.id}"]`).getByRole('button', { name: 'Borrar' }).click()
      await dialogo().getByRole('button', { name: 'Mandar a la papelera' }).click()
      await esperarAviso('Definición en la papelera.')
    },

    /** Manda a la papelera un borrador, desde «Borradores». */
    async borrarBorrador(codigo) {
      const d = await definicion(codigo)
      await page.goto('#/borradores')
      await quitarAvisos()
      await page.locator(`.item-borrador[data-definicion="${d.id}"]`).getByRole('button', { name: 'Borrar' }).click()
      await dialogo().getByRole('button', { name: 'Mandar a la papelera' }).click()
      await esperarAviso('Definición en la papelera.')
    },

    /** En una pantalla «Editar…» ya abierta: «Mandar a la papelera» y confirmar. */
    async mandarAPapeleraDesdeEditar() {
      await quitarAvisos()
      await page.locator('form.formulario').getByRole('button', { name: 'Mandar a la papelera' }).click()
      await dialogo().getByRole('button', { name: 'Mandar a la papelera' }).click()
      await esperarAviso('Enviado a la papelera.')
    },

    /** En una pantalla «Editar…» ya abierta: «Guardar». */
    async guardarEdicion() {
      await quitarAvisos()
      await page.getByRole('button', { name: 'Guardar', exact: true }).click()
      await esperarAviso('Cambios guardados.')
    },

    /** Espera a que lo escrito en un formulario quede anotado en el aparato. */
    anotado: (clave) => page.waitForFunction((k) => localStorage.getItem(k) !== null, PREFIJO_FORMULARIOS + clave),

    async abrirEditarTermino(nombre) {
      const t = await termino(nombre)
      await page.goto(`#/termino/${t.id}`)
      await page.getByRole('link', { name: 'Editar término' }).click()
      await page.getByRole('heading', { level: 1, name: 'Editar término' }).waitFor()
      return t.id
    },

    async abrirEditarAutor(nombre) {
      const a = await autorVivo(nombre)
      await page.goto(`#/autor/${a.id}`)
      await page.getByRole('link', { name: 'Editar autor' }).click()
      await page.getByRole('heading', { level: 1, name: 'Editar autor u organización' }).waitFor()
      return a.id
    },

    /** «Editar obra» no tiene enlace propio si la obra no se usa: se abre por su dirección. */
    async abrirEditarObra(titulo) {
      const o = await obraViva(titulo)
      await page.goto(`#/editar/obras/${o.id}`)
      await page.getByRole('heading', { level: 1, name: 'Editar obra' }).waitFor()
      return o.id
    },

    /** «Editar edición», por su editorial. Se abre por su dirección, por lo mismo. */
    async abrirEditarEdicion(editorial) {
      const x = await uno('ediciones', (e) => e.editorial === editorial && e.borradoEn === null, editorial)
      await page.goto(`#/editar/ediciones/${x.id}`)
      await page.getByRole('heading', { level: 1, name: 'Editar edición' }).waitFor()
      return x.id
    },

    async restaurarDeLaPapelera(texto) {
      await page.goto('#/papelera')
      await quitarAvisos()
      await page.locator('.lista-papelera li', { hasText: texto }).getByRole('button', { name: 'Restaurar' }).click()
      await esperarAviso('Restaurado.')
    },

    async vaciarPapelera() {
      await page.goto('#/papelera')
      await quitarAvisos()
      await page.getByRole('button', { name: 'Vaciar la papelera' }).click()
      await dialogo().getByRole('button', { name: 'Vaciar la papelera' }).click()
      await esperarAviso('Papelera vaciada')
      await page.getByText('La papelera está vacía.').waitFor()
    },

    /** Pulsa un botón «Descargar copia» y devuelve el archivo tal como lo dio la app. */
    async descargar(boton) {
      await quitarAvisos()
      const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()])
      const nombre = descarga.suggestedFilename()
      const texto = await readFile(await descarga.path(), 'utf8')
      // Este mensaje solo sale cuando la app ya anotó la fecha de la copia.
      await esperarAviso(`Copia descargada: ${nombre}.`)
      return { nombre, texto }
    },

    async descargarCopiaEnAjustes() {
      await page.goto('#/ajustes')
      await page.getByRole('heading', { level: 1, name: 'Ajustes' }).waitFor()
      return app.descargar(page.locator('#contenido').getByRole('button', { name: 'Descargar copia' }).first())
    },

    /** Importa un archivo en Ajustes con «Fusionar con mis datos» o «Reemplazar mis datos». */
    async importar(archivo, modo) {
      await page.goto('#/ajustes')
      await page.getByRole('heading', { level: 1, name: 'Ajustes' }).waitFor()
      await page.locator('input[type="file"]').setInputFiles({ name: archivo.nombre, mimeType: 'application/json', buffer: Buffer.from(archivo.texto, 'utf8') })
      await quitarAvisos()
      if (modo === 'fusionar') {
        await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
        await page.locator('.zona-importacion .informe', { hasText: 'Fusión terminada' }).waitFor()
      } else {
        await page.locator('.zona-importacion').getByRole('button', { name: 'Reemplazar mis datos' }).click()
        await dialogo().getByRole('button', { name: 'Reemplazar mis datos' }).click()
        await page.locator('.zona-importacion .informe', { hasText: 'Datos reemplazados por los de la copia.' }).waitFor()
      }
      return (await page.locator('.zona-importacion .informe').textContent()) ?? ''
    },

    async deshacerUltimaImportacion() {
      await page.goto('#/ajustes')
      await quitarAvisos()
      await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
      await dialogo().getByRole('button', { name: 'Deshacer la importación' }).click()
      await esperarAviso('Importación deshecha.')
    },

    /** «Unir» un grupo de posibles duplicados en Ajustes; `conservar` es el identificador del que se queda (o nada: el propuesto). */
    async unir(leyenda, etiquetaBoton, conservar) {
      await page.goto('#/ajustes')
      const grupo = page.locator('fieldset.grupo-duplicados', { hasText: leyenda })
      await grupo.waitFor()
      if (conservar) await grupo.locator(`input[type="radio"][value="${conservar}"]`).check()
      const elegido = await grupo.locator('input[type="radio"]:checked').getAttribute('value')
      await quitarAvisos()
      await grupo.getByRole('button', { name: etiquetaBoton }).click()
      const texto = (await dialogo().textContent()) ?? ''
      await dialogo().getByRole('button', { name: 'Unir', exact: true }).click()
      const aviso = page.locator('.avisos .aviso-exito').first()
      await aviso.waitFor()
      // (Sin la equis de su botón de cerrar.)
      return { elegido, dialogo: texto, aviso: ((await aviso.textContent()) ?? '').replace(/×$/, '') }
    },

    cerrar: () => contexto.close(),
  }
  return app
}

// ---------------------------------------------------------------------------------------------------------------
// Lo que se hace en cada aparato
// ---------------------------------------------------------------------------------------------------------------

/**
 * El «teléfono»: otro aparato con un sermón, su autora y dos términos que también están en el computador (y otro
 * término que solo está aquí).
 */
async function usarTelefono(navegador) {
  const tel = await abrirAparato(navegador, DIA.telefono)
  await tel.anadir('T01', {
    termino: TERMINO.telefono,
    obra: {
      titulo: 'Sermón Inventado Repetido',
      autor: 'Autora Ficticia Repetida',
      autorNuevo: { clase: 'persona', tipos: ['Místico/a', 'Teólogo/a'] },
      tipoDocumento: 'Homilía',
      fecha: { precision: 'mes', mes: 3, anio: 1850 },
      url: enlaceFicticio('sermon-repetido/telefono'),
    },
    localizacion: 'párr. 1',
    pagina: '5',
    edicion: { editorial: 'Editorial Inventada del Teléfono', anio: '1999' },
  })
  await tel.anadir('T02', { termino: TERMINO.telefono, obra: { titulo: 'Sermón Inventado Repetido', registrada: true }, localizacion: 'párr. 2' })
  await tel.anadir('T03', { termino: TERMINO.vocablo, obra: { titulo: 'Sermón Inventado Repetido', registrada: true }, localizacion: 'párr. 3', preferida: true })
  await tel.anadir('T04', { termino: TERMINO.muestraEnElTelefono, obra: { titulo: 'Sermón Inventado Repetido', registrada: true }, localizacion: 'párr. 4' })
  await tel.abrirEditarTermino(TERMINO.vocablo)
  await tel.page.getByLabel('Variantes').fill('vocablo del teléfono')
  await tel.guardarEdicion()
  await tel.abrirEditarAutor('Autora Ficticia Repetida')
  await tel.page.getByLabel('Otro tipo').fill('Predicadora ficticia')
  await tel.guardarEdicion()
  const copia = await tel.descargarCopiaEnAjustes()
  const ids = {
    autora: (await tel.autorVivo('Autora Ficticia Repetida')).id,
    sermon: (await tel.obraViva('Sermón Inventado Repetido')).id,
    termino: (await tel.termino(TERMINO.telefono)).id,
    vocablo: (await tel.termino(TERMINO.vocablo)).id,
    muestra: (await tel.termino(TERMINO.muestraEnElTelefono)).id,
    T01: (await tel.definicion('T01')).id,
    T02: (await tel.definicion('T02')).id,
    T03: (await tel.definicion('T03')).id,
    T04: (await tel.definicion('T04')).id,
    edicion: (await tel.filas('ediciones'))[0].id,
  }
  await tel.cerrar()
  return { copia, ids }
}

async function usarComputador(navegador, telefono) {
  const pc = await abrirAparato(navegador, DIA.uno)
  const { page } = pc
  const huellas = {}

  // ── Día 1: se pliega el aviso de instalar; el término principal, con sus fuentes ───────────────────────────
  await page.getByRole('button', { name: 'Plegar aviso' }).click()
  await page.getByRole('button', { name: 'Mostrar aviso' }).waitFor()
  await pc.anadir('A01', {
    termino: TERMINO.palabra,
    obra: {
      titulo: 'Regla Inventada',
      autor: 'Autor Ficticio Antiguo',
      autorNuevo: { clase: 'persona', tipos: ['Santo/a', 'Padre de la Iglesia'] },
      tipoDocumento: 'Regla',
      fecha: { precision: 'siglo', siglo: 6 },
      notaFecha: 'Datación inventada para las pruebas.',
      idioma: 'Latín',
    },
    localizacion: 'cap. 5',
    pagina: '73',
    edicion: {
      traductor: 'Traductor Ficticio',
      editorial: 'Editorial Inventada',
      lugar: 'Ciudad Imaginaria',
      anio: '2008',
      detalles: '3.ª ed.',
      url: enlaceFicticio('regla-inventada/edicion-2008'),
    },
    estado: 'verificada',
    cotejadaCon: 'la edición impresa ficticia de 2008',
    notaVerificacion: 'Cotejo inventado para las pruebas.',
    preferida: true,
  })
  await pc.anadir('A02', {
    termino: TERMINO.palabra,
    obra: {
      titulo: 'Tratado Inventado',
      autor: 'Autora Ficticia Medieval',
      autorNuevo: { clase: 'persona', tipos: ['Santo/a', 'Doctor/a de la Iglesia'] },
      tipoDocumento: 'Tratado',
      fecha: { precision: 'intervalo', anio: 1301, anioFin: 1305, aprox: true },
      url: enlaceFicticio('tratado-inventado'),
    },
    localizacion: 'parte 2, cuestión 10, art. 3',
    clase: 'formal',
    estado: 'por-cotejar',
  })
  await pc.anadir('A03', {
    termino: TERMINO.palabra,
    acepcion: 'sentido figurado ficticio',
    obra: {
      titulo: 'Catecismo Inventado',
      autor: 'Organización Ficticia',
      autorNuevo: { clase: 'organizacion', tipos: ['Magisterio', 'Organización'] },
      tipoDocumento: 'Catecismo',
      fecha: { precision: 'anio', anio: 1950 },
      url: enlaceFicticio('catecismo-inventado'),
      promulgadoPor: 'Papa Ficticio',
    },
    localizacion: 'n. 144',
    clase: 'formal',
    url: enlaceFicticio('catecismo-inventado/144'),
    estado: 'verificada',
    cotejadaCon: 'la página web ficticia',
    preferida: true,
  })
  // El que promulga se crea solo con el nombre: se completa en «Editar autor».
  await pc.abrirEditarAutor('Papa Ficticio')
  await page.locator('fieldset.tipos').getByLabel('Papa', { exact: true }).check()
  await page.locator('fieldset.tipos').getByLabel('Santo/a', { exact: true }).check()
  await page.getByLabel('Fechas de vida o pontificado').fill('papa imaginario de 1970 a 1980')
  await pc.guardarEdicion()
  await pc.anadir('A04', {
    termino: TERMINO.palabra,
    obra: {
      titulo: 'Exhortación Inventada',
      autor: 'Papa Ficticio',
      tipoDocumento: 'Exhortación apostólica',
      fecha: { precision: 'dia', dia: 3, mes: 3, anio: 1975 },
      url: enlaceFicticio('exhortacion-inventada'),
    },
    localizacion: 'n. 91',
    clase: 'ensenanza',
    estado: 'verificada',
    cotejadaCon: 'la página web ficticia',
  })
  await pc.anadir('A05', {
    termino: TERMINO.palabra,
    acepcion: 'sentido figurado ficticio',
    obra: {
      titulo: 'Carta Inventada',
      autor: 'Papa Ficticio',
      tipoDocumento: 'Carta',
      fecha: { precision: 'mes', mes: 10, anio: 1972 },
      url: enlaceFicticio('carta-inventada'),
    },
    localizacion: 'párr. 7',
    fechaPropia: { precision: 'dia', dia: 12, mes: 10, anio: 1972 },
    textoOriginal: 'Textus fictus ad probationem scriptus.',
    miNota: 'Nota personal inventada: no se copia con la cita.',
  })

  // ── Día 2: más términos, todas las precisiones de fecha, borradores y lo que se borrará del todo ────────────
  await pc.otroDia(DIA.dos)
  await pc.anadir('A06', {
    termino: TERMINO.vocablo,
    obra: {
      titulo: 'Crónica Inventada',
      autor: 'Concilio Ficticio',
      autorNuevo: { clase: 'organizacion', tipos: ['Concilio', 'Magisterio'] },
      tipoDocumento: 'Crónica ficticia',
      fecha: { precision: 'intervalo', anio: 1410, anioFin: 1415 },
    },
    localizacion: 'libro 2, cap. 4',
    pagina: '12',
    edicion: { editorial: 'Editorial Inventada del Sur', lugar: 'Villa Imaginaria', anio: '1990' },
    preferida: true,
  })
  // Un tipo de documento propio: se escribió arriba, pero pasa a la lista de tipos al guardar en «Editar obra».
  await pc.abrirEditarObra('Crónica Inventada')
  await page.getByLabel('Idioma original').fill('Idioma ficticio')
  await pc.guardarEdicion()
  await pc.anadir('A07', {
    termino: TERMINO.vocablo,
    obra: {
      titulo: 'Sentencias Inventadas',
      autor: 'Autor Ficticio Antiguo',
      tipoDocumento: 'Libro',
      fecha: { precision: 'antes', anio: 1200 },
      url: enlaceFicticio('sentencias-inventadas'),
    },
    localizacion: 'sentencia 30',
  })
  await pc.anadir('A08', {
    termino: TERMINO.vocablo,
    obra: {
      titulo: 'Comentario Inventado',
      autor: 'Teólogo Ficticio Moderno',
      autorNuevo: { clase: 'persona', tipos: ['Teólogo/a'] },
      tipoDocumento: 'Tratado',
      fecha: { precision: 'despues', anio: 1650 },
      url: enlaceFicticio('comentario-inventado'),
    },
    localizacion: 'cap. 9',
    tomadaDe: 'Manual Inventado de Citas, p. 40',
    estado: 'por-cotejar',
  })
  await pc.abrirEditarTermino(TERMINO.vocablo)
  await page.getByLabel('Variantes').fill('vocablo inventado\nvocabulum fictum')
  await pc.guardarEdicion()
  await pc.abrirEditarTermino(TERMINO.palabra)
  await page.getByLabel('Variantes').fill('palabra inventada')
  await pc.guardarEdicion()
  // Un tipo de autor propio (pasa a la lista de tipos).
  await pc.abrirEditarAutor('Teólogo Ficticio Moderno')
  await page.getByLabel('Otro tipo').fill('Personaje inventado')
  await pc.guardarEdicion()
  await pc.anadir('A09', {
    termino: TERMINO.muestra,
    obra: {
      titulo: 'Himno Inventado',
      autor: 'Autora Ficticia Medieval',
      tipoDocumento: 'Otro',
      fecha: { precision: 'desconocida' },
      url: enlaceFicticio('himno-inventado'),
    },
    localizacion: 'estrofa 2',
  })
  await pc.anadir('A10', {
    termino: TERMINO.muestra,
    obra: {
      titulo: 'Diálogo Inventado',
      autor: 'Autor Ficticio de Antes de Cristo',
      autorNuevo: { clase: 'persona' },
      tipoDocumento: 'Libro',
      fecha: { precision: 'anio', anio: -350, aprox: true },
      url: enlaceFicticio('dialogo-inventado'),
    },
    localizacion: 'sección 12',
  })
  await pc.anadir('A11', { termino: TERMINO.muestra, obra: { titulo: 'Comentario Inventado', registrada: true } }, { borrador: true })
  await pc.anadir('A12', { termino: TERMINO.muestra, obra: { titulo: 'Himno Inventado', registrada: true }, localizacion: 'estrofa 5', preferida: true })
  await pc.anadir('A13', { termino: TERMINO.soloBorradores }, { borrador: true })
  await pc.anadir('A14', { termino: TERMINO.soloBorradores, obra: { titulo: 'Apuntes Inventados Sin Autor' }, localizacion: 'hoja 1' }, { borrador: true })
  await pc.anadir('A24', {
    termino: TERMINO.muestra,
    obra: { titulo: 'Regla Inventada', registrada: true },
    localizacion: 'cap. 7',
    pagina: '15',
    edicion: { otra: true, titulo: 'Regla Inventada, edición de bolsillo ficticia', editorial: 'Editorial Inventada del Norte', anio: '1999' },
  })
  // Lo que se borrará del todo.
  await pc.anadir('A20', {
    termino: TERMINO.borradoDelTodo,
    obra: {
      titulo: 'Opúsculo Inventado Efímero',
      autor: 'Autor Ficticio Efímero',
      autorNuevo: { clase: 'persona', tipos: ['Místico/a'] },
      tipoDocumento: 'Otro',
      fecha: { precision: 'anio', anio: 1700 },
      url: enlaceFicticio('opusculo-efimero'),
    },
    localizacion: 'p. 1',
    edicion: { editorial: 'Editorial Inventada Efímera', anio: '1701' },
  })
  await pc.anadir('A21', { termino: TERMINO.sinDefiniciones }, { borrador: true })
  const purgados = {
    definiciones: [(await pc.definicion('A20')).id, (await pc.definicion('A21')).id],
    ediciones: [(await pc.filas('ediciones')).find((x) => x.editorial === 'Editorial Inventada Efímera').id],
    obras: [(await pc.obraViva('Opúsculo Inventado Efímero')).id],
    autores: [(await pc.autorVivo('Autor Ficticio Efímero')).id],
    terminos: [(await pc.termino(TERMINO.borradoDelTodo)).id],
  }
  await pc.borrarDefinicion('A20')
  await pc.abrirEditarObra('Opúsculo Inventado Efímero')
  await pc.mandarAPapeleraDesdeEditar()
  await pc.abrirEditarAutor('Autor Ficticio Efímero')
  await pc.mandarAPapeleraDesdeEditar()
  await pc.abrirEditarTermino(TERMINO.borradoDelTodo)
  await pc.mandarAPapeleraDesdeEditar()
  await pc.borrarBorrador('A21')
  await pc.vaciarPapelera()

  // ── Día 3: la app recuerda hacer una copia; empieza la huella (i); el sermón y la autora «repetidos» ────────
  await pc.otroDia(DIA.tres)
  const recordatorio = page.locator('.aviso-recordatorio')
  await recordatorio.getByText('Todavía no has hecho ninguna copia').waitFor()
  const copiaIntermedia = await pc.descargar(recordatorio.getByRole('button', { name: 'Descargar copia' }))
  await pc.anadir('A15', { termino: TERMINO.tres, obra: { titulo: 'Tratado Inventado', registrada: true }, localizacion: 'parte 1, cuestión 1, art. 1' })
  await pc.anadir('A16', { termino: TERMINO.tres, obra: { titulo: 'Exhortación Inventada', registrada: true }, localizacion: 'n. 2' })
  await pc.anadir('A17', { termino: TERMINO.tres, obra: { titulo: 'Carta Inventada', registrada: true }, localizacion: 'párr. 3' })
  await pc.borrarDefinicion('A16')
  await pc.anadir('A18', { termino: TERMINO.aMedias, obra: { titulo: 'Sentencias Inventadas', registrada: true }, localizacion: 'sentencia 4' })
  await pc.anadir('A19', { termino: TERMINO.aMedias, obra: { titulo: 'Comentario Inventado', registrada: true }, localizacion: 'cap. 5' })
  await pc.anadir('A22', {
    termino: TERMINO.vocablo,
    obra: {
      titulo: 'Sermón Inventado Repetido',
      autor: 'Autora Ficticia Repetida',
      autorNuevo: { clase: 'persona', tipos: ['Santo/a'] },
      tipoDocumento: 'Sermón',
      fecha: { precision: 'anio', anio: 1850 },
      url: enlaceFicticio('sermon-repetido/computador'),
    },
    localizacion: 'punto 1',
  })
  await pc.anadir('A23', { termino: TERMINO.muestra, obra: { titulo: 'Sermón Inventado Repetido', registrada: true }, localizacion: 'punto 2' })
  await pc.anadir('A25', {
    termino: TERMINO.muestra,
    obra: {
      titulo: 'Folleto Inventado Sin Uso',
      autor: 'Teólogo Ficticio Moderno',
      tipoDocumento: 'Libro',
      fecha: { precision: 'anio', anio: 1990 },
      url: enlaceFicticio('folleto-sin-uso'),
    },
    localizacion: 'p. 3',
    edicion: { editorial: 'Editorial Inventada del Folleto', anio: '1991' },
  })
  const autoraLocal = (await pc.autorVivo('Autora Ficticia Repetida')).id
  const sermonLocal = (await pc.obraViva('Sermón Inventado Repetido')).id
  const vocabloLocal = (await pc.termino(TERMINO.vocablo)).id
  const preferidaLocalDelVocablo = (await pc.definicion('A06')).id

  // ── Día 4: llega la copia del teléfono; «Unir» autoras, términos y, con una definición en la papelera, sermones
  await pc.otroDia(DIA.cuatro)
  const informeTelefono = await pc.importar(telefono.copia, 'fusionar')
  const unionAutoras = await pc.unir('Autor: «Autora Ficticia Repetida»', 'Unir «Autora Ficticia Repetida» (autores)')
  const unionTerminos = await pc.unir(`Término: «${TERMINO.vocablo}»`, `Unir «${TERMINO.vocablo}» (términos)`, vocabloLocal)
  await pc.borrarDefinicion('T02')
  const unionSermones = await pc.unir('Obra: «Sermón Inventado Repetido»', 'Unir «Sermón Inventado Repetido» (obras)', sermonLocal)
  huellas.iv = {
    autores: {
      seQueda: unionAutoras.elegido,
      aLaPapelera: unionAutoras.elegido === autoraLocal ? telefono.ids.autora : autoraLocal,
      aviso: unionAutoras.aviso,
    },
    obras: {
      seQueda: sermonLocal,
      aLaPapelera: telefono.ids.sermon,
      definicionEnLaPapeleraAlUnir: telefono.ids.T02,
      definicionesVivasQueCambiaronDeObra: [telefono.ids.T01, telefono.ids.T03, telefono.ids.T04],
      edicionQueCambioDeObra: telefono.ids.edicion,
      aviso: unionSermones.aviso,
    },
  }
  huellas.viii = {
    seQueda: vocabloLocal,
    aLaPapelera: telefono.ids.vocablo,
    definicionQueCambioDeTermino: telefono.ids.T03,
    preferidaQueSeQuedo: preferidaLocalDelVocablo,
    aviso: unionTerminos.aviso,
  }
  // «término de muestra» (aquí) y «Término de Muestra» (del teléfono) se quedan sin unir.
  huellas.ix = {
    terminos: [(await pc.termino(TERMINO.muestra)).id, telefono.ids.muestra],
    definicionDelQueLlegoDelTelefono: telefono.ids.T04,
  }

  // ── Día 5: papelera (huellas i, ii y lo nuevo de la iii) ───────────────────────────────────────────────────
  await pc.otroDia(DIA.cinco)
  await recordatorio.getByText('Tu última copia es del 12-01-2026').waitFor()
  await recordatorio.getByRole('button', { name: 'Ahora no' }).click()
  await recordatorio.waitFor({ state: 'detached' })
  huellas.i = {
    termino: await pc.abrirEditarTermino(TERMINO.tres),
    definicionBorradaAManoAntes: (await pc.definicion('A16')).id,
    definicionesArrastradas: [(await pc.definicion('A15')).id, (await pc.definicion('A17')).id],
  }
  await pc.mandarAPapeleraDesdeEditar()
  huellas.ii = {
    termino: await pc.abrirEditarTermino(TERMINO.aMedias),
    definicionRestaurada: (await pc.definicion('A19')).id,
    definicionQueSigueEnLaPapelera: (await pc.definicion('A18')).id,
  }
  await pc.mandarAPapeleraDesdeEditar()
  await pc.restaurarDeLaPapelera('Cita inventada A19')
  await pc.borrarDefinicion('A12')
  await pc.borrarDefinicion('A25')
  const folleto = await pc.abrirEditarObra('Folleto Inventado Sin Uso')
  await pc.mandarAPapeleraDesdeEditar()
  huellas.iii = {
    borradosDelTodo: purgados,
    terminoQueSeQuedoSinDefiniciones: (await pc.termino(TERMINO.sinDefiniciones)).id,
    despues: {
      definicionSuelta: (await pc.definicion('A12')).id,
      obra: folleto,
      edicionDeEsaObra: (await pc.filas('ediciones')).find((x) => x.obraId === folleto).id,
      definicionDeEsaObra: (await pc.definicion('A25')).id,
    },
  }

  // ── Día 6: se corrige una definición ya verificada; cambia la preferida; «Reemplazar» y «Deshacer» ─────────
  await pc.otroDia(DIA.seis)
  await pc.editar('A01', { cita: CITA.A01corregida })
  await pc.editar('A04', { preferida: true })
  await pc.editar('A10', { preferida: true })
  huellas.x = { termino: (await pc.definicion('A10')).terminoId, preferidaEnLaPapelera: (await pc.definicion('A12')).id, preferidaViva: (await pc.definicion('A10')).id }
  await pc.abrirEditarObra('Tratado Inventado')
  await page.getByLabel('¿De dónde sale esa fecha?').fill('Fechas inventadas para las pruebas.')
  await pc.guardarEdicion()
  const a01 = await pc.definicion('A01')
  huellas.v = { definicion: a01.id, fechaVerificacion: a01.fechaVerificacion, editadaEl: new Date(a01.actualizadoEn).toISOString() }
  const informeReemplazo = await pc.importar(copiaIntermedia, 'reemplazar')
  await pc.deshacerUltimaImportacion()

  // ── Día 7: llegan los registros «ejemplo-…» inventados; tres formularios a medias; la copia y el volcado ────
  await pc.otroDia(DIA.siete)
  const ejemplos = copiaConEjemplosInventados()
  const informeEjemplos = await pc.importar(ejemplos, 'fusionar')
  huellas.vi = Object.fromEntries(['terminos', 'autores', 'obras', 'ediciones', 'definiciones'].map((t) => [t, ejemplos.datos[t].map((r) => r.id)]))

  // Formulario 1: «Añadir definición», a medias.
  await page.goto('#/nueva')
  await page.getByRole('heading', { level: 1, name: 'Añadir definición' }).waitFor()
  await page.locator('[data-campo="termino"]').getByRole('combobox').fill('término escrito a medias ficticio')
  await page.locator('[data-campo="acepcion"]').getByRole('textbox').fill('acepción a medias ficticia')
  await page.locator('[data-campo="obra"]').getByRole('combobox').fill('Tratado Inventado')
  await page.locator('[data-campo="obraRegistrada"]').waitFor()
  await page.locator('[data-campo="cita"]').getByRole('textbox').fill(CITA.medias)
  await page.locator('[data-campo="localizacion"]').getByRole('textbox').fill('cap. a medias')
  await pc.anotado('nueva')
  // Formulario 2: «Editar definición», a medias.
  const a02 = await pc.definicion('A02')
  await page.goto(`#/definicion/${a02.id}`)
  await page.getByRole('heading', { level: 1, name: 'Editar definición' }).waitFor()
  await page.locator('[data-campo="localizacion"]').getByRole('textbox').fill('parte 2, cuestión 10, art. 4 (cambio a medias)')
  await page.locator('details[data-seccion="mas"]').evaluate((el) => (el.open = true))
  await page.locator('[data-campo="miNota"]').getByRole('textbox').fill('Nota inventada escrita a medias.')
  await pc.anotado(a02.id)
  // Formulario 3: «Editar autor», a medias.
  const medieval = await pc.abrirEditarAutor('Autora Ficticia Medieval')
  await page.locator('fieldset.tipos').getByLabel('Místico/a', { exact: true }).check()
  await page.getByLabel('Fechas de vida o pontificado').fill('fechas inventadas, escritas a medias')
  await pc.anotado(`autores:${medieval}`)
  // Al salir de cada pantalla sin guardar, lo escrito se queda anotado.
  await page.goto('#/')
  await page.getByRole('heading', { level: 1 }).waitFor()

  // La copia, con el botón de la app; y después (ya anotada la fecha de la copia) lo que hay en IndexedDB y en
  // localStorage, leído tal cual en el mismo momento.
  const copia = await pc.descargarCopiaEnAjustes()
  const { bases, almacenLocal } = await leerAparato(page)
  const formularios = {
    definicionNueva: { clave: `${PREFIJO_FORMULARIOS}nueva` },
    edicionDeDefinicion: { clave: `${PREFIJO_FORMULARIOS}${a02.id}`, definicion: a02.id },
    edicionDeAutor: { clave: `${PREFIJO_FORMULARIOS}autores:${medieval}`, autor: medieval },
  }
  for (const f of Object.values(formularios)) if (typeof almacenLocal[f.clave] !== 'string') throw new Error(`Falta lo anotado en ${f.clave}`)
  const instantaneas = bases.find((b) => b.nombre === `${NOMBRE_BD}-instantaneas`).almacenes.find((a) => a.nombre === 'instantaneas').filas
  // De la más antigua a la más reciente (en la base van por su identificador, que es al azar).
  const porFecha = instantaneas.map((f) => f.valor).sort((x, y) => x.creadaEn - y.creadaEn)
  huellas.vii = { instantaneas: porFecha.map((i) => ({ id: i.id, motivo: i.motivo, detalle: i.detalle })) }
  await pc.cerrar()
  return {
    copia,
    bases,
    almacenLocal,
    formularios,
    huellas: Object.fromEntries(['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'].map((n) => [n, huellas[n]])),
    informes: { informeTelefono, informeReemplazo, informeEjemplos },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Escribir los archivos
// ---------------------------------------------------------------------------------------------------------------

/** El volcado como texto: la estructura, sangrada; cada fila, en una línea (así se puede comparar a ojo). */
export function textoVolcado(cabecera, bases) {
  const s = JSON.stringify
  const lineas = ['{']
  for (const [k, v] of Object.entries(cabecera)) lineas.push(`  ${s(k)}: ${s(v)},`)
  lineas.push('  "bases": [')
  bases.forEach((b, i) => {
    lineas.push('    {', `      "nombre": ${s(b.nombre)},`, `      "version": ${s(b.version)},`, '      "almacenes": [')
    b.almacenes.forEach((a, j) => {
      lineas.push(
        '        {',
        `          "nombre": ${s(a.nombre)},`,
        `          "rutaDeClave": ${s(a.rutaDeClave)},`,
        `          "autoincremento": ${s(a.autoincremento)},`,
        `          "indices": ${s(a.indices)},`,
        a.filas.length === 0 ? '          "filas": []' : '          "filas": [',
      )
      if (a.filas.length > 0) {
        a.filas.forEach((f, k) => lineas.push(`            ${s(f)}${k < a.filas.length - 1 ? ',' : ''}`))
        lineas.push('          ]')
      }
      lineas.push(`        }${j < b.almacenes.length - 1 ? ',' : ''}`)
    })
    lineas.push('      ]', `    }${i < bases.length - 1 ? ',' : ''}`)
  })
  lineas.push('  ]', '}')
  return `${lineas.join('\n')}\n`
}

/** La carpeta que se pidió al lanzar el programa, si no tiene ya ninguno de esos archivos: los congelados no se regeneran nunca. */
export function carpetaDeSalida(...archivos) {
  if (!process.argv[2]) throw new Error('Falta la carpeta de salida (ver LEEME.md).')
  const carpeta = path.resolve(process.argv[2])
  const yaEstan = archivos.filter((a) => existsSync(path.join(carpeta, a)))
  if (yaEstan.length > 0) throw new Error(`En ${carpeta} ya hay datos congelados (${yaEstan.join(', ')}): no se regeneran nunca (ver LEEME.md).`)
  return carpeta
}

/** Los cuatro archivos de una foto. `letra`: lo que llevan al final del nombre los de la segunda («-b»). */
export const archivosDeLaFoto = (letra) => ['copia', 'base', 'formularios-a-medias', 'huellas'].map((n) => `${n}-1.0.0${letra}.json`)

/** Escribe esos cuatro archivos. `queEs`: lo que dice cada uno de sí mismo (la copia no: es, tal cual, el archivo que dio la app). */
export async function escribirFoto(carpeta, letra, generado, foto, queEs) {
  const origen = new URL(URL_APP).origin
  const enJson = (v) => `${JSON.stringify(v, null, 2)}\n`
  const textos = [
    foto.copia.texto,
    textoVolcado({ queEs: queEs.base, origen, generado }, foto.bases),
    enJson({ queEs: queEs.formularios, origen, generado, casos: foto.formularios, localStorage: foto.almacenLocal }),
    enJson({ queEs: queEs.huellas, generado, archivoDeLaCopia: foto.copia.nombre, huellas: foto.huellas }),
  ]
  await mkdir(carpeta, { recursive: true })
  for (const [i, nombre] of archivosDeLaFoto(letra).entries()) await writeFile(path.join(carpeta, nombre), textos[i])
  console.log(`\nHecho. Archivos en ${carpeta}`)
  console.log(JSON.stringify({ informes: foto.informes, huellas: foto.huellas }, null, 2))
  for (const b of foto.bases) for (const a of b.almacenes) console.log(`  ${b.nombre} (versión ${b.version}) · ${a.nombre}: ${a.filas.length} filas`)
}

/** Lanza el programa, si lo que se ejecutó es ese archivo (y no otro que solo usa sus piezas). */
export function lanzar(archivo, principal) {
  if (!process.argv[1] || realpathSync(process.argv[1]) !== archivo) return
  principal().catch((err) => {
    console.error(`\nNo se generó nada: ${err.stack ?? err}`)
    process.exitCode = 1
  })
}

lanzar(import.meta.filename, async () => {
  const carpeta = carpetaDeSalida(...archivosDeLaFoto(''))
  await conLaApp(async (navegador, generado) => {
    console.log('Usando el «teléfono»…')
    const telefono = await usarTelefono(navegador)
    console.log('Usando el «computador» (siete días ficticios)…')
    const foto = await usarComputador(navegador, telefono)
    await escribirFoto(carpeta, '', { ...generado, diasFicticios: DIA }, foto, {
      base: 'Todo lo que la versión 1.0.0 tenía en IndexedDB (datos ficticios). Ver LEEME.md.',
      formularios: 'Todo lo que la versión 1.0.0 tenía en localStorage con tres formularios a medias (datos ficticios). Ver LEEME.md.',
      huellas: 'Qué registros llevan cada huella de la versión 1.0.0 (i a x). Ver LEEME.md.',
    })
  })
})
