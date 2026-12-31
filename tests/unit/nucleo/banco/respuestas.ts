/**
 * Lo que la app pregunta sobre la vista —las consultas, los avisos y el informe de una unión— dice lo que de verdad se ve. Se compara con
 * el retrato, que mira la vista por su cuenta.
 */
import { TABLAS, type Id, type Tabla } from '../../../../src/dominio/tipos'
import { nombreDe } from '../../../../src/datos/nucleo/avisos'
import { crearConsultas } from '../../../../src/datos/nucleo/consultas'
import { informeDeUnion } from '../../../../src/datos/nucleo/informe-union'
import type { Calculo, ClaseDeAviso, Registro } from '../../../../src/datos/nucleo/tipos'
import { comoEsta, texto } from './guardado'
import type { Paso } from './mundo'
import { definicionesDe, retrato, seVe, terminosDe } from './retrato'
import type { Momento } from './sorpresas'

/** P6. Lo que contestan las consultas es lo que se ve. */
export function loQueContestanMal(c: Calculo): string[] {
  const [r, q] = [retrato(c), crearConsultas(c)]
  const malos: string[] = []
  const igual = (que: string, dicho: readonly unknown[], visto: readonly unknown[]): void => {
    const [a, b] = [dicho, visto].map((x) => texto(x.map(texto).sort()))
    if (a !== b) malos.push(`${que}: contesta ${a} y se ve ${b}`)
  }
  const suyos = (prefijo: string): string[] => [...r.keys()].filter((k) => k.startsWith(prefijo)).map((k) => k.slice(prefijo.length))
  const como = (d: Id, t: Id): string => `${d}~${t} ${r.get(`en:${d}~${t}`)}`
  const deEnlace = (l: { definicionId: Id; terminoId: Id; preferida: boolean }): string => `${l.definicionId}~${l.terminoId} ${l.preferida ? 'preferida' : 'sí'}`
  const expresiones = suyos('expresion:').map((k) => [k.slice(0, k.lastIndexOf('~')), k.slice(k.lastIndexOf('~') + 1)] as const)
  const versiculos = suyos('versiculo:').map((k) => ({ termino: k.slice(0, k.lastIndexOf('~')), donde: k.slice(k.lastIndexOf('~') + 1), como: r.get(`versiculo:${k}`) }))

  for (const id of c.visto.terminos.keys()) {
    igual(`las definiciones de ${id}`, q.enlacesDeTermino(id).map(deEnlace), definicionesDe(r, id).map((d) => como(d, id)))
    igual(`la familia de ${id}`, [q.familiaDe(id).join(' ')], [r.get(`familia:${id}`) ?? ''])
    igual(`las expresiones de ${id}`, q.expresionesDe(id), expresiones.filter(([, palabra]) => palabra === id).map(([expresion]) => expresion))
    igual(`las palabras de ${id}`, q.palabrasDe(id), expresiones.filter(([expresion]) => expresion === id).map(([, palabra]) => palabra))
    const suyosDe = q.versiculosDeTermino(id).map((v) => `${v.libro}.${v.capitulo}.${v.versiculo} ${v.otraForma ? 'otra' : 'misma'}`)
    igual(`los versículos de ${id}`, suyosDe, versiculos.filter((v) => v.termino === id).map((v) => `${v.donde} ${v.como}`))
  }
  for (const id of c.visto.definiciones.keys()) {
    if (seVe(r, `definiciones:${id}`)) igual(`los términos de ${id}`, q.enlacesDeDefinicion(id).map(deEnlace), terminosDe(r, id).map((t) => como(id, t)))
  }
  for (const capitulo of [1, 2]) {
    const suyosDe = [...q.terminosDe('lucas', capitulo)].flatMap(([v, ts]) => ts.map((t) => `${t.terminoId} ${v} ${t.otraForma ? 'otra' : 'misma'}`))
    const delCapitulo = versiculos.filter((v) => v.donde.startsWith(`lucas.${capitulo}.`))
    igual(`los términos del capítulo ${capitulo}`, suyosDe, delCapitulo.map((v) => `${v.termino} ${v.donde.slice(`lucas.${capitulo}.`.length)} ${v.como}`))
    igual(`si el capítulo ${capitulo} está terminado`, [q.estaTerminado('lucas', capitulo)], [r.has(`capitulo:lucas.${capitulo}`)])
  }
  return malos
}

