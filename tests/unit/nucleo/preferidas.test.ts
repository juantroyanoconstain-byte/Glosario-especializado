/**
 * Una sola preferida por término y acepción, se vea o no, y ningún «no» que ponga una definición donde el dueño no la puso (apartado 3
 * de DATOS-v2.md, [31-12 b]). Los caminos salieron del banco y de los generadores: aquí están, uno a uno y con UN solo aparato.
 */
import { describe, expect, it } from 'vitest'
import type { Tabla } from '../../../src/dominio/tipos'
import { fechaMasAlta } from '../../../src/datos/nucleo/crudo'
import type { Contenido, Gesto } from '../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../src/datos/nucleo/fusion'
import { cambiarTerminosDe, fijarPreferida, mandarAPapelera, restaurar, vaciarPapelera } from '../../../src/datos/nucleo/gestos'
import type { Crudo } from '../../../src/datos/nucleo/tipos'
import { unirTerminos } from '../../../src/datos/nucleo/unir'
import { crudoCon, definicion, enlace, termino } from './ayudas'
import { hacer, SIGUE_VIVA, SIN_PREFERIDA, VIVA } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'
import { gestoDe, type Puestos } from './banco/pedidos'
import { dosMarcadas } from './banco/segun-las-reglas'
import { avisosDeOtroAparato } from './banco/un-aparato'

const guardar = (op: 'crear' | 'corregir', tabla: Tabla, id: string, campos: Contenido, en?: Puestos): Gesto => gestoDe({ op, tabla, id, campos, ...(en && { en }) })
const crear = (id: string, en: Puestos, acepcion = ''): Gesto => guardar('crear', 'definiciones', id, { cita: `Cita ficticia ${id}.`, acepcion }, en)
const conAcepcion = (id: string, acepcion: string): Gesto => guardar('corregir', 'definiciones', id, { acepcion })
const marcar = (d: string, t: string, si = true): Gesto => fijarPreferida(d, t, si)
const mandar = (id: string): Gesto => mandarAPapelera(id.startsWith('d') ? 'definiciones' : 'terminos', id)
const volver = (id: string): Gesto => restaurar(id.startsWith('d') ? 'definiciones' : 'terminos', id)
const unir = (otro: string, queda: string): Gesto => unirTerminos(queda, [otro])

/** Lo guardado después de esos gestos, uno detrás de otro. Tras cada uno, nada de lo que solo pueden causar dos aparatos. */
const conUnAparato = (crudo: Crudo, ...gestos: Gesto[]): Crudo =>
  gestos.reduce((c, gesto, i) => {
    const hecho = hacer(c, gesto, fechaMasAlta(c) + 10)
    expect([...dosMarcadas(hecho.crudo), ...avisosDeOtroAparato(hecho)], `tras el gesto ${i + 1}`).toEqual([])
    return hecho.crudo
  }, crudo)
/** En qué términos se ve cada una («t1*» si en él es la preferida). */
const donde = (crudo: Crudo, ...ids: string[]): string[] => ids.map((id) => `${id}: ${seVeEn(ver(crudo), id).join(' y ') || situacion(ver(crudo), 'definiciones', id)}`)
const marcadas = (crudo: Crudo): string[] => [...crudo.enlaces.values()].filter((l) => l.preferida).map((l) => l.id).sort()

/** Tres términos. En el primero, d1, que es la preferida, y d2. */
const BASE = crudoCon({
  terminos: [termino('t1'), termino('t2'), termino('t3')],
  definiciones: [definicion('d1'), definicion('d2')],
  enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d2', 't1')],
})
/** Lo mismo, y d2 es la preferida de otra acepción. d1 está además en t3: aunque t1 se vaya, se puede corregir. */
const EN_DOS_ACEPCIONES = conUnAparato(BASE, conAcepcion('d2', 'una'), marcar('d2', 't1'), cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }))

