/**
 * Las propiedades del apartado 12 de DATOS-v2.md, comprobadas mientras pasa una historia. Aquí se decide qué se comprueba en cada paso;
 * lo que hay que ver después de cada gesto está en reglas.ts, lo que se anuncia y por qué cambia, en sorpresas.ts, lo último que hizo el
 * dueño, en diario.ts, y lo que deja de verse al importar, en lo-que-se-recupera.ts. P13 y la repetición sin vaciar necesitan otro mundo:
 * están en dos-mundos.ts.
 *
 * No hay una P11: que valga con los relojes desajustados sale de que los aparatos de casi todas las historias los tienen así.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { claveDeAviso } from '../../../../src/datos/nucleo/avisos'
import { clonar, crudoVacio, partirEnlace } from '../../../../src/datos/nucleo/crudo'
import { desdeV1 } from '../../../../src/datos/nucleo/desde-v1'
import { efectoDe } from '../../../../src/datos/nucleo/efecto'
import { aplicar, ensayar, noEscribeNada, type Ensayo, type Gesto } from '../../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../../src/datos/nucleo/fusion'
import { restaurar } from '../../../../src/datos/nucleo/gestos'
import type { Calculo, Crudo, Enlace, Registro } from '../../../../src/datos/nucleo/tipos'
import { vista } from '../../../../src/datos/nucleo/vista'
import type { Estado as EstadoV1 } from '../../../datos/v1/codigo/datos/estado'
import { barajar, type Azar } from './azar'
import { apuntarPaso, apuntesContraElDiario, contraElDiario, diarioVacio, dondeNadieLaPuso, escondidasSinVaciar } from './diario'
import { cambiosDe, comoEsta, fechaMayor, filas, loQueNoSePodriaLeer, loQueRetrocede, marcasViejas, partesDe, partirClave, seVacioConLoSuyo, texto, textoDe, type Parte } from './guardado'
import { loQueNoVaPorDelante } from './hora-real'
import { lasQueDejanDeVerse, loQueNoSeNombra, loQueNoSeRecupera } from './lo-que-se-recupera'
import { crudoDe, crudoDeCopia, LE_FALTAN_FILAS, nuevosDe, TODAS_LAS_TABLAS, type Mundo, type Paso, type TablaGuardada } from './mundo'
import { esNegativa, gestoDe, type Pedido } from './pedidos'
import { loQueCambiaAlVaciar, loQueLeFalta, loQueNoLeToca, loQueNoQuedo, loQueSeNiegaMal } from './reglas'
import { circuloDe, circulosMalCortados, comparados, distintas, enlacesDeLasQueNoSeVen, invariantes, retrato, retratoV1, seVe, situacion, terminosDe, type Retrato } from './retrato'
import { loQueContestanMal, loQueElInformeDiceMal, loQueNoSeAvisa, losTextosQueNoSon } from './respuestas'
import { dosMarcadas, loQueNoSigueLasReglas } from './segun-las-reglas'
import { loQueElEfectoDiceMal, porQueCambia, type Momento } from './sorpresas'
import { avisosDeOtroAparato, loQueCambiaSuPropiaCopia, loQueNadieDijo, loQueVaciarCambiaDeMas } from './un-aparato'
import { ordenesDistintos, vaciada } from './vaciados'

export const PROPIEDADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P7b', 'P8', 'P9', 'P10', 'P12', 'P13', 'P14', 'P14c', 'P15', 'P16', 'P17', 'P18', 'P20', 'P21', 'P22', 'PM', 'PV', 'PO'] as const
export type Propiedad = (typeof PROPIEDADES)[number] | 'ERROR'

export interface Fallo {
  propiedad: Propiedad
  /** El mismo fallo en dos historias distintas tiene la misma clase. */
  clase: string
  detalle: string
  /** El paso en que se vio; null, al final. */
  n: number | null
  /** Es una de las que el diseño admite: lo que solo pasa mientras quede un aparato con la versión 1 (apartado 14) y las clases de P13 (el 12). */
  admitida: boolean
}

export interface Opciones {
  az: Azar
  /** Las caras no se comprueban en todos los pasos: con 1, en los que les tocan; con menos, en menos; con Infinity, en todos. */
  cuanto?: number
  /** Comprueba solo esta, y siempre: para encoger. */
  solo?: Propiedad | undefined
  /** Aquí se cuenta cuántas veces se ha comprobado cada una. */
  veces?: Map<Propiedad, number> | undefined
}
export const contarVez = (veces: Map<Propiedad, number> | undefined, p: Propiedad): void => void veces?.set(p, (veces.get(p) ?? 0) + 1)

/** En qué parte de los pasos se comprueba cada propiedad cara; las demás, en todos. */
const FRECUENCIA: Partial<Record<Propiedad, number>> = { P2: 1, P3: 0.12, P8: 0.35, P14: 0.25, P14c: 0.12, P18: 0.25, PV: 0.12, PO: 0.12 }

type PasoGesto = Extract<Paso, { que: 'gesto' }>
type PasoImportar = Extract<Paso, { que: 'importar' }>
type PasoV1 = Extract<Paso, { que: 'gestoV1' | 'importarEnV1' | 'actualizar' }>

