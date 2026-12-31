/**
 * Historias cortas de un solo aparato, escritas a mano. Son lo mínimo que hace falta para llegar, con gestos corrientes y sin ningún
 * otro aparato, a algo que P21 (apartado 12 de DATOS-v2.md) dice que no sale nunca: dos preferidas a la vez en un término, con su aviso,
 * una que deja de serlo sin que se diga, un término ya vaciado que vuelve a verse «en uso», o una copia del propio aparato que cambia algo.
 *
 * Salieron de las tandas al azar, se encogieron a mano y fallaban todas: lo que promete el apartado 12 pedía una regla que faltaba. La de
 * las preferidas es que en lo guardado nunca hay dos marcadas en el mismo sitio, se vean o no (apartado 3). Las últimas son de «Recuperar»:
 * lo que estaba vaciado no pudo perder la marca cuando se marcó otra en su sitio, y la pierde al volver. En cinco, lo que faltaba era del
 * banco, que tomaba por sorpresa lo que dicen las reglas: la del término que se va a la papelera con el otro de su expresión, las dos de la
 * dirección que enseña una definición al unir documentos, la del formulario que no nombra un término que se vació, y la del que cambia de
 * acepción una definición y a la vez la pone en el término al que se unió el suyo.
 */
import type { Id, Tabla } from '../../../../src/dominio/tipos'
import type { Historia } from './mundo'
import { VACIAS, type Pedido, type Puestos } from './pedidos'

export const termino = (id: Id): Pedido => ({ op: 'crear', tabla: 'terminos', id, campos: { ...VACIAS.terminos, nombre: `palabra ficticia ${id.slice(1)}` } })
export const definicion = (id: Id, en: Puestos, acepcion = ''): Pedido => ({ op: 'crear', tabla: 'definiciones', id, campos: { ...VACIAS.definiciones, cita: `Cita ficticia ${id.slice(1)}.`, acepcion }, en })
export const aLaPapelera = (tabla: Tabla, id: Id): Pedido => ({ op: 'mandar', tabla, id })
export const restaurar = (tabla: Tabla, id: Id): Pedido => ({ op: 'restaurar', tabla, id })
export const recuperar = (tabla: Tabla, id: Id): Pedido => ({ op: 'recuperar', tabla, id })
export const VACIAR: Pedido = { op: 'vaciar' }
const otraAcepcion = (id: Id, acepcion: string): Pedido => ({ op: 'corregir', tabla: 'definiciones', id, campos: { acepcion } })
export const unir = (otro: Id, queda: Id): Pedido => ({ op: 'unir', tabla: 'terminos', queda, otros: [otro] })
const ponerEn = (id: Id, t: Id): Pedido => ({ op: 'terminos', id, poner: [t], quitar: [] })
const quitarDe = (id: Id, t: Id): Pedido => ({ op: 'terminos', id, poner: [], quitar: [t] })

/** Lo que hace, que casi siempre es un gesto: también se actualiza, y saca su copia y la importa. Si se actualiza, empieza en la versión 1. */
const deUnAparato = (titulo: string, hechos: readonly (Pedido | 'copiar' | 'actualizar' | 'importar')[]): Historia => ({
  titulo,
  aparatos: [{ version: hechos.includes('actualizar') ? 1 : 2, desfase: 0 }],
  sucesos: hechos.map((x, i) => {
    const suceso = { aparato: 0, hora: 1000 + 10 * (i + 1) }
    if (typeof x !== 'string') return { ...suceso, que: 'gesto', pedido: x }
    return x === 'actualizar' ? { ...suceso, que: x } : { ...suceso, que: x, copia: 'la suya' }
  }),
})
export const PREFERIDA = true

/** La edición cambia de documento mientras su definición está en la papelera. Al restaurarla se ve sin edición, pero la tiene guardada. */
const CON_LA_EDICION_EN_OTRO_DOCUMENTO: readonly Pedido[] = [
  termino('t1'),
  { op: 'crear', tabla: 'obras', id: 'o1', campos: { ...VACIAS.obras, titulo: 'Obra Ficticia 1', url: 'https://fuentes.invalid/1' } },
  { op: 'crear', tabla: 'obras', id: 'o2', campos: { ...VACIAS.obras, titulo: 'Obra Ficticia 2', url: 'https://fuentes.invalid/2' } },
  { op: 'crear', tabla: 'ediciones', id: 'e1', campos: { ...VACIAS.ediciones, obraId: 'o1', titulo: 'Edición Ficticia 1', url: 'https://fuentes.invalid/3' } },
  { op: 'crear', tabla: 'definiciones', id: 'd1', campos: { ...VACIAS.definiciones, cita: 'Cita ficticia 1.', obraId: 'o1', edicionId: 'e1' }, en: { t1: false } },
  aLaPapelera('definiciones', 'd1'),
  { op: 'corregir', tabla: 'ediciones', id: 'e1', campos: { obraId: 'o2' } },
]