describe('La preferida que está en la papelera deja de serlo en cuanto se marca otra en su sitio', () => {
  const enLaPapelera = conUnAparato(EN_DOS_ACEPCIONES, mandar('d1'), crear('d3', { t1: false }))

  it.each<[string, Gesto, string]>([
    ['la marque el dueño', marcar('d3', 't1'), 'd3~t1'],
    ['la marque su formulario', guardar('corregir', 'definiciones', 'd3', {}, { t1: true }), 'd3~t1'],
    ['nazca ya marcada', crear('d4', { t1: true }), 'd4~t1'],
    ['cambie de acepción una que ya lo era de otra', conAcepcion('d2', ''), 'd2~t1'],
  ])('%s: al volver, vuelve sin la marca, y también si a esa se la han quitado', (_, gesto, esa) => {
    const c = conUnAparato(enLaPapelera, gesto)
    expect(marcadas(c).filter((id) => id !== 'd2~t1')).toEqual(esa === 'd2~t1' ? [] : [esa])
    expect(marcadas(c)).toContain(esa)
    const [d, t] = esa.split('~') as [string, string]
    expect(donde(conUnAparato(c, volver('d1')), 'd1')).toEqual(['d1: t1 y t3'])
    expect(donde(conUnAparato(c, marcar(d, t, false), volver('d1')), 'd1')).toEqual(['d1: t1 y t3'])
  })

  it('en su término, no en otro, y en su acepción, no en otra', () => {
    const c = conUnAparato(enLaPapelera, crear('d4', { t1: true }, 'otra'), crear('d5', { t2: true }), volver('d1'))
    expect(donde(c, 'd1', 'd2', 'd4', 'd5')).toEqual(['d1: t1* y t3', 'd2: t1*', 'd4: t1*', 'd5: t2*'])
  })
})

describe('Dos marcadas en el mismo sitio no salen por ningún camino, aunque una no se vea cuando se marca o cambia la otra', () => {
  it.each<[string, Gesto]>([
    ['su término está en la papelera', mandar('t1')],
    ['su término está unido a otro', unir('t1', 't2')],
  ])('restaurarla sola mientras %s, y después el término', (_, seVa) => {
    const c = conUnAparato(BASE, mandar('d1'), marcar('d2', 't1'), seVa, volver('d1'), volver('t1'))
    expect(donde(c, 'd1', 'd2')).toEqual(['d1: t1', 'd2: t1*'])
  })

  it.each<[string, Gesto[]]>([
    ['está en la papelera', [mandar('t1')]],
    ['está «en uso» y no la enseña', [crear('d3', { t1: false }), mandar('t1'), volver('d3')]],
    ['está unido a otro', [unir('t1', 't2')]],
  ])('cambiarla de acepción mientras su término %s, y después restaurarlo: manda ella, como si se viera', (_, seVa) => {
    const c = conUnAparato(EN_DOS_ACEPCIONES, ...seVa, conAcepcion('d1', 'una'), volver('t1'))
    expect(donde(c, 'd1', 'd2')).toEqual(['d1: t1* y t3', 'd2: t1'])
  })

  it('cambiarla de acepción mientras su término está «en uso» y no la enseña, pero sí a otra: la que se ve lo sigue siendo, también al restaurarlo', () => {
    // El dueño corrige d1 viéndola en t3. t1 se ve solo por d2: si dejara de ser su preferida, no sabría por qué.
    const c = conUnAparato(EN_DOS_ACEPCIONES, mandar('t1'), volver('d2'), conAcepcion('d1', 'una'))
    expect(donde(c, 'd1', 'd2')).toEqual(['d1: t3', 'd2: t1*'])
    expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd2')).toEqual(['d1: t1 y t3', 'd2: t1*'])
  })

  it('si su término está «en uso» y la enseñaba, manda ella aunque el mismo formulario la ponga en otro y ahí deje de verse: igual que en dos pasos', () => {
    const enUso = conUnAparato(BASE, conAcepcion('d2', 'una'), marcar('d2', 't1'), mandar('t1'), volver('d1'), volver('d2'))
    expect(donde(enUso, 'd1', 'd2')).toEqual(['d1: t1*', 'd2: t1*'])
    const deUnaVez = conUnAparato(enUso, guardar('corregir', 'definiciones', 'd1', { acepcion: 'una' }, { t1: true, t3: false }))
    const enDosPasos = conUnAparato(enUso, conAcepcion('d1', 'una'), cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }))
    for (const c of [deUnaVez, enDosPasos]) {
      expect(donde(c, 'd1', 'd2')).toEqual(['d1: t3', 'd2: t1'])
      expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd2')).toEqual(['d1: t1* y t3', 'd2: t1'])
    }
  })

  it('cambiarla de acepción en el que queda de una unión, cuando también lo era del otro, y deshacer la unión', () => {
    const c = conUnAparato(BASE, crear('d3', { t1: true, t2: true }, 'Una'), unir('t1', 't2'), conAcepcion('d3', ''), volver('t1'))
    expect(donde(c, 'd1', 'd3')).toEqual(['d1: t1', 'd3: t1* y t2*'])
  })

  it('si el mismo formulario la cambia de acepción y la quita de ahí, la otra lo sigue siendo, también al deshacer la unión', () => {
    const c = conUnAparato(BASE, crear('d3', { t1: true, t3: false }, 'una'), unir('t1', 't2'), guardar('corregir', 'definiciones', 'd3', { acepcion: '' }, { t3: false }))
    expect(donde(c, 'd1', 'd3')).toEqual(['d1: t2*', 'd3: t3'])
    expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd3')).toEqual(['d1: t1*', 'd3: t1 y t3'])
  })

  it('volver a ponerla en el que queda, del que se quitó cuando llegaba marcada del que se unió, y deshacer la unión', () => {
    // Al quitarla se escribió allí entera, con su marca. La otra se marcó después, y el «no» de la primera está donde se puso, en t1.
    const c = conUnAparato(BASE, unir('t1', 't2'), cambiarTerminosDe('d1', { poner: ['t3'], quitar: ['t2'] }), crear('d3', { t2: true }), cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] }))
    expect([marcadas(c), donde(c, 'd1', 'd3')]).toEqual([['d3~t2'], ['d1: t2 y t3', 'd3: t2*']])
    expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd3')).toEqual(['d1: t1 y t2 y t3', 'd3: t2*'])
  })

  it('guardar otra vez el formulario que la creó marcada, con su término en la papelera, donde otra sigue marcada', () => {
    const c = conUnAparato(BASE, crear('d3', { t1: true, t3: false }), marcar('d1', 't1'), cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] }), mandar('t1'), crear('d3', { t1: true, t3: false }), volver('t1'))
    expect(donde(c, 'd1', 'd3')).toEqual(['d1: t1 y t2', 'd3: t1* y t3'])
  })
})