export function crearInspector({ az, cuanto = 1, solo, veces }: Opciones): { mirar(paso: Paso, mundo: Mundo): void; terminar(mundo: Mundo): void; fallos: Fallo[] } {
  const fallos: Fallo[] = []
  const diario = diarioVacio()
  const ultimoGesto = new Map<number, PasoGesto>()
  const enV1 = new Map<number, EstadoV1[]>()
  /** Lo que quedó guardado en cada aparato al actualizarse. */
  const recienActualizados = new Map<number, Crudo>()
  /** Los aparatos que han vaciado el glosario: sus copias de antes traen lo que ya no tienen. */
  const vaciados = new Set<number>()
  /** P21 es de las historias de un solo aparato (el perfil «un-aparato»): ahí no hay nadie más que pueda causar nada. */
  let unSoloAparato = false
  /** Y si en ella el dueño ha recuperado algo de lo que había vaciado: lo que eso usa se vuelve a ver. */
  let haRecuperado = false
  let copias: Mundo['copias'] = new Map()
  let n: number | null = null

  const toca = (p: Propiedad, parte = FRECUENCIA[p]): boolean => {
    const si = solo ? solo === p : az.prob(parte === undefined ? 1 : parte * cuanto)
    if (si) contarVez(veces, p)
    return si
  }
  const mal = (propiedad: Propiedad, clase: string, detalle: string, admitida = false): void => void fallos.push({ propiedad, clase, detalle, n, admitida })
  const comprobar = (p: Propiedad, clase: string, malos: () => readonly string[], parte = FRECUENCIA[p]): void => {
    if (toca(p, parte)) for (const detalle of malos()) mal(p, clase, detalle)
  }
  /** P14c, con la única clase que admite, y solo si hay más de un aparato: con uno no puede haber un círculo de uniones (apartado 12). */
  const queSeRestaure = (m: Momento): void => {
    if (!toca('P14c')) return
    const { malos, delCirculo } = loQueNoSeRestaura(m)
    for (const detalle of malos) mal('P14c', 'no se puede restaurar', detalle)
    for (const detalle of delCirculo) mal('P14c', AL_DESHACER_UN_CIRCULO, detalle, !unSoloAparato)
  }

  /** P21, en lo que tiene un aparato cuando no hay otro. Lo que cambia cada gesto se mira con el gesto. */
  const conUnSoloAparato = (m: Momento): void => {
    if (!unSoloAparato) return
    comprobar('P21', 'sale un aviso de otro aparato', () => avisosDeOtroAparato(m, haRecuperado))
    comprobar('P21', 'dos preferidas guardadas en el mismo sitio', () => dosMarcadas(m.crudo))
    comprobar('P21', 'una definición se ve donde nadie la puso', () => dondeNadieLaPuso(diario, m.calculo))
    // El generador no importa sus copias de la versión 1: que no le cambian nada se mira aquí, sin importarlas.
    comprobar('P21', 'su propia copia de la versión 1 le cambia algo', () => lasSuyasDeLaV1(0).flatMap((suya) => loQueLeCambia(m, recienActualizados.get(0)!, suya).flatMap(([motivo, x]) => (motivo === '' ? [x] : []))), 0.2)
  }
  /** Las copias que hizo ese aparato con la versión 1, si ya tiene la 2 y no ha vaciado el glosario. */
  const lasSuyasDeLaV1 = (aparato: number): Crudo[] =>
    recienActualizados.has(aparato) && !vaciados.has(aparato) ? [...copias.values()].filter((c) => c.version === 1 && c.de === aparato && !c.danada).map(crudoDeCopia) : []

  /** Lo que se cumple siempre en un aparato con la versión 2, haya pasado lo que haya pasado. */
  function siempre(m: Momento, sabe: ReadonlySet<number>): void {
    comprobar('P6', 'invariante de la vista', () => [...invariantes(m.calculo), ...circulosMalCortados(m.crudo, m.calculo), ...enlacesDeLasQueNoSeVen(m.crudo, m.calculo)])
    comprobar('PM', 'una marca vieja', () => marcasViejas(m.crudo))
    comprobar('PM', 'su copia no se podría leer', () => loQueNoSePodriaLeer(m.crudo), 0.25)
    comprobar('P6', 'no se ve lo que dicen las reglas', () => loQueNoSigueLasReglas(m))
    comprobar('P6', 'las consultas no contestan lo que se ve', () => loQueContestanMal(m.calculo), 0.25)
    comprobar('P12', 'los avisos no dicen lo que pasa', () => loQueNoSeAvisa(m), 0.5)
    comprobar('P12', 'un aviso no lleva el texto del apartado 8', () => losTextosQueNoSon(m), 0.5)
    comprobar('P7', 'en el limbo', () => enElLimbo(m))
    if (toca('P7b')) for (const h of escondidasSinVaciar(diario, m.crudo, m.calculo)) mal(h.propiedad, h.clase, h.detalle)
    const lasDelDiario = [toca('P16'), toca('P17')]
    if (lasDelDiario.includes(true)) {
      // Si ningún aparato ha trabajado con la versión 1, no se admite ninguna clase.
      for (const h of [...contraElDiario(diario, sabe, m.crudo, m.calculo), ...apuntesContraElDiario(diario, sabe, m.crudo, m.calculo)]) {
        if (!solo || solo === h.propiedad) mal(h.propiedad, h.clase, h.detalle, h.admitida && enV1.size > 0)
      }
    }
    queSeRestaure(m)
    conUnSoloAparato(m)
    comprobar('PV', 'el orden cambia la vista', () => {
      const otra = vista(barajado(az, m.crudo))
      const [a, b] = [retrato(m.calculo), retrato(otra)]
      const deLaVista = enOrden(m.calculo) === enOrden(otra) ? [] : ['cambia algo de lo derivado o de los avisos']
      return distintas(a, b).length > 0 ? [comparados(a, b)] : deLaVista
    })
  }

  function trasGesto(paso: PasoGesto, mundo: Mundo): void {
    const { pedido, antes, ensayo, T, aparato } = paso
    const clase = claseDe(pedido)
    comprobar('P4', clase, () => [...loQueNoLeToca(paso), ...loQueLeFalta(paso)])
    comprobar('P5', clase, () => [...loQueNoQuedo(paso), ...repetirloEscribe(paso)])
    comprobar('P5', 'algo no queda por delante de lo que había', () => loQueNoVaPorDelante(antes.crudo, ensayo.crudo))
    comprobar('P14', 'vaciar cambia lo que se ve vivo', () => loQueCambiaAlVaciar(paso))
    if (pedido.op === 'vaciar') comprobar('P20', 'vaciar no quita lo que la papelera enseñaba, y nada más', () => loQueVaciarCambiaDeMas(antes, ensayo))
    if (unSoloAparato) comprobar('P21', `nadie lo dijo: ${clase}`, () => loQueNadieDijo(paso, haRecuperado))
    comprobar('P15', clase, () => {
      const igual = noEscribeNada(ensayo.escritura) || textoDe(aplicar(antes.crudo, ensayo.escritura, T)) === textoDe(ensayo.crudo)
      return [...(igual ? [] : ['lo que se guarda no es lo ensayado']), ...loQueElEfectoDiceMal(antes, ensayo, ensayo.efecto)]
    })
    comprobar('P15', 'el informe de la unión', () => loQueElInformeDiceMal(paso))
    comprobar('P12', clase, () => sinExplicacion(antes, ensayo))
    comprobar('PM', clase, () => loQueRetrocede(antes.crudo, ensayo.crudo))
    comprobar('P3', clase, () => mundo.aparatos.flatMap((otro, i) => (i === aparato ? [] : loQueCambiaDeMas(antes.crudo, ensayo.crudo, crudoDe(otro)))))
    comprobar('PO', clase, () => {
      const crudo = barajado(az, antes.crudo)
      const otra = ensayar(crudo, vista(crudo), gestoDe(pedido as Exclude<Pedido, { op: 'vaciarGlosario' }>), T, nuevosDe(pedido, paso.n))
      return textoDe(otra.crudo) === textoDe(ensayo.crudo) ? [] : [`con otro orden escribe otra cosa: ${cambiosDe(ensayo.crudo, otra.crudo).map((x) => `${x.tabla}:${x.id}`).join(', ')}`]
    })
    siempre(ensayo, mundo.aparatos[aparato]!.sabe)
    ultimoGesto.set(aparato, paso)
  }

  function trasImportar(paso: PasoImportar, mundo: Mundo): void {
    const { antes, llega, gano, despues, aparato } = paso
    const guardado = textoDe(despues.crudo)
    comprobar('P1', 'no es conmutativa', () => (textoDe(fusionarCrudo(llega, antes.crudo).crudo) === guardado ? [] : ['juntar A con B no da lo mismo que B con A']))
    comprobar('P1', 'no es idempotente', () => (textoDe(fusionarCrudo(despues.crudo, despues.crudo).crudo) === guardado ? [] : ['juntar algo consigo mismo lo cambia']))
    comprobar('P9', 'la segunda vez cambia algo', () => {
      const otra = fusionarCrudo(despues.crudo, llega)
      const gana = [...Object.entries(otra.gano)].flatMap(([que, quien]) => (typeof quien === 'number' ? [] : [...(quien as ReadonlyMap<string, string>)].filter(([, lado]) => lado === 'llega').map(([k]) => `${que} de ${k}`)))
      const deAntes = new Set(despues.calculo.derivado.avisos.map(claveDeAviso))
      const nuevos = vista(otra.crudo).derivado.avisos.filter((a) => !deAntes.has(claveDeAviso(a)))
      return [...(textoDe(otra.crudo) === guardado ? [] : ['cambia lo guardado']), ...gana.map((x) => `dice que gana ${x}`), ...nuevos.map((a) => `repite el aviso ${a.frase}`)]
    })
    comprobar('PM', 'importar', () => [...loQueRetrocede(antes.crudo, despues.crudo), ...loQueRetrocede(llega, despues.crudo)])
    comprobar('P15', 'importar', () => [...loQueElEfectoDiceMal(antes, despues, efectoDe(antes.calculo, despues.calculo)), ...malContado(antes.crudo, llega, despues.crudo, gano)])
    comprobar('P12', 'importar', () => sinExplicacion(antes, despues))
    if (unSoloAparato && paso.copia.version === 2) comprobar('P21', 'importar su propia copia cambia algo', () => loQueCambiaSuPropiaCopia(antes, despues))
    const seVan = lasQueDejanDeVerse(antes.calculo, despues.calculo)
    if (seVan.length > 0) {
      if (unSoloAparato) comprobar('P22', 'con un solo aparato, algo deja de verse', () => seVan.map((ficha) => ficha.join(':')))
      comprobar('P22', 'no se dice lo que deja de verse', () => loQueNoSeNombra(antes.calculo, despues.calculo))
      const otros = mundo.aparatos.filter((_, i) => i !== aparato).map(crudoDe)
      for (const ficha of seVan) comprobar('P22', `no se recupera lo que deja de verse (${ficha[0]})`, () => loQueNoSeRecupera(despues, ficha, otros))
    }
    if (!mundo.aparatos[aparato]!.sabe.has(LE_FALTAN_FILAS) && toca('P14')) {
      const conLoQueLlega = (m: Momento): Momento => conVista(fusionarCrudo(m.crudo, llega).crudo)
      for (const x of ordenesDistintos(conLoQueLlega(vaciada(antes)), vaciada(despues))) mal('P14', 'vaciar e importar no es importar y vaciar', x)
    }
    const gesto = ultimoGesto.get(aparato)
    if (gesto && gesto.ensayo.crudo === antes.crudo && toca('P18')) for (const [clase, detalle] of operarEImportar(gesto, paso)) mal(clase === 'el efecto' ? 'P15' : 'P18', clase, detalle)
    siempre(despues, mundo.aparatos[aparato]!.sabe)
  }

  function trasLaV1(paso: PasoV1): void {
    const anteriores = enV1.get(paso.aparato) ?? []
    if (paso.que === 'actualizar') {
      recienActualizados.set(paso.aparato, paso.despues.crudo)
      comprobar('P8', 'actualizarse cambia lo que se ve', () => comparar(retratoV1(paso.antes), retrato(paso.despues.calculo)), 1)
      comprobar('P8', 'no se guarda como dice el diseño', () => loQueSeConvierteMal(paso.antes, paso.despues.crudo), 1)
      comprobar('P7', 'en el limbo', () => enElLimbo(paso.despues))
      conUnSoloAparato(paso.despues)
      return
    }
    enV1.set(paso.aparato, [...anteriores, paso.despues])
    if (!toca('P8')) return
    const [era, es] = [desdeV1(paso.antes), desdeV1(paso.despues)]
    const laSuya = retratoV1(paso.despues)
    for (const x of comparar(laSuya, retrato(vista(es)))) mal('P8', 'actualizarse cambia lo que se ve', x)
    // Quien se actualizó antes e importa ahora la copia de quien sigue en la 1 ve lo mismo que él. Con dos versiones de una ficha del
    // mismo milisegundo, cada una se queda con la que le toca: el diseño lo admite.
    const otra = retrato(vista(fusionarCrudo(era, es).crudo))
    const empatadas = deEsas(paso, (tabla, id) => {
      const [a, b] = [paso.antes[tabla].get(id), paso.despues[tabla].get(id)]
      return a !== b && a?.actualizadoEn === b?.actualizadoEn
    })
    const reescritas = deEsas(paso, (tabla, id) => tabla === 'definiciones' && laReescribio(paso.antes, paso.despues, id))
    // Con el reloj atrasado, la 1 puede guardar algo con una fecha anterior a la del vaciado que acababa de importar: al juntarlo, vale el vaciado.
    const atrasada = TABLAS.some((tabla) => [...paso.despues[tabla].values()].some((f) => (paso.antes.marcas.get(f.id)?.actualizadoEn ?? 0) > f.actualizadoEn))
    const cambian = distintas(laSuya, otra)
    const motivo = cambian.every((k) => empatadas.has(k)) ? ', por un empate exacto de fechas'
      : cambian.every((k) => empatadas.has(k) || reescritas.has(k)) ? ', porque la reescribió en la papelera al unir su obra'
      : atrasada ? ', porque su reloj iba por detrás de lo que ya había importado' : ''
    for (const x of comparar(laSuya, otra)) mal('P8', `la copia de quien sigue en la 1 se ve de otra manera${motivo}`, x, motivo !== '')
  }

  return {
    fallos,
    mirar(paso, mundo) {
      n = paso.n
      unSoloAparato = mundo.aparatos.length === 1
      copias = mundo.copias
      apuntarPaso(diario, paso)
      if (paso.que === 'gesto' && paso.pedido.op === 'recuperar') haRecuperado = true
      if (paso.que === 'gesto') trasGesto(paso, mundo)
      // Tras una negativa, el aparato sigue como estaba: lo que tiene es lo que había al pedirlo.
      const suyo = mundo.aparatos[paso.aparato]!
      if (paso.que === 'negado' && suyo.version === 2) comprobar('P5', `se niega: ${claseDe(paso.pedido)}`, () => loQueSeNiegaMal(paso.pedido, paso.motivo, suyo))
      if (paso.que === 'importar') trasImportar(paso, mundo)
      if (paso.que === 'gestoV1' || paso.que === 'importarEnV1' || paso.que === 'actualizar') trasLaV1(paso)
      if (paso.que === 'vaciarGlosario') {
        vaciados.add(paso.aparato)
        comprobar('P10', 'queda algo', () => (textoDe(paso.despues.crudo) === textoDe(crudoVacio()) ? [] : ['quedan filas o marcas']))
        comprobar('P10', 'la copia de antes no lo devuelve todo', () => (textoDe(fusionarCrudo(paso.despues.crudo, paso.antes.crudo).crudo) === textoDe(paso.antes.crudo) ? [] : ['no vuelve igual']))
        comprobar('P10', 'borra algo en otros', () =>
          mundo.aparatos.flatMap((otro) => (textoDe(fusionarCrudo(crudoDe(otro), paso.despues.crudo).crudo) === textoDe(crudoDe(otro)) ? [] : ['su copia cambia a otro aparato'])),
        )
      }
    },
    terminar(mundo) {
      n = null
      const crudos = mundo.aparatos.map(crudoDe)
      if (toca('P2')) for (const [clase, detalle] of arbolesDistintos(crudos)) mal('P2', clase, detalle)
      const ultimo = [...ultimoGesto.values()].sort((a, b) => b.n - a.n)[0]
      if (ultimo && toca('P2')) for (const detalle of gestoIntercalado(ultimo, crudos)) mal('P2', 'el gesto intercalado cambia otra cosa', detalle)
      for (const [i, a] of mundo.aparatos.entries()) {
        if (a.version === 1) continue
        queSeRestaure(a)
        const suyas = lasSuyasDeLaV1(i)
        if (suyas.length === 0 || !toca('P8')) continue
        for (const suya of suyas) for (const [motivo, x] of loQueLeCambia(a, recienActualizados.get(i)!, suya)) mal('P8', `su propia copia de la versión 1 le cambia algo${motivo && `, ${motivo}`}`, x, motivo !== '')
      }
      if (solo && solo !== 'P14') return
      // Un mundo entero junto, y vaciado antes o después de juntarlo. Sin copias dañadas: donde faltan filas, la papelera enseña de más.
      if (crudos.length > 1 && ![...mundo.copias.values()].some((c) => c.danada) && toca('P14')) {
        const juntar = (suyos: readonly Crudo[]): Momento => conVista(suyos.reduce((a, b) => fusionarCrudo(a, b).crudo))
        const cadaUno = (vaciar: (m: Momento) => Momento): Momento => vaciada(juntar(crudos.map((c) => vaciar(conVista(c)).crudo)))
        for (const x of ordenesDistintos(cadaUno(vaciada), vaciada(juntar(crudos)))) mal('P14', 'vaciar en todos y juntar no es juntar y vaciar', x)
      }
    },
  }
}