/** Un documento trae sus ediciones, y no las definiciones que lo citaban: esas se vaciaron por su cuenta. Sin él, una sola lo hace volver «en uso». */
export const LO_QUE_SE_RECUPERA = deUnAparato('lo que se recupera trae lo que se vació con ello, y lo que usa se ve «en uso» mientras lo use', [
  { op: 'crear', tabla: 'autores', id: 'a1', campos: { ...VACIAS.autores, nombre: 'Autor Ficticio' } },
  { op: 'crear', tabla: 'obras', id: 'o1', campos: { ...VACIAS.obras, titulo: 'Obra Ficticia', autorId: 'a1' } },
  { op: 'crear', tabla: 'ediciones', id: 'e1', campos: { ...VACIAS.ediciones, obraId: 'o1', titulo: 'Edición Ficticia 1' } },
  { op: 'crear', tabla: 'ediciones', id: 'e2', campos: { ...VACIAS.ediciones, obraId: 'o1', titulo: 'Edición Ficticia 2' } },
  termino('t1'),
  termino('t2'),
  { op: 'crear', tabla: 'definiciones', id: 'd1', campos: { ...VACIAS.definiciones, cita: 'Cita ficticia 1.', obraId: 'o1', edicionId: 'e1' }, en: { t1: PREFERIDA, t2: false } },
  definicion('d2', { t1: false }),
  aLaPapelera('definiciones', 'd1'),
  aLaPapelera('obras', 'o1'),
  aLaPapelera('autores', 'a1'),
  aLaPapelera('terminos', 't1'),
  aLaPapelera('terminos', 't2'),
  VACIAR,
  recuperar('definiciones', 'd1'),
  aLaPapelera('definiciones', 'd1'),
  restaurar('definiciones', 'd1'),
  recuperar('definiciones', 'd2'),
  recuperar('ediciones', 'e2'),
  aLaPapelera('terminos', 't1'),
  restaurar('obras', 'o1'),
  aLaPapelera('definiciones', 'd1'),
  aLaPapelera('obras', 'o1'),
  VACIAR,
  recuperar('obras', 'o1'),
  recuperar('terminos', 't1'),
])