describe('Al unir, también cuenta la marcada que está en la papelera por su cuenta', () => {
  const conOtra = conUnAparato(BASE, crear('d3', { t2: true }), mandar('d1'))

  it('en el que se va: vale la que se ve en el que queda, y la otra vuelve sin la marca, se restaure antes ella o su término', () => {
    const unidos = conUnAparato(conOtra, unir('t1', 't2'))
    expect(marcadas(unidos)).toEqual(['d3~t2'])
    expect(donde(conUnAparato(unidos, volver('d1')), 'd1', 'd3')).toEqual(['d1: t2', 'd3: t2*'])
    expect(donde(conUnAparato(unidos, volver('d1'), volver('t1')), 'd1', 'd3')).toEqual(['d1: t1', 'd3: t2*'])
    expect(donde(conUnAparato(unidos, volver('t1'), volver('d1')), 'd1', 'd3')).toEqual(['d1: t1', 'd3: t2*'])
  })

  it('en el que queda: trae la suya el que se va, que sí se ve', () => {
    const unidos = conUnAparato(conOtra, unir('t2', 't1'))
    expect(donde(unidos, 'd1', 'd3')).toEqual(['d1: papelera', 'd3: t1*'])
    expect(marcadas(unidos)).toEqual(['d3~t2'])
    expect(donde(conUnAparato(unidos, volver('d1')), 'd1', 'd3')).toEqual(['d1: t1', 'd3: t1*'])
  })

  it('si no se ve ninguna, la que está en la papelera la sigue siendo cuando vuelve', () => {
    const c = conUnAparato(BASE, mandar('d1'), unir('t1', 't2'), volver('d1'))
    expect(donde(c, 'd1', 'd2')).toEqual(['d1: t2*', 'd2: t2'])
    expect(donde(conUnAparato(c, volver('t1')), 'd1')).toEqual(['d1: t1*'])
  })
})

