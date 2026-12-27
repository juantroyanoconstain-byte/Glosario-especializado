#!/usr/bin/env node
/**
 * Fabrica la segunda foto de la versión 1.0.0, la «b» (ver LEEME.md): las formas que puede dejar la 1.0.0 y que no están
 * en la primera (la de generar.mjs), y la base de un aparato en el que solo se abrió la app.
 *
 * Vale lo mismo que allí: maneja la 1.0.0 de verdad con los gestos de una persona, todo es inventado y lo parece, no
 * forma parte de «npm run verificar» y no se vuelve a lanzar sobre esta carpeta.
 *
 * Uso (con el código de la 1.0.0 y las dependencias instaladas):
 *   PUERTO_E2E=4273 node tests/datos/v1/generar-b.mjs <carpeta de salida>
 */
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { conLaApp, URL_APP } from './app-1.0.0.mjs'
import {
  abrirAparato, archivosDeLaFoto, carpetaDeSalida, enlaceFicticio, escribirFoto, lanzar, leerAparato, NOMBRE_BD, PREFIJO_FORMULARIOS, textoVolcado,
} from './generar.mjs'

const RECIEN_ESTRENADA = 'base-1.0.0-recien-estrenada.json'

/** Los días ficticios en que «pasa» cada cosa (hora UTC; el navegador va en UTC). */
const DIA = {
  uno: '2026-03-02T09:00:00Z',
  otroAparato: '2026-03-03T18:00:00Z',
  dos: '2026-03-05T10:00:00Z',
  tres: '2026-03-10T10:00:00Z',
  cuatro: '2026-03-16T10:00:00Z',
  cinco: '2026-03-23T10:00:00Z',
  seis: '2026-03-30T10:00:00Z',
}

const TERMINO = {
  vaciado: 'término que se vació ficticio',
  recuperado: 'término de la instantánea ficticio',
  arrastrado: 'término arrastrado ficticio',
  apoyo: 'término de apoyo ficticio',
  voz: 'voz ficticia primera',
  otraVoz: 'voz ficticia segunda',
  sinNada: 'término que se quedó sin nada ficticio',
  sinCita: 'término apuntado sin cita ficticio',
  fechas: 'término de las fechas ficticio',
  completo: 'término completo ficticio',
}

/** Una obra nueva con lo imprescindible. Los datos que no se digan son estos. */
const obraNueva = (titulo, autor, cambios = {}) => ({
  titulo,
  autor,
  tipoDocumento: 'Libro',
  fecha: { precision: 'anio', anio: 1901 },
  url: enlaceFicticio(titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll(' ', '-')),
  ...cambios,
})
const registrada = (titulo) => ({ titulo, registrada: true })

/** Fechas de antes de Cristo con cada precisión, como fecha de la obra y como fecha propia de la cita. */
const FECHAS = {
  B21: [{ precision: 'intervalo', anio: -250, anioFin: -240, aprox: true }, { precision: 'anio', anio: -245, aprox: true }],
  B22: [{ precision: 'intervalo', anio: -20, anioFin: 14 }, { precision: 'desconocida' }],
  B23: [{ precision: 'dia', dia: 2, mes: 2, anio: -200 }, { precision: 'siglo', siglo: -2 }],
  B24: [{ precision: 'antes', anio: -300 }, { precision: 'mes', mes: 5, anio: -301 }],
  B25: [{ precision: 'despues', anio: -7 }, { precision: 'intervalo', anio: 8, anioFin: 99, aprox: true }],
  B26: [{ precision: 'mes', mes: 11, anio: -120 }, { precision: 'dia', dia: 3, mes: 12, anio: -120 }],
  B27: [{ precision: 'siglo', siglo: -3 }, { precision: 'antes', anio: -210 }],
  B28: [{ precision: 'anio', anio: -15 }, { precision: 'despues', anio: -14 }],
}

/**
 * Todo lo que se puede escribir en el formulario de definición, sin dejar ningún campo vacío ni como estaba. `n`: para que
 * no sea lo mismo en los dos formularios.
 */