export const CASOS_DE_UN_APARATO: readonly Historia[] = [
  // La otra no se ve cuando vuelve la primera: sigue con su término, que está «en uso» y solo enseña lo que lo hace necesario.
  deUnAparato('dos preferidas: una vuelve sola de la papelera mientras su término sigue en ella', [
    termino('t1'),
    definicion('d1', { t1: PREFERIDA }),
    aLaPapelera('definiciones', 'd1'),
    definicion('d2', { t1: PREFERIDA }),
    aLaPapelera('terminos', 't1'),
    restaurar('definiciones', 'd1'),
    restaurar('terminos', 't1'),
  ]),
  // Mientras están unidos, lo que se ve es del que queda; al volver el suyo, lo que manda es lo que lleva guardado en él.
  deUnAparato('dos preferidas: una vuelve de la papelera mientras su término está unido a otro', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: PREFERIDA }),
    aLaPapelera('definiciones', 'd1'),
    definicion('d2', { t1: PREFERIDA }),
    unir('t1', 't2'),
    restaurar('definiciones', 'd1'),
    restaurar('terminos', 't1'),
  ]),
  deUnAparato('dos preferidas: cambia de acepción la que se ve, y la otra vuelve sola mientras su término sigue en la papelera', [
    termino('t1'),
    definicion('d1', { t1: PREFERIDA }, 'una'),
    definicion('d2', { t1: PREFERIDA }, 'otra'),
    aLaPapelera('definiciones', 'd1'),
    otraAcepcion('d2', 'una'),
    aLaPapelera('terminos', 't1'),
    restaurar('definiciones', 'd1'),
    restaurar('terminos', 't1'),
  ]),
  // La que cambia sigue viva en otro término; en el que está en la papelera coincide con la otra, y ninguna de las dos se ve.
  deUnAparato('dos preferidas: una cambia de acepción mientras uno de sus términos está en la papelera', [
    termino('t1'),
    termino('t3'),
    definicion('d1', { t1: PREFERIDA, t3: false }),
    definicion('d2', { t1: PREFERIDA }, 'una'),
    aLaPapelera('terminos', 't1'),
    otraAcepcion('d1', 'una'),
    restaurar('terminos', 't1'),
  ]),
  // El término está «en uso» por d2, y no enseña a d1, que se corrige viéndola en el otro: quien se ve en él es la que lo sigue siendo.
  deUnAparato('la preferida de un término «en uso» deja de serlo: cambia de acepción otra que sigue en él y ahí no se ve', [
    termino('t1'),
    termino('t3'),
    definicion('d1', { t1: PREFERIDA, t3: false }, 'otra'),
    definicion('d2', { t1: PREFERIDA }),
    aLaPapelera('terminos', 't1'),
    restaurar('definiciones', 'd2'),
    otraAcepcion('d1', ''),
    restaurar('terminos', 't1'),
  ]),
  // Aquí sí se dice: su formulario la deja marcada en él. Pero también la pone en otro, y el «en uso» ya no la enseña: no se ve ninguna.
  deUnAparato('dos preferidas: una cambia de acepción en un término «en uso» y, con el mismo formulario, se pone en otro', [
    termino('t1'),
    termino('t3'),
    definicion('d1', { t3: PREFERIDA }, 'otra'),
    definicion('d2', { t3: PREFERIDA }),
    aLaPapelera('terminos', 't3'),
    restaurar('definiciones', 'd1'),
    restaurar('definiciones', 'd2'),
    { op: 'corregir', tabla: 'definiciones', id: 'd2', campos: { acepcion: 'otra' }, en: { t3: PREFERIDA, t1: false } },
    restaurar('terminos', 't3'),
  ]),
  deUnAparato('dos preferidas: una cambia de acepción mientras su término está unido a otro', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: PREFERIDA }),
    definicion('d2', { t1: PREFERIDA, t2: PREFERIDA }, 'Una'),
    unir('t1', 't2'),
    otraAcepcion('d2', ''),
    restaurar('terminos', 't1'),
  ]),
  // Un formulario nuevo que se guarda dos veces se guarda sobre lo mismo: vuelve a poner su marca donde ya se había marcado otra.
  deUnAparato('dos preferidas: un formulario se guarda otra vez mientras uno de sus términos está en la papelera', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: PREFERIDA, t2: PREFERIDA }),
    definicion('d2', { t1: PREFERIDA, t2: false }),
    aLaPapelera('terminos', 't1'),
    definicion('d1', { t1: PREFERIDA, t2: PREFERIDA }),
    restaurar('terminos', 't1'),
  ]),
  // Quitarla de un término al que llega de otro escribe allí lo que se veía, marca incluida; volver a ponerla no puede traer esa marca.
  deUnAparato('dos preferidas: una vuelve a ponerse en el término al que se unió el suyo, después de quitarla de él', [
    termino('t1'),
    termino('t2'),
    termino('t3'),
    definicion('d1', { t1: PREFERIDA }),
    unir('t1', 't2'),
    { op: 'terminos', id: 'd1', poner: ['t3'], quitar: ['t2'] },
    definicion('d2', { t2: PREFERIDA }),
    { op: 'terminos', id: 'd1', poner: ['t2'], quitar: [] },
    restaurar('terminos', 't1'),
  ]),
  // La versión 1 solo sabía de un término por definición: al pasarla a otro, dejó de ser la preferida del primero, aunque no lo apuntara.
  deUnAparato('su propia copia de la versión 1 trae la marca de preferida de un término en el que ya no lo era', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: PREFERIDA }),
    'copiar',
    { op: 'corregir', tabla: 'definiciones', id: 'd1', campos: {}, en: { t2: PREFERIDA } },
    'actualizar',
    { op: 'terminos', id: 'd1', poner: ['t1'], quitar: [] },
    'importar',
  ]),
  // La versión 1, al marcar otra, no le quitaba la marca a la que estaba en la papelera: al actualizarse hay dos en el mismo sitio.
  deUnAparato('dos preferidas: las dos marcas las traía la versión 1, y una vuelve sola mientras su término sigue en la papelera', [
    termino('t1'),
    definicion('d1', { t1: PREFERIDA }),
    aLaPapelera('definiciones', 'd1'),
    definicion('d2', { t1: PREFERIDA }),
    'actualizar',
    aLaPapelera('terminos', 't1'),
    restaurar('definiciones', 'd1'),
    restaurar('terminos', 't1'),
  ]),
  // La expresión no cuenta mientras su otro término no está vivo: la papelera enseña la palabra, se vacía, y al restaurar el otro, cuenta.
  deUnAparato('un término vaciado vuelve «en uso»: lo pide una expresión con otro, que se restaura después', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: false }),
    definicion('d2', { t2: false }),
    aLaPapelera('terminos', 't1'),
    restaurar('definiciones', 'd1'),
    { op: 'expresion', expresion: 't2', palabra: 't1' },
    aLaPapelera('terminos', 't2'),
    aLaPapelera('definiciones', 'd1'),
    restaurar('definiciones', 'd2'),
    VACIAR,
    restaurar('terminos', 't2'),
  ]),
  // El formulario es el que la creó, con lo que decía entonces: cambiar la marca en un término vaciado sería ponerla otra vez en él.
  deUnAparato('un término vaciado vuelve a verse al guardar otra vez el formulario de su definición, con otra marca', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: PREFERIDA, t2: false }),
    aLaPapelera('terminos', 't1'),
    VACIAR,
    aLaPapelera('terminos', 't2'),
    restaurar('definiciones', 'd1'),
    definicion('d1', { t1: false, t2: false }),
  ]),
  ...(['o1', 'o2'] as const).map((queda) =>
    deUnAparato(`una edición vaciada vuelve a verse al unir su documento con el de una definición que la tenía guardada (queda ${queda})`, [
      ...CON_LA_EDICION_EN_OTRO_DOCUMENTO,
      restaurar('definiciones', 'd1'),
      aLaPapelera('ediciones', 'e1'),
      VACIAR,
      { op: 'unir', tabla: 'obras', queda, otros: [queda === 'o1' ? 'o2' : 'o1'] },
    ]),
  ),
  // En la papelera, la definición todavía nombra la edición. Al restaurarla se verá sin ella, con la dirección del documento que tenía.
  deUnAparato('al unir su documento con un tercero, una definición de la papelera se queda la dirección que enseñará al restaurarla', [
    ...CON_LA_EDICION_EN_OTRO_DOCUMENTO,
    { op: 'crear', tabla: 'obras', id: 'o3', campos: { ...VACIAS.obras, titulo: 'Obra Ficticia 3', url: 'https://fuentes.invalid/4' } },
    { op: 'unir', tabla: 'obras', queda: 'o3', otros: ['o1'] },
    restaurar('definiciones', 'd1'),
  ]),
  // Si nadie la vació, la definición la vuelve a enseñar, con su dirección: es la edición que el dueño le puso.
  deUnAparato('al unir su documento con el de la edición que tenía guardada, una definición vuelve a enseñarla', [
    ...CON_LA_EDICION_EN_OTRO_DOCUMENTO,
    restaurar('definiciones', 'd1'),
    { op: 'unir', tabla: 'obras', queda: 'o1', otros: ['o2'] },
  ]),
  // Al marcarla en t1, su enlace a él queda con fecha posterior a su borrado; y al quitarla de t3 ya no tiene ninguno vivo.
  deUnAparato('un término vaciado vuelve a verse al quitar una definición del único término vivo que tenía', [
    termino('t1'),
    termino('t2'),
    termino('t3'),
    definicion('d1', { t1: false }),
    definicion('d2', { t2: false }),
    aLaPapelera('terminos', 't1'),
    aLaPapelera('terminos', 't2'),
    restaurar('definiciones', 'd1'),
    restaurar('definiciones', 'd2'),
    { op: 'preferida', id: 'd1', termino: 't1', si: true },
    ponerEn('d1', 't3'),
    VACIAR,
    ponerEn('d1', 't2'),
    quitarDe('d1', 't3'),
  ]),
  // Donde no se vació, d1 se ve además en t1, y su formulario, que solo dice t2, la quita de él. Ya no es el mismo gesto (P14, dos-mundos.ts).
  deUnAparato('el formulario de una definición no nombra un término que se vació, y después se recupera', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: false, t2: false }),
    aLaPapelera('terminos', 't1'),
    VACIAR,
    aLaPapelera('terminos', 't2'),
    restaurar('definiciones', 'd1'),
    { op: 'corregir', tabla: 'definiciones', id: 'd1', campos: {}, en: { t2: PREFERIDA } },
    recuperar('terminos', 't1'),
  ]),
  // La expresión es posterior a su borrado, y lo mantiene «en uso» mientras el otro término esté vivo (apartado 2, c).
  deUnAparato('un término que solo se ve «en uso» por una expresión se va a la papelera con el otro, y vuelve con él', [
    termino('t1'),
    termino('t2'),
    definicion('d1', { t1: false }),
    aLaPapelera('terminos', 't1'),
    restaurar('definiciones', 'd1'),
    { op: 'expresion', expresion: 't1', palabra: 't2' },
    aLaPapelera('definiciones', 'd1'),
    aLaPapelera('terminos', 't2'),
    restaurar('terminos', 't2'),
  ]),
  // La marca era de t1, y de los dos se quitó. Un «no» con fecha que nadie ha dicho podría quitársela a la que marque otro aparato (apartado 3).
  ...Object.entries({ 'por primera vez': [], 'otra vez': [ponerEn('d1', 't2'), quitarDe('d1', 't2')] }).map(([cual, antes]) =>
    deUnAparato(`se pone ${cual} una definición en un término al que se unió otro, en el que fue la preferida: nadie dice que ahí no lo sea`, [
      termino('t1'),
      termino('t2'),
      termino('t3'),
      definicion('d1', { t1: PREFERIDA, t3: false }),
      ...antes,
      quitarDe('d1', 't1'),
      unir('t1', 't2'),
      ponerEn('d1', 't2'),
    ]),
  ),
  // Traería la marca de t1, y ahí ya hay otra marcada, que no se ve porque t2 está «en uso». No la trae a t2, y en t1 también la pierde.
  deUnAparato('con el mismo formulario, una definición cambia de acepción y se pone en el término al que se unió uno en el que era la preferida', [
    termino('t1'),
    termino('t2'),
    termino('t3'),
    definicion('d1', { t1: PREFERIDA }),
    definicion('d2', { t1: PREFERIDA, t3: false }, 'una'),
    definicion('d3', { t1: false }),
    unir('t1', 't2'),
    aLaPapelera('terminos', 't2'),
    restaurar('definiciones', 'd3'),
    { op: 'corregir', tabla: 'definiciones', id: 'd2', campos: { acepcion: '' }, en: { t2: false, t3: false } },
  ]),
  // La otra está en la papelera con su término cuando vuelve la vaciada: no se ve ninguna de las dos marcas, y al restaurar el término saldrían las dos.
  deUnAparato('dos preferidas: se recupera una que se vació mientras la otra está en la papelera con su término', [
    termino('t1'),
    definicion('d1', { t1: PREFERIDA }),
    aLaPapelera('definiciones', 'd1'),
    VACIAR,
    definicion('d2', { t1: PREFERIDA }),
    aLaPapelera('terminos', 't1'),
    recuperar('definiciones', 'd1'),
    restaurar('terminos', 't1'),
  ]),
  // La otra también se vació, después, con su término: ninguna se ve, y con el término volvería marcada.
  deUnAparato('dos preferidas: se recupera una que se vació antes que su término, y después él, que trae la otra', [
    termino('t1'),
    definicion('d1', { t1: PREFERIDA }),
    aLaPapelera('definiciones', 'd1'),
    VACIAR,
    definicion('d2', { t1: PREFERIDA }),
    aLaPapelera('terminos', 't1'),
    VACIAR,
    recuperar('definiciones', 'd1'),
    restaurar('terminos', 't1'),
  ]),
  // La que sigue viva en otro término cambia a la acepción de una vaciada, que no se ve en ningún sitio: allí nadie puede quitarle la marca a esta.
  deUnAparato('dos preferidas: un término se recupera con las suyas, y otra ha pasado mientras tanto a la acepción de una de ellas', [
    termino('t1'),
    termino('t3'),
    definicion('d1', { t1: PREFERIDA }, 'una'),
    definicion('d2', { t1: PREFERIDA }, 'otra'),
    definicion('d3', { t1: PREFERIDA, t3: false }),
    aLaPapelera('terminos', 't1'),
    VACIAR,
    otraAcepcion('d3', 'una'),
    recuperar('terminos', 't1'),
  ]),
  // Lo mismo, sin recuperar ninguna de las dos marcadas: con otra definición vuelve a verse el término, y con él, al restaurarlo, las dos.
  deUnAparato('dos preferidas: se recupera otra definición, su término se ve «en uso», y al restaurarlo vuelven las dos marcadas', [
    termino('t1'),
    termino('t3'),
    definicion('d1', { t1: PREFERIDA }, 'una'),
    definicion('d2', { t1: false }),
    definicion('d3', { t1: PREFERIDA, t3: false }, 'otra'),
    aLaPapelera('terminos', 't1'),
    VACIAR,
    otraAcepcion('d3', 'una'),
    recuperar('definiciones', 'd2'),
    restaurar('terminos', 't1'),
  ]),
  LO_QUE_SE_RECUPERA,
]