describe('Lo que no cambia', () => {
  it('mandar una preferida a la papelera y restaurarla, sin marcar otra entre medias, la deja preferida, y no escribe nada de sus marcas', () => {
    const ida = hacer(BASE, mandar('d1'), 100)
    expect(ida.cambios).toEqual({ 'definiciones:d1': { existeEn: 100, borradoEn: 100 } })
    const vuelta = hacer(conUnAparato(ida.crudo, crear('d3', { t1: false }), conAcepcion('d2', 'otra')), volver('d1'), 200)
    expect(vuelta.cambios).toEqual({ 'definiciones:d1': { existeEn: 200, borradoEn: null } })
    expect(donde(vuelta.crudo, 'd1')).toEqual(['d1: t1*'])
  })

  it.each<[string, Gesto]>([
    ['mandar un término a la papelera', mandar('t1')],
    ['unirlo a otro', unir('t1', 't2')],
  ])('%s y restaurarlo deja sus grupos como estaban, también con una de sus preferidas en la papelera', (_, gesto) => {
    const antes = conUnAparato(EN_DOS_ACEPCIONES, mandar('d2'))
    const c = conUnAparato(antes, gesto, volver('t1'))
    expect([marcadas(c), donde(c, 'd1', 'd2')]).toEqual([marcadas(antes), ['d1: t1* y t3', 'd2: papelera']])
    expect(donde(conUnAparato(c, volver('d2')), 'd2')).toEqual(['d2: t1*'])
  })
})

describe('Un «no» que nadie ha pedido no pone una definición donde el dueño no la puso', () => {
  it('restaurada donde ya hay otra preferida: no vuelve a un término del que se quitó al deshacer la unión que la llevaba a él', () => {
    // Los nueve gestos con los que salió. Antes, su «no» se escribía entero en t2, y desde entonces estaba en los dos.
    const vacio = crudoCon({ terminos: [termino('t1'), termino('t2')] })
    const c = conUnAparato(vacio, crear('d1', { t1: true, t2: false }), cambiarTerminosDe('d1', { poner: [], quitar: ['t2'] }), crear('d2', { t2: true }), mandar('d1'), unir('t1', 't2'), volver('d1'))
    expect(donde(c, 'd1', 'd2')).toEqual(['d1: t2', 'd2: t2*'])
    expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd2')).toEqual(['d1: t1', 'd2: t2*'])
  })

  it('al marcar otra en el que queda, la que era preferida en el que se unió vuelve con él, sin la marca, y no se queda', () => {
    const unidos = conUnAparato(BASE, crear('d3', { t2: false }), unir('t1', 't2'))
    const otra = hacer(unidos, marcar('d3', 't2'), 200)
    expect(otra.cambios).toEqual({ 'definiciones:d3': { existeEn: 200 }, 'enlaces:d3~t2': { actualizadoEn: 200, preferida: true, preferidaEn: 200 }, 'enlaces:d1~t1': { preferida: false, preferidaEn: 200 } })
    expect(donde(otra.crudo, 'd1', 'd3')).toEqual(['d1: t2', 'd3: t2*'])
    expect(donde(hacer(otra.crudo, volver('t1'), 210).crudo, 'd1', 'd3')).toEqual(['d1: t1', 'd3: t2*'])
  })

  it('tampoco la que llega de un término unido a uno que está «en uso» y no la enseña', () => {
    // t2 se ve solo por d3. d1, que le llega de t1, sigue viva en t3 y ahí no se enseña.
    const enUso = conUnAparato(BASE, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }), crear('d3', { t2: false }), unir('t1', 't2'), mandar('t2'), volver('d3'))
    expect([situacion(ver(enUso), 'terminos', 't2'), ...donde(enUso, 'd1', 'd3')]).toEqual(['en uso', 'd1: t3', 'd3: t2'])
    const otra = hacer(enUso, marcar('d3', 't2'), 200)
    expect([otra.cambios['enlaces:d1~t1'], otra.cambios['enlaces:d1~t2']]).toEqual([{ preferida: false, preferidaEn: 200 }, undefined])
    const c = conUnAparato(otra.crudo, volver('t2'))
    expect(donde(c, 'd1', 'd3')).toEqual(['d1: t2 y t3', 'd3: t2*'])
    expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd3')).toEqual(['d1: t1 y t3', 'd3: t2*'])
  })

  // Se quitó de los dos, y de t1 después: la marca era de allí. En t2 nadie ha dicho nunca nada de ella.
  it.each([
    ['volver a ponerla en un término', [cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] }), cambiarTerminosDe('d1', { poner: [], quitar: ['t2'] })], { actualizadoEn: 200, borradoEn: null }],
    ['ponerla por primera vez en él', [], enlace('d1', 't2', { nombre: 'palabra ficticia t2', actualizadoEn: 200, preferidaEn: 0 })],
  ])('ni hace falta para %s donde nunca fue la preferida, aunque lo fuera en el que se le unió', (_, antes, seEscribe) => {
    const c = conUnAparato(BASE, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }), ...antes, cambiarTerminosDe('d1', { poner: [], quitar: ['t1'] }), unir('t1', 't2'))
    const puesta = hacer(c, cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] }), 200)
    expect(puesta.cambios).toEqual({ 'definiciones:d1': { existeEn: 200 }, 'enlaces:d1~t2': seEscribe })
    expect(donde(puesta.crudo, 'd1')).toEqual(['d1: t2 y t3'])
    expect(donde(conUnAparato(puesta.crudo, volver('t1')), 'd1')).toEqual(['d1: t2 y t3'])
  })

  it('ni da por puesta la que solo se ve para que no se quede sin ningún término (con varios aparatos)', () => {
    // Uno la quita de t2, al que t1 se había unido; el otro, de t3. A los dos se les devuelve en t2, sin la marca que tenía en t1.
    const unidos = conUnAparato(BASE, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }), unir('t1', 't2'))
    const uno = hacer(unidos, cambiarTerminosDe('d1', { poner: [], quitar: ['t2'] }), 200).crudo
    const otro = hacer(unidos, cambiarTerminosDe('d1', { poner: [], quitar: ['t3'] }), 150).crudo
    const c = fusionarCrudo(uno, otro).crudo
    expect([...ver(c).derivado.devueltos]).toEqual(['d1~t2'])
    const { crudo, cambios } = hacer(c, marcar('d2', 't2'), 300)
    expect(cambios['enlaces:d1~t1']).toEqual({ preferida: false, preferidaEn: 300 })
    expect(crudo.enlaces.get('d1~t2')?.borradoEn).toBe(200)
  })
})

