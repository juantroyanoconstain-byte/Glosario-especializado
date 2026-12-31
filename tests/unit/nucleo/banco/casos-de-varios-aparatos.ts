/**
 * Historias cortas escritas a mano, de las reglas [31-12 b] del apartado 12 de DATOS-v2.md. Casi todas necesitan más de un aparato.
 *
 * Los casos de lo vaciado: lo que el dueño vació no vuelve, y por eso una historia no se ve igual que hecha sin vaciar nunca, ni vaciar
 * antes de juntar es lo mismo que vaciar después. P14 y P17 lo miden sin contar lo vaciado, y aquí no tienen que fallar ni admitir nada.
 * Salieron de las tandas al azar (su perfil y su semilla van en cada uno) y se encogieron a mano. Cuatro son de un solo aparato.
 *
 * Y otros dos, que también son solo de varios aparatos: el de las dos preferidas de un término que otro se lleva, y el círculo de uniones,
 * que es lo único que P14c admite.
 */
import { aLaPapelera, definicion, PREFERIDA, recuperar, restaurar, termino, unir } from './casos-de-un-aparato'
import type { Historia } from './mundo'
import { VACIAS, type Pedido } from './pedidos'

type Hecho = { aparato: number } & ({ que: 'gesto'; pedido: Pedido } | { que: 'copiar' | 'importar'; copia: string })
const [A, B, C] = [0, 1, 2]
const hace = (aparato: number, pedido: Pedido): Hecho => ({ aparato, que: 'gesto', pedido })
const copia = (aparato: number, nombre: string): Hecho => ({ aparato, que: 'copiar', copia: nombre })
const importa = (aparato: number, nombre: string): Hecho => ({ aparato, que: 'importar', copia: nombre })
/** Un suceso cada diez milésimas. `relojes`: lo que adelanta el de cada aparato. */
const historia = (titulo: string, relojes: readonly number[], hechos: readonly Hecho[]): Historia => ({
  titulo,
  aparatos: relojes.map((desfase) => ({ version: 2, desfase })),
  sucesos: hechos.map((hecho, i) => ({ ...hecho, hora: 1000 + 10 * (i + 1) })),
})

const VACIAR: Pedido = { op: 'vaciar' }
const obra = (id: string): Pedido => ({ op: 'crear', tabla: 'obras', id, campos: { ...VACIAS.obras, titulo: `Obra Ficticia ${id.slice(1)}` } })
const edicion = (id: string, obraId: string): Pedido => ({ op: 'crear', tabla: 'ediciones', id, campos: { ...VACIAS.ediciones, obraId, titulo: `Edición Ficticia ${id.slice(1)}` } })
const deEsaObra = (id: string, en: string, obraId: string, edicionId: string): Pedido => ({
  op: 'crear', tabla: 'definiciones', id, campos: { ...VACIAS.definiciones, cita: `Cita ficticia ${id.slice(1)}.`, obraId, edicionId }, en: { [en]: false },
})
const porSuNombre = (nombre: string, id: string): Pedido => ({ op: 'crearTerminos', plan: { ref: null, terminos: [{ nombre, existente: null, otraForma: false }], familias: [], expresiones: [] }, ids: [id] })

/**
 * Apartado 4, caso A8: B ve d1 en la papelera con su término «en uso» y la vacía, con su propia marca. A, sin saberlo, había restaurado el
 * término. Al juntar, d1 deja de verse también en A: vaciarla fue lo último que se hizo con ella. (migracion-dias 807822)
 */
export const VACIADA_CON_SU_TERMINO_EN_USO = historia('lo que se vació viéndolo con su término «en uso» no vuelve donde el término había vuelto', [0, 0], [
  hace(A, termino('t1')),
  hace(A, definicion('d1', { t1: false })),
  hace(A, definicion('d2', { t1: false })),
  hace(A, aLaPapelera('terminos', 't1')),
  copia(A, '1'),
  importa(B, '1'),
  hace(B, restaurar('definiciones', 'd2')),
  hace(A, restaurar('terminos', 't1')),
  hace(B, VACIAR),
  copia(B, '2'),
  importa(A, '2'),
])

/**
 * Lo que se hace con algo vaciado que se sigue viendo es el mismo gesto, se haya vaciado o no. A vacía t1 y t2 viendo d1 en la papelera con
 * ellos; B, sin saberlo, había restaurado t2. Al juntar, d1 se ve en t2 aunque siga en la lista de la marca de t1 (apartado 3: cuenta como
 * vaciada), y A la manda a la papelera y la restaura. P14 lo compara hasta el final.
 */
