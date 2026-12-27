/**
 * Reglas de la publicación automática (.github/workflows/publicar.yml):
 * pruebas en cada envío; solo `main` publica, y solo si las pruebas pasan; nunca un commit viejo
 * encima de uno nuevo. Se lee el archivo como texto (sin dependencias nuevas).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Se normalizan los saltos de línea (en Windows, Git puede descargarlo con CRLF).
const texto = readFileSync(new URL('../../.github/workflows/publicar.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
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

/** Las claves de primer nivel dentro de un bloque de la cabecera (p. ej. los eventos de «on:»). */
function clavesDe(bloque: string): string[] {
  const inicio = lineas.indexOf(`${bloque}:`)
  expect(inicio, `falta «${bloque}:»`).toBeGreaterThan(-1)
  const claves: string[] = []
  for (const l of lineas.slice(inicio + 1)) {
    if (/^\S/.test(l)) break
    const m = /^ {2}([\w-]+):/.exec(l)
    if (m?.[1]) claves.push(m[1])
  }
  return claves
}

describe('publicación automática', () => {
  it('se ejecuta en cada envío y en cada pull request, con permisos mínimos', () => {
    expect(clavesDe('on')).toEqual(expect.arrayContaining(['push', 'pull_request']))
    expect(clavesDe('permissions')).toEqual(['contents'])
    expect(cabecera).toMatch(/^ {2}contents: read$/m)
  })

  it('una ejecución a la vez por rama y, aparte, por pull request; en main no se cancela la que está en marcha (podría ser la del último commit)', () => {
    expect(cabecera).toMatch(
      /^concurrency:\n {2}group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: \$\{\{ github\.ref != 'refs\/heads\/main' \}\}$/m,
    )
  })

  it('no hay otro flujo: podría publicar sin pasar por las pruebas ni por los controles', () => {
    expect(readdirSync(new URL('../../.github/workflows/', import.meta.url))).toEqual(['publicar.yml'])
  })

  it('las pruebas ejecutan la verificación completa, siempre, y si falla no siguen', () => {
    // El paso, entero: ni un «if» que se lo salte ni un «|| true» que lo dé por bueno.
    expect(pasos('pruebas').filter((p) => p.includes('npm run verificar'))).toEqual([
      expect.stringMatching(/^ {6}- name: [^\n]+\n {8}run: npm run verificar$/),
    ])
  })

  it('la verificación completa son los tipos, las pruebas, la build, los controles y las pruebas de navegador', () => {
    const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
      scripts: Record<string, string>
    }
    // Con «&&», el primero que falla para lo demás. Los controles revisan dist/: van detrás de la build.
    expect(scripts.verificar).toBe('npm run tipos && npm run test && npm run build && npm run controles && npm run e2e')
    expect(scripts.controles).toBe('node scripts/controles.mjs')
  })

  it('lo que se publica pasa antes los controles: la build de ese trabajo es otra', () => {
    const lista = pasos('publicar')
    const sitio = (orden: string): number => {
      const sitios = lista.flatMap((p, i) => (p.split('\n').some((l) => l.trim() === orden) ? [i] : []))
      expect(sitios, orden).toHaveLength(1)
      return sitios[0] ?? -1
    }
    const build = sitio('run: npm run build')
    const controles = sitio('run: npm run controles')
    const subir = lista.findIndex((p) => p.includes('actions/upload-pages-artifact@'))
    expect(controles).toBe(build + 1)
    // Entre los controles y la subida, nada que pueda cambiar dist/: solo lo que prepara Pages.
    expect(lista.slice(controles + 1, subir)).toEqual([
      expect.stringMatching(/^ {6}- name: [^\n]+\n {8}if: [^\n]+\n {8}uses: actions\/configure-pages@[^\n]+$/),
    ])
    // Y se sube dist/, que es lo que han revisado.
    expect(lista.filter((p) => p.includes('actions/upload-pages-artifact@'))).toHaveLength(1)
    expect(lista[subir]?.match(/^ +path: .*$/gm)).toEqual(["          path: './dist'"])
    // Con la misma condición que los demás pasos, y sin nada que lo deje fallar.
    expect(lista[controles]).toMatch(
      /^ {6}- name: [^\n]+\n {8}if: steps\.ultimo\.outputs\.publicar == 'si'\n {8}run: npm run controles$/,
    )
    expect(texto).not.toContain('continue-on-error')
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
    const comprobacion = lista.findIndex((p) => p.includes('git ls-remote --exit-code origin refs/heads/main') && p.includes('$GITHUB_SHA'))
    expect(comprobacion).toBeGreaterThan(-1)
    const paso = lista[comprobacion] ?? ''
    const id = /id: (\S+)/.exec(paso)?.[1]
    expect(id).toBeTruthy()
    // Escribe exactamente el valor que comparan los pasos siguientes, y falla si no puede consultar main.
    expect(paso).toContain('echo "publicar=si" >> "$GITHUB_OUTPUT"')
    expect(paso).toContain('shell: bash')
    expect(paso).toContain('exit 1')
    const despues = lista.slice(comprobacion + 1)
    expect(despues.some((p) => p.includes('actions/deploy-pages@'))).toBe(true)
    for (const paso of despues) expect(paso).toContain(`if: steps.${id}.outputs.publicar == 'si'`)
  })

  it('se puede relanzar si falla: cada intento sube y publica su propio artefacto', () => {
    const lista = pasos('publicar')
    const subir = lista.find((p) => p.includes('actions/upload-pages-artifact@')) ?? ''
    const publicar = lista.find((p) => p.includes('actions/deploy-pages@')) ?? ''
    expect(subir).toMatch(/^ {10}name: github-pages-\$\{\{ github\.run_attempt \}\}$/m)
    expect(publicar).toMatch(/^ {10}artifact_name: github-pages-\$\{\{ github\.run_attempt \}\}$/m)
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
