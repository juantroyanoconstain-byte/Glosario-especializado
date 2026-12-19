import { describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { EJEMPLOS, FECHA_COTEJO, ID_EJEMPLOS, insertarEjemplos } from '../../src/datos/ejemplos'
import { clonarEstado, estadoVacio, fuentesDe, type Estado } from '../../src/datos/estado'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/operaciones'
import { citaBreve, citaCompleta } from '../../src/dominio/cita'
import { esFechaISO } from '../../src/dominio/fechas'
import { estaDocumentada } from '../../src/dominio/validacion'
import { relojDePrueba } from './ayudas'

const I = ID_EJEMPLOS

/** Referencias fijadas (criterio 10): si cambian, la prueba falla. */
const BREVES: Record<string, string> = {
  [I.defBenito]:
    '«El primer grado de humildad es la obediencia sin demora. Esta obediencia es propia de quienes nada estiman más que a Cristo.» — San Benito de Nursia, Regla, cap. V, vv. 1–2 (s. VI).',
  [I.defTomas]:
    '«Por tanto, la obediencia es virtud especial, y su objeto especial es el mandato tácito o expreso.» — Santo Tomás de Aquino, Suma Teológica, II-II, q. 104, a. 2, respondo (c. 1271–1272).',
  [I.defCatecismo]:
    '«Obedecer (ob-audire) en la fe es someterse libremente a la palabra escuchada, porque su verdad está garantizada por Dios, la Verdad misma.» — Iglesia Católica, Catecismo de la Iglesia Católica, n. 144 (1992).',
  [I.defVita]:
    '«En efecto, la actitud del Hijo desvela el misterio de la libertad humana como camino de obediencia a la voluntad del Padre, y el misterio de la obediencia como camino para lograr progresivamente la verdadera libertad.» — San Juan Pablo II, Vita consecrata, n. 91, 2.º párrafo (1996).',
}

const COMPLETA_BENITO = [
  '«El primer grado de humildad es la obediencia sin demora. Esta obediencia es propia de quienes nada estiman más que a Cristo.»',
  '— San Benito de Nursia, Regla (s. VI), cap. V, vv. 1–2, p. 53 de la edición (p. 51 del PDF).',
  'Edición: trad. García M. Colombás, Movimiento Apostólico Manquehue, 2008, 3.ª ed.',
  'https://manquehue.org/wp-content/uploads/sites/8/2023/06/Regla-de-san-Benito-_digital.pdf (consultado el 17-12-2026).',
].join('\n')

const COMPLETA_TOMAS = [
  '«Por tanto, la obediencia es virtud especial, y su objeto especial es el mandato tácito o expreso.»',
  '— Santo Tomás de Aquino, Suma Teológica (Tratado; c. 1271–1272), II-II, q. 104, a. 2, respondo.',
  'https://hjg.com.ar/sumat/c/c104.html (consultado el 17-12-2026).',
].join('\n')

const COMPLETA_CATECISMO = [
  '«Obedecer (ob-audire) en la fe es someterse libremente a la palabra escuchada, porque su verdad está garantizada por Dios, la Verdad misma.»',
  '— Iglesia Católica, Catecismo de la Iglesia Católica (Catecismo; 11 de octubre de 1992), n. 144.',
  'Acepción: obediencia de la fe.',
  'Promulgado por: San Juan Pablo II.',
  'https://www.vatican.va/archive/catechism_sp/p1s1c3a1_sp.html (consultado el 17-12-2026).',
].join('\n')

const COMPLETA_VITA = [
  '«En efecto, la actitud del Hijo desvela el misterio de la libertad humana como camino de obediencia a la voluntad del Padre, y el misterio de la obediencia como camino para lograr progresivamente la verdadera libertad.»',
  '— San Juan Pablo II, Vita consecrata (Exhortación apostólica postsinodal; 25 de marzo de 1996), n. 91, 2.º párrafo.',
  'https://www.vatican.va/content/john-paul-ii/es/apost_exhortations/documents/hf_jp-ii_exh_25031996_vita-consecrata.html (consultado el 17-12-2026).',
].join('\n')

function conEjemplos(): { e: Estado; reloj: ReturnType<typeof relojDePrueba> } {
  const reloj = relojDePrueba()
  const e = estadoVacio()
  insertarEjemplos(e, reloj.reloj)
  return { e, reloj }
}

describe('Ejemplos verificados (criterio 10)', () => {
  it('son exactamente 4 definiciones de «obediencia»', () => {
    expect(EJEMPLOS.definiciones).toHaveLength(4)
    expect(EJEMPLOS.terminos.map((t) => t.nombre)).toEqual(['obediencia'])
  })

  it('ninguno está «verificada» sin fecha de verificación y «cotejada con»', () => {
    for (const d of EJEMPLOS.definiciones) {
      if (d.estado === 'verificada') {
        expect(esFechaISO(d.fechaVerificacion), d.id).toBe(true)
        expect(d.cotejadaCon.trim(), d.id).not.toBe('')
      }
      expect(d.fechaConsulta).toBe(FECHA_COTEJO)
      expect(d.miNota).toBe('')
    }
    const estados = Object.fromEntries(EJEMPLOS.definiciones.map((d) => [d.id, d.estado]))
    expect(estados).toEqual({
      [I.defBenito]: 'verificada',
      [I.defTomas]: 'por-cotejar',
      [I.defCatecismo]: 'verificada',
      [I.defVita]: 'verificada',
    })
  })

  it('al cargarlos quedan documentados y sus referencias coinciden con las fijadas', () => {
    const { e } = conEjemplos()
    const f = fuentesDe(e)
    for (const d of e.definiciones.values()) {
      expect(estaDocumentada(d, f), d.id).toBe(true)
      expect(citaBreve(d, f)).toBe(BREVES[d.id])
    }
    expect(citaCompleta(e.definiciones.get(I.defBenito)!, f)).toBe(COMPLETA_BENITO)
    expect(citaCompleta(e.definiciones.get(I.defTomas)!, f)).toBe(COMPLETA_TOMAS)
    expect(citaCompleta(e.definiciones.get(I.defCatecismo)!, f)).toBe(COMPLETA_CATECISMO)
    expect(citaCompleta(e.definiciones.get(I.defVita)!, f)).toBe(COMPLETA_VITA)
  })

  it('cargarlos otra vez no duplica nada ni sobrescribe lo que cambié', () => {
    const { e, reloj } = conEjemplos()
    const d = e.definiciones.get(I.defVita)!
    e.definiciones.set(I.defVita, { ...d, miNota: 'Nota ficticia mía', actualizadoEn: d.actualizadoEn + 1 })
    const antes = clonarEstado(e)
    reloj.avanzar()
    const informe = insertarEjemplos(e, reloj.reloj)
    expect(informe.anadidos).toBe(0)
    expect(informe.yaEstaban).toBe(14)
    expect(e.definiciones.get(I.defVita)).toEqual(antes.definiciones.get(I.defVita))
    expect(e.definiciones.get(I.defVita)?.miNota).toBe('Nota ficticia mía')
  })

  it('no restaura lo que está en la papelera, ni carga lo que depende de ello', () => {
    const { e, reloj } = conEjemplos()
    reloj.avanzar()
    let paso = mandarAPapelera(e, 'definiciones', I.defBenito, reloj.reloj).nuevo
    reloj.avanzar()
    paso = mandarAPapelera(paso, 'obras', I.regla, reloj.reloj).nuevo
    expect(paso.ediciones.get(I.edicionRegla)?.borradoEn).not.toBeNull()
    const antes = clonarEstado(paso)
    reloj.avanzar()
    const informe = insertarEjemplos(paso, reloj.reloj)
    expect(informe.anadidos).toBe(0)
    expect(informe.enPapelera).toHaveLength(3)
    expect(paso.obras.get(I.regla)).toEqual(antes.obras.get(I.regla))
    expect(paso.definiciones.get(I.defBenito)?.borradoEn).not.toBeNull()
  })

  it('vuelve a crear lo que se borró definitivamente (vaciando la papelera)', () => {
    const { e, reloj } = conEjemplos()
    reloj.avanzar()
    const enPapelera = mandarAPapelera(e, 'definiciones', I.defVita, reloj.reloj).nuevo
    reloj.avanzar()
    const vaciado = vaciarPapelera(enPapelera, reloj.reloj).nuevo
    expect(vaciado.definiciones.has(I.defVita)).toBe(false)
    expect(vaciado.marcas.has(I.defVita)).toBe(true)
    reloj.avanzar()
    const informe = insertarEjemplos(vaciado, reloj.reloj)
    expect(informe.anadidos).toBe(1)
    expect(vaciado.definiciones.get(I.defVita)?.borradoEn).toBeNull()
    expect(vaciado.marcas.has(I.defVita)).toBe(false)
  })

  it('si ya tengo un término «Obediencia» propio, sale como posible duplicado', () => {
    const reloj = relojDePrueba()
    const e = estadoVacio()
    e.terminos.set('termino-propio', { id: 'termino-propio', nombre: 'Obediencia', variantes: [], creadoEn: 1, actualizadoEn: 1, borradoEn: null })
    insertarEjemplos(e, reloj.reloj)
    const grupos = posiblesDuplicados(e)
    expect(grupos.map((g) => g.tabla)).toEqual(['terminos'])
    expect(grupos[0]?.ids.sort()).toEqual([I.termino, 'termino-propio'].sort())
  })
})