/**
 * Lo que la versión 1 pierde y la 2 no: un aparato manda a la papelera un término, y otro, después, corrige su definición, o la pasa a un
 * término que manda también a la papelera. Si el primero une la obra de la que sale, la escribe otra vez, entera y en la papelera, y al
 * juntarlos en la 1 manda eso. En la 2 cuenta cuándo se fue con su término: lo que hizo el otro es posterior, y se sigue viendo.
 */
function laReescribio(antes: EstadoV1, despues: EstadoV1, definicionId: Id): boolean {
  const [era, es] = [antes.definiciones.get(definicionId), despues.definiciones.get(definicionId)]
  return !!era && typeof es?.borradoEn === 'number' && es.actualizadoEn > es.borradoEn && (era.borradoEn ?? era.actualizadoEn) > es.borradoEn
}

/**
 * Las fichas que cumplen algo, como las nombra el retrato; de una definición, también lo que se ve porque ella se ve: su término y su
 * documento, los de antes y los de después.
 */
function deEsas({ antes, despues }: Pick<PasoV1, 'antes'> & { despues: EstadoV1 }, vale: (tabla: Tabla, id: Id) => boolean): Set<string> {
  return new Set([antes, despues].flatMap((e) => {
    const suyas = TABLAS.flatMap((tabla) => [...e[tabla].keys()].filter((id) => vale(tabla, id)).map((id) => `${tabla}:${id}`))
    const conEllas = [...e.definiciones.values()].filter((d) => vale('definiciones', d.id)).flatMap((d) => {
      const obra = e.obras.get(d.obraId ?? '')
      return [`en:${d.id}~${d.terminoId}`, `terminos:${d.terminoId}`, `obras:${d.obraId}`, `ediciones:${d.edicionId}`, `autores:${obra?.autorId}`, `autores:${obra?.promulgadoPorId}`]
    })
    return [...suyas, ...conEllas]
  }))
}

