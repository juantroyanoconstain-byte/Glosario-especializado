/**
 * Lo que las pantallas preguntan a los datos: qué está documentado y qué a medias, la A–Z, los dos datos de cada término, lo pendiente…
 *
 * - Se pregunta a lo que se ve: lo que está «en la papelera, pero en uso» cuenta como lo demás, y lo que solo está en la papelera, no.
 * - En qué términos está una definición, y en cuál es la preferida, no lo dice ella, sino sus enlaces; y puede estar en varios. Eso, las
 *   familias y los versículos lo contestan las `Consultas` del núcleo: aquí no se repiten sus reglas.
 * - Cada cosa se calcula la primera vez que hace falta, y una sola vez mientras los datos no cambien. Lo que se entrega es de todas las
 *   pantallas: se lee, no se ordena ni se cambia.
 */
import type { IdLibro } from '../dominio/biblia/libros'
import { crearCitasRepetidas, type BuscarCita } from '../dominio/cita-repetida'
import { datosDeTermino, type CuentaDefiniciones, type DatosTermino } from '../dominio/datos-termino'
import { crearFamilias, type Familias } from '../dominio/familias'
import { esFechaISO, fechaLarga, hoyISO, valorOrden } from '../dominio/fechas'
import { comparar, slug } from '../dominio/normalizar'
import { crearParecidos, type BuscarParecidos } from '../dominio/parecidos'
import type { Definicion, Id, Listas, Tabla, Termino } from '../dominio/tipos'
import { autorDe, faltantes, fechaEfectiva, type Problema } from '../dominio/validacion'
import { fuentesDe, vivos } from '../datos/estado'
import { crearConsultas, type Consultas } from '../datos/nucleo/consultas'
import { claveDeFicha, porTexto } from '../datos/nucleo/crudo'
import type { Aviso, Calculo } from '../datos/nucleo/tipos'
import { agrupar } from '../datos/nucleo/vista-comun'
import type { Plan, Repositorio } from '../datos/repositorio'
import type { Ruta } from './rutas'

/**
 * De dónde se lee. Es el repositorio; o, con `{ foto }`, otra foto de los datos: con la de un ensayo (`plan.despues`) se pregunta cómo
 * quedaría todo antes de hacerlo.
 */
export type ConFoto = Pick<Repositorio, 'foto'>

/** Lo que se calcula de una foto de los datos, una vez. Al guardar un ajuste, la foto sigue siendo la misma. */
function porFoto<T extends object>(calcular: (repo: ConFoto) => T): (repo: ConFoto) => T {
  const hechos = new WeakMap<Calculo, T>()
  return ({ foto }) => {
    let hecho = hechos.get(foto.calculo)
    // Se le da la foto, no el repositorio: lo que se quede guardado aquí no puede mirar después otros datos.
    if (!hecho) hechos.set(foto.calculo, (hecho = calcular({ foto })))
    return hecho
  }
}

const siSeVe = <F extends { borradoEn: number | null }>(ficha: F | undefined): F | undefined => (ficha?.borradoEn === null ? ficha : undefined)

/** Como en un diccionario español. Dos que solo cambian en las tildes o en las mayúsculas, siempre en el mismo orden. */
const porNombre = (a: Termino, b: Termino): number => comparar(a.nombre, b.nombre) || a.creadoEn - b.creadoEn || porTexto(a.id, b.id)

// ---------------------------------------------------------------------------
// Quién está con quién. Aquí, por su nombre; las del núcleo van por identificador.
// ---------------------------------------------------------------------------

/** Las del núcleo: enlaces, versículos, capítulos terminados… */
export const consultas = porFoto(({ foto }): Consultas => crearConsultas(foto.calculo))

const terminosDeLaAaLaZ = (ids: readonly Id[], { foto }: ConFoto): Termino[] =>
  ids.flatMap((id) => foto.calculo.visto.terminos.get(id) ?? []).sort(porNombre)

/** Los términos de una definición: al menos uno, si se ve. De una que está en la papelera, los que tenía. */
export const terminosDeDefinicion = (definicionId: Id, repo: ConFoto): Termino[] =>
  terminosDeLaAaLaZ(consultas(repo).enlacesDeDefinicion(definicionId).map((l) => l.terminoId), repo)