const TODO = (n) => ({
  // Con espacios de más y una tilde suelta («e» y, aparte, su tilde), como la escriben algunos teclados: al guardar se limpia.
  termino: `  te\u0301rmino ${n}  a medias `,
  acepcion: `acepción ${n} a medias`,
  obra: {
    titulo: 'Libro Inventado Repetido',
    otraIgual: true,
    autor: `Concilio Ficticio ${n} a Medias`,
    autorNuevo: { clase: 'organizacion', tipos: ['Concilio', 'Magisterio'] },
    tipoDocumento: `Decreto ficticio ${n}`,
    fecha: { precision: 'intervalo', anio: -312, anioFin: -300, aprox: true },
    notaFecha: `datación ${n} a medias`,
    url: enlaceFicticio(`a-medias/${n}/obra`),
    promulgadoPor: `Papa Ficticio ${n} a Medias`,
    idioma: `idioma ${n} a medias`,
  },
  cita: `Cita inventada ${n} a medias.\nCon dos líneas de relleno.`,
  localizacion: `can. ${n} a medias`,
  pagina: `${n}2-${n}3`,
  clase: 'formal',
  url: enlaceFicticio(`a-medias/${n}/cita`),
  fechaConsulta: `2026-03-1${n}`,
  edicion: {
    titulo: `Edición ${n} a Medias`,
    traductor: `Traductora Ficticia ${n}`,
    editorial: `Editorial ${n} a Medias`,
    lugar: `Ciudad Inventada ${n}`,
    anio: `197${n}`,
    detalles: `tomo ficticio ${n}`,
    url: enlaceFicticio(`a-medias/${n}/edicion`),
  },
  tomadaDe: `Antología Ficticia ${n}, p. 4`,
  estado: 'verificada',
  fechaVerificacion: `2026-03-2${n}`,
  cotejadaCon: `la página ficticia ${n} a medias`,
  notaVerificacion: `nota de cotejo ${n} a medias`,
  fechaPropia: { precision: 'dia', dia: 7, mes: 6, anio: -305 },
  textoOriginal: `Textus fictus ${n} dimidius.`,
  miNota: `mi nota ${n} a medias`,
  preferida: true,
})

// ---------------------------------------------------------------------------------------------------------------
// Lo que se hace en cada aparato
// ---------------------------------------------------------------------------------------------------------------

/** El otro aparato: recibe la copia del primero, añade dos definiciones a su término y las borra. Da dos copias. */
async function usarOtroAparato(navegador, copia) {
  const otro = await abrirAparato(navegador, DIA.otroAparato)
  await otro.importar(copia, 'fusionar')
  await otro.anadir('B03', {
    termino: TERMINO.vaciado,
    obra: registrada('Cuaderno Inventado'),
    localizacion: 'hoja 3',
    edicion: { editorial: 'Editorial Inventada del Otro Aparato', anio: '1941' },
    preferida: true,
  })
  await otro.anadir('B04', { termino: TERMINO.vaciado, obra: registrada('Libreta Inventada'), localizacion: 'hoja 4' })
  const edicion = (await otro.definicion('B03')).edicionId
  await otro.borrarDefinicion('B03')
  await otro.borrarDefinicion('B04')
  const conLasBorradas = await otro.descargarCopiaEnAjustes()
  await otro.anadir('B05', { termino: 'término que no llegó a entrar ficticio', obra: registrada('Cuaderno Inventado'), localizacion: 'hoja 5' })
  const paraCortar = await otro.descargarCopiaEnAjustes()
  await otro.cerrar()
  return { conLasBorradas, paraCortar, edicion }
}

