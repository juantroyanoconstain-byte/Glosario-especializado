import { NOMBRE_APP } from '../configuracion'
import type { Repositorio } from '../datos/repositorio'
import { avisarCambioDePantalla } from '../pwa/registro'
import { montarAtajos } from './atajos'
import { avisar, cerrarAvisos, montarAvisos } from './avisos'
import { montarAvisosFijos } from './componentes/avisos-fijos'
import { montarNav } from './componentes/nav'
import { h } from './h'
import { montarNavegacion } from './navegacion'
import type { Ruta } from './rutas'
import { vistaAjustes } from './vistas/ajustes'
import { vistaAutor } from './vistas/autor'
import { vistaBiblia } from './vistas/biblia'
import { vistaBorradores } from './vistas/borradores'
import { vistaCopias } from './vistas/copias'
import { vistaEditar } from './vistas/editar'
import { vistaFormulario } from './vistas/formulario'
import { vistaGlosario } from './vistas/glosario'
import { vistaInicio } from './vistas/inicio'
import { vistaInstalar } from './vistas/instalar'
import { vistaLocalizar } from './vistas/localizar'
import { vistaMas } from './vistas/mas'
import { vistaNoEncontrada } from './vistas/no-encontrada'
import { vistaPapelera } from './vistas/papelera'
import type { Contexto, Vista } from './vistas/tipos'

function crearVista(ruta: Ruta, ctx: Contexto): Vista {
  switch (ruta.vista) {
    case 'inicio':
      return vistaInicio(ctx)
    case 'biblia':
      return vistaBiblia(ctx)
    case 'glosario':
    case 'termino':
      return vistaGlosario(ctx, ruta)
    case 'localizar':
      return vistaLocalizar(ctx)
    case 'mas':
      return vistaMas(ctx)
    case 'nueva':
      return vistaFormulario(ctx, null, ruta.terminoId, ruta.nombre)
    case 'definicion':
      return vistaFormulario(ctx, ruta.id, ruta.terminoId)
    case 'borradores':
      return vistaBorradores(ctx)
    case 'copias':
      return vistaCopias(ctx)
    case 'ajustes':
      return vistaAjustes(ctx)
    case 'papelera':
      return vistaPapelera(ctx)
    case 'editar':
      return vistaEditar(ctx, ruta.tabla, ruta.id)
    case 'autor':
      return vistaAutor(ctx, ruta.id)
    case 'instalar':
      return vistaInstalar(ctx)
    case 'no-encontrada':
      return vistaNoEncontrada()
  }
}

export interface App {
  /** true si en la pantalla actual hay algo escrito sin guardar. */
  formularioAMedias(): boolean
}

/** Monta la app: la navegación, los avisos y la pantalla que indique la ruta (#/…). */
export function montarApp(raiz: HTMLElement, repo: Repositorio): App {
  const contenido = h('main', { id: 'contenido', class: 'contenido', tabindex: '-1' })
  const nav = montarNav(repo)
  const avisosFijos = h('div', { class: 'avisos-fijos' })
  raiz.replaceChildren(nav.el, avisosFijos, contenido)
  montarAvisos(document.body)
  const avisos = montarAvisosFijos(avisosFijos, repo, () => navegacion.alCambiarDatos())

  // El enlace «Saltar al contenido» no debe cambiar la ruta.
  document.querySelector('a.saltar')?.addEventListener('click', (ev) => {
    ev.preventDefault()
    // Con la ficha de un término al lado de la lista, el contenido es la ficha: por la lista habría que pasar término a término.
    const alLado = (contenido.querySelector('.con-ficha > .panel')?.getClientRects().length ?? 0) > 0
    ;((alLado && contenido.querySelector<HTMLElement>('.con-ficha > .principal-col h1')) || contenido).focus()
  })

  const navegacion = montarNavegacion({
    contenido,
    crear: (ruta, guardado) => crearVista(ruta, { repo, guardado }),
    alMostrar: (vista, ruta) => {
      document.title = `${vista.titulo} · ${NOMBRE_APP}`
      // Los avisos de la pantalla anterior no deben tapar los botones del formulario.
      if (vista.esFormulario) cerrarAvisos()
      nav.marcar(ruta)
      nav.refrescar()
      avisos.refrescar()
      // Si se pidió actualizar mientras había un formulario a medias, ahora quizá ya se pueda.
      avisarCambioDePantalla()
    },
  })
  montarAtajos(navegacion)
  // Para no decir que cambiaron los datos cuando en la otra pestaña solo se tocó un ajuste (se hizo una copia, se ocultó un aviso…).
  let { calculo } = repo.foto
  repo.suscribir((origen) => {
    const otrosDatos = repo.foto.calculo !== calculo
    calculo = repo.foto.calculo
    nav.refrescar()
    if (!navegacion.alCambiarDatos() && origen === 'otra-pestana' && otrosDatos) {
      avisar('Los datos cambiaron en otra pestaña o ventana. Al guardar se tendrán en cuenta.', 'info')
    }
  })

  return { formularioAMedias: navegacion.aMedias }
}