/** Los demás de su familia. */
export const familiaDe = (terminoId: Id, repo: ConFoto): Termino[] => terminosDeLaAaLaZ(consultas(repo).familiaDe(terminoId), repo)

/** Las expresiones en las que está una palabra. */
export const expresionesDe = (palabraId: Id, repo: ConFoto): Termino[] => terminosDeLaAaLaZ(consultas(repo).expresionesDe(palabraId), repo)

/** Las definiciones preferidas de un término: como mucho, una por acepción. La misma puede no serlo en otro. */
export const preferidasDe = (terminoId: Id, repo: ConFoto): ReadonlySet<Id> =>
  new Set(consultas(repo).enlacesDeTermino(terminoId).filter((l) => l.preferida).map((l) => l.definicionId))

export interface EnVersiculo {
  termino: Termino
  /** No está tal cual en el versículo, sino en otra forma. */
  otraForma: boolean
}

/** Los términos de cada versículo de un capítulo. Solo vienen los versículos que tienen alguno. */
export function terminosDe(libro: IdLibro, capitulo: number, repo: ConFoto): Map<string, EnVersiculo[]> {
  const { terminos } = repo.foto.calculo.visto
  const porVersiculo = new Map<string, EnVersiculo[]>()
  for (const [versiculo, suyos] of consultas(repo).terminosDe(libro, capitulo)) {
    const conSuFicha = suyos.flatMap(({ terminoId, otraForma }): EnVersiculo[] => {
      const termino = terminos.get(terminoId)
      return termino ? [{ termino, otraForma }] : []
    })
    porVersiculo.set(versiculo, conSuFicha.sort((a, b) => porNombre(a.termino, b.termino)))
  }
  return porVersiculo
}

/** Familias y expresiones: las casillas de una definición, «De su familia», y qué pasaría al unir, sacar o cambiar un nombre. */
export const familias = porFoto((repo): Familias => {
  const { visto, derivado } = repo.foto.calculo
  return crearFamilias(consultas(repo), (id) => {
    const t = siSeVe(visto.terminos.get(id))
    return t && { nombre: t.nombre, enUso: derivado.porNecesidad.has(claveDeFicha('terminos', id)) }
  })
})

/** Lo que hay que decir de cada ficha, con la frase ya escrita: que se sigue viendo aunque está en la papelera, que tiene dos preferidas… */
const porFicha = porFoto(({ foto }) => agrupar(foto.calculo.derivado.avisos, (a) => claveDeFicha(a.tabla, a.id)))

export const avisosDe = (tabla: Tabla, id: Id, repo: ConFoto): readonly Aviso[] => porFicha(repo).get(claveDeFicha(tabla, id)) ?? []

// ---------------------------------------------------------------------------
// Qué está documentado
// ---------------------------------------------------------------------------

/** Una definición a la que le falta algo para estar documentada. */
export interface Borrador {
  definicion: Definicion
  faltan: Problema[]
  /** Los términos en los que está. */
  terminos: readonly Termino[]
}

/** Las listas de términos van siempre de la A a la Z. */
export interface Indice {
  /** Todos los que se ven. */
  terminos: readonly Termino[]
  /** Los que tienen al menos una definición documentada. */
  terminosIndice: readonly Termino[]
  /** Los que no tienen ninguna definición (ni documentada ni en borrador). */
  terminosSinDefiniciones: readonly Termino[]
  /** Definiciones documentadas por término, ya ordenadas (preferida primero y luego cronológico). La misma puede estar en varios. */
  documentadasPor: ReadonlyMap<Id, readonly Definicion[]>
  /** Las documentadas, cada una una vez: para contarlas o recorrerlas. Van por sus términos. */
  documentadas: ReadonlyMap<Id, Definicion>
  /** Las que aún no están documentadas, cada una una vez: por su primer término y, dentro de él, la última que se tocó, primero. */
  borradores: readonly Borrador[]
  /** Las mismas, por término (los que no tienen ninguna no están). */
  borradoresPor: ReadonlyMap<Id, readonly Borrador[]>
  /** Los que llevan a cada enlace. Son varios si sus nombres se escriben casi igual. */
  porSlug: ReadonlyMap<string, readonly Termino[]>
}

