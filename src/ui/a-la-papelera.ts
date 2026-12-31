/**
 * Mandar algo a la papelera: una definición, desde su tarjeta o desde «Borradores»; un término, un autor, un documento o una edición, desde
 * su pantalla de editar. Se pregunta siempre, y nada se cuenta aparte: lo que se dice sale del ensayo (`repo.preparar`), que es exactamente
 * lo que después se guarda.
 */
import { enumerar } from '../dominio/enumerar'
import type { Id, Tabla, Termino } from '../dominio/tipos'
import { nombreDe, QUE } from '../datos/nucleo/avisos'
import { estaALaVista } from '../datos/nucleo/efecto'
import { mandarAPapelera } from '../datos/nucleo/gestos'
import type { Repositorio } from '../datos/repositorio'
import { anunciarYHacer } from './anunciar'
import { avisar, confirmar } from './avisos'
import { parrafos } from './componentes/parrafos'
import { consultas, dejanDeEstarDefinidos, indice, terminosDeDefinicion } from './consultas'
import { alQuitar } from './foco'
import { porNombre } from './por-nombre'
import { deshacerBorrado } from './restaurar'
import { mensajeDe } from './texto'
import type { Ensayado } from './textos-papelera'

/** Cuántos nombres se dicen antes de «y N más»: una lista larga no se lee. */
const SE_NOMBRAN = 5

const nombrar = (terminos: readonly Termino[]): string => {
  const nombres = terminos.map((t) => t.nombre)
  const resto = nombres.length - SE_NOMBRAN
  // Por uno solo no se corta: decirlo ocupa lo mismo.
  if (resto < 2) return enumerar(nombres)
  return `${nombres.slice(0, SE_NOMBRAN).map((n) => `«${n}»`).join(', ')} y ${resto} más`
}

const LISTA = new Intl.ListFormat('es')

/** Lo que se pregunta antes de mandarlo. */
export function loQueSeVa(ensayado: Ensayado, tabla: Tabla, id: Id): string[] {
  const { antes, despues, efecto } = ensayado
  const seVan = efecto.fichas.filter((f) => f.id !== id && estaALaVista(antes.calculo, f.tabla, f.id) && !estaALaVista(despues.calculo, f.tabla, f.id))
  // Con un término se van sus definiciones, y con un documento, sus ediciones: al restaurarlos, vuelven.
  const loSuyo = tabla === 'terminos' ? 'definiciones' : tabla === 'obras' ? 'ediciones' : null
  const suyas = seVan.filter((f) => f.tabla === loSuyo).length
  const nombre = `«${nombreDe(antes.calculo.visto, tabla, id)}»`

  const frases =
    tabla === 'definiciones'
      ? deUnaDefinicion(ensayado, id)
      : tabla === 'terminos'
        ? deUnTermino(ensayado, id, nombre, suyas)
        : [suyas === 0 ? `Se mandará ${nombre} a la papelera.` : conLoSuyo(nombre, suyas === 1 ? 'su edición' : `sus ${suyas} ediciones`, 'el documento', suyas)]
  // Y lo que estaba en la papelera y se veía solo porque esto lo usaba.
  const conEllo = porNombre(seVan.filter((f) => f.tabla !== loSuyo)).map((f) => `${QUE[f.tabla].que.toLowerCase()} «${f.nombre}»`)
  if (conEllo.length === 1) frases.push(`Dejará de verse ${conEllo[0]}: solo se veía porque hacía falta.`)
  else if (conEllo.length > 1) frases.push(`Dejarán de verse ${LISTA.format(conEllo)}: solo se veían porque hacían falta.`)
  return tabla === 'definiciones' ? [...frases, 'Podrás restaurarla desde la papelera (en Más).'] : frases
}

const conLoSuyo = (nombre: string, loSuyo: string, el: string, cuantas: number): string =>
  `Se mandarán a la papelera ${nombre} y ${loSuyo}. Al restaurar ${el}, ${cuantas === 1 ? 'vuelve' : 'vuelven'} con él.`

