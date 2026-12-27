/** El código de la 1.0.0 que usan las pruebas es el que se publicó: si alguien lo cambia, queriendo o sin querer, se nota aquí. */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'

const CARPETA = 'tests/datos/v1/codigo'

/** La huella que le da git a cada archivo: `git rev-parse 75788e7:src/datos/copias.ts`. */
const PUBLICADO = {
  'datos/copias.ts': '71f394e889ea8a4a373545b0f536bd4af7cef048',
  'datos/duplicados.ts': 'd96c152629cbd649b287e4f9d1398b48b96ba4ac',
  'datos/estado.ts': '70e18a952df0f7b0e46c8af036d9129fd95acc27',
  'datos/fusion.ts': '1b61eece5149caf41848cf7c8e0374872348e6ec',
  'datos/integridad.ts': '635bc801b8b521b43088654c0a1ced3f7bf3e934',
  'datos/operaciones.ts': '8e1918c9bc4d581214b89f99f35d13250dc8373f',
  'datos/reloj.ts': '6fdc0d909a93d66ba7986a2149c9c1f848becca4',
  'datos/unir.ts': '9074807ae5be78da47b1a71868b3f52c4655144a',
  'dominio/fechas.ts': '507e9d581b59d6ddaf18f8b56816f595d479b186',
  'dominio/normalizar.ts': 'c6e23520a0246849ab8baaa1c2adc87fa1fc63a6',
  'dominio/tipos.ts': 'b0cb8d21052b49c78fb9a6faac80b10cf3cc8061',
  'dominio/validacion.ts': '1aba49db01dc8c594a627c45a69727b55343be2f',
}

function huella(archivo: string): string {
  const texto = readFileSync(`${CARPETA}/${archivo}`)
  return createHash('sha1').update(`blob ${texto.length}\0`).update(texto).digest('hex')
}

it('el código congelado de la 1.0.0 está como se publicó', () => {
  const archivos = ['datos', 'dominio'].flatMap((c) => readdirSync(`${CARPETA}/${c}`).map((f) => `${c}/${f}`))
  expect(Object.fromEntries(archivos.sort().map((f) => [f, huella(f)]))).toEqual(PUBLICADO)
})
