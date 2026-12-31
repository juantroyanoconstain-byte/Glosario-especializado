/**
 * Lo que tiene que cumplir SIEMPRE el informe de una importación, mirado desde fuera: se compara con el retrato de lo que se veía antes y de lo
 * que se ve después (nucleo/banco/retrato.ts) y con lo guardado, sin usar nada de lo que usa el informe. Devuelve lo que no se cumple.
 */
import { clave } from '../../src/dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import { faltantes, type Problema } from '../../src/dominio/validacion'
import { fuentesDe } from '../../src/datos/estado'
import type { ClaseDeLinea, Informe, Linea } from '../../src/datos/informe'
import { fechaMasAlta } from '../../src/datos/nucleo/crudo'
import { ensayar } from '../../src/datos/nucleo/escritura'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import type { Aviso } from '../../src/datos/nucleo/tipos'
import { CAMPOS, retrato, situacion, terminosDe, type Retrato } from './nucleo/banco/retrato'
import { dondeAcaba } from './nucleo/banco/uniones-segun-las-reglas'

/** Las líneas de lo que se ha perdido de vista, y las que devuelven algo. */
const DE_LO_PERDIDO: ReadonlySet<ClaseDeLinea> = new Set(['no-se-ve', 'papelera', 'vaciada'])
const PUESTO: Record<string, number> = { viva: 3, 'en uso': 2, papelera: 1, 'no se ve': 0 }

interface Momentos {
  antes: Foto
  ahora: Foto
  a: Retrato
  d: Retrato
}

const claveDe = ({ tabla, id }: { tabla: Tabla; id: Id }): string => `${tabla}:${id}`
const nombradasEn = (l: Linea): string[] => [claveDe(l), ...l.con.map(claveDe)]
const puesto = (r: Retrato, clave: string): number => PUESTO[situacion(r, clave)] ?? 0

const momentos = (antes: Foto, ahora: Foto): Momentos => ({ antes, ahora, a: retrato(antes.calculo), d: retrato(ahora.calculo) })

export function loQueElInformeDiceMal(informe: Informe, antes: Foto, ahora: Foto): string[] {
  const m = momentos(antes, ahora)
  return [
    ...loQueSeRepite(informe),
    ...loPerdidoQueCalla(informe, m),
    ...loVueltoQueCalla(informe, m),
    ...losTextosQueCalla(informe, m),
    ...losBorradoresQueCalla(informe, m),
    ...lasPalabrasQueCalla(informe, m),
    ...lasPreferidasQueCalla(informe, m),
    ...losAvisosQueCalla(informe, m),
    ...lasLineasQueNoSonVerdad(informe, m),
  ]
}

const lasLineasQueNoSonVerdad = ({ lineas }: Informe, m: Momentos): string[] =>
  lineas.flatMap((l) => [...loQueNoEsVerdad(l, m), ...loQueNoVuelve(l, m)].map((mal) => `${l.clase} «${l.frase}»: ${mal}`))

/**
 * El mismo informe, repetido cuando ya se ha hecho algo más. No tiene que hablar de lo que ha pasado después, pero lo que dice tiene que seguir
 * siendo verdad, no echarle la culpa a la copia y ser de algo de lo que ya habló; y lo que se perdió al importar, si nunca ha vuelto, sigue en él.
 */
export function loQueRepiteMal(repetido: Informe, primero: Informe, { antes, alImportar, ahora, haVuelto }: { antes: Foto; alImportar: Foto; ahora: Foto; haVuelto: (clave: string) => boolean }): string[] {
  const m = momentos(antes, ahora)
  const entonces = retrato(alImportar.calculo)
  const seNombro = new Set(primero.lineas.flatMap(nombradasEn))
  const nombradas = new Set(repetido.lineas.filter((l) => l.clase === 'unida' || DE_LO_PERDIDO.has(l.clase)).flatMap(nombradasEn))
  const seFue = (k: string, r: Retrato): boolean => (puesto(m.a, k) >= 2 ? puesto(r, k) < 2 : puesto(r, k) < puesto(m.a, k))
  const reabiertos = (r: Retrato): string[] => [...m.a.keys()].filter((k) => k.startsWith('capitulo:') && !r.has(k))
  const debe = reabiertos(entonces).filter((k) => !m.d.has(k)).sort()
  const dice = (repetido.reabiertos?.capitulos ?? []).map((x) => `capitulo:${x.libro}.${x.capitulo}`).sort()
  return [
    ...loQueSeRepite(repetido),
    ...lasLineasQueNoSonVerdad(repetido, m),
    ...repetido.lineas.filter((l) => /\bcopia\b/.test(l.frase)).map((l) => `le echa la culpa a la copia: ${l.frase}`),
    ...repetido.lineas.filter((l) => !nombradasEn(l).some((k) => seNombro.has(k))).map((l) => `no se habló de eso al importar: ${l.frase}`),
    ...fichasDe(m.a).filter((k) => seFue(k, entonces) && seFue(k, m.d) && !haVuelto(k) && !nombradas.has(k)).map((k) => `${k} se fue al importar y no ha vuelto, y ya no lo dice`),
    ...(debe.join() === dice.join() ? [] : [`dice que ya no están terminados ${dice.join(' ')}, y son ${debe.join(' ')}`]),
    ...(repetido.contado.map((x) => x.frase).join() === primero.contado.map((x) => x.frase).join() ? [] : ['no cuenta lo mismo que contó']),
  ]
}