describe('Lo que el dueño dice a mano de una que llega de un término unido se queda en el que queda', () => {
  const unidos = conUnAparato(BASE, unir('t1', 't2'))

  it.each<[string, Gesto, string[]]>([
    ['marcarla', marcar('d2', 't2'), ['d1: t1', 'd2: t1 y t2*']],
    ['desmarcarla', marcar('d1', 't2', false), ['d1: t1* y t2', 'd2: t1']],
    ['desmarcarla en su formulario', guardar('corregir', 'definiciones', 'd1', {}, { t2: false }), ['d1: t1* y t2', 'd2: t1']],
  ])('%s: al restaurar el otro está en los dos', (_, gesto, esperado) => {
    expect(donde(conUnAparato(unidos, gesto, volver('t1')), 'd1', 'd2')).toEqual(esperado)
  })

  it('se escribe entero, y de la que deja de serlo, solo la marca, donde estaba', () => {
    const { cambios } = hacer(unidos, marcar('d2', 't2'))
    expect(cambios).toEqual({
      'definiciones:d2': SIGUE_VIVA,
      'enlaces:d2~t2': { id: 'd2~t2', definicionId: 'd2', terminoId: 't2', nombre: 'palabra ficticia t1', actualizadoEn: 100, borradoEn: null, preferida: true, preferidaEn: 100 },
      'enlaces:d1~t1': SIN_PREFERIDA,
    })
    expect(hacer(unidos, volver('t1')).cambios['terminos:t1']).toEqual({ ...VIVA, unidoA: 'quitado' })
  })
})

describe('La marca que puso la versión 1 en un término del que ella misma sacó después la definición no cuenta para nada', () => {
  /** En la 1, d1 era la preferida de t1 y pasó a t3. En la 2 se ha vuelto a poner en t1, sin marcarla, y una copia de entonces trajo la marca. */
  const conCopia = crudoCon({
    terminos: [termino('t1'), termino('t2'), termino('t3')],
    definiciones: [definicion('d1'), definicion('d2')],
    enlaces: [enlace('d1', 't1', { actualizadoEn: 50, preferida: true, segunV1: 20 }), enlace('d1', 't3', { segunV1: 30 }), enlace('d2', 't1')],
  })

  it('marcar otra no escribe nada en ella', () => {
    expect(donde(conCopia, 'd1')).toEqual(['d1: t1 y t3'])
    expect(hacer(conCopia, marcar('d2', 't1')).cambios).toEqual({ 'definiciones:d2': SIGUE_VIVA, 'enlaces:d2~t1': { actualizadoEn: 100, preferida: true, preferidaEn: 100 } })
  })

  it('unir su término a otro no la convierte en la preferida, tampoco si ella está en la papelera', () => {
    expect(donde(conUnAparato(conCopia, unir('t1', 't2')), 'd1')).toEqual(['d1: t2 y t3'])
    expect(donde(conUnAparato(conCopia, mandar('d1'), unir('t1', 't2'), volver('d1')), 'd1')).toEqual(['d1: t2 y t3'])
  })
})