async function usarElAparato(navegador) {
  const pc = await abrirAparato(navegador, DIA.uno)
  const { page } = pc
  const huellas = {}
  const idDe = async (codigo) => (await pc.definicion(codigo)).id

  // ── Día 1: un término con dos obras, y su copia para el otro aparato ───────────────────────────────────────
  await pc.anadir('B01', { termino: TERMINO.vaciado, obra: obraNueva('Cuaderno Inventado', 'Autor Ficticio de Cuadernos'), localizacion: 'hoja 1' })
  await pc.anadir('B02', { termino: TERMINO.vaciado, obra: obraNueva('Libreta Inventada', 'Autor Ficticio de Cuadernos'), localizacion: 'hoja 2' })
  const otro = await usarOtroAparato(navegador, await pc.descargarCopiaEnAjustes())

  // ── Día 2: aquí se borra todo eso del todo, y después llega la copia del otro aparato (huella xiv) ──────────
  await pc.otroDia(DIA.dos)
  huellas.xiv = { termino: (await pc.termino(TERMINO.vaciado)).id }
  await pc.abrirEditarTermino(TERMINO.vaciado)
  await pc.mandarAPapeleraDesdeEditar()
  const cuaderno = await pc.abrirEditarObra('Cuaderno Inventado')
  await pc.mandarAPapeleraDesdeEditar()
  const libreta = await pc.abrirEditarObra('Libreta Inventada')
  await pc.mandarAPapeleraDesdeEditar()
  await pc.vaciarPapelera()
  const informeOtroAparato = await pc.importar(otro.conLasBorradas, 'fusionar')
  huellas.xiv.conObra = { definicion: await idDe('B03'), obra: cuaderno, edicion: otro.edicion }
  huellas.xiv.sinObra = { definicion: await idDe('B04'), obra: libreta }
  // «Reemplazar» por una copia que no tiene lo último, y volver atrás restaurando la instantánea de antes (huella xxii).
  const copiaIntermedia = await pc.descargarCopiaEnAjustes()
  await pc.anadir('B06', { termino: TERMINO.recuperado, obra: registrada('Cuaderno Inventado'), localizacion: 'hoja 6' })
  await pc.importar(copiaIntermedia, 'reemplazar')
  await page.goto('#/ajustes')
  await page.locator('.zona-instantaneas li').first().getByRole('button', { name: /^Restaurar/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar la instantánea' }).click()
  await pc.esperarAviso('Instantánea restaurada.')

  // ── Día 3: la papelera ─────────────────────────────────────────────────────────────────────────────────────
  await pc.otroDia(DIA.tres)
  // Un término a la papelera con su definición; después, «Unir» cambia de obra esa definición (huella xi).
  await pc.anadir('B07', {
    termino: TERMINO.arrastrado,
    obra: obraNueva('Libro Inventado Repetido', 'Autor Ficticio Doble', { autorNuevo: { clase: 'persona', tipos: ['Teólogo/a'] } }),
    localizacion: 'cap. 7',
    preferida: true,
  })
  await pc.anadir('B08', { termino: TERMINO.apoyo, obra: obraNueva('Libro Inventado Corregido', 'Autor Ficticio Doble'), localizacion: 'cap. 8' })
  // A la papelera también, por separado, otra definición de la misma obra y su edición: «Unir» las cambiará de obra allí (huella xiii).
  await pc.anadir('B09', {
    termino: TERMINO.apoyo,
    obra: registrada('Libro Inventado Repetido'),
    localizacion: 'cap. 9',
    edicion: { editorial: 'Editorial Inventada Trasladada', anio: '1911' },
  })
  const trasladadas = { definicion: await idDe('B09') }
  await pc.borrarDefinicion('B09')
  trasladadas.edicion = await pc.abrirEditarEdicion('Editorial Inventada Trasladada')
  await pc.mandarAPapeleraDesdeEditar()
  huellas.xi = { termino: await pc.abrirEditarTermino(TERMINO.arrastrado), definicion: await idDe('B07'), obraDeAntes: (await pc.definicion('B07')).obraId }
  await pc.mandarAPapeleraDesdeEditar()
  huellas.xi.obra = await pc.abrirEditarObra('Libro Inventado Corregido')
  await page.getByLabel('Título').fill('Libro Inventado Repetido')
  await pc.guardarEdicion()
  const unionLibros = await pc.unir('Obra: «Libro Inventado Repetido»', 'Unir «Libro Inventado Repetido» (obras)', huellas.xi.obra)
  // Una obra con dos ediciones: una, a la papelera a mano; después la obra, que arrastra la otra; y después su autor (huella xii).
  await pc.anadir('B10', {
    termino: TERMINO.apoyo,
    obra: obraNueva('Manual Inventado de Dos Ediciones', 'Autor Ficticio de Manuales'),
    localizacion: 'cap. 10',
    edicion: { editorial: 'Editorial Inventada Primera', anio: 's. f.' },
  })
  await pc.anadir('B11', {
    termino: TERMINO.apoyo,
    obra: registrada('Manual Inventado de Dos Ediciones'),
    localizacion: 'cap. 11',
    edicion: { otra: true, editorial: 'Editorial Inventada Segunda', anio: '1912-1913' },
  })
  huellas.xii = { definiciones: [await idDe('B10'), await idDe('B11')], edicionArrastrada: (await pc.definicion('B11')).edicionId }
  await pc.borrarDefinicion('B10')
  huellas.xii.edicionBorradaAManoAntes = await pc.abrirEditarEdicion('Editorial Inventada Primera')
  await pc.mandarAPapeleraDesdeEditar()
  await pc.borrarDefinicion('B11')
  huellas.xii.obra = await pc.abrirEditarObra('Manual Inventado de Dos Ediciones')
  await pc.mandarAPapeleraDesdeEditar()
  huellas.xii.autor = await pc.abrirEditarAutor('Autor Ficticio de Manuales')
  await pc.mandarAPapeleraDesdeEditar()
  // Una edición sola en la papelera, con su obra viva y en uso (huella xiii).
  await pc.anadir('B12', {
    termino: TERMINO.apoyo,
    obra: registrada('Libro Inventado Repetido'),
    localizacion: 'cap. 12',
    edicion: { editorial: 'Editorial Inventada Tercera', anio: '1920' },
  })
  huellas.xiii = { obra: huellas.xi.obra, definicion: await idDe('B12'), cambiadasDeObraAlUnir: trasladadas }
  await pc.borrarDefinicion('B12')
  huellas.xiii.edicion = await pc.abrirEditarEdicion('Editorial Inventada Tercera')
  await pc.mandarAPapeleraDesdeEditar()
  // «Unir» dos términos con la definición preferida del que se va en la papelera (huella xxi).
  await pc.anadir('B13', { termino: TERMINO.voz, obra: registrada('Libro Inventado Repetido'), localizacion: 'cap. 13' })
  await pc.anadir('B14', { termino: TERMINO.otraVoz, obra: registrada('Libro Inventado Repetido'), localizacion: 'cap. 14', preferida: true })
  await pc.anadir('B15', { termino: TERMINO.otraVoz, obra: registrada('Libro Inventado Repetido'), localizacion: 'cap. 15' })
  await pc.borrarDefinicion('B14')
  huellas.xxi = { terminoDeAntes: await pc.abrirEditarTermino(TERMINO.otraVoz), termino: (await pc.termino(TERMINO.voz)).id, definicion: await idDe('B14') }
  await page.getByLabel(/^Término/).fill('Voz Ficticia Primera')
  await pc.guardarEdicion()
  const unionVoces = await pc.unir(`Término: «${TERMINO.voz}»`, `Unir «${TERMINO.voz}» (términos)`, huellas.xxi.termino)

  // ── Día 4: lo que está vivo de formas poco corrientes ──────────────────────────────────────────────────────
  await pc.otroDia(DIA.cuatro)
  // Se borra la única definición: su término, su obra, su autor y su edición se quedan vivos, sin que nadie los use (huella xix).
  await pc.anadir('B16', {
    termino: TERMINO.sinNada,
    obra: obraNueva('Folleto Inventado Suelto', 'Autor Ficticio Suelto'),
    localizacion: 'p. 16',
    edicion: { editorial: 'Editorial Inventada Suelta', anio: '1931' },
  })
  const suelta = await pc.definicion('B16')
  await pc.borrarDefinicion('B16')
  huellas.xix = {
    termino: suelta.terminoId,
    obra: suelta.obraId,
    autor: (await pc.autorVivo('Autor Ficticio Suelto')).id,
    edicion: suelta.edicionId,
    definicionEnLaPapelera: suelta.id,
  }
  // Un borrador que solo tiene el término (huella xv).
  await page.goto('#/nueva')
  await page.getByRole('heading', { level: 1, name: 'Añadir definición' }).waitFor()
  await pc.rellenar({ termino: TERMINO.sinCita })
  await page.getByRole('button', { name: 'Guardar como borrador' }).click()
  await pc.esperarAviso('Guardada como borrador')
  huellas.xv = { termino: (await pc.termino(TERMINO.sinCita)).id }
  huellas.xv.definicion = (await pc.filas('definiciones')).find((d) => d.terminoId === huellas.xv.termino).id
  // Dos que estuvieron verificadas: conservan la fecha y con qué se cotejaron (huella xvi).
  for (const [codigo, estado] of [['B17', 'por-cotejar'], ['B18', 'sin-verificar']]) {
    await pc.anadir(codigo, {
      termino: TERMINO.apoyo,
      obra: registrada('Libro Inventado Repetido'),
      localizacion: `cap. ${codigo.slice(1)}`,
      estado: 'verificada',
      cotejadaCon: 'la edición impresa ficticia',
      notaVerificacion: 'Cotejo inventado para las pruebas.',
    })
    await pc.editar(codigo, { estado })
  }
  huellas.xvi = { porCotejar: await idDe('B17'), sinVerificar: await idDe('B18') }
  // Un tipo de documento propio, escrito en «Añadir definición»: no pasa a la lista de tipos (huella xvii).
  const pliego = obraNueva('Pliego Inventado', 'Autor Ficticio de Pliegos', { tipoDocumento: 'Pergamino ficticio' })
  await pc.anadir('B19', { termino: TERMINO.apoyo, obra: pliego, localizacion: 'línea 19' })
  huellas.xvii = { obra: (await pc.definicion('B19')).obraId, tipoDocumento: pliego.tipoDocumento }
  // Dos obras vivas con el mismo título y dos autores vivos con el mismo nombre, sin unir (huella xx).
  await pc.anadir('B20', {
    termino: TERMINO.apoyo,
    obra: { ...obraNueva('Pliego Inventado', 'Autora Ficticia Aparte', { url: enlaceFicticio('otro-pliego') }), otraIgual: true },
    localizacion: 'línea 20',
  })
  const autorDoble = (await pc.autorVivo('Autor Ficticio Doble')).id
  huellas.xx = {
    autores: [autorDoble, await pc.abrirEditarAutor('Autor Ficticio de Pliegos')],
    obras: [huellas.xvii.obra, (await pc.definicion('B20')).obraId],
  }
  await page.getByLabel('Nombre (tal como quieres verlo)').fill('Autor Ficticio Doble')
  await pc.guardarEdicion()

  // ── Día 5: fechas de antes de Cristo de todas las clases (huella xviii) y una definición con todo ───────────
  await pc.otroDia(DIA.cinco)
  huellas.xviii = { obras: [], definiciones: [] }
  for (const [codigo, [fecha, fechaPropia]] of Object.entries(FECHAS)) {
    const obra = obraNueva(`Rollo Inventado ${codigo}`, 'Autora Ficticia Aparte', { fecha })
    await pc.anadir(codigo, { termino: TERMINO.fechas, obra, localizacion: `col. ${codigo.slice(1)}`, fechaPropia })
    const { id, obraId } = await pc.definicion(codigo)
    huellas.xviii.obras.push(obraId)
    huellas.xviii.definiciones.push(id)
  }
  await pc.anadir('B29', {
    termino: TERMINO.completo,
    acepcion: 'acepción completa ficticia',
    obra: registrada('Cuaderno Inventado'),
    localizacion: 'hoja 29',
    pagina: '29',
    clase: 'ensenanza',
    url: enlaceFicticio('cuaderno-inventado/29'),
    edicion: {
      otra: true,
      titulo: 'Cuaderno Inventado, edición completa ficticia',
      traductor: 'Traductor Ficticio',
      editorial: 'Editorial Inventada Completa',
      lugar: 'Villa Imaginaria',
      anio: '1955',
      detalles: '2.ª ed.',
      url: enlaceFicticio('cuaderno-inventado/edicion'),
    },
    tomadaDe: 'Antología Inventada, p. 9',
    estado: 'por-cotejar',
    notaVerificacion: 'Falta cotejarla con la edición ficticia.',
    fechaPropia: { precision: 'mes', mes: 9, anio: 1902 },
    textoOriginal: 'Textus fictus plenus.',
    miNota: 'Nota personal inventada.',
  })

  // ── Día 6: seis formularios a medias, sin ningún campo vacío; la copia; y una importación que se corta ─────
  await pc.otroDia(DIA.seis)
  await page.goto('#/nueva')
  await page.getByRole('heading', { level: 1, name: 'Añadir definición' }).waitFor()
  await pc.rellenar(TODO(1))
  await pc.anotado('nueva')
  const definicion = await idDe('B29')
  await page.goto(`#/definicion/${definicion}`)
  await page.getByRole('heading', { level: 1, name: 'Editar definición' }).waitFor()
  await pc.rellenar(TODO(2))
  await pc.anotado(definicion)
  const termino = await pc.abrirEditarTermino(TERMINO.apoyo)
  await page.getByLabel(/^Término/).fill('  te\u0301rmino de apoyo a medias ')
  await page.getByLabel('Variantes').fill('variante ficticia una\n variante ficticia dos\n\nvariante ficticia tres')
  await pc.anotado(`terminos:${termino}`)
  const autor = await pc.abrirEditarAutor('Autor Ficticio de Cuadernos')
  await escribirEn(page, {
    Nombre: 'Cabildo Ficticio a Medias',
    'Otro tipo': 'Tipo ficticio a medias',
    'Fechas de vida o pontificado': 'fechas inventadas a medias',
  })
  await page.getByRole('group', { name: '¿Persona u organización?' }).getByLabel('Organización', { exact: true }).check()
  for (const tipo of ['Concilio', 'Organización']) await page.locator('fieldset.tipos').getByLabel(tipo, { exact: true }).check()
  await pc.anotado(`autores:${autor}`)
  const obra = await pc.abrirEditarObra('Libro Inventado Repetido')
  await escribirEn(page, {
    Título: 'Libro Inventado a Medias',
    Autor: 'Autora Ficticia a Medias',
    'Promulgado por': 'Papa Ficticio a Medias',
    'Tipo de documento': 'Libro ficticio a medias',
    '¿De dónde sale esa fecha?': 'datación a medias',
    'Idioma original': 'idioma a medias',
    'Enlace general': enlaceFicticio('a-medias/libro'),
  })
  await pc.ponerFecha(page.locator('[data-campo="fechaObra"]'), { precision: 'siglo', siglo: -4 })
  await pc.anotado(`obras:${obra}`)
  const edicion = await pc.abrirEditarEdicion('Editorial Inventada Completa')
  await escribirEn(page, {
    'Título de la edición': 'Edición a Medias',
    Traductor: 'Traductora Ficticia a Medias',
    Editorial: 'Editorial a Medias',
    Lugar: 'Ciudad Inventada a Medias',
    'Año de la edición': '1970-1971',
    'Otros datos': 'tomo ficticio a medias',
    Enlace: enlaceFicticio('a-medias/edicion'),
  })
  await pc.anotado(`ediciones:${edicion}`)
  // Al salir de cada pantalla sin guardar, lo escrito se queda anotado.
  await page.goto('#/')
  await page.getByRole('heading', { level: 1 }).waitFor()
  // La copia va antes de cortar la importación: después no se cambia nada más en los datos (si no, la app quitaría su instantánea).
  const copia = await pc.descargarCopiaEnAjustes()
  await cortarUnaImportacion(pc, otro.paraCortar)

  const { bases, almacenLocal } = await leerAparato(page)
  const formularios = {
    definicionNueva: { clave: `${PREFIJO_FORMULARIOS}nueva` },
    edicionDeDefinicion: { clave: PREFIJO_FORMULARIOS + definicion, definicion },
    edicionDeTermino: { clave: `${PREFIJO_FORMULARIOS}terminos:${termino}`, termino },
    edicionDeAutor: { clave: `${PREFIJO_FORMULARIOS}autores:${autor}`, autor },
    edicionDeObra: { clave: `${PREFIJO_FORMULARIOS}obras:${obra}`, obra },
    edicionDeEdicion: { clave: `${PREFIJO_FORMULARIOS}ediciones:${edicion}`, edicion },
  }
  const instantaneas = (await pc.filas('instantaneas', `${NOMBRE_BD}-instantaneas`)).sort((x, y) => x.creadaEn - y.creadaEn)
  huellas.xxii = { instantaneas: instantaneas.map(({ id, motivo, detalle, pendiente = false }) => ({ id, motivo, detalle, pendiente })) }
  await pc.cerrar()
  return {
    copia,
    bases,
    almacenLocal,
    formularios,
    huellas: Object.fromEntries(
      ['xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx', 'xxi', 'xxii'].map((n) => [n, huellas[n]]),
    ),
    informes: { informeOtroAparato, unionLibros: unionLibros.aviso, unionVoces: unionVoces.aviso },
  }
}

/** Escribe en los campos de una pantalla «Editar…», cada uno por su etiqueta (entera, pero sin lo que lleve entre paréntesis). */
async function escribirEn(page, valores) {
  for (const [etiqueta, valor] of Object.entries(valores)) {
    const suEtiqueta = page.locator('label', { hasText: new RegExp(`^${etiqueta.replace('?', '\\?')}( \\(|$)`) })
    await page.locator('form.formulario .campo', { has: suEtiqueta }).locator('input').fill(valor)
  }
}

/**
 * Una importación que se corta a medias: otra conexión tiene ocupada la base, así que la app guarda la instantánea de antes
 * de importar y se queda esperando para guardar los datos; entonces se recarga. La instantánea se queda «pendiente».
 */
async function cortarUnaImportacion(ap, copia) {
  const { page } = ap
  const pendientes = async () => (await ap.filas('instantaneas', `${NOMBRE_BD}-instantaneas`)).filter((i) => i.pendiente).length
  await page.goto('#/ajustes')
  await page.getByRole('heading', { level: 1, name: 'Ajustes' }).waitFor()
  await page.locator('input[type="file"]').setInputFiles({
    name: 'copia-que-se-corta.json',
    mimeType: 'application/json',
    buffer: Buffer.from(copia.texto, 'utf8'),
  })
  const fusionar = page.getByRole('button', { name: 'Fusionar con mis datos' })
  await fusionar.waitFor()
  await page.evaluate(
    (nombre) =>
      new Promise((resolver) => {
        const peticion = indexedDB.open(nombre)
        peticion.onsuccess = () => {
          const ajustes = peticion.result.transaction('ajustes', 'readwrite').objectStore('ajustes')
          const seguir = () => {
            ajustes.count().onsuccess = seguir
          }
          seguir()
          resolver()
        }
      }),
    NOMBRE_BD,
  )
  await fusionar.click()
  for (let i = 0; (await pendientes()) === 0; i++) {
    if (i > 100) throw new Error('La instantánea de la importación cortada no llegó a guardarse.')
    await page.waitForTimeout(100)
  }
  await page.reload()
  await page.locator('.zona-instantaneas li').first().waitFor()
  if ((await pendientes()) !== 1) throw new Error('Tras recargar no queda la instantánea pendiente.')
}

/** Un aparato en el que solo se abrió la app. */
async function abrirPorPrimeraVez(navegador) {
  const ap = await abrirAparato(navegador, DIA.uno)
  while ((await ap.filas('ajustes')).length === 0) await ap.page.waitForTimeout(100)
  const { bases, almacenLocal } = await leerAparato(ap.page)
  await ap.cerrar()
  if (bases.length !== 2) throw new Error(`Se esperaban las dos bases de la app y hay ${bases.length}.`)
  if (Object.keys(almacenLocal).length > 0) throw new Error('No se esperaba nada en localStorage con solo abrir la app.')
  return bases
}

lanzar(import.meta.filename, async () => {
  const carpeta = carpetaDeSalida(...archivosDeLaFoto('-b'), RECIEN_ESTRENADA)
  await conLaApp(async (navegador, generado) => {
    console.log('Abriendo la app por primera vez…')
    const estrenada = await abrirPorPrimeraVez(navegador)
    console.log('Usando el aparato (seis días ficticios) y el otro aparato…')
    const foto = await usarElAparato(navegador)
    await escribirFoto(carpeta, '-b', { ...generado, diasFicticios: DIA }, foto, {
      base: 'Todo lo que la versión 1.0.0 tenía en IndexedDB, en la segunda foto (datos ficticios). Ver LEEME.md.',
      formularios: 'Todo lo que la versión 1.0.0 tenía en localStorage con seis formularios a medias, llenos (datos ficticios). Ver LEEME.md.',
      huellas: 'Qué registros llevan cada huella de la versión 1.0.0 (xi a xxii). Ver LEEME.md.',
    })
    const queEs = 'Lo que la versión 1.0.0 tenía en IndexedDB en un aparato en el que solo se abrió la app. Ver LEEME.md.'
    const cabecera = { queEs, origen: new URL(URL_APP).origin, generado: { ...generado, diasFicticios: { uno: DIA.uno } } }
    await writeFile(path.join(carpeta, RECIEN_ESTRENADA), textoVolcado(cabecera, estrenada))
  })
})