/**
 * P8. Al final, a un aparato no le cambia nada su propia copia de cuando tenía la versión 1. Salvo por lo que la 1 ya había perdido cuando se
 * actualizó, y la copia trae otra vez: lo que borró de verdad al vaciar, y lo que tenía la misma fecha que otra cosa y no se quedó. Eso también
 * se lo habría cambiado recién actualizado: ahí se sabe qué es. Devuelve cada diferencia con su motivo; sin motivo, es un fallo.
 */
function loQueLeCambia(a: Momento, recienActualizado: Crudo, suya: Crudo): (readonly [motivo: string, detalle: string])[] {
  const con = (llega: Crudo): string[] => comparar(retrato(a.calculo), retrato(vista(fusionarCrudo(a.crudo, llega).crudo)))
  const loDemas = clonar(suya)
  const motivos = new Set<string>()
  for (const { tabla, id } of cambiosDe(recienActualizado, fusionarCrudo(recienActualizado, suya).crudo)) {
    const [suTabla, suId] = tabla === 'enlaces' ? (['definiciones', partirEnlace(id).definicionId] as const) : ([tabla as Tabla, id] as const)
    const [tenia, trae] = [recienActualizado[suTabla].get(suId), suya[suTabla].get(suId)]
    if (tenia && tenia.actualizadoEn !== trae?.actualizadoEn) continue // el término que la definición tenía antes: la vista tiene que quitarlo sola
    motivos.add(tenia ? 'por un empate exacto de fechas' : 'porque ella, al vaciar, lo había borrado de verdad')
    loDemas[tabla].delete(id)
  }
  return [...con(loDemas).map((x) => ['', x] as const), ...(motivos.size > 0 ? con(suya) : []).map((x) => [[...motivos].sort().join(' y '), x] as const)]
}