/** P12. Lo que se ve de otra manera que como está guardado lleva su aviso, y lo que dice cada aviso es verdad. */
export function loQueNoSeAvisa({ crudo, calculo }: Momento): string[] {
  const { visto, derivado } = calculo
  const r = retrato(calculo)
  const malos: string[] = []
  const hay = (tabla: Tabla, id: Id, ...clases: ClaseDeAviso[]): boolean => derivado.avisos.some((a) => a.tabla === tabla && a.id === id && clases.includes(a.clase))
  const exigir = (si: boolean, tabla: Tabla, id: Id, que: string, ...clases: ClaseDeAviso[]): void => {
    if (si !== hay(tabla, id, ...clases)) malos.push(`${tabla}:${id} ${si ? '' : 'no '}${que}, y ${si ? 'no ' : ''}se avisa (${clases.join(' o ')})`)
  }
  const enPapelera = (tabla: Tabla, id: Id): boolean => comoEsta(crudo, tabla, id) === 'papelera'

  // El de «sin su palabra» es de la definición y nombra en `con` el término que le falta (apartado 8): de ese término, que se ve sin estar
  // vivo, ya se ha dicho por qué, y no lleva otro aviso. Su texto, y que lo lleva cada una, en `losTextosQueNoSon`.
  const sinPalabra = derivado.avisos.filter((a) => a.clase === 'sin-palabra')
  const sinEstarViva = (tabla: Tabla, id: Id): boolean => seVe(r, `${tabla}:${id}`) && comoEsta(crudo, tabla, id) !== 'viva'
  for (const tabla of TABLAS) {
    for (const { id } of visto[tabla].values()) {
      const loDiceUnaSuya = tabla === 'terminos' && sinPalabra.some((a) => a.con.includes(`terminos:${id}`))
      exigir(sinEstarViva(tabla, id) && !loDiceUnaSuya, tabla, id, 'se ve sin estar viva y sin que lo diga una definición suya', 'por-necesidad', 'circulo')
    }
  }
  for (const a of sinPalabra) {
    const [suTermino, ...mas] = a.con.map((c) => (c.startsWith('terminos:') ? c.slice('terminos:'.length) : null))
    if (a.tabla !== 'definiciones' || !suTermino || mas.length > 0) malos.push(`el aviso (sin-palabra) de ${a.tabla}:${a.id} no es de una definición que nombra el término que le falta (${a.con.join(' ')})`)
    else if (!sinEstarViva('terminos', suTermino) || !r.has(`en:${a.id}~${suTermino}`)) malos.push(`se avisa (sin-palabra) de ${a.tabla}:${a.id}, y no se ve en el término recuperado ${suTermino}`)
  }
  /** El término lleva a este, por ser él o por haberse unido a él, y la definición está puesta en él. */
  const puestaEn = (d: Id, t: Id): boolean =>
    [...crudo.enlaces.values()].some((l) => l.definicionId === d && l.borradoEn === null && (l.terminoId === t || derivado.destino.get(l.terminoId) === t))
  for (const d of visto.definiciones.values()) {
    const viva = d.borradoEn === null
    const guardada = crudo.definiciones.get(d.id)
    const tieneEnlaces = [...crudo.enlaces.values()].some((l) => l.definicionId === d.id)
    if (viva) for (const t of terminosDe(r, d.id)) if (tieneEnlaces && !puestaEn(d.id, t)) exigir(true, 'definiciones', d.id, `se ve en ${t} sin estar puesta en él`, 'devuelta')
    exigir(viva && d.obraId === null && Boolean(guardada?.obraId), 'definiciones', d.id, 'tiene una obra que no se ve', 'sin-obra')
    exigir(viva && d.obraId !== null && d.edicionId === null && Boolean(guardada?.edicionId), 'definiciones', d.id, 'tiene una edición que no se ve', 'sin-edicion', 'edicion-de-otra-obra')
    const suyosEnPapelera = [...visto.enlaces.values()].some((l) => l.definicionId === d.id && l.borradoEn === null && enPapelera('terminos', l.terminoId))
    exigir(!viva && comoEsta(crudo, 'definiciones', d.id) === 'viva' && !suyosEnPapelera, 'definiciones', d.id, 'está en la papelera sin ninguno de sus términos', 'termino-vaciado')
  }
  for (const e of visto.ediciones.values()) {
    exigir(e.borradoEn !== null && comoEsta(crudo, 'ediciones', e.id) === 'viva' && !enPapelera('obras', e.obraId), 'ediciones', e.id, 'está en la papelera sin su documento', 'documento-vaciado')
  }
  for (const o of visto.obras.values()) {
    const guardada = crudo.obras.get(o.id)
    exigir(o.borradoEn === null && o.autorId === null && Boolean(guardada?.autorId), 'obras', o.id, 'tiene un autor que no se ve', 'sin-autor')
    exigir(o.borradoEn === null && o.promulgadoPorId === null && Boolean(guardada?.promulgadoPorId), 'obras', o.id, 'tiene un promulgador que no se ve', 'sin-promulgador')
  }
  for (const a of derivado.avisos) {
    if (!visto[a.tabla].has(a.id)) malos.push(`se avisa de ${a.tabla}:${a.id}, que no se ve`)
    if (!/^[A-ZÑ].+[.]$/u.test(a.frase) || /undefined|null|NaN|~/.test(a.frase)) malos.push(`una frase mal hecha: ${a.frase}`)
  }
  return malos
}

