/**
 * Lo que se ve, calculado de lo guardado. Es una función pura y sin reloj: con los mismos datos, lo mismo en todos los
 * aparatos, estén en el orden que estén. No escribe nada, y no falla nunca, tampoco con una copia dañada.
 *
 * Lo guardado dice qué hizo el dueño en cada aparato; aquí se decide qué se enseña cuando esas cosas no casan (uno borra
 * un término y otro le pone una definición). Va por partes, y cada una cuenta con lo que decidió la anterior:
 *
 * a) qué enlaces de la versión 1 cuentan, y uno supuesto para la definición que no tenga ninguno (vista-enlaces.ts);
 * b) lo de un término unido a otro se ve en el otro (vista-uniones.ts);
 * c) dónde se ve cada definición, y qué términos se ven por necesidad (vista-terminos.ts);
 * d) los documentos, ediciones y autores que hacen falta (vista-documentos.ts);
 * e) una sola preferida por término y acepción (vista-enlaces.ts);
 * f) lo demás se queda como está: los apuntes de un término que no se ve no se borran, y no se enseñan (consultas.ts);
 * g) menos los enlaces de una definición que no se ve, que no se entregan (vista-enlaces.ts).
 *
 * Dos garantías: cada identificador está en un solo sitio, y lo que se ve igual que está guardado es el mismo objeto.
 */
import { TABLAS, type Id, type Tabla } from '../../dominio/tipos'
import { avisosDe } from './avisos'
import { estadoGuardado } from './crudo'
import type { Calculo, Crudo, Estado } from './tipos'
import { EnlacesVista, TablaVista, type EnCurso } from './vista-comun'
import { dejarUnaPreferida, quitarLosDeAntes, quitarLosDeLasQueNoSeVen, suponerLosQueFaltan } from './vista-enlaces'
import { verDocumentos } from './vista-documentos'
import { verTerminos } from './vista-terminos'
import { juntarLosUnidos } from './vista-uniones'

export function vista(crudo: Crudo): Calculo {
  const v = empezar(crudo)
  const deAntes = quitarLosDeAntes(v)
  suponerLosQueFaltan(v)
  juntarLosUnidos(v, deAntes)
  verTerminos(v)
  verDocumentos(v)
  dejarUnaPreferida(v)
  quitarLosDeLasQueNoSeVen(v)

  for (const { por } of v.porNecesidad.values()) for (const lista of Object.values(por)) lista.sort()
  const tablas = {
    terminos: v.terminos.filas,
    autores: v.autores.filas,
    obras: v.obras.filas,
    ediciones: v.ediciones.filas,
    definiciones: v.definiciones.filas,
  }
  const visto: Estado = {
    clase: 'visto',
    ...tablas,
    enlaces: v.enlaces.filas,
    versiculos: v.versiculos.filas,
    familias: v.familias.filas,
    expresiones: v.expresiones.filas,
    capitulos: crudo.capitulos,
    marcas: loQueNoSeEnsena(v, tablas),
  }
  const derivado = { ...v.derivado, porNecesidad: v.porNecesidad }
  return { visto, derivado: { ...derivado, avisos: avisosDe(crudo, visto, derivado) } }
}

/** Todo como está guardado, salvo lo tapado, que no se ve si nada lo necesita. */
function empezar(crudo: Crudo): EnCurso {
  const v: EnCurso = {
    crudo,
    terminos: new TablaVista(crudo.terminos),
    autores: new TablaVista(crudo.autores),
    obras: new TablaVista(crudo.obras),
    ediciones: new TablaVista(crudo.ediciones),
    definiciones: new TablaVista(crudo.definiciones),
    enlaces: new EnlacesVista(crudo.enlaces),
    versiculos: new TablaVista(crudo.versiculos),
    familias: new TablaVista(crudo.familias),
    expresiones: new TablaVista(crudo.expresiones),
    vivos: new Set(),
    circulos: new Map(),
    porNecesidad: new Map(),
    derivado: {
      conSuTermino: new Map(),
      conTerminoVaciado: new Map(),
      vaciadasConSuTermino: new Map(),
      conSuDocumento: new Map(),
      conDocumentoVaciado: new Map(),
      vaciadasConSuDocumento: new Map(),
      devueltos: new Set(),
      apagadas: new Map(),
      referenciasVacias: new Map(),
      ocultos: new Map(),
      destino: new Map(),
      aportes: new Map(),
    },
  }
  for (const m of crudo.marcas.values()) if (estadoGuardado(crudo, m.tabla, m.id) === 'tapada') v[m.tabla].quitar(m.id)
  for (const t of v.terminos.filas.values()) if (t.borradoEn === null) v.vivos.add(t.id)
  return v
}

/** Lo vaciado, solo o con su término o su documento, si no se ha acabado viendo en ninguna de las cinco tablas. */
function loQueNoSeEnsena(v: EnCurso, tablas: Pick<Estado, Tabla>): Estado['marcas'] {
  const marcas = new Map<Id, { id: Id; tabla: Tabla }>()
  for (const { id, tabla } of v.crudo.marcas.values()) if (!TABLAS.some((t) => tablas[t].has(id))) marcas.set(id, { id, tabla })
  for (const id of v.derivado.vaciadasConSuTermino.keys()) marcas.set(id, { id, tabla: 'definiciones' })
  for (const id of v.derivado.vaciadasConSuDocumento.keys()) marcas.set(id, { id, tabla: 'ediciones' })
  return marcas
}