/** La clase de un fallo en un gesto: lo que se pide y, si es de una tabla, de cuál. */
const claseDe = (pedido: Pedido): string => ('tabla' in pedido ? `${pedido.op} ${pedido.tabla}` : pedido.op)
const conVista = (crudo: Crudo): Momento => ({ crudo, calculo: vista(crudo) })
const comparar = (a: Retrato, b: Retrato): string[] => (distintas(a, b).length > 0 ? [comparados(a, b)] : [])
const nadieCrea = (): Id => {
  throw new Error('Este gesto no tenía que crear nada.')
}
const hacerEn = (m: Momento, gesto: Gesto): Ensayo => ensayar(m.crudo, m.calculo, gesto, fechaMayor(m.crudo) + 1, nadieCrea)

/** Lo guardado, con las filas de cada tabla y las listas de las marcas en otro orden. */
function barajado(az: Azar, c: Crudo): Crudo {
  const tablas = Object.fromEntries(TODAS_LAS_TABLAS.map((t) => [t, new Map(barajar(az, [...filas(c, t)]))])) as unknown as Omit<Crudo, 'clase'>
  const marcas = new Map([...tablas.marcas].map(([id, m]) => [id, m.con ? { ...m, con: Object.fromEntries(barajar(az, Object.entries(m.con))) } : m]))
  return { clase: 'crudo', ...tablas, marcas }
}

/** Lo derivado y los avisos, con las claves en orden: no depende del orden en que estén guardadas las filas. */
function enOrden({ derivado }: Calculo): string {
  const plano = (x: unknown): unknown => (x instanceof Map ? [...x].map(([k, v]) => [k, plano(v)]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)) : x instanceof Set ? [...x].sort() : x)
  return texto(Object.fromEntries(Object.entries(derivado).map(([k, v]) => [k, plano(v)])))
}

// ---------------------------------------------------------------------------
// Las que no tienen archivo propio
// ---------------------------------------------------------------------------

/**
 * P8. La conversión, dicha otra vez: cada ficha tal cual, con su existencia (y viva, si se fue a la papelera con su término o con su obra), y de
 * cada definición, un enlace con su término que dice de cuándo es y que lo dijo la versión 1.
 */
function loQueSeConvierteMal(v1: EstadoV1, crudo: Crudo): string[] {
  const malos: string[] = []
  const exigir = (que: string, es: unknown, debe: unknown): void => void (texto(es) === texto(debe) || malos.push(`${que} es ${texto(es)}, y tenía que ser ${texto(debe)}`))
  const suDueno = (tabla: Tabla, f: object): { borradoEn: number | null } | undefined =>
    tabla === 'definiciones' ? v1.terminos.get((f as { terminoId: Id }).terminoId) : tabla === 'ediciones' ? v1.obras.get((f as { obraId: Id }).obraId) : undefined
  for (const tabla of TABLAS) {
    exigir(`lo que hay en ${tabla}`, [...crudo[tabla].keys()].sort(), [...v1[tabla].keys()].sort())
    for (const f of v1[tabla].values()) {
      const conEl = f.borradoEn !== null && suDueno(tabla, f)?.borradoEn === f.borradoEn
      exigir(`${tabla}:${f.id}`, crudo[tabla].get(f.id), { ...f, existeEn: conEl ? f.borradoEn : f.actualizadoEn, borradoEn: conEl ? null : f.borradoEn })
    }
  }
  exigir('cuántos enlaces hay', crudo.enlaces.size, v1.definiciones.size)
  for (const { id: definicionId, terminoId, creadoEn, actualizadoEn, preferida } of v1.definiciones.values()) {
    const id = `${definicionId}~${terminoId}`
    const nombre = v1.terminos.get(terminoId)?.nombre ?? ''
    exigir(`el enlace ${id}`, crudo.enlaces.get(id), { id, definicionId, terminoId, nombre, actualizadoEn: creadoEn, borradoEn: null, preferida, preferidaEn: 0, segunV1: actualizadoEn })
  }
  return malos
}

