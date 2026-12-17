import { describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { clonarEstado, estadoVacio, type Estado } from '../../src/datos/estado'
import { fusionar } from '../../src/datos/fusion'
import { NOMBRE_RECUPERADO } from '../../src/datos/integridad'
import { guardar, guardarTerminoEn, mandarAPapelera, vaciarPapelera } from '../../src/datos/operaciones'
import { crearBasicos, definicionVacia, estadoConBasicos, relojDePrueba } from './ayudas'

/** Dos «dispositivos» que parten de la misma copia. */
function dosDispositivos() {
  const { e, b, reloj, avanzar } = estadoConBasicos()
  return { a: clonarEstado(e), b2: clonarEstado(e), basicos: b, reloj, avanzar }
}

describe('fusionar', () => {
  it('fusionar consigo mismo no cambia nada', () => {
    const { e, reloj } = estadoConBasicos()
    const { nuevo, informe } = fusionar(e, clonarEstado(e), reloj)
    expect(informe).toMatchObject({ anadidos: 0, actualizados: 0, borrados: 0, restaurados: 0, avisos: [] })
    for (const t of ['terminos', 'autores', 'obras', 'ediciones', 'definiciones'] as const) {
      for (const [id, r] of e[t]) expect(nuevo[t].get(id)).toBe(r)
    }
  })

  it('en un dispositivo vacío reproduce exactamente los datos', () => {
    const { e, reloj } = estadoConBasicos()
    const { nuevo } = fusionar(estadoVacio(), e, reloj)
    for (const t of ['terminos', 'autores', 'obras', 'ediciones', 'definiciones'] as const) {
      expect([...nuevo[t].values()]).toEqual([...e[t].values()])
    }
  })

  it('si borro en A y después edito en B, se conserva la edición', () => {
    const { a, b2, basicos, reloj, avanzar } = dosDispositivos()
    avanzar()
    const enA = mandarAPapelera(a, 'definiciones', basicos.definicion.id, reloj).nuevo
    avanzar()
    const enB = guardar(b2, 'definiciones', basicos.definicion.id, { ...basicos.definicion, cita: 'Cita ficticia editada.' }, reloj).nuevo
    const { nuevo } = fusionar(enA, enB, reloj)
    const d = nuevo.definiciones.get(basicos.definicion.id)
    expect(d?.borradoEn).toBeNull()
    expect(d?.cita).toBe('Cita ficticia editada.')
    // Y en el otro sentido, igual.
    const alReves = fusionar(enB, enA, reloj).nuevo.definiciones.get(basicos.definicion.id)
    expect(alReves?.borradoEn).toBeNull()
    expect(alReves?.cita).toBe('Cita ficticia editada.')
  })

  it('si edito en A y después borro en B, queda borrado', () => {
    const { a, b2, basicos, reloj, avanzar } = dosDispositivos()
    avanzar()
    const enA = guardar(a, 'definiciones', basicos.definicion.id, { ...basicos.definicion, cita: 'Cita ficticia editada.' }, reloj).nuevo
    avanzar()
    const enB = mandarAPapelera(b2, 'definiciones', basicos.definicion.id, reloj).nuevo
    expect(fusionar(enA, enB, reloj).nuevo.definiciones.get(basicos.definicion.id)?.borradoEn).not.toBeNull()
    expect(fusionar(enB, enA, reloj).nuevo.definiciones.get(basicos.definicion.id)?.borradoEn).not.toBeNull()
  })

  it('en empate gana el borrado', () => {
    const { e, b } = estadoConBasicos()
    const local = clonarEstado(e)
    const entrante = clonarEstado(e)
    const t = b.definicion.actualizadoEn + 10
    local.definiciones.set(b.definicion.id, { ...b.definicion, cita: 'Edición ficticia.', actualizadoEn: t })
    entrante.definiciones.set(b.definicion.id, { ...b.definicion, borradoEn: t, actualizadoEn: t })
    const { reloj } = relojDePrueba()
    expect(fusionar(local, entrante, reloj).nuevo.definiciones.get(b.definicion.id)?.borradoEn).toBe(t)
  })

  it('vaciar la papelera y fusionar una copia antigua no resucita nada', () => {
    const { e, b, reloj, avanzar } = estadoConBasicos()
    const copiaAntigua = clonarEstado(e)
    avanzar()
    let local = mandarAPapelera(e, 'terminos', b.termino.id, reloj).nuevo
    local = vaciarPapelera(local, reloj).nuevo
    const { nuevo, informe } = fusionar(local, copiaAntigua, reloj)
    expect(nuevo.terminos.has(b.termino.id)).toBe(false)
    expect(nuevo.definiciones.has(b.definicion.id)).toBe(false)
    expect(informe.anadidos).toBe(0)
    expect(informe.restaurados).toBe(0)
    // La marca viaja en las copias: un tercer dispositivo con la copia antigua también lo pierde.
    const tercero = fusionar(copiaAntigua, local, reloj).nuevo
    expect(tercero.terminos.has(b.termino.id)).toBe(false)
    expect(tercero.marcas.has(b.termino.id)).toBe(true)
  })

  it('si algo vivo apunta a algo borrado, se restaura lo borrado y se avisa', () => {
    const { a, b2, basicos, reloj, avanzar } = dosDispositivos()
    avanzar()
    // En A se borra la definición y luego la obra (ya sin uso).
    let enA = mandarAPapelera(a, 'definiciones', basicos.definicion.id, reloj).nuevo
    enA = mandarAPapelera(enA, 'ediciones', basicos.edicion.id, reloj).nuevo
    enA = mandarAPapelera(enA, 'obras', basicos.obra.id, reloj).nuevo
    avanzar()
    // En B, sin saberlo, se añade otra definición de esa obra.
    const enB = guardar(
      b2,
      'definiciones',
      null,
      { ...definicionVacia(basicos.termino.id), obraId: basicos.obra.id, cita: 'Nueva cita ficticia.', localizacion: 'cap. 9' },
      reloj,
    ).nuevo
    const { nuevo, informe } = fusionar(enA, enB, reloj)
    expect(nuevo.obras.get(basicos.obra.id)?.borradoEn).toBeNull()
    expect(informe.avisos.join(' ')).toMatch(/Se restauró de la papelera la obra «Tratado Inventado de Pruebas»/)
  })

  it('recupera de la copia lo borrado definitivamente que algo vivo necesita', () => {
    const { a, b2, basicos, reloj, avanzar } = dosDispositivos()
    avanzar()
    let enA = mandarAPapelera(a, 'terminos', basicos.termino.id, reloj).nuevo
    enA = vaciarPapelera(enA, reloj).nuevo
    avanzar()
    const enB = guardar(
      b2,
      'definiciones',
      null,
      { ...definicionVacia(basicos.termino.id), cita: 'Cita ficticia posterior.' },
      reloj,
    ).nuevo
    const { nuevo, informe } = fusionar(enA, enB, reloj)
    expect(nuevo.terminos.get(basicos.termino.id)?.nombre).toBe('término de prueba')
    expect(nuevo.marcas.has(basicos.termino.id)).toBe(false)
    expect(informe.avisos.join(' ')).toMatch(/Se recuperó el término/)
  })

  it('si no hay ninguna copia del término, crea uno provisional para no perder la definición', () => {
    const { e, b, reloj } = estadoConBasicos()
    const entrante = clonarEstado(e)
    entrante.terminos.delete(b.termino.id)
    const { nuevo, informe } = fusionar(estadoVacio(), entrante, reloj)
    expect(nuevo.terminos.get(b.termino.id)?.nombre).toBe(NOMBRE_RECUPERADO)
    expect(informe.avisos.join(' ')).toMatch(/provisional|sin nombre/)
  })

  it('un mismo término creado en dos dispositivos aparece como posible duplicado', () => {
    const { reloj } = relojDePrueba()
    const a: Estado = estadoVacio()
    const b: Estado = estadoVacio()
    crearBasicos(a, reloj, 'Oración')
    guardarTerminoEn(b, null, { nombre: 'ORACION', variantes: [] }, reloj)
    const { nuevo, informe } = fusionar(a, b, reloj)
    expect(informe.anadidos).toBe(1)
    const grupos = posiblesDuplicados(nuevo)
    expect(grupos).toHaveLength(1)
    expect(grupos[0]).toMatchObject({ tabla: 'terminos' })
    expect(grupos[0]?.ids).toHaveLength(2)
  })

  it('dos preferidas que llegan de dispositivos distintos: queda la más reciente', () => {
    const { a, b2, basicos, reloj, avanzar } = dosDispositivos()
    const base = { ...basicos.definicion }
    avanzar()
    const enA = guardar(a, 'definiciones', basicos.definicion.id, { ...base, preferida: true }, reloj).nuevo
    avanzar()
    const r = guardar(b2, 'definiciones', null, { ...base, cita: 'Otra cita ficticia.', preferida: true }, reloj)
    const { nuevo } = fusionar(enA, r.nuevo, reloj)
    expect(nuevo.definiciones.get(r.registro.id)?.preferida).toBe(true)
    expect(nuevo.definiciones.get(basicos.definicion.id)?.preferida).toBe(false)
  })
})
