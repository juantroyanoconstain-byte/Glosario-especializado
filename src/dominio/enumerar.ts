/**
 * Enumerar nombres, cada uno entre comillas y con la conjunción que toca en español: «lago», «lagos» e «isla».
 *
 * `Intl.ListFormat` también cambia «y» por «e» y «o» por «u», pero mira la primera letra de lo que sigue, y aquí lo primero es la comilla:
 * diría «lago» y «isla».
 */
import { plegar } from './normalizar'

/** Suena a i: «isla», «hijo». No «hielo» ni «hiato», que empiezan por «hi» y otra vocal. */
const SUENA_I = /^(?:i|hi(?![aeo]))/
/** Suena a o: «ola», «hoja»; y los números que se leen así: 8, 80, 11. */
const SUENA_O = /^(?:h?o|8|11(?!\d))/

export function enumerar(nombres: readonly string[], conjuncion: 'y' | 'o' = 'y'): string {
  const entreComillas = nombres.map((nombre) => `«${nombre}»`)
  const ultimo = entreComillas.pop()
  if (ultimo === undefined) return ''
  if (entreComillas.length === 0) return ultimo
  // Lo que se oye primero: sin los signos que haya delante.
  const suena = plegar(ultimo).replace(/^[^\p{L}\p{N}]+/u, '')
  const cambia = (conjuncion === 'y' ? SUENA_I : SUENA_O).test(suena)
  const enlace = conjuncion === 'y' ? (cambia ? 'e' : 'y') : cambia ? 'u' : 'o'
  return `${entreComillas.join(', ')} ${enlace} ${ultimo}`
}