/** P7. Cada ficha guardada está en un sitio que se puede decir, y cada apunte puesto en un término vivo se ve. */
function enElLimbo({ crudo, calculo }: Momento): string[] {
  const { visto, derivado: d } = calculo
  const r = retrato(calculo)
  const malos: string[] = []
  const conLoSuyo: Partial<Record<Tabla, { enLaPapelera: ReadonlyMap<Id, unknown>[]; vaciada: ReadonlyMap<Id, unknown> }>> = {
    definiciones: { enLaPapelera: [d.conSuTermino, d.conTerminoVaciado], vaciada: d.vaciadasConSuTermino },
    ediciones: { enLaPapelera: [d.conSuDocumento, d.conDocumentoVaciado], vaciada: d.vaciadasConSuDocumento },
  }
  for (const tabla of TABLAS) {
    for (const id of crudo[tabla].keys()) {
      const [como, se] = [comoEsta(crudo, tabla, id), situacion(r, `${tabla}:${id}`)]
      const conSuyo = conLoSuyo[tabla]
      const bien = {
        viva: () => se === 'viva' || (se === 'papelera' && conSuyo?.enLaPapelera.some((m) => m.has(id))) || (se === 'no se ve' && conSuyo?.vaciada.has(id)),
        papelera: () => se === 'papelera' || se === 'en uso' || (tabla === 'terminos' && se === 'viva'), // el que queda de un círculo
        tapada: () => se === 'no se ve' || se === 'en uso',
        vaciada: () => false,
        ausente: () => false,
      }[como]()
      if (!bien) malos.push(`${tabla}:${id} está guardada ${como} y ${se === 'no se ve' ? 'no se ve' : `se ve ${se}`}`)
      if (visto[tabla].has(id) === visto.marcas.has(id)) malos.push(`${tabla}:${id} ${visto[tabla].has(id) ? 'se ve y consta como vaciada' : 'ni se ve ni consta como vaciada'}`)
    }
  }
  const viva = (tabla: Tabla, id: Id): boolean => comoEsta(crudo, tabla, id) === 'viva' && situacion(r, `${tabla}:${id}`) === 'viva'
  /** El único que puede no verse: el que solo dijo la versión 1, si ella misma dijo después que la definición era de otro término. */
  const yaNoVale = ({ definicionId, terminoId, segunV1, actualizadoEn }: Enlace): boolean => {
    if (segunV1 === undefined || actualizadoEn !== crudo.definiciones.get(definicionId)?.creadoEn) return false
    const manda = (x: Enlace): boolean => x.segunV1 !== undefined && (x.segunV1 > segunV1 || (x.segunV1 === segunV1 && x.terminoId > terminoId))
    return [...crudo.enlaces.values()].some((x) => x.definicionId === definicionId && manda(x))
  }
  for (const l of crudo.enlaces.values()) {
    if (l.borradoEn === null && viva('terminos', l.terminoId) && viva('definiciones', l.definicionId) && !r.has(`en:${l.id}`) && !yaNoVale(l)) malos.push(`el enlace ${l.id} está puesto y no se ve`)
  }
  for (const v of crudo.versiculos.values()) {
    if (v.borradoEn === null && viva('terminos', v.terminoId) && !r.has(`versiculo:${v.terminoId}~${v.libro}.${v.capitulo}.${v.versiculo}`)) malos.push(`el versículo ${v.id} está puesto y no se ve`)
  }
  for (const x of crudo.expresiones.values()) {
    if (x.borradoEn === null && viva('terminos', x.expresionId) && viva('terminos', x.palabraId) && !r.has(`expresion:${x.id}`)) malos.push(`la expresión ${x.id} está puesta y no se ve`)
  }
  for (const x of crudo.familias.values()) {
    if (x.borradoEn === null && viva('terminos', x.a) && viva('terminos', x.b) && !r.get(`familia:${x.a}`)?.split(' ').includes(x.b)) malos.push(`el lazo ${x.id} está puesto y no se ve`)
  }
  return malos
}

/** P5. Pedir dos veces lo mismo: la segunda no escribe nada, o dice que ya no se puede. */
function repetirloEscribe({ pedido, ensayo, T, n }: PasoGesto): string[] {
  if (pedido.op === 'vaciarGlosario') return []
  // Un formulario nuevo guardado otra vez se guarda sobre lo que creó; si su identificador ya estaba usado, cada vez crea otra ficha.
  if (pedido.op === 'crear' && (comoEsta(ensayo.crudo, pedido.tabla, pedido.id) !== 'viva' || seVacioConLoSuyo(ensayo.crudo, pedido.tabla, pedido.id))) return []
  // Si al guardarla ha aparecido en un término «en uso», o ha dejado de verse en uno, el mismo formulario ya no dice lo mismo.
  const formulario = pedido.op === 'crear' || pedido.op === 'corregir' ? pedido : undefined
  if (formulario?.en && texto(terminosDe(retrato(ensayo.calculo), formulario.id).sort()) !== texto(Object.keys(formulario.en).sort())) return []
  try {
    // Con una fecha por encima de todo: la del gesto puede no pasar de lo que no tocó.
    const otra = ensayar(ensayo.crudo, ensayo.calculo, gestoDe(pedido), Math.max(T, fechaMayor(ensayo.crudo)) + 1, nuevosDe(pedido, n))
    return noEscribeNada(otra.escritura) ? [] : [`repetirlo vuelve a escribir: ${cambiosDe(ensayo.crudo, otra.crudo).map((x) => `${x.tabla}:${x.id} (${x.parte})`).join(', ')}`]
  } catch (error) {
    if (esNegativa(error)) return []
    throw error
  }
}

/** P12. Lo que cambia a la vista sin que se haya escrito ni lo explique ninguna regla. */
function sinExplicacion(antes: Momento, despues: Momento): string[] {
  const escritos = new Set(cambiosDe(antes.crudo, despues.crudo).map((x) => `${x.tabla}:${x.id}`))
  const [a, d] = [retrato(antes.calculo), retrato(despues.calculo)]
  return distintas(a, d).flatMap((k) => (porQueCambia(k, antes, despues, escritos) === null ? [comparados(a, d, [k])] : []))
}

/** Las partes de cada registro que hay distintas, con la marca de una ficha junto a su existencia: van juntas. */
const partesDistintas = (a: Crudo, b: Crudo): Set<string> =>
  new Set(cambiosDe(a, b).flatMap(({ tabla, id, parte, antes, despues }) => {
    if (parte !== 'marca') return [`${tabla}:${id} ${parte}`, ...(parte === 'existencia' && tabla !== 'enlaces' ? [`marcas:${id} marca`] : [])]
    return [`marcas:${id} marca`, `${((despues ?? antes) as { tabla: Tabla }).tabla}:${id} existencia`]
  }))