/** Dos fichas se pueden llamar igual, y entonces dos líneas dicen lo mismo: lo que no puede haber es dos de la misma. */
function loQueSeRepite({ lineas }: Informe): string[] {
  const dichas = lineas.map((l) => `${claveDe(l)}: ${l.frase}`)
  return dichas.filter((x, i) => dichas.indexOf(x) !== i).map((x) => `se dice dos veces: ${x}`)
}

const fichasDe = (r: Retrato): string[] => [...r.keys()].filter((k) => TABLAS.some((t) => k.startsWith(`${t}:`)))

/** Todo lo que se veía vivo y ya no se ve, y lo que estaba en la papelera y ya no está ni en ella, sale en una línea; y en una sola. */
function loPerdidoQueCalla({ lineas }: Informe, { a, d }: Momentos): string[] {
  const nombradas = lineas.flatMap((l) => (l.clase === 'unida' ? [claveDe(l)] : DE_LO_PERDIDO.has(l.clase) ? nombradasEn(l) : []))
  return fichasDe(a).flatMap((k) => {
    const seHaIdo = puesto(a, k) >= 2 ? puesto(d, k) < 2 : puesto(d, k) < puesto(a, k)
    const veces = nombradas.filter((x) => x === k).length
    if (seHaIdo && veces === 0) return [`${k} (${situacion(a, k)} → ${situacion(d, k)}) no sale en ninguna línea`]
    return veces > 1 ? [`${k} sale en ${veces} líneas de lo perdido`] : []
  })
}

/** Todo lo que vuelve a verse, y no es nuevo, también. */
function loVueltoQueCalla({ lineas }: Informe, { a, d, antes }: Momentos): string[] {
  const nombradas = new Set(lineas.flatMap(nombradasEn))
  const seConocia = (k: string): boolean => {
    const [tabla, id] = [k.slice(0, k.indexOf(':')) as Tabla, k.slice(k.indexOf(':') + 1)]
    return antes.crudo[tabla].has(id) || antes.crudo.marcas.get(id)?.tabla === tabla
  }
  return fichasDe(d)
    .filter((k) => puesto(d, k) >= 2 && puesto(a, k) < 2 && seConocia(k) && !nombradas.has(k))
    .map((k) => `${k} ha vuelto (${situacion(a, k)} → ${situacion(d, k)}), y no se dice`)
}

const lineasDe = ({ lineas }: Informe, clase: ClaseDeLinea): Linea[] => lineas.filter((l) => l.clase === clase)

/** Los datos que apuntan a otra ficha: pueden cambiar porque ella se ha unido a otra, y entonces lo dice la línea de la unión. */
const APUNTAN_A: Record<string, Tabla> = { obraId: 'obras', edicionId: 'ediciones', autorId: 'autores', promulgadoPorId: 'autores' }
/** Lo que decía un dato y ya no dice: vacío, sin elegir o con algo más en una lista, no se ha perdido nada. */
function seHaPerdido(antes: unknown, ahora: unknown): boolean {
  if (JSON.stringify(antes) === JSON.stringify(ahora) || ['', 'sin', 'sin-verificar', null, undefined].includes(antes as string)) return false
  return !Array.isArray(antes) || antes.some((x) => !(ahora as unknown[]).includes(x))
}

/** Como se lee o, si ya no se ve, como se leería al devolverla. */
function comoSeLlama({ crudo, calculo }: Foto, tabla: Tabla, id: Id): string {
  const f = (calculo.visto[tabla].get(id) ?? crudo[tabla].get(id)) as Partial<Record<'nombre' | 'titulo' | 'traductor' | 'editorial', string>> | undefined
  return f?.nombre ?? (f?.titulo || f?.traductor || f?.editorial || '')
}

