/**
 * Lo que lee el dueño dice «documento», y no «obra», que es como se llama en los datos y en el código; «enlace», y no
 * «URL»; y nunca «JSON» ni «almacenamiento». Qué textos se miran, y cómo se sacan: ayudas-textos-a-la-vista.ts.
 */
import { describe, expect, it } from 'vitest'
import { loQueNoSeDice, textosALaVista, textosDe } from './ayudas-textos-a-la-vista'

it('nada de lo que se lee en la app dice «obra», «URL», «JSON» ni «almacenamiento»', () => {
  const textos = textosALaVista()
  const mirados = ['index.html', 'src/pwa/estado.ts', 'src/ui/texto.ts', 'src/ui/formulario/obra.ts', 'src/ui/vistas/inicio.ts', 'src/datos/nucleo/avisos.ts', 'src/dominio/validacion.ts']
  expect(textos.map((t) => t.archivo)).toEqual(expect.arrayContaining(mirados))
  expect(
    loQueNoSeDice(textos),
    'Dilo con la otra palabra. Si es un nombre del código, y no se lee en ninguna pantalla, pon su sitio en NOMBRES_DEL_CODIGO',
  ).toEqual([])
})

describe('Del código se sacan los textos que se leen, y solo esos', () => {
  it.each<[caso: string, codigo: string, textos: string[], archivo?: string]>([
    [
      'lo que hay dentro de cada elemento, y los atributos que se leen',
      `h('button', { class: 'obra', 'data-campo': 'obra', 'aria-label': 'Quitar la obra' }, 'Quitar ', h('b', null, 'obra'))
       boton.setAttribute('title', 'La obra')
       boton.setAttribute('id', 'obra')`,
      ['Quitar la obra', 'Quitar ', 'obra', 'La obra'],
    ],
    [
      'los avisos, las preguntas y los errores',
      `avisar('Obra guardada')
       if (await confirmar({ titulo: '¿Borrar la obra?', tabla: 'obras' })) throw new Error('No hay obra')`,
      ['Obra guardada', '¿Borrar la obra?', 'No hay obra'],
    ],
    [
      'las frases hechas por trozos',
      "avisar(`Falta la obra «${titulo}»${otras > 0 ? ` y ${otras} obras` : ''}` + [': sin obra', 'no se guarda'].join(', '))",
      ['Falta la obra «${}»${}', ' y ${} obras', ': sin obra', 'no se guarda'],
    ],
    [
      'lo que se guarda en una variable o en un dato, y lo que se dice por defecto',
      `const cual = (que = 'la obra') => que || 'otra obra'
       titulo.textContent = nueva ? 'Obra nueva' : 'obra'`,
      ['la obra', 'otra obra', 'Obra nueva', 'obra'],
    ],
    [
      'de los nombres de las tablas, los que se dicen y no los que se usan',
      `const NOMBRES = { obras: 'las obras' } satisfies Partial<Record<Tabla, string>>
       const GRUPOS = [['obras', 'Obras']] as const
       plural(vivos(estado, 'obras').length, 'obra', 'obras')`,
      ['las obras', 'Obras', 'obra', 'obras'],
    ],
    [
      'no lo que se importa o se compara, ni las claves, ni los tipos',
      `import { campo } from './obra'
       type Tabla = 'obras' | 'autores'
       switch (tabla) { case 'obras': campos['obra'] = tabla === 'obras' ? 1 : 2 }
       // obra
       ver(tabla as 'obras')`,
      [],
    ],
    [
      'no las clases ni los selectores',
      `campo.classList.add('obra')
       campo.className = 'campo obra'
       campo.querySelector('[data-campo="obra"]')`,
      [],
    ],
    [
      'en una página, lo que hay entre las etiquetas y los atributos que se leen',
      '<p id="obra" title="Una obra">La <b>obra</b><!-- obra --></p><script>obra("obra")</script>',
      ['Una obra', 'La', 'obra'],
      'index.html',
    ],
    [
      'en los datos, casi toda palabra suelta es el nombre de una tabla o de un campo',
      `faltan.push({ campo: 'obra', mensaje: 'Falta la obra' })
       vaciar('obras', plural(n, 'obra', 'obras'), \`de \${n === 1 ? 'obra' : 'obras'}\`)`,
      ['Falta la obra', 'obra', 'obras', 'de ${}', 'obra', 'obras'],
      'src/datos/de-prueba.ts',
    ],
  ])('%s', (_caso, codigo, textos, archivo = 'src/ui/de-prueba.ts') => {
    expect(textosDe(archivo, codigo).map((t) => t.texto)).toEqual(textos)
  })
})

it('de cada uno que dice lo que no se dice, da su línea, su sitio y lo que se dice en su lugar', () => {
  const codigo = `// Aquí hay acentos: áéíóú
h('p', null, 'Sobra')
h('p', { title: 'Una obra' }, 'Sin URL')

avisar('No es un JSON')
avisar('Falla el almacenamiento')`
  expect(loQueNoSeDice(textosDe('src/ui/de-prueba.ts', codigo))).toEqual([
    'src/ui/de-prueba.ts:3, en atributo title: «Una obra» (en vez de «obra», «documento»)',
    'src/ui/de-prueba.ts:3, en h(2): «Sin URL» (en vez de «URL», «enlace»)',
    'src/ui/de-prueba.ts:5, en avisar(0): «No es un JSON» (en vez de «JSON», «archivo»)',
    expect.stringMatching(/^src\/ui\/de-prueba\.ts:6, .*\(en vez de «almacenamiento», «los datos guardados en este navegador»\)$/),
  ])
})