const RECUPERADO = 'Término sin nombre (recuperado)'
const COMO_SE_DICE: Record<Tabla, readonly [que: string, o: string]> = {
  terminos: ['El término', 'o'],
  autores: ['El autor', 'o'],
  obras: ['El documento', 'o'],
  ediciones: ['La edición', 'a'],
  definiciones: ['La definición', 'a'],
}

/**
 * P12. Los avisos cuyo texto fija el apartado 8 lo dicen con esas palabras: lo que se ve «en uso» porque lo usa una definición, la
 * definición que se ha quedado sin su palabra, la que está en la papelera con su letrero, la edición de una obra que ya no existe y el
 * término con más de una preferida. Se mira la frase, esté en el aviso de la ficha que esté: el diseño no dice de cuál es. Menos el de «sin su
 * palabra», que sí lo dice: es de la definición y nombra en `con` el término que le falta.
 */
export function losTextosQueNoSon({ crudo, calculo: { visto, derivado } }: Momento): string[] {
  const malos: string[] = []
  const frases = (clase: ClaseDeAviso): string[] => derivado.avisos.filter((a) => a.clase === clase).map((a) => a.frase)
  const exigir = (clase: ClaseDeAviso, frase: string): void => {
    if (!frases(clase).includes(frase)) malos.push(`falta el aviso (${clase}) con su texto: ${frase} Hay: ${frases(clase).join(' | ') || 'ninguno'}`)
  }
  const cita = (id: Id): string => nombreDe(visto, 'definiciones', id)

  for (const [clave, { desde, por }] of derivado.porNecesidad) {
    const tabla = clave.slice(0, clave.indexOf(':')) as Tabla
    const id = clave.slice(clave.indexOf(':') + 1)
    const nombre = nombreDe(visto, tabla, id)
    if (por.circulo.length > 0 || por.definiciones.length === 0) continue
    if (desde === 'recreada' && nombre === RECUPERADO) {
      for (const d of por.definiciones) {
        const frase = `La definición «${cita(d)}» se ha quedado sin su palabra: se enseña en «${RECUPERADO}». Ponle la que le corresponda.`
        const suyo = derivado.avisos.find((a) => a.clase === 'sin-palabra' && a.tabla === 'definiciones' && a.id === d && a.con.includes(clave))
        if (suyo?.frase !== frase) malos.push(`falta el aviso (sin-palabra) de la definición ${d}, que nombre a ${clave}, con su texto: ${frase} Hay: ${frases('sin-palabra').join(' | ') || 'ninguno'}`)
      }
      continue
    }
    // Con varios motivos el diseño no dice cuál se nombra; sin ficha y sin marca nadie la vació: falta en los datos.
    if (por.obras.length + por.ediciones.length + por.apuntes.length > 0 || (desde !== 'papelera' && !crudo.marcas.has(id))) continue
    const [que, o] = COMO_SE_DICE[tabla]
    const donde = desde === 'papelera' ? 'está en la papelera' : 'se vació de la papelera'
    exigir('por-necesidad', `${que} «${nombre}» ${donde}, pero se sigue viendo porque l${o} usa una definición. Restáural${o} si quieres conservarl${o}.`)
  }

  for (const [d, terminos] of derivado.conTerminoVaciado) {
    const nombres = terminos.map((t) => crudo.terminos.get(t)?.nombre ?? '')
    if (nombres.length === 1 && nombres[0]) {
      exigir('termino-vaciado', `La definición «${cita(d)}» se ha quedado sin su palabra, «${nombres[0]}», que se vació de la papelera: está en la papelera.`)
    } else if (!frases('termino-vaciado').some((f) => f.startsWith(`La definición «${cita(d)}» se ha quedado sin su`) && f.endsWith('de la papelera: está en la papelera.') && nombres.every((n) => f.includes(`«${n}»`)))) {
      malos.push(`el letrero de la definición ${d} no dice que sus palabras (${nombres.join(', ')}) se vaciaron de la papelera, y que está en la papelera`)
    }
  }
  for (const [e, obraId] of derivado.conDocumentoVaciado) {
    if (!crudo.marcas.has(obraId)) exigir('documento-vaciado', `La edición «${nombreDe(visto, 'ediciones', e)}» es de un documento que ya no existe: está en la papelera.`)
  }

  const ganadores = new Set(derivado.apagadas.values())
  for (const ganador of ganadores) {
    const deEnlace = (enlace: string): Id => visto.enlaces.get(enlace)?.definicionId ?? enlace.slice(0, enlace.lastIndexOf('~'))
    const [queda, termino] = [deEnlace(ganador), visto.enlaces.get(ganador)?.terminoId ?? ganador.slice(ganador.lastIndexOf('~') + 1)]
    const tambien = [...derivado.apagadas].filter(([, gana]) => gana === ganador).map(([apagada]) => cita(deEnlace(apagada)))
    const principio = `En «${nombreDe(visto, 'terminos', termino)}»`
    const medio = ` hay más de una definición marcada como preferida: se enseña «${cita(queda)}». También: `
    const acepcion = visto.definiciones.get(queda)?.acepcion ?? ''
    const vale = (f: string): boolean => {
      const [antes, despues] = [f.slice(principio.length, f.indexOf(medio)), f.slice(f.indexOf(medio) + medio.length)]
      const nombrados = [...despues.matchAll(/«([^»]*)»/g)].map((m) => m[1]!)
      const deMas = tambien.length - 3
      return f.startsWith(principio) && f.includes(medio) && antes.includes(acepcion) && !f.includes('más reciente') && f.endsWith('.')
        && nombrados.length === Math.min(3, tambien.length) && nombrados.every((n) => tambien.includes(n)) && (deMas > 0) === despues.includes(`y ${deMas} más`)
    }
    if (!frases('preferidas').some(vale)) {
      malos.push(`falta el aviso (preferidas) con su texto: ${principio}${acepcion && ` (con «${acepcion}»)`}${medio}${tambien.slice(0, 3).map((n) => `«${n}»`).join(', ')}${tambien.length > 3 ? ` y ${tambien.length - 3} más` : ''}. Hay: ${frases('preferidas').join(' | ') || 'ninguno'}`)
    }
  }
  return malos
}