/** Definiciones de un término en el orden de su ficha: su preferida, y luego por fecha. */
export function ordenarDefiniciones(defs: readonly Definicion[], terminoId: Id, repo: ConFoto, inverso = false): Definicion[] {
  const f = fuentesDe(repo.foto.calculo.visto)
  const preferidas = preferidasDe(terminoId, repo)
  const clave = (d: Definicion) => valorOrden(fechaEfectiva(d, f))
  return [...defs].sort((a, b) => {
    if (preferidas.has(a.id) !== preferidas.has(b.id)) return preferidas.has(a.id) ? -1 : 1
    const fa = clave(a)
    const fb = clave(b)
    if (fa !== fb) {
      // Las fechas desconocidas van siempre al final, también en orden inverso.
      if (fa === Number.POSITIVE_INFINITY) return 1
      if (fb === Number.POSITIVE_INFINITY) return -1
      return inverso ? fb - fa : fa - fb
    }
    const porAutor = comparar(autorDe(a, f)?.nombre ?? '', autorDe(b, f)?.nombre ?? '')
    return porAutor || a.creadoEn - b.creadoEn || porTexto(a.id, b.id)
  })
}

export const indice = porFoto((repo): Indice => {
  const { visto } = repo.foto.calculo
  const f = fuentesDe(visto)
  const terminos = vivos(visto, 'terminos').sort(porNombre)
  const lugar = new Map(terminos.map((t, n) => [t.id, n]))

  const borradores = vivos(visto, 'definiciones').flatMap((definicion): Borrador[] => {
    const faltan = faltantes(definicion, f)
    return faltan.length === 0 ? [] : [{ definicion, faltan, terminos: terminosDeDefinicion(definicion.id, repo) }]
  })
  const suPrimero = (b: Borrador) => lugar.get(b.terminos[0]?.id ?? '') ?? terminos.length
  // Cambiarla o sacarla de la papelera: lo último.
  const seToco = ({ definicion: d }: Borrador) => Math.max(d.actualizadoEn, d.existeEn)
  borradores.sort((a, b) => suPrimero(a) - suPrimero(b) || seToco(b) - seToco(a) || porTexto(a.definicion.id, b.definicion.id))
  const aMedias = new Set(borradores.map((b) => b.definicion.id))
  const deCadaUno = borradores.flatMap((borrador) => borrador.terminos.map((t) => ({ terminoId: t.id, borrador })))
  const borradoresPor = new Map([...agrupar(deCadaUno, (x) => x.terminoId)].map(([id, suyos]) => [id, suyos.map((x) => x.borrador)]))

  const documentadasPor = new Map<Id, Definicion[]>()
  const documentadas = new Map<Id, Definicion>()
  for (const { id } of terminos) {
    const suyas = consultas(repo).enlacesDeTermino(id).flatMap((l) => (aMedias.has(l.definicionId) ? [] : (visto.definiciones.get(l.definicionId) ?? [])))
    if (suyas.length === 0) continue
    const ordenadas = ordenarDefiniciones(suyas, id, repo)
    documentadasPor.set(id, ordenadas)
    for (const d of ordenadas) documentadas.set(d.id, d)
  }

  return {
    terminos,
    terminosIndice: terminos.filter((t) => documentadasPor.has(t.id)),
    terminosSinDefiniciones: terminos.filter((t) => !documentadasPor.has(t.id) && !borradoresPor.has(t.id)),
    documentadasPor,
    documentadas,
    borradores,
    borradoresPor,
    porSlug: agrupar(terminos, (t) => slug(t.nombre)),
  }
})

/** Lo pendiente en «Borradores»: definiciones incompletas y términos sin ninguna definición (cada cosa una sola vez). */
export function cuentaPendientes(ind: Indice): number {
  return ind.borradores.length + ind.terminosSinDefiniciones.length
}

const contar = porFoto((repo) => {
  const { documentadas } = indice(repo)
  return familias(repo).contar((definicionId) => documentadas.has(definicionId))
})

/** Cuántas definiciones tiene un término, y de qué clase; y cuántas documentadas tienen solo los demás de su familia. */
export const cuentaDe = (t: Termino, repo: ConFoto): CuentaDefiniciones => contar(repo)(t.id)