describe('Dos marcas que ya traía la versión 1, que al marcar otra no se la quitaba a la que estaba en la papelera', () => {
  const alActualizar = (deD2: { preferidaEn: number; segunV1?: number }): Crudo =>
    crudoCon({
      terminos: [termino('t1')],
      definiciones: [definicion('d1', { borradoEn: 30 }), definicion('d2')],
      enlaces: [enlace('d1', 't1', { preferida: true, preferidaEn: 0, segunV1: 20 }), enlace('d2', 't1', { preferida: true, ...deD2 })],
    })

  it('la que vuelve sola mientras su término está en la papelera es la que se queda, como en la 1.0.0', () => {
    const c = conUnAparato(alActualizar({ preferidaEn: 0, segunV1: 40 }), mandar('t1'), volver('d1'))
    expect([marcadas(c), donde(c, 'd1', 'd2')]).toEqual([['d1~t1'], ['d1: t1*', 'd2: papelera']])
    expect(donde(conUnAparato(c, volver('t1')), 'd1', 'd2')).toEqual(['d1: t1*', 'd2: t1'])
  })

  it('si se restaura donde la otra se ve, vuelve sin la marca, también como en la 1.0.0', () => {
    expect(donde(conUnAparato(alActualizar({ preferidaEn: 0, segunV1: 40 }), volver('d1')), 'd1', 'd2')).toEqual(['d1: t1', 'd2: t1*'])
  })

  it('si una de las dos se marcó ya en la 2, son de dos aparatos: no se toca, y sale el aviso', () => {
    const c = [mandar('t1'), volver('d1'), volver('t1')].reduce((crudo, gesto) => hacer(crudo, gesto, fechaMasAlta(crudo) + 10).crudo, alActualizar({ preferidaEn: 50 }))
    expect([marcadas(c), donde(c, 'd1', 'd2')]).toEqual([['d1~t1', 'd2~t1'], ['d1: t1', 'd2: t1*']])
    expect(ver(c).derivado.avisos.map((a) => a.clase)).toEqual(['preferidas'])
  })
})

describe('Con varios aparatos pueden llegar dos, y elige el dueño', () => {
  it.each<[string, Gesto[], string]>([
    ['se ve', [], 'd3: t1*'],
    ['está en la papelera', [mandar('d3')], 'd3: papelera'],
  ])('la que otra tapa, si cambia de acepción, no le quita el sitio a la que ya lo era allí y %s: deja de estar marcada ella', (_, luego, laDeAlli) => {
    const base = conUnAparato(BASE, marcar('d1', 't1', false), crear('d3', { t1: true }, 'una'), ...luego)
    const juntos = fusionarCrudo(hacer(base, marcar('d1', 't1'), 200).crudo, hacer(base, marcar('d2', 't1'), 210).crudo).crudo
    expect([...ver(juntos).derivado.apagadas.keys()]).toEqual(['d1~t1'])
    const { crudo, calculo } = hacer(juntos, conAcepcion('d1', 'una'), 300)
    expect([marcadas(crudo), donde(crudo, 'd1', 'd2', 'd3')]).toEqual([['d2~t1', 'd3~t1'], ['d1: t1', 'd2: t1*', laDeAlli]])
    expect(calculo.derivado.avisos).toEqual([])
  })

  it('la que otro vació con su término vuelve con él, marcada como estaba, y sale el aviso', () => {
    const base = conUnAparato(BASE, marcar('d1', 't1', false))
    const uno = conUnAparato(base, marcar('d1', 't1'), mandar('t1'), vaciarPapelera())
    const otro = hacer(base, crear('d3', { t1: true }), 200).crudo
    const { crudo, calculo } = hacer(fusionarCrudo(uno, otro).crudo, volver('t1'), 300)
    expect(donde(crudo, 'd1', 'd3')).toEqual(['d1: t1', 'd3: t1*'])
    expect(calculo.derivado.avisos.map((a) => a.clase)).toEqual(['preferidas'])
    expect(donde(hacer(crudo, marcar('d1', 't1'), 310).crudo, 'd1', 'd3')).toEqual(['d1: t1*', 'd3: t1'])
  })
})