/** P3. Con lo que se ha escrito entre dos fusiones, la segunda da lo mismo que sin ello en todo lo demás. */
function loQueCambiaDeMas(antes: Crudo, despues: Crudo, otro: Crudo): string[] {
  const suyo = partesDistintas(antes, despues)
  const [sin, con] = [fusionarCrudo(antes, otro).crudo, fusionarCrudo(despues, otro).crudo]
  const deMas = [...partesDistintas(sin, con)].filter((k) => !suyo.has(k))
  // Y en lo suyo queda la versión de uno o la del otro, entera.
  const inventado = cambiosDe(despues, con).filter((x) => x.parte !== 'marca' && texto(parteDe(otro, x.tabla, x.id, x.parte)) !== texto(x.despues) && x.parte !== 'preferida')
  return [...deMas.map((k) => `cambia ${k}, que no se había tocado`), ...inventado.map((x) => `${x.tabla}:${x.id} (${x.parte}) no es de ninguno de los dos`)]
}
const parteDe = (c: Crudo, tabla: TablaGuardada, id: string, parte: Parte): object | undefined => {
  const fila = filas(c, tabla).get(id)
  return fila && partesDe(tabla, fila)[parte]
}

/** P15. Lo que la fusión cuenta que ha ganado cada lado es lo que ha pasado. */
function malContado(aqui: Crudo, llega: Crudo, queda: Crudo, gano: PasoImportar['gano']): string[] {
  const malos: string[] = []
  const cuenta = (parte: Parte, tabla: TablaGuardada, id: string): string | undefined => {
    if (parte === 'marca') {
      const m = (llega.marcas.get(id) ?? aqui.marcas.get(id))!
      return gano.marcas.get(`${m.tabla}:${id}`)
    }
    const clave = `${tabla}:${id}` as never
    if (tabla === 'enlaces') return (parte === 'preferida' ? gano.preferidas : gano.apuntes).get(clave)
    return (parte === 'contenido' ? gano.contenido : parte === 'existencia' ? gano.existencia : gano.apuntes).get(clave)
  }
  for (const { tabla, id, parte } of cambiosDe(aqui, queda)) {
    // `segunV1` se queda el mayor de los dos sin que eso sea ganar ni perder; y la marca que desaparece es que su ficha ha vuelto.
    if (parte === 'marca' && !queda.marcas.has(id)) continue
    if (parte === 'preferida' && soloEl(aqui, queda, id)) continue
    if (cuenta(parte, tabla, id) !== 'llega') malos.push(`${tabla}:${id} (${parte}) cambia, y no cuenta que gane lo que llega`)
  }
  return malos
}
const soloEl = (a: Crudo, b: Crudo, id: string): boolean => {
  const [x, y] = [a.enlaces.get(id), b.enlaces.get(id)]
  return Boolean(x && y && x.preferida === y.preferida && x.preferidaEn === y.preferidaEn)
}

const AL_DESHACER_UN_CIRCULO = 'al deshacer un círculo de uniones, una definición se va a la papelera con otro término suyo'

/**
 * P14c. Restaurar algo que se ve en la papelera lo devuelve, con lo que se fue con ello, y no deja de verse nada. Aparte, lo del círculo:
 * si dos aparatos unieron los mismos términos, cada uno en un sentido, al restaurar uno el círculo se deshace, vuelve a valer lo que se
 * quitó en él, y una definición que se veía en el que quedaba puede irse a la papelera con otro término suyo (apartado 12, [31-12 b]).
 */
function loQueNoSeRestaura(m: Momento): { malos: string[]; delCirculo: string[] } {
  const { visto, derivado } = m.calculo
  const a = retrato(m.calculo)
  const malos: string[] = []
  const delCirculo: string[] = []
  for (const tabla of TABLAS) {
    for (const ficha of (visto[tabla] as ReadonlyMap<Id, Registro>).values()) {
      const clave = `${tabla}:${ficha.id}` as const
      if (ficha.borradoEn === null && !derivado.porNecesidad.has(clave)) continue
      let ensayo: Ensayo
      try {
        ensayo = hacerEn(m, restaurar(tabla, ficha.id))
      } catch (error) {
        if (!esNegativa(error)) throw error
        const { obraId = '' } = ficha as { obraId?: Id | null }
        if (tabla !== 'ediciones' || ['viva', 'papelera', 'tapada'].includes(comoEsta(m.crudo, 'obras', obraId ?? ''))) malos.push(`${clave} no se deja restaurar: ${error.message}`)
        continue
      }
      const d = retrato(ensayo.calculo)
      const pedido = { op: 'restaurar', tabla, id: ficha.id } as const
      malos.push(...loQueNoQuedo({ n: 0, suceso: { que: 'gesto', aparato: 0, hora: 0, pedido }, aparato: 0, que: 'gesto', pedido, T: 0, antes: { version: 2, ...m }, ensayo }).map((x) => `al restaurar ${clave}, ${x}`))
      const conEl = tabla === 'terminos' ? [...derivado.conSuTermino, ...derivado.vaciadasConSuTermino].filter(([, suyos]) => suyos.includes(ficha.id)).map(([x]) => `definiciones:${x}`)
        : tabla === 'obras' ? [...derivado.conSuDocumento, ...derivado.vaciadasConSuDocumento].filter(([, suya]) => suya === ficha.id).map(([x]) => `ediciones:${x}`) : []
      malos.push(...conEl.filter((k) => !seVe(d, k)).map((k) => `al restaurar ${clave} no vuelve ${k}`))
      if (tabla === 'terminos') for (const k of conEl) if (!terminosDe(d, k.slice('definiciones:'.length)).includes(ficha.id)) malos.push(`al restaurar ${clave}, ${k} no se ve en él`)
      // Al separar un término unido, lo suyo vuelve a él desde el que quedó: cambia de sitio, no deja de verse. Una que se había devuelto a
      // la vista porque no le quedaba ningún término puede pasar a este. Y lo que se veía «en uso» puede volver a la papelera: con un
      // término vivo, la definición ya no necesita a los otros.
      const seSepara = m.crudo.terminos.get(ficha.id)?.unidoA !== undefined || m.crudo.marcas.get(ficha.id)?.unidoA !== undefined
      const viva = (k: string): boolean => situacion(a, k) === 'viva'
      const cambiaDeSitio = (k: string): boolean => seSepara || derivado.devueltos.has(k.slice('en:'.length))
      const seguia = [...a.keys()].filter((k) => (k.includes('~') ? puntas(k).every(viva) && !cambiaDeSitio(k) : viva(k)))
      const enCirculo = tabla === 'terminos' && circuloDe(m.crudo, ficha.id) !== null
      for (const k of seguia.filter((x) => (x.includes('~') ? !d.has(x) : !seVe(d, x)))) (enCirculo && seVaDiciendolo(k, ensayo) ? delCirculo : malos).push(`al restaurar ${clave} deja de verse ${k}`)
    }
  }
  return { malos, delCirculo }
}