/** Los dos datos que un término enseña siempre, con las palabras de toda la app. */
export const datosDe = (terminoId: Id, repo: ConFoto): DatosTermino => datosDeTermino(contar(repo)(terminoId))

/** Los términos que aún no tienen ninguna definición documentada (los que solo tienen borradores, también), de la A a la Z. */
export const terminosQueFaltan = porFoto((repo): readonly Termino[] => {
  const { terminos, documentadasPor } = indice(repo)
  return terminos.filter((t) => !documentadasPor.has(t.id))
})

/** Los definidos y, con ellos, esos otros: todos de la A a la Z. */
export function terminosDefinidosY(otros: readonly Termino[], repo: ConFoto): readonly Termino[] {
  const { terminosIndice } = indice(repo)
  // Son dos listas ya ordenadas: ordenarlas juntas cuesta poco más que recorrerlas.
  return otros.length ? [...terminosIndice, ...otros].sort(porNombre) : terminosIndice
}

/** Los términos que con ese cambio se quedan sin ninguna definición documentada, y siguen ahí: para avisar antes de hacerlo. */
export function dejanDeEstarDefinidos({ antes, despues }: Pick<Plan, 'antes' | 'despues'>): Termino[] {
  const { documentadasPor } = indice({ foto: despues })
  const siSigue = (id: Id) => siSeVe(despues.calculo.visto.terminos.get(id))
  return indice({ foto: antes }).terminosIndice.flatMap((t) => (documentadasPor.has(t.id) ? [] : (siSigue(t.id) ?? [])))
}

// ---------------------------------------------------------------------------
// Lo pendiente
// ---------------------------------------------------------------------------

export interface PorCotejar {
  definicion: Definicion
  /** Los términos en los que está. */
  terminos: readonly Termino[]
  /** Está «Verificada», pero se editó después del cotejo: hay que decirlo. */
  editadaDespues: boolean
}

/** En cada lista, cada cosa una vez. Una definición a medias que además está por cotejar sale en las dos suyas. */
export interface Pendientes {
  /** Los que no tienen ninguna definición documentada. Los que las tienen a medias también están, y su dato lo dice. */
  sinDefinir: readonly Termino[]
  sinVersiculo: readonly Termino[]
  borradores: readonly Borrador[]
  porCotejar: readonly PorCotejar[]
}

/**
 * «Verificada», pero editada algún día después del de su cotejo. La versión 1 no guardaba qué dato cambió, así que puede avisar de más. El
 * mismo día no se sabe qué fue antes, y no avisa.
 */
export function editadaDespuesDelCotejo(d: Definicion): boolean {
  if (d.estado !== 'verificada' || !esFechaISO(d.fechaVerificacion)) return false
  return hoyISO(new Date(d.contenidoEn ?? d.actualizadoEn)) > d.fechaVerificacion
}

export const pendientes = porFoto((repo): Pendientes => {
  const { terminos, documentadas, borradores } = indice(repo)
  const porCotejar = [...documentadas.values(), ...borradores.map((b) => b.definicion)].flatMap((definicion): PorCotejar[] => {
    const editadaDespues = editadaDespuesDelCotejo(definicion)
    if (definicion.estado !== 'por-cotejar' && !editadaDespues) return []
    return [{ definicion, terminos: terminosDeDefinicion(definicion.id, repo), editadaDespues }]
  })
  return {
    sinDefinir: terminosQueFaltan(repo),
    sinVersiculo: terminos.filter((t) => consultas(repo).versiculosDeTermino(t.id).length === 0),
    borradores,
    porCotejar,
  }
})

// ---------------------------------------------------------------------------
// Direcciones
// ---------------------------------------------------------------------------

/** Enlace legible del término; si hay otro con el mismo enlace, se usa su identificador. */
export function slugDe(t: Termino, repo: ConFoto): string {
  const s = slug(t.nombre)
  const mismos = indice(repo).porSlug.get(s)
  return s && mismos && mismos.length === 1 ? s : t.id
}

/**
 * Los términos a los que lleva un enlace: casi siempre uno. Pueden ser varios si sus nombres se escriben casi igual
 * («Sión» y «sion»): los enlaces de la app llevan entonces el identificador, pero uno guardado de antes, no. Se
 * pregunta cuál; no se abre el primero sin decirlo.
 */