/** P15. Los números y los datos que enseña el diálogo de unir son los que cambian. */
export function loQueElInformeDiceMal({ pedido: p, antes, ensayo }: Extract<Paso, { que: 'gesto' }>): string[] {
  if (p.op !== 'unir') return []
  const informe = informeDeUnion(p.tabla, p.queda, p.otros, antes, ensayo)
  const [a, d] = [retrato(antes.calculo), retrato(ensayo.calculo)]
  const usan = (tabla: 'obras' | 'ediciones' | 'definiciones', campos: readonly string[]): number =>
    [...(antes.calculo.visto[tabla] as ReadonlyMap<Id, Registro>).values()].filter((f) => f.borradoEn === null && campos.some((k) => p.otros.includes((f as unknown as Record<string, Id>)[k]!))).length
  const [antesDe, despuesDe] = [antes, ensayo].map((m) => m.calculo.visto[p.tabla].get(p.queda) as unknown as Record<string, unknown>)
  const cambian = Object.keys(antesDe!).filter((k) => !['actualizadoEn', 'existeEn', 'borradoEn', 'unidoA', 'tipos', 'variantes'].includes(k) && texto(antesDe![k]) !== texto(despuesDe![k]))
  const debe = {
    definiciones: p.tabla === 'terminos' ? definicionesDe(d, p.queda).length - definicionesDe(a, p.queda).length : p.tabla === 'obras' ? usan('definiciones', ['obraId']) : 0,
    obras: p.tabla === 'autores' ? usan('obras', ['autorId', 'promulgadoPorId']) : 0,
    ediciones: p.tabla === 'obras' ? usan('ediciones', ['obraId']) : 0,
    aPapelera: p.otros.length,
  }
  const malos = Object.entries(debe).filter(([k, n]) => informe[k as keyof typeof debe] !== n).map(([k, n]) => `dice ${k}: ${informe[k as keyof typeof debe]}, y son ${n}`)
  if (informe.completados.length > 0 !== cambian.length > 0) malos.push(`dice que recibe ${informe.completados.join(', ') || 'nada'}, y recibe ${cambian.join(', ') || 'nada'}`)
  return malos
}