/** Todo lo que decía una ficha y ya no dice sale en su línea, y lo que estaba escrito, entero. */
function losTextosQueCalla(informe: Informe, { antes, ahora }: Momentos): string[] {
  const suya = new Map(lineasDe(informe, 'sustituida').map((l) => [claveDe(l), l]))
  const unidas = new Set(informe.lineas.filter((l) => l.frase.includes(' se ha unido a ')).map(claveDe))
  return TABLAS.flatMap((tabla) =>
    [...antes.calculo.visto[tabla].values()].flatMap((ficha) => {
      const [era, es] = [antes.crudo[tabla].get(ficha.id), ahora.crudo[tabla].get(ficha.id)]
      if (!era || !es) return []
      const [veia, guardaba, guarda] = [ficha, era, es].map((f) => f as unknown as Record<string, unknown>)
      return CAMPOS[tabla].flatMap((campo) => {
        const valor = veia![campo]
        if (!seHaPerdido(valor, guarda![campo]) || JSON.stringify(guardaba![campo]) === JSON.stringify(guarda![campo])) return []
        const texto = suya.get(`${tabla}:${ficha.id}`)?.textos.find((t) => t.campo === campo)
        const deOtra = APUNTAN_A[campo]
        if (deOtra) {
          // Si la otra se llama igual, se lee lo mismo; y si se ha unido a ella, lo dice su línea.
          const [era, es] = [comoSeLlama(antes, deOtra, String(valor)), comoSeLlama(ahora, deOtra, String(guarda![campo]))]
          return texto || era === es || unidas.has(`${deOtra}:${String(valor)}`) ? [] : [`no dice que ha cambiado ${campo} de ${tabla}:${ficha.id}`]
        }
        const entero = Array.isArray(valor) ? valor.join('\n') : typeof valor === 'string' && !/^(clase|estado|fecha)/.test(campo) ? valor : (texto?.antes ?? '')
        return texto?.antes === entero && entero !== '' ? [] : [`no da entero lo que decía ${campo} en ${tabla}:${ficha.id}: «${String(valor)}»`]
      })
    }),
  )
}

const loQueLeFalta = ({ calculo }: Foto, id: Id): Problema[] | null => {
  const d = calculo.visto.definiciones.get(id)
  return d?.borradoEn === null ? faltantes(d, fuentesDe(calculo.visto)) : null
}
const pasaABorradores = ({ antes, ahora }: Momentos, id: Id): boolean => loQueLeFalta(antes, id)?.length === 0 && (loQueLeFalta(ahora, id)?.length ?? 0) > 0

/** Cada definición que estaba documentada y ya no lo está sale en una línea, y solo en una. */
function losBorradoresQueCalla(informe: Informe, m: Momentos): string[] {
  const nombradas = lineasDe(informe, 'borradores').flatMap(nombradasEn)
  return [...m.ahora.calculo.visto.definiciones.keys()].flatMap((id) => {
    const veces = nombradas.filter((k) => k === `definiciones:${id}`).length
    return veces === (pasaABorradores(m, id) ? 1 : 0) ? [] : [`la definición ${id} sale ${veces} veces entre las que han pasado a Borradores`]
  })
}

const enlacesDe = (r: Retrato): string[] => [...r.keys()].filter((k) => k.startsWith('en:'))

/** Si una definición ya no está en un término, y los dos se siguen viendo, se dice: porque se quitó, o porque el suyo se ha separado. */
function lasPalabrasQueCalla(informe: Informe, { a, d }: Momentos): string[] {
  const dichas = new Set(lineasDe(informe, 'palabras').flatMap((l) => l.con.map((t) => `en:${l.id}~${t.id}`)))
  const conElSeparado = new Set(lineasDe(informe, 'separada').flatMap((l) => l.con.map((f) => f.id)))
  return enlacesDe(a).flatMap((k) => {
    const [definicion = '', termino = ''] = k.slice(3).split('~')
    const seFue = !d.has(k) && puesto(d, `definiciones:${definicion}`) >= 2 && puesto(d, `terminos:${termino}`) >= 2
    return seFue && !dichas.has(k) && !conElSeparado.has(definicion) ? [`no dice que ${definicion} ya no está en ${termino}`] : []
  })
}