export function terminosDeSlug(s: string, repo: ConFoto): readonly Termino[] {
  const porId = siSeVe(repo.foto.calculo.visto.terminos.get(s))
  return porId ? [porId] : (indice(repo).porSlug.get(slug(s)) ?? [])
}

/** A editar una definición, desde la ficha de un término. Si está en varios, la dirección lo dice: el formulario enseña ese. */
export const paraEditar = (definicionId: Id, desde: Id | undefined, repo: ConFoto): Ruta => ({
  vista: 'definicion',
  id: definicionId,
  ...(desde !== undefined && consultas(repo).enlacesDeDefinicion(definicionId).length > 1 ? { terminoId: desde } : {}),
})

/** Si esa pantalla sigue teniendo algo que enseñar: no es la de algo que se ha borrado. */
export function sigueExistiendo(ruta: Ruta, repo: ConFoto): boolean {
  const { visto } = repo.foto.calculo
  const seVe = (ficha: { borradoEn: number | null } | undefined) => siSeVe(ficha) !== undefined
  switch (ruta.vista) {
    case 'termino':
      return terminosDeSlug(ruta.slug, repo).length > 0
    case 'nueva':
      return !ruta.terminoId || seVe(visto.terminos.get(ruta.terminoId))
    case 'definicion':
      return seVe(visto.definiciones.get(ruta.id))
    case 'autor':
      return seVe(visto.autores.get(ruta.id))
    case 'editar':
      return seVe(visto[ruta.tabla].get(ruta.id))
    case 'no-encontrada':
      return false
    default:
      return true
  }
}

// ---------------------------------------------------------------------------
// Ayudas de los formularios. Prepararlas cuesta: se piden al abrir el formulario, y lo que se prepara contesta en cada tecla.
// ---------------------------------------------------------------------------

const deTipos = new WeakMap<Listas, (repo: ConFoto) => BuscarParecidos>()

/** «Ya tienes «…». ¿Es el mismo?»: lo que ya hay con un nombre igual o parecido. */
export const parecidos = {
  /** También por sus variantes: la frase dice entonces la variante. */
  terminos: porFoto((repo) =>
    crearParecidos(indice(repo).terminos.flatMap(({ id, nombre, variantes }) => [nombre, ...variantes].map((n) => ({ id, nombre: n })))),
  ),
  autores: porFoto(({ foto }) => crearParecidos(vivos(foto.calculo.visto, 'autores').map(({ id, nombre }) => ({ id, nombre })))),
  /** Con su autor, su tipo y su fecha: con el mismo título, si cambia alguno, puede ser otro documento. */
  obras: porFoto(({ foto }) => {
    const { visto } = foto.calculo
    const autor = (id: Id | null) => siSeVe(visto.autores.get(id ?? ''))?.nombre ?? ''
    return crearParecidos(
      vivos(visto, 'obras').map(({ id, titulo, autorId, tipoDocumento, fecha }) => ({ id, nombre: titulo, autor: autor(autorId), tipo: tipoDocumento, fecha: fechaLarga(fecha) })),
    )
  }),
  /** Los de la lista y los que ya llevan los documentos. No son fichas: su identificador es el propio texto. */
  tiposDocumento(repo: Pick<Repositorio, 'foto' | 'listas'>): BuscarParecidos {
    const { listas } = repo
    let conEstas = deTipos.get(listas)
    if (!conEstas) {
      conEstas = porFoto(({ foto }) => {
        const puestos = vivos(foto.calculo.visto, 'obras').map((o) => o.tipoDocumento)
        return crearParecidos([...new Set([...listas.tiposDocumento, ...puestos])].map((tipo) => ({ id: tipo, nombre: tipo })))
      })
      deTipos.set(listas, conEstas)
    }
    return conEstas(repo)
  },
}

/** «Esta cita ya está en «…»»: las definiciones que ya hay con las mismas palabras. */
export const citas = porFoto((repo): BuscarCita => {
  const { visto } = repo.foto.calculo
  return crearCitasRepetidas(vivos(visto, 'definiciones'), consultas(repo), {
    termino: (id) => siSeVe(visto.terminos.get(id))?.nombre,
    obra: (id) => siSeVe(visto.obras.get(id))?.titulo,
  })
})