/** No se pierde: es una definición que queda en la papelera, el efecto del gesto la nombra, y restaurarla desde allí la devuelve. */
function seVaDiciendolo(k: string, { crudo, calculo, efecto }: Ensayo): boolean {
  const [tabla, id] = partirClave(k)
  const loDice = efecto.fichas.some((f) => f.tabla === tabla && f.id === id && f.despues === 'papelera')
  return tabla === 'definiciones' && situacion(retrato(calculo), k) === 'papelera' && loDice && seVe(retrato(hacerEn({ crudo, calculo }, restaurar(tabla, id)).calculo), k)
}

/** Las fichas que une un enlace, un versículo o una expresión. */
function puntas(k: string): string[] {
  const [clase, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]
  const [uno, otro] = [id.slice(0, id.lastIndexOf('~')), id.slice(id.lastIndexOf('~') + 1)]
  return clase === 'versiculo' ? [`terminos:${uno}`] : [`${clase === 'en' ? 'definiciones' : 'terminos'}:${uno}`, `terminos:${otro}`]
}

/** P18 y P15. Hacer el gesto antes o después de importar: solo puede cambiar lo que el gesto escribe, y cada cosa con su porqué. */
function operarEImportar({ pedido, antes, ensayo: primero, T, n }: PasoGesto, { llega, despues }: PasoImportar): [string, string][] {
  if (pedido.op === 'vaciarGlosario') return []
  const importado = conVista(fusionarCrudo(antes.crudo, llega).crudo)
  const malos: [string, string][] = []
  let segundo: Momento = importado
  try {
    const ensayo = ensayar(importado.crudo, importado.calculo, gestoDe(pedido), Math.max(T, fechaMayor(importado.crudo) + 1), nuevosDe(pedido, n))
    malos.push(...loQueElEfectoDiceMal(importado, ensayo, ensayo.efecto).map((x): [string, string] => ['el efecto', `tras llegar otra copia, ${x}`]))
    segundo = ensayo
  } catch (error) {
    if (!esNegativa(error)) throw error
  }
  const suyo = new Set([...partesDistintas(antes.crudo, primero.crudo), ...partesDistintas(importado.crudo, segundo.crudo)])
  // Una ficha que se crea con otro identificador, porque el suyo ya está usado, es la misma.
  const deMas = [...partesDistintas(despues.crudo, segundo.crudo)].filter((k) => !suyo.has(k))
  malos.push(...deMas.map((k): [string, string] => ['cambia algo que el gesto no escribe', k]))
  malos.push(...sinExplicacion(despues, segundo).map((x): [string, string] => ['una diferencia sin explicación', x]))
  return malos
}

/** P2. Todos los árboles de fusión de lo que tiene cada aparato dan lo mismo. */
function arbolesDistintos(crudos: readonly Crudo[]): [string, string][] {
  const [uno, ...otros] = arboles(crudos)
  if (!uno) return []
  const [guardado, visto] = [textoDe(uno), retrato(vista(uno))]
  return otros.flatMap((c): [string, string][] => {
    if (textoDe(c) !== guardado) return [['el orden cambia lo guardado', cambiosDe(uno, c).map((x) => `${x.tabla}:${x.id} (${x.parte})`).join(', ')]]
    return comparar(visto, retrato(vista(c))).map((x): [string, string] => ['el orden cambia lo que se ve', x])
  })
}
/** Cada manera de ir juntando de dos en dos. Que A con B sea como B con A ya lo dice P1. */
function arboles(cs: readonly Crudo[]): Crudo[] {
  if (cs.length < 2) return [...cs]
  const [primero, ...resto] = cs
  const todos: Crudo[] = []
  for (let mascara = 0; mascara < 2 ** resto.length - 1; mascara++) {
    const conEl = [primero!, ...resto.filter((_, i) => mascara & (1 << i))]
    const aparte = resto.filter((_, i) => !(mascara & (1 << i)))
    for (const a of arboles(conEl)) for (const b of arboles(aparte)) todos.push(fusionarCrudo(a, b).crudo)
  }
  return todos
}

/** P2. El mismo gesto, con la misma fecha, hecho en cualquier momento mientras llegan las copias: solo puede cambiar lo que escribe. */
function gestoIntercalado({ pedido, aparato, n }: PasoGesto, crudos: readonly Crudo[]): string[] {
  if (pedido.op === 'vaciarGlosario') return []
  const [suyo, otros] = [crudos[aparato]!, crudos.filter((_, i) => i !== aparato)]
  const T = Math.max(...crudos.map(fechaMayor)) + 1
  const escrito = new Set<string>()
  const finales = [0, ...otros.keys()].map((_, puesto) => {
    let c = suyo
    for (const [i, otro] of [...otros, null].entries()) {
      if (i === puesto) c = conElGesto(c, pedido, T, n, escrito)
      if (otro) c = fusionarCrudo(c, otro).crudo
    }
    return c
  })
  return finales.slice(1).flatMap((c) => [...partesDistintas(finales[0]!, c)].filter((k) => !escrito.has(k)).map((k) => `${k}, que ninguno escribe`))
}
function conElGesto(c: Crudo, pedido: Exclude<Pedido, { op: 'vaciarGlosario' }>, T: number, n: number, escrito: Set<string>): Crudo {
  try {
    const ensayo = ensayar(c, vista(c), gestoDe(pedido), T, nuevosDe(pedido, n))
    for (const k of partesDistintas(c, ensayo.crudo)) escrito.add(k)
    return ensayo.crudo
  } catch (error) {
    if (esNegativa(error)) return c
    throw error
  }
}
