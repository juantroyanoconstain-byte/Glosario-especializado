/**
 * Reglas de la publicación automática (.github/workflows/publicar.yml):
 * pruebas en cada envío; solo `main` publica, y solo si las pruebas pasan; nunca un commit viejo
 * encima de uno nuevo. Se lee el archivo como texto (sin dependencias nuevas).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const texto = readFileSync(new URL('../../.github/workflows/publicar.yml', import.meta.url), 'utf8')
const lineas = texto.split('\n')

/** Las líneas de un trabajo (desde «  nombre:» hasta el siguiente trabajo). */
function trabajo(nombre: string): string[] {
  const inicio = lineas.indexOf(`  ${nombre}:`)
  expect(inicio, `falta el trabajo «${nombre}»`).toBeGreaterThan(-1)
  const resto = lineas.slice(inicio + 1)
  const fin = resto.findIndex((l) => /^ {2}\S/.test(l) || /^\S/.test(l))
  return fin === -1 ? resto : resto.slice(0, fin)
}

/** Los pasos de un trabajo, cada uno como un bloque de texto. */
function pasos(nombre: string): string[] {
  const bloques: string[] = []
  for (const l of trabajo(nombre)) {
    if (/^ {6}- /.test(l)) bloques.push(l)
    else if (bloques.length && /^ {8}/.test(l)) bloques[bloques.length - 1] += `\n${l}`
  }
  return bloques
}

const cabecera = texto.slice(0, texto.indexOf('\njobs:'))

describe('publicación automática', () => {
  it('se ejecuta en cada envío y en cada pull request, con permisos mínimos', () => {
    expect(cabecera).toMatch(/^on:\n {2}push:\n {2}pull_request:/m)
    expect(cabecera).toMatch(/^permissions:\n {2}contents: read$/m)
  })

  it('un envío nuevo a la misma rama cancela la ejecución anterior (gana el último commit)', () => {
    expect(cabecera).toMatch(/^concurrency:\n {2}group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: true$/m)
  })

  it('las pruebas ejecutan la verificación completa', () => {
    expect(pasos('pruebas').some((p) => p.includes('run: npm run verificar'))).toBe(true)
  })

  it('solo publica desde main, nunca desde un pull request, y solo si pasan las pruebas', () => {
    const publicar = trabajo('publicar').join('\n')
    expect(publicar).toMatch(/^ {4}needs: pruebas$/m)
    expect(publicar).toMatch(/^ {4}if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'pull_request'$/m)
    // Los permisos para publicar solo están en este trabajo.
    expect(publicar).toMatch(/^ {6}pages: write$/m)
    expect(publicar).toMatch(/^ {6}id-token: write$/m)
    expect(cabecera).not.toMatch(/pages: write|id-token: write/)
  })

  it('no publica un commit que ya no es el último de main', () => {
    const lista = pasos('publicar')
    const comprobacion = lista.findIndex((p) => p.includes('git ls-remote origin refs/heads/main') && p.includes('$GITHUB_SHA'))
    expect(comprobacion).toBeGreaterThan(-1)
    const id = /id: (\S+)/.exec(lista[comprobacion] ?? '')?.[1]
    expect(id).toBeTruthy()
    const despues = lista.slice(comprobacion + 1)
    expect(despues.some((p) => p.includes('actions/deploy-pages@'))).toBe(true)
    for (const paso of despues) expect(paso).toContain(`if: steps.${id}.outputs.publicar == 'si'`)
  })

  it('todas las acciones están fijadas a un commit concreto (SHA completo)', () => {
    const usos = lineas.filter((l) => /^\s+(- )?uses: /.test(l))
    expect(usos.length).toBeGreaterThan(0)
    for (const u of usos) expect(u).toMatch(/uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d/)
  })

  it('la versión de Node sale de .nvmrc (Node 24 o 26, LTS)', () => {
    const nvmrc = readFileSync(new URL('../../.nvmrc', import.meta.url), 'utf8').trim()
    expect(['24', '26']).toContain(nvmrc)
    const setup = [...pasos('pruebas'), ...pasos('publicar')].filter((p) => p.includes('actions/setup-node@'))
    expect(setup).toHaveLength(2)
    for (const p of setup) expect(p).toContain("node-version-file: '.nvmrc'")
  })
})