export const VACIADA_QUE_SE_SIGUE_VIENDO = historia('lo que se vació con un término y se sigue viendo en otro, mandado a la papelera y restaurado', [0, 0], [
  hace(A, termino('t1')),
  hace(A, termino('t2')),
  hace(A, definicion('d1', { t1: false, t2: false })),
  hace(A, aLaPapelera('terminos', 't2')),
  copia(A, '1'),
  importa(B, '1'),
  hace(A, aLaPapelera('terminos', 't1')),
  hace(A, VACIAR),
  hace(B, restaurar('terminos', 't2')),
  copia(B, '2'),
  importa(A, '2'),
  hace(A, aLaPapelera('definiciones', 'd1')),
  hace(A, restaurar('definiciones', 'd1')),
])

/**
 * Apartado 2, c 2: B hace una expresión con t1, sin saber que A lo ha vaciado. Al juntar, t1 no se ve en ninguno de los dos, y la expresión
 * se queda sin él: una expresión no devuelve lo vaciado. Es lo que cuesta que con un solo aparato no vuelva nunca.
 */
export const EXPRESION_CON_UNA_PALABRA_VACIADA = historia('una expresión hecha con una palabra que otro aparato había vaciado', [0, 0], [
  hace(A, termino('t1')),
  hace(A, termino('t2')),
  hace(A, definicion('d1', { t1: false })),
  copia(A, '1'),
  importa(B, '1'),
  hace(A, aLaPapelera('terminos', 't1')),
  hace(A, VACIAR),
  hace(B, { op: 'expresion', expresion: 't2', palabra: 't1' }),
  copia(A, '2'),
  importa(B, '2'),
  copia(B, '3'),
  importa(A, '3'),
])

