// @ts-check
/**
 * Controles sin red que pasan antes de publicar (parte de «npm run verificar» y de la publicación en GitHub):
 * 1. Direcciones: ninguna de los documentos de la Santa Sede fuera de docs/, y allí solo con formato de código.
 * 2. Archivos: ninguna biblioteca de documentos ni página leída, se llame como se llame.
 * 3. Build: dist/ sin el servidor de las pruebas y sin los ejemplos de la versión 1.
 *
 * Uso: npm run build && npm run controles
 * Antes de subir commits (1 y 2, con todo lo que añade cada uno, y sus mensajes): npm run controles -- --commits origin/main..HEAD
 *
 * Los avisos dicen archivo, línea y regla. Nunca copian lo encontrado: el registro de GitHub Actions es público y
 * vuelve pulsables las direcciones.
 */
import { fileURLToPath } from 'node:url'
import { controlar, controlarCommits } from './controles/controlar.mjs'

const TITULOS = /** @type {const} */ ([
  ['direcciones', 'DIRECCIONES'],
  ['archivos', 'BIBLIOTECAS Y PÁGINAS LEÍDAS'],
  ['build', 'APP CONSTRUIDA (dist/)'],
])

/** Un nombre de archivo que se pueda enseñar: sin caracteres raros y sin que GitHub lo haga enlace. @param {string} ruta */
const nombre = (ruta) => JSON.stringify(ruta).slice(1, -1).replace(/\.(?=(?:va|es)(?![a-z\d-]))/gi, '[.]')

/** @param {number} n */
const cuantos = (n) => (n === 0 ? 'bien' : n === 1 ? '1 aviso' : `${n} avisos`)

/** Qué se ha pedido revisar, y con qué resultado. @param {string} raiz @param {string[]} pedido */
function revisar(raiz, pedido) {
  const [opcion, tramo, ...sobra] = pedido
  if (opcion === undefined) {
    const { avisos, revisados } = controlar(raiz)
    return { avisos, titulos: TITULOS, resumen: `Revisados: ${revisados.proyecto} archivos del proyecto y ${revisados.build} de dist/.` }
  }
  if (opcion !== '--commits' || tramo === undefined || sobra.length > 0) return undefined
  const { avisos, revisados } = controlarCommits(raiz, tramo)
  const resumen = `Commits revisados: ${revisados.commits}. Archivos que añaden o cambian: ${revisados.archivos}.`
  return { avisos, titulos: TITULOS.filter(([control]) => control !== 'build'), resumen }
}

const resultado = revisar(fileURLToPath(new URL('..', import.meta.url)), process.argv.slice(2))
if (resultado === undefined) {
  console.error('Uso: npm run controles   ·   npm run controles -- --commits origin/main..HEAD')
  process.exit(1)
}

const { avisos, titulos, resumen } = resultado
console.log(resumen)
for (const [control, titulo] of titulos) {
  const suyos = avisos.filter((a) => a.control === control)
  console.log(`\n${titulo}: ${cuantos(suyos.length)}`)
  for (const regla of new Set(suyos.map((a) => a.regla))) {
    console.log(`  ${regla}`)
    for (const { archivo, linea, columna } of suyos.filter((a) => a.regla === regla)) {
      console.log(`    ${nombre(archivo)}${linea === undefined ? '' : `:${linea}:${columna}`}`)
    }
  }
}
console.log(avisos.length === 0 ? '\nTODO BIEN' : `\nNO PASA: ${cuantos(avisos.length)}`)
if (avisos.length > 0) process.exitCode = 1