/** Si la preferida de un término ya no lo es, y sigue ahí con su acepción, se dice: en su línea, o en el aviso de que hay más de una marcada. */
function lasPreferidasQueCalla(informe: Informe, { a, d, antes, ahora }: Momentos): string[] {
  const dichas = new Set([...lineasDe(informe, 'preferida'), ...lineasDe(informe, 'aviso')].filter((l) => l.tabla === 'terminos').flatMap((l) => l.con.map((f) => `en:${f.id}~${l.id}`)))
  const acepcion = ({ calculo }: Foto, id: Id): string => clave(calculo.visto.definiciones.get(id)?.acepcion ?? '')
  return enlacesDe(a).flatMap((k) => {
    const definicion = k.slice(3, k.indexOf('~'))
    const yaNoLoEs = a.get(k) === 'preferida' && d.get(k) === 'sí' && acepcion(antes, definicion) === acepcion(ahora, definicion)
    return yaNoLoEs && !dichas.has(k) ? [`no dice que ${k} ya no es la preferida`] : []
  })
}

/** Todo lo que hay que decir de lo que se ve, y no se decía antes de importar, lo dice alguna línea: la pantalla no tiene que ponerlo aparte. */
function losAvisosQueCalla({ lineas }: Informe, { antes, ahora }: Momentos): string[] {
  const elMismo = (x: Aviso): string[] => [`${x.id} ${x.frase}`, [x.clase, x.tabla, x.id, ...x.con].join(' ')]
  const seDecia = new Set(antes.calculo.derivado.avisos.flatMap(elMismo))
  const seHanIdoConOtra = new Set(lineas.filter((l) => DE_LO_PERDIDO.has(l.clase)).flatMap((l) => l.con.map(claveDe)))
  return ahora.calculo.derivado.avisos
    .filter((x) => !elMismo(x).some((como) => seDecia.has(como)) && !lineas.some((l) => l.frase.includes(x.frase)))
    .filter((x) => !(['termino-vaciado', 'documento-vaciado'].includes(x.clase) && seHanIdoConOtra.has(`${x.tabla}:${x.id}`)))
    .map((x) => `calla el aviso ${x.clase} de ${x.id}: «${x.frase}»`)
}

/** Lo que dice esa línea y no ha pasado. */
function loQueNoEsVerdad(l: Linea, m: Momentos): string[] {
  const { a, d } = m
  const malos = [l, ...l.con].filter((f) => f.donde !== situacion(d, claveDe(f))).map((f) => `dice que ${claveDe(f)} está «${f.donde}», y está «${situacion(d, claveDe(f))}»`)
  if (!l.frase.includes(l.nombre)) malos.push(`no la nombra: «${l.nombre}»`)
  if (/undefined|null|NaN|«»|\s\s/.test(l.frase)) malos.push('la frase está a medias')
  return [...malos, ...loSuyo(l, m, a, d)]
}