export const CASOS_DE_LO_VACIADO: readonly Historia[] = [
  VACIADA_CON_SU_TERMINO_EN_USO,
  VACIADA_QUE_SE_SIGUE_VIENDO,
  EXPRESION_CON_UNA_PALABRA_VACIADA,
  // Apartado 2, c 2, caso A1, que también hace aparecer: si C vacía t1 y después se juntan, d2 no se ve en t1, porque tiene otra palabra en
  // la papelera; si antes de juntar B vacía la suya, todas las de d2 quedan vaciadas, y se ve en t1. El enlace es de algo vaciado: no
  // cuenta. (solo-nuevos-vaciados 110312, del generador de entonces; el reloj de B va tres días por delante)
  historia('la definición de un término vaciado, que se ve en él o no según se vacíe su otra palabra antes de juntar', [0, 259_200_000, 0], [
    hace(A, termino('t1')),
    hace(A, termino('t2')),
    hace(A, termino('t3')),
    hace(A, definicion('d1', { t1: PREFERIDA })),
    hace(A, definicion('d2', { t1: false, t2: false })),
    hace(A, aLaPapelera('terminos', 't1')),
    copia(A, '1'),
    importa(B, '1'),
    importa(C, '1'),
    hace(C, VACIAR),
    hace(B, aLaPapelera('terminos', 't3')),
    hace(A, restaurar('definiciones', 'd1')),
    hace(C, unir('t2', 't3')),
    hace(B, { op: 'preferida', id: 'd2', termino: 't2', si: true }),
  ]),
  // La preferida de algo vaciado: A vacía d2, que veía en la papelera con t1 «en uso»; B, sin saberlo, da vida a t1. Vaciando antes de
  // juntar, d2 no vuelve y la preferida de t1 es d1; vaciando después, d2 sigue viva y es ella. Quitada d2, lo demás es igual. (4ap 733499)
  historia('la preferida de un término, cuando la que lo era se vació en otro aparato', [0, 0, 0], [
    hace(A, termino('t1')),
    copia(A, '1'),
    importa(B, '1'),
    importa(C, '1'),
    hace(C, termino('t2')),
    hace(C, definicion('d1', { t2: PREFERIDA, t1: PREFERIDA })),
    hace(A, definicion('d2', { t1: PREFERIDA })),
    hace(C, aLaPapelera('terminos', 't1')),
    hace(A, { op: 'versiculo', termino: 't1', ref: { libro: 'lucas', capitulo: 2, versiculo: '1' }, otraForma: false }),
    copia(C, '2'),
    importa(A, '2'),
    hace(B, { op: 'corregir', tabla: 'terminos', id: 't1', campos: { nombre: 'palabra ficticia 9' } }),
  ]),
  // Lo que solo se ve por algo vaciado: sin vaciar, al restaurar t1 vuelve d1, que usa la obra o1, y la saca de la papelera con su
  // edición. Vaciada d1, la obra y la edición siguen en la papelera. (un-aparato, del generador de entonces: 210304)
  historia('la obra y la edición que solo usa una definición vaciada', [0], [
    hace(A, termino('t1')),
    hace(A, obra('o1')),
    hace(A, edicion('e1', 'o1')),
    hace(A, definicion('d2', { t1: false })),
    hace(A, deEsaObra('d1', 't1', 'o1', 'e1')),
    hace(A, aLaPapelera('terminos', 't1')),
    hace(A, restaurar('definiciones', 'd2')),
    hace(A, VACIAR),
    hace(A, aLaPapelera('obras', 'o1')),
    hace(A, restaurar('terminos', 't1')),
  ]),
  // Ya no es el mismo gesto (apartado 3): guardar otra vez el formulario que creó la edición e2 crea otra si e2 se vació; sin vaciar es la
  // misma ficha, y sin cambios no escribe nada. Desde ahí las dos historias no se comparan. (un-aparato 860075)
  historia('el formulario que creó una edición vaciada, guardado otra vez', [0], [
    hace(A, termino('t1')),
    hace(A, obra('o1')),
    hace(A, edicion('e1', 'o1')),
    hace(A, deEsaObra('d1', 't1', 'o1', 'e1')),
    hace(A, edicion('e2', 'o1')),
    hace(A, aLaPapelera('terminos', 't1')),
    hace(A, aLaPapelera('obras', 'o1')),
    hace(A, restaurar('definiciones', 'd1')),
    hace(A, VACIAR),
    hace(A, edicion('e2', 'o1')),
  ]),
  // Ni recuperar una marcada donde hay otra que está en la papelera: vaciada, cede ante ella, se vea o no; sin vaciar, «Restaurar» solo cede
  // ante la que se ve, y la marca que puso otro aparato no se toca (apartado 3, filas «Recuperar» y «Restaurar»). (empates 9700142)
  historia('la que se recupera donde hay otra marcada, que está en la papelera', [0, 0], [
    hace(A, termino('t1')),
    hace(A, definicion('d1', { t1: false })),
    hace(A, definicion('d2', { t1: false })),
    copia(A, '1'),
    importa(B, '1'),
    hace(B, { op: 'preferida', id: 'd2', termino: 't1', si: true }),
    hace(B, aLaPapelera('definiciones', 'd2')),
    hace(B, VACIAR),
    hace(A, { op: 'preferida', id: 'd1', termino: 't1', si: true }),
    hace(A, aLaPapelera('definiciones', 'd1')),
    copia(A, '2'),
    importa(B, '2'),
    hace(B, recuperar('definiciones', 'd2')),
  ]),
  // Ni recuperar algo que, donde no se vació, sigue vivo: allí no hay nada que escribir, y conserva la fecha que tenía. Aquí se recupera d1
  // después de que B mandara t1 a la papelera, y lo mantiene «en uso»; allí, d1 se va con t1. (choques-dias 850439)
  historia('lo que se recupera cuando otro aparato acababa de mandar su término a la papelera', [0, 0], [
    hace(A, termino('t1')),
    hace(A, definicion('d1', { t1: false })),
    hace(A, definicion('d2', { t1: false })),
    hace(A, aLaPapelera('terminos', 't1')),
    copia(A, '1'),
    importa(B, '1'),
    hace(B, restaurar('definiciones', 'd2')),
    hace(A, restaurar('terminos', 't1')),
    hace(B, VACIAR),
    copia(B, '2'),
    importa(A, '2'),
    hace(B, aLaPapelera('terminos', 't1')),
    hace(A, recuperar('definiciones', 'd1')),
    copia(B, '3'),
    importa(A, '3'),
  ]),
  // Y tampoco escribir el nombre de un término: si está en la papelera y se ve «en uso», lo restaura; vaciado, crea otro. (un-aparato 860467)
  historia('el nombre de un término vaciado, escrito otra vez', [0], [
    hace(A, termino('t1')),
    hace(A, termino('t2')),
    hace(A, definicion('d1', { t1: false, t2: false })),
    hace(A, aLaPapelera('terminos', 't1')),
    hace(A, VACIAR),
    hace(A, aLaPapelera('terminos', 't2')),
    hace(A, restaurar('definiciones', 'd1')),
    hace(A, porSuNombre('palabra ficticia 1', 't4')),
  ]),
  // Ni unir donde la preferida se vació: vaciada d1, la de t1 pasa a ser d3, que llega; sin vaciar, vuelve con t1 y lo sigue siendo ella, y
  // d3 pierde la marca. (nuevo 4050049, con otros aparatos)
  historia('la preferida que llega al unir donde la que lo era se vació', [0], [
    hace(A, termino('t1')),
    hace(A, termino('t2')),
    hace(A, definicion('d1', { t1: PREFERIDA })),
    hace(A, definicion('d2', { t1: false })),
    hace(A, definicion('d3', { t2: PREFERIDA })),
    hace(A, aLaPapelera('terminos', 't1')),
    hace(A, restaurar('definiciones', 'd2')),
    hace(A, VACIAR),
    hace(A, restaurar('terminos', 't1')),
    hace(A, unir('t2', 't1')),
  ]),
  // Ni marcar otra en el sitio de una vaciada: sin vaciar, d1 sigue en la papelera y pierde la marca (apartado 3); y como esa va por delante
  // de la hora (el reloj de A adelanta tres días), el gesto entero toma una fecha posterior a ella. La papelera a la que C mandó t2 queda
  // entre esa fecha y la hora: d2, que se pone en t2 a la vez, se ve en él, que está «en uso» por d3, solo sin vaciar. (choques-dias 150004)
  historia('la preferida que ocupa el sitio de una vaciada, con el reloj de otro aparato adelantado', [259_200_000, 0, 0], [
    hace(A, termino('t1')),
    hace(A, termino('t2')),
    hace(A, definicion('d1', { t1: PREFERIDA })),
    copia(A, '1'),
    importa(C, '1'),
    hace(C, aLaPapelera('terminos', 't2')),
    copia(C, '2'),
    hace(A, definicion('d3', { t2: false })),
    copia(A, '3'),
    importa(B, '3'),
    hace(B, aLaPapelera('definiciones', 'd1')),
    hace(B, VACIAR),
    hace(B, definicion('d2', { t1: PREFERIDA, t2: false })),
    importa(B, '2'),
  ]),
]