/** `seVan`: cuántas de sus definiciones se van con él. Las que están también en otros términos se quedan en ellos. */
function deUnTermino({ antes, despues }: Ensayado, id: Id, nombre: string, seVan: number): string[] {
  const seQuedan = consultas({ foto: antes }).enlacesDeTermino(id).map((l) => l.definicionId).filter((d) => estaALaVista(despues.calculo, 'definiciones', d))
  const n = seQuedan.length
  const cuantas = n > 0 ? `${seVan} de sus ${seVan + n} definiciones` : seVan === 1 ? 'su definición' : `sus ${seVan} definiciones`
  const frases = [seVan === 0 ? `Se mandará ${nombre} a la papelera.` : conLoSuyo(nombre, cuantas, 'el término', seVan)]
  if (n === 0) return frases
  const otros = new Set(seQuedan.flatMap((d) => terminosDeDefinicion(d, { foto: despues }).map((t) => t.id)))
  const enOtros = nombrar(indice({ foto: despues }).terminos.filter((t) => otros.has(t.id)))
  const [una, varias] = seVan > 0 ? ['La otra', `Las otras ${n}`] : ['Su definición', `Sus ${n} definiciones`]
  return [...frases, n === 1 ? `${una} está también en ${enOtros}: ahí se queda.` : `${varias} están también en ${enOtros}: ahí se quedan.`]
}

function deUnaDefinicion({ antes, despues }: Ensayado, id: Id): string[] {
  const frases: string[] = []
  const suyos = terminosDeDefinicion(id, { foto: antes })
  if (suyos.length > 1) frases.push(`Está en ${nombrar(suyos)}: dejará de verse en ${suyos.length === 2 ? 'los dos' : 'todos'}.`)
  const sinDefinir = dejanDeEstarDefinidos({ antes, despues })
  if (sinDefinir.length > 0) {
    const quedaran = sinDefinir.length === 1 ? 'el término quedará' : 'quedarán'
    frases.push(`Es la última definición documentada de ${nombrar(sinDefinir)}: ${quedaran} entre los que faltan por definir.`)
  }
  return frases
}

/** Cómo quedan los términos que con eso se han quedado sin ninguna definición documentada. */
export function comoQueda({ antes, despues }: Pick<Ensayado, 'antes' | 'despues'>): string[] {
  const { borradoresPor } = indice({ foto: despues })
  const sinDefinir = dejanDeEstarDefinidos({ antes, despues })
  const decir = (terminos: readonly Termino[], como: string) =>
    terminos.length === 0 ? [] : [`${nombrar(terminos)} ${terminos.length === 1 ? 'queda' : 'quedan'} ${como}.`]
  return [
    ...decir(sinDefinir.filter((t) => !borradoresPor.has(t.id)), 'sin definir'),
    ...decir(sinDefinir.filter((t) => borradoresPor.has(t.id)), 'solo con borradores'),
  ]
}

const TITULO: Record<Tabla, string> = {
  terminos: '¿Mandar el término a la papelera?',
  autores: '¿Mandar este autor a la papelera?',
  obras: '¿Mandar este documento a la papelera?',
  ediciones: '¿Mandar esta edición a la papelera?',
  definiciones: '¿Mandar esta definición a la papelera?',
}

/** Lo manda a la papelera, si se confirma, y ofrece deshacerlo. Devuelve si se hizo; si no se puede, lo dice. */
export async function mandarALaPapelera(repo: Repositorio, tabla: Tabla, id: Id): Promise<boolean> {
  try {
    const hecho = await alQuitar(id, () =>
      anunciarYHacer(repo, mandarAPapelera(tabla, id), (plan, haCambiado) =>
        confirmar({ titulo: TITULO[tabla], texto: parrafos(loQueSeVa(plan, tabla, id), haCambiado), aceptar: 'Mandar a la papelera', peligro: true }),
      ),
    )
    if (!hecho) return false
    avisar(['Ya está en la papelera.', ...comoQueda(hecho)].join(' '), 'exito', { accion: deshacerBorrado(repo, tabla, id, hecho.antes.calculo) })
    return true
  } catch (err) {
    avisar(mensajeDe(err), 'error')
    return false
  }
}