function loSuyo(l: Linea, { antes, ahora }: Momentos, a: Retrato, d: Retrato): string[] {
  const malos: string[] = []
  switch (l.clase) {
    case 'no-se-ve':
    case 'papelera':
    case 'vaciada': {
      for (const k of nombradasEn(l)) {
        // La causa se puede seguir viendo, porque algo la usa, y también puede ser una que ya no estaba: lo que se ha ido es lo suyo.
        if (k === claveDe(l) && l.con.length > 0) continue
        if (puesto(d, k) >= puesto(a, k)) malos.push(`${k} no se ha perdido: ${situacion(a, k)} → ${situacion(d, k)}`)
      }
      const seVeian = nombradasEn(l).some((k) => puesto(a, k) >= 2)
      if (seVeian === (l.clase === 'vaciada')) malos.push('no es de esa clase')
      break
    }
    case 'unida':
      for (const f of l.con) if (!d.has(claveDe(f)) || puesto(d, claveDe(f)) < 2) malos.push(`${claveDe(f)} no se ve en el otro`)
      if (l.tabla === 'terminos' && dondeAcaba(ahora.crudo, l.id) === l.id) malos.push('no está unido a ninguno')
      if (l.tabla === 'terminos' && dondeAcaba(ahora.crudo, l.id) === dondeAcaba(antes.crudo, l.id)) malos.push('ya estaba unido a ese')
      if (l.tabla === 'terminos' ? d.get(claveDe(l))?.startsWith('papelera') === false : situacion(d, claveDe(l)) === 'viva') malos.push('se sigue viendo aparte')
      break
    case 'separada': {
      const otro = dondeAcaba(antes.crudo, l.id)
      if (otro === l.id || dondeAcaba(ahora.crudo, l.id) !== l.id) malos.push('no estaba unido, o lo sigue estando')
      for (const f of l.con) if (!a.has(`en:${f.id}~${otro}`) || !d.has(`en:${f.id}~${l.id}`)) malos.push(`${claveDe(f)} no se veía en el otro, o no se ve en él`)
      break
    }
    case 'vuelve':
      for (const k of nombradasEn(l)) if (puesto(d, k) <= puesto(a, k)) malos.push(`${k} no ha vuelto: ${situacion(a, k)} → ${situacion(d, k)}`)
      break
    case 'sustituida': {
      const [era, es] = [antes, ahora].map(({ crudo }) => crudo[l.tabla].get(l.id) as unknown as Record<string, unknown> | undefined)
      if (l.textos.length === 0) malos.push('no dice qué ha cambiado')
      for (const { campo, antes: decia, despues: dice } of l.textos) {
        if (decia === dice) malos.push(`${campo} dice lo mismo que antes`)
        if (JSON.stringify(era?.[campo]) === JSON.stringify(es?.[campo])) malos.push(`${campo} no ha cambiado`)
        const enElla = ahora.calculo.visto[l.tabla].get(l.id) as unknown as Record<string, unknown> | undefined
        if (typeof enElla?.[campo] === 'string' && !APUNTAN_A[campo] && !/^(clase|estado|fecha)/.test(campo) && enElla[campo] !== dice) malos.push(`${campo} no dice eso ahora: «${dice}»`)
      }
      if (!l.textos.some((t) => t.antes !== '')) malos.push('no se ha perdido nada de lo que decía')
      break
    }
    case 'borradores':
      for (const f of l.con.length > 0 ? l.con : [l]) {
        if (JSON.stringify(loQueLeFalta(ahora, f.id)) !== JSON.stringify(l.faltan)) malos.push(`a ${claveDe(f)} no le falta eso`)
        if (l.con.length > 0 && ahora.calculo.visto.definiciones.get(f.id)?.obraId !== l.id) malos.push(`${claveDe(f)} no es de ese documento`)
      }
      break
    case 'palabras':
      for (const t of l.con) if (!a.has(`en:${l.id}~${t.id}`) || d.has(`en:${l.id}~${t.id}`)) malos.push(`no ha dejado de estar en ${t.id}`)
      for (const t of terminosDe(d, l.id)) if (!l.frase.includes(`«${ahora.calculo.visto.terminos.get(t)!.nombre}»`)) malos.push(`no dice que está en ${t}`)
      break
    case 'preferida': {
      const lasDe = (r: Retrato) => l.con.filter((f) => r.get(`en:${f.id}~${l.id}`) === 'preferida').map((f) => f.id)
      const [eran, son] = [lasDe(a), lasDe(d)]
      if (puesto(a, claveDe(l)) < 2 || puesto(d, claveDe(l)) < 2) malos.push('es de un término que no se veía o que no se ve')
      if (eran.join() === son.join()) malos.push(`no ha cambiado: ${eran.join()} → ${son.join()}`)
      break
    }
    case 'aviso':
      if (!ahora.calculo.derivado.avisos.some((x) => x.frase === l.frase)) malos.push('no es un aviso de los de ahora')
      if (antes.calculo.derivado.avisos.some((x) => x.id === l.id && x.frase === l.frase)) malos.push('ya se decía antes')
      break
  }
  return malos
}

/** «Recuperar» en una línea de lo perdido devuelve la causa y todo lo que se fue con ella. Si no se ofrece, es que no queda nada guardado. */
function loQueNoVuelve(l: Linea, { ahora }: Momentos): string[] {
  const seOfrece = DE_LO_PERDIDO.has(l.clase) || l.clase === 'unida' || (l.clase === 'aviso' && l.donde === 'en uso' && /Restáural[oa] si quieres/.test(l.frase))
  if (!l.recuperar) return seOfrece && ahora.crudo[l.tabla].has(l.id) && l.tabla !== 'ediciones' ? ['queda guardada, y no se ofrece devolverla'] : []
  try {
    const { calculo } = ensayar(ahora.crudo, ahora.calculo, l.recuperar, fechaMasAlta(ahora.crudo) + 1, () => {
      throw new Error('Recuperar no crea nada.')
    })
    const r = retrato(calculo)
    const debenVolver = DE_LO_PERDIDO.has(l.clase) ? nombradasEn(l) : [claveDe(l)]
    return debenVolver.filter((k) => puesto(r, k) < 2).map((k) => `al recuperar, ${k} se queda «${situacion(r, k)}»`)
  } catch (error) {
    return [`al recuperar, ${String(error)}`]
  }
}