/**
 * Apartado 3: mandar un término a la papelera no escribe ninguna marca de sus grupos, que se van enteros. t2 no es suyo: B lo ve «en uso»,
 * con dos marcadas, una de cada aparato. La que manda, d1, se va con t1, y la otra no pasa a ser la preferida sin que nadie lo diga.
 * (choques-dias 9500029)
 */
export const SE_VA_LA_PREFERIDA_DE_OTRO = historia('un término que se va a la papelera con la preferida de otro, en el que había dos', [0, 0], [
  hace(A, termino('t1')),
  hace(A, termino('t2')),
  hace(A, definicion('d1', { t1: false, t2: false })),
  copia(A, '1'),
  importa(B, '1'),
  hace(B, aLaPapelera('terminos', 't2')),
  hace(A, definicion('d2', { t2: false })),
  copia(A, '2'),
  importa(B, '2'),
  hace(B, { op: 'preferida', id: 'd2', termino: 't2', si: true }),
  hace(A, { op: 'preferida', id: 'd1', termino: 't2', si: true }),
  copia(A, '3'),
  importa(B, '3'),
  hace(B, aLaPapelera('terminos', 't1')),
  hace(B, restaurar('terminos', 't1')),
])

/**
 * B y C unen los mismos dos términos en el mismo instante, cada uno en un sentido (el reloj de C va diez milésimas por delante): al juntar
 * queda un círculo, y de él se ve t1. B, además, había quitado d1 de t2, que es donde la veía, y la había puesto en t3, que C manda a la
 * papelera. Mientras dura el círculo, d1 se ve en t1; al restaurar t2 el círculo se deshace, vuelve a valer lo que B quitó, y d1 se va a la
 * papelera con t3. (uniones 27211, del generador de entonces)
 */
export const EL_CIRCULO_DE_UNIONES = historia('un círculo de uniones que se deshace al restaurar uno de los dos términos', [0, 0, 10], [
  hace(A, termino('t1')),
  hace(A, termino('t2')),
  hace(A, termino('t3')),
  hace(A, definicion('d1', { t1: false })),
  copia(A, '1'),
  importa(B, '1'),
  importa(C, '1'),
  hace(C, unir('t2', 't1')),
  hace(B, unir('t1', 't2')),
  hace(B, { op: 'terminos', id: 'd1', poner: ['t3'], quitar: ['t2'] }),
  copia(B, '2'),
  importa(C, '2'),
  hace(C, aLaPapelera('terminos', 't3')),
])

/** Y C lo deshace: restaura t2, con lo que d1 se va a la papelera, y después restaura d1 desde allí. */
export const EL_CIRCULO_DESHECHO: Historia = {
  ...EL_CIRCULO_DE_UNIONES,
  sucesos: [...EL_CIRCULO_DE_UNIONES.sucesos, ...[restaurar('terminos', 't2'), restaurar('definiciones', 'd1')].map((pedido, i) => ({ que: 'gesto' as const, aparato: C, hora: 2000 + 10 * i, pedido }))],
}
