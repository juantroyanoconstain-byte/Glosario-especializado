import { describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { clonarEstado, estadoVacio, type Estado } from '../../src/datos/estado'
import { fusionar } from '../../src/datos/fusion'
import { NOMBRE_RECUPERADO } from '../../src/datos/integridad'
import { guardar, guardarTerminoEn, mandarAPapelera, vaciarPapelera } from '../../src/datos/operaciones'
import { lineasImportacion } from '../../src/ui/textos-ajustes'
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

// Lo que la reparación saca de la papelera, recupera, crea o manda a la papelera (lo dicen sus avisos) se cuenta por
// cómo queda, no por cómo estaba antes de reparar.
describe('fusionar: el informe cuenta lo que cambia la reparación', () => {
  it('una obra que llega en la papelera de la copia, pero la usa una definición viva: cuenta como restaurada', () => {
    const { e, b, reloj } = estadoConBasicos()
    // Como la copia «obra-en-papelera.json» de las pruebas e2e: término, autor, obra (en la papelera) y una definición viva que la usa.
    const entrante = clonarEstado(e)
    entrante.ediciones.clear()
    entrante.obras.set(b.obra.id, { ...b.obra, borradoEn: b.obra.actualizadoEn + 1, actualizadoEn: b.obra.actualizadoEn + 1 })
    const { nuevo, informe } = fusionar(estadoVacio(), entrante, reloj)
    expect(nuevo.obras.get(b.obra.id)?.borradoEn).toBeNull()
    expect(informe).toMatchObject({ anadidos: 3, actualizados: 0, restaurados: 1, borrados: 0, otros: 0, conservados: 0 })
    expect(informe.avisos).toEqual(['Se restauró de la papelera la obra «Tratado Inventado de Pruebas», porque la usa una definición.'])
    // Llegan vivos 4 registros, y la línea del informe los cuenta todos.
    expect(lineasImportacion({ ...informe, modo: 'fusionar', cambios: true, duplicados: 0 })[0]).toBe(
      'Fusión terminada: 3 nuevos, 0 actualizados, 1 restaurado y 0 borrados (porque el borrado era más reciente).',
    )
  })

  it('una obra de la papelera de este dispositivo que usa una definición nueva de la copia: restaurada, no «se quedó como estaba»', () => {
    const { e, b, reloj, avanzar } = estadoConBasicos()
    const copia = clonarEstado(e)
    avanzar()
    // Aquí, la definición, la edición y la obra van a la papelera.
    let local = mandarAPapelera(e, 'definiciones', b.definicion.id, reloj).nuevo
    local = mandarAPapelera(local, 'ediciones', b.edicion.id, reloj).nuevo
    local = mandarAPapelera(local, 'obras', b.obra.id, reloj).nuevo
    avanzar()
    // En la copia (de otro dispositivo, de antes del borrado) hay además una definición nueva de esa obra.
    const t = b.definicion.actualizadoEn + 5000
    copia.definiciones.set('definicion-nueva-ficticia', { ...b.definicion, id: 'definicion-nueva-ficticia', cita: 'Otra cita inventada.', creadoEn: t, actualizadoEn: t })
    const { nuevo, informe } = fusionar(local, copia, reloj)
    expect(nuevo.obras.get(b.obra.id)?.borradoEn).toBeNull()
    expect(informe.avisos).toEqual(['Se restauró de la papelera la obra «Tratado Inventado de Pruebas», porque la usa una definición.'])
    // El término, el autor, la edición y la definición de la papelera se quedan como estaban; la obra, no.
    expect(informe).toMatchObject({ anadidos: 1, actualizados: 0, restaurados: 1, borrados: 0, otros: 0, conservados: 4 })
  })

  it('un término borrado definitivamente aquí que se recupera de la copia (lo usa una definición nueva): restaurado', () => {
    const { e, b, reloj, avanzar } = estadoConBasicos()
    const copia = clonarEstado(e)
    avanzar()
    let local = mandarAPapelera(e, 'definiciones', b.definicion.id, reloj).nuevo
    local = vaciarPapelera(local, reloj).nuevo
    local = mandarAPapelera(local, 'terminos', b.termino.id, reloj).nuevo
    local = vaciarPapelera(local, reloj).nuevo
    avanzar()
    const t = b.definicion.actualizadoEn + 9000
    copia.definiciones.set('definicion-posterior-ficticia', { ...b.definicion, id: 'definicion-posterior-ficticia', creadoEn: t, actualizadoEn: t })
    const { nuevo, informe } = fusionar(local, copia, reloj)
    expect(nuevo.terminos.get(b.termino.id)?.borradoEn).toBeNull()
    expect(informe.avisos.join(' ')).toMatch(/Se recuperó el término «término de prueba», que se había borrado definitivamente/)
    expect(informe).toMatchObject({ anadidos: 1, actualizados: 0, restaurados: 1, borrados: 0, otros: 0, conservados: 4 })
  })

  it('un término que no está en ninguna parte y se crea para no perder la definición: cuenta como nuevo', () => {
    const { e, b, reloj } = estadoConBasicos()
    const entrante = clonarEstado(e)
    entrante.terminos.delete(b.termino.id)
    const { nuevo, informe } = fusionar(estadoVacio(), entrante, reloj)
    expect(nuevo.terminos.get(b.termino.id)?.nombre).toBe(NOMBRE_RECUPERADO)
    // El autor, la obra, la edición y la definición de la copia, y el término creado.
    expect(informe).toMatchObject({ anadidos: 5, restaurados: 0, otros: 0 })
  })

  it('una edición de la copia cuya obra no existe en ninguna parte, que la reparación manda a la papelera: no cuenta como nueva', () => {
    const { b } = estadoConBasicos()
    const { reloj } = relojDePrueba()
    // Una copia tocada a mano: solo la edición, de una obra que no viene.
    const entrante = estadoVacio()
    entrante.ediciones.set(b.edicion.id, { ...b.edicion, obraId: 'obra-que-no-existe-ficticia' })
    const { nuevo, informe } = fusionar(estadoVacio(), entrante, reloj)
    expect(nuevo.ediciones.get(b.edicion.id)?.borradoEn).not.toBeNull()
    expect(informe.avisos).toEqual(['La edición «Edición de prueba» era de una obra que ya no existe: se mandó a la papelera.'])
    expect(informe).toMatchObject({ anadidos: 0, actualizados: 0, restaurados: 0, borrados: 0, otros: 1, conservados: 0 })
  })

  it('una edición viva aquí que la copia pasa a una obra que no existe: la reparación la manda a la papelera y cuenta como borrada', () => {
    const { e, b, reloj, avanzar } = estadoConBasicos()
    const entrante = clonarEstado(e)
    avanzar()
    const t = b.edicion.actualizadoEn + 5000
    entrante.ediciones.set(b.edicion.id, { ...b.edicion, obraId: 'obra-que-no-existe-ficticia', actualizadoEn: t })
    const { nuevo, informe } = fusionar(e, entrante, reloj)
    expect(nuevo.ediciones.get(b.edicion.id)?.borradoEn).not.toBeNull()
    expect(informe.avisos).toEqual(['La edición «Edición de prueba» era de una obra que ya no existe: se mandó a la papelera.'])
    expect(informe).toMatchObject({ anadidos: 0, actualizados: 0, restaurados: 0, borrados: 1, otros: 0, conservados: 4 })
  })
})
