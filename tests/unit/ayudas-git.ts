import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll } from 'vitest'

/**
 * Proyectos de mentira con su git, para probar los programas del repositorio (los controles y el que fabricó los datos
 * congelados). Van en una carpeta temporal que se borra al acabar el archivo de pruebas.
 */
export const carpeta = mkdtempSync(path.join(tmpdir(), 'proyectos-de-mentira-'))
afterAll(() => rmSync(carpeta, { recursive: true, force: true }))

// Si las pruebas se lanzan desde un gancho de git, estas variables harían que git mirase el proyecto de verdad.
for (const nombre of Object.keys(process.env)) if (nombre.startsWith('GIT_')) delete process.env[nombre]
// Y sin los ajustes de git de cada máquina, que también pueden ignorar archivos o pedir firmas.
process.env.GIT_CONFIG_NOSYSTEM = '1'
process.env.GIT_CONFIG_GLOBAL = path.join(carpeta, 'ajustes-de-git')
writeFileSync(process.env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Prueba\n\temail = prueba@ejemplo.invalid\n')

export const git = (raiz: string, ...orden: string[]): string => execFileSync('git', orden, { cwd: raiz, stdio: 'pipe' }).toString()

export type Contenido = string | Buffer
export type Archivos = Record<string, Contenido>

export function escribir(raiz: string, archivos: Archivos): void {
  for (const [ruta, contenido] of Object.entries(archivos)) {
    mkdirSync(path.dirname(path.join(raiz, ruta)), { recursive: true })
    writeFileSync(path.join(raiz, ruta), contenido)
  }
}
