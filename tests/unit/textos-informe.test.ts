/** Lo que la pantalla añade a las frases del informe. Todos los datos son ficticios. */
import { describe, expect, it } from 'vitest'
import type { Linea, Nombrada } from '../../src/datos/informe'
import { linea } from '../../src/datos/informe-linea'
import { enGrupos, repartir } from '../../src/ui/textos-informe'

const ficha = (nombre: string, id = nombre): Nombrada => ({ tabla: 'terminos', id, nombre, donde: 'viva' })

/** La frase como se verá: entre corchetes, el nombre que lleva enlace, y a cuál. */
const conMarcas = (frase: string, ...fichas: Nombrada[]) =>
  repartir(frase, fichas).trozos.map(({ texto, de }) => (de ? `[${texto}→${de.id}]` : texto)).join('')
const sinNombrar = (frase: string, ...fichas: Nombrada[]) => repartir(frase, fichas).sinNombrar.map((f) => f.id)

describe('repartir una frase: los nombres de los que habla, para enlazarlos', () => {
  it('cada nombre, a su ficha; las comillas se quedan fuera, y la frase no cambia', () => {
    const frase = 'Un término y 2 definiciones suyas ya no se ven: «lago de prueba» e «isla de mentira».'
    const fichas = [ficha('isla de mentira'), ficha('lago de prueba')]
    expect(conMarcas(frase, ...fichas)).toBe('Un término y 2 definiciones suyas ya no se ven: «[lago de prueba→lago de prueba]» e «[isla de mentira→isla de mentira]».')
    expect(repartir(frase, fichas).trozos.map((t) => t.texto).join('')).toBe(frase)
  })

  it('las que no se nombran son las que hay que poder ver aparte', () => {
    const frase = 'El término «lago» y 2 definiciones suyas están en la papelera.'
    expect(sinNombrar(frase, ficha('lago'), ficha('Primera cita inventada'), ficha('Segunda cita inventada'))).toEqual(['Primera cita inventada', 'Segunda cita inventada'])
    // Que el nombre salga sin comillas no es nombrarla: «suyas» no es un enlace a ninguna parte.
    expect(sinNombrar(frase, ficha('suyas'))).toEqual(['suyas'])
  })

  it('dos que se llaman igual: cada una con su sitio; si solo se nombra una vez, la otra queda sin nombrar', () => {
    const [una, otra] = [ficha('lago', 'a'), ficha('lago', 'b')]
    expect(conMarcas('Se han unido «lago» y «lago».', una, otra)).toBe('Se han unido «[lago→a]» y «[lago→b]».')
    expect(conMarcas('Se ha separado «lago».', una, otra)).toBe('Se ha separado «[lago→a]».')
    expect(sinNombrar('Se ha separado «lago».', una, otra)).toEqual(['b'])
  })

  it('un nombre dentro de otro (una cita que nombra al término) no se parte en dos', () => {
    const cita = ficha('El «lago» es una cita inventada', 'cita')
    const lago = ficha('lago')
    expect(conMarcas('La definición «El «lago» es una cita inventada» está ahora en «lago».', cita, lago)).toBe(
      'La definición «[El «lago» es una cita inventada→cita]» está ahora en «[lago→lago]».',
    )
    // En cualquier orden que vengan, y aunque el de dentro no se nombre en ningún otro sitio.
    expect(sinNombrar('La definición «El «lago» es una cita inventada» es nueva.', cita, lago)).toEqual(['lago'])
  })

  it('sin fichas, la frase entera', () => {
    expect(repartir('2 familias de palabras nuevas.', [])).toEqual({ trozos: [{ texto: '2 familias de palabras nuevas.' }], sinNombrar: [] })
  })
})

describe('muchos renglones: los primeros de cada clase, y los demás detrás de un botón', () => {
  const de = (clase: Linea['clase'], cuantas: number): Linea[] => Array.from({ length: cuantas }, (_, i) => linea({ ...ficha(`${clase} ${i}`), clase, frase: `${clase} ${i}` }))

  it('entre los primeros y el resto están todos, una vez cada uno', () => {
    const [vistas, unidas] = [de('no-se-ve', 5), de('unida', 2)]
    const lineas = [...vistas, ...unidas]
    const grupos = enGrupos({
      lineas,
      grupos: [
        { clase: 'no-se-ve', titulo: '5 fichas ya no se ven', cuantas: 5, primeras: vistas.slice(0, 3) },
        { clase: 'unida', titulo: '2 uniones', cuantas: 2, primeras: unidas },
      ],
    })
    expect(grupos).toEqual([
      { clase: 'no-se-ve', titulo: '5 fichas ya no se ven', primeras: vistas.slice(0, 3), resto: vistas.slice(3) },
      { clase: 'unida', titulo: '2 uniones', primeras: unidas, resto: [] },
    ])
  })

  it('si son pocos, no hay grupos', () => {
    expect(enGrupos({ lineas: de('unida', 2), grupos: null })).toBeNull()
  })
})
