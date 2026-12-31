/**
 * La obra de donde sale la cita (y su autor): una ya registrada, elegida entre varias si el título se repite, o una
 * nueva, con sus datos.
 */
import { fechaCorta } from '../../dominio/fechas'
import { limpiar } from '../../dominio/normalizar'
import { NOMBRE_CLASE_AUTOR, type ClaseAutor } from '../../dominio/tipos'
import { campoFecha, campoTexto, casilla, grupoRadios, leyenda } from '../componentes/campos'
import { conSuNumero } from '../componentes/cita'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { icono } from '../svg'
import { tramo, type Formulario } from './comun'
import { autorPorNombre, resolverObra, yaGuardadoDe } from './guardar'

/** El autor de la obra nueva, al final de `contenedor`: uno ya registrado o uno nuevo, con sus datos. */
function pintarAutorNuevo({ repo, s, cambio, registrar, listas, idListaAutores }: Formulario, contenedor: HTMLElement): void {
  const zonaAutor = h('div', { class: 'zona-autor' })
  const textoAutorNuevo = h('p', { class: 'ayuda' })
  let firmaAutor: string | null = null
  // Solo se vuelve a pintar si cambia lo que hay que mostrar (sin autor, autor registrado o autor nuevo).
  const pintar = () => {
    // El autor nuevo de este formulario, si ya se guardó, no es otro «registrado»: se sigue editando aquí.
    const a = autorPorNombre(repo.estado, s.autor, s.ids.autor)
    textoAutorNuevo.textContent = yaGuardadoDe(repo.estado, 'autores', s.ids.autor)
      ? `El autor nuevo «${limpiar(s.autor)}» ya se había guardado: al guardar, queda como lo ves aquí.`
      : `Se creará el autor nuevo «${limpiar(s.autor)}».`
    const firma = !limpiar(s.autor) ? 'vacio' : a ? `e:${a.id}` : 'nuevo'
    if (firma === firmaAutor) return
    firmaAutor = firma
    if (!limpiar(s.autor)) {
      vaciarYPoner(zonaAutor, h('p', { class: 'ayuda' }, 'Sin autor, la definición quedará en Borradores.'))
    } else if (a) {
      vaciarYPoner(
        zonaAutor,
        h('p', { class: 'ayuda' }, `Autor registrado: ${a.nombre}${a.tipos.length ? ` (${a.tipos.join(', ')})` : ''}.`),
      )
    } else {
      vaciarYPoner(
        zonaAutor,
        textoAutorNuevo,
        registrar(
          'autorClase',
          grupoRadios<ClaseAutor>({
            leyenda: '¿Es una persona o una organización?',
            opciones: [
              { valor: 'persona', etiqueta: NOMBRE_CLASE_AUTOR.persona },
              { valor: 'organizacion', etiqueta: NOMBRE_CLASE_AUTOR.organizacion },
            ],
            valor: s.autorClase,
            alCambiar: (v) => {
              s.autorClase = v
              cambio()
            },
          }),
        ),
        h(
          'fieldset',
          { class: 'campo tipos' },
          leyenda('Tipos (puedes marcar varios)'),
          h(
            'div',
            { class: 'opciones-tipos' },
            listas.tiposAutor.map((tipo) =>
              casilla({
                etiqueta: tipo,
                valor: s.autorTipos.includes(tipo),
                alCambiar: (marcado) => {
                  s.autorTipos = marcado ? [...s.autorTipos, tipo] : s.autorTipos.filter((x) => x !== tipo)
                  cambio()
                },
              }).envoltorio,
            ),
          ),
        ),
      )
    }
  }
  const campoAutor = campoTexto({
    etiqueta: 'Autor (persona u organización)',
    valor: s.autor,
    lista: idListaAutores,
    ayuda: 'El nombre tal como quieres verlo, p.\u00a0ej. «San Juan Pablo II» o «Iglesia Católica».',
    nombre: 'autor',
    alCambiar: (v) => {
      s.autor = v
      pintar()
      cambio()
    },
  })
  pintar()
  contenedor.append(registrar('autor', campoAutor), zonaAutor)
}

/** Los demás datos de la obra nueva, al final de `contenedor`. */
function pintarDatosObraNueva({ s, cambio, registrar, idListaAutores, idListaTipos }: Formulario, contenedor: HTMLElement): void {
  contenedor.append(
    registrar(
      'tipoDocumento',
      campoTexto({
        etiqueta: 'Tipo de documento',
        valor: s.tipoDocumento,
        lista: idListaTipos,
        ayuda: 'Encíclica, Catecismo, Regla, Tratado, Homilía… (elige de la lista o escribe otro).',
        nombre: 'tipoDocumento',
        alCambiar: (v) => {
          s.tipoDocumento = v
          cambio()
        },
      }),
    ),
    registrar(
      'fechaObra',
      campoFecha({
        leyenda: 'Fecha del texto',
        valor: s.fechaObra,
        permitirVacia: true,
        ayuda: 'Con la precisión que conozcas. Si no se sabe, elige «Desconocida (a propósito)».',
        nombre: 'fechaObra',
        alCambiar: (v) => {
          s.fechaObra = v
          cambio()
        },
      }),
    ),
    registrar(
      'notaFechaObra',
      campoTexto({
        etiqueta: '¿De dónde sale esa fecha? (opcional)',
        valor: s.notaFechaObra,
        ayuda: 'Por ejemplo: «datación según fuentes secundarias».',
        alCambiar: (v) => {
          s.notaFechaObra = v
          cambio()
        },
      }),
    ),
    registrar(
      'urlObra',
      campoTexto({
        etiqueta: 'Enlace general del documento (opcional)',
        valor: s.urlObra,
        tipo: 'url',
        modoEntrada: 'url',
        nombre: 'urlObra',
        alCambiar: (v) => {
          s.urlObra = v
          cambio()
        },
      }),
    ),
    h(
      'details',
      { class: 'mas' },
      h('summary', null, 'Más datos del documento (opcional)'),
      registrar(
        'promulgadoPor',
        campoTexto({
          etiqueta: 'Promulgado por',
          valor: s.promulgadoPor,
          lista: idListaAutores,
          ayuda: 'Por ejemplo, el Catecismo lo promulgó san Juan Pablo II.',
          alCambiar: (v) => {
            s.promulgadoPor = v
            cambio()
          },
        }),
      ),
      registrar(
        'idiomaObra',
        campoTexto({
          etiqueta: 'Idioma original',
          valor: s.idiomaObra,
          alCambiar: (v) => {
            s.idiomaObra = v
            cambio()
          },
        }),
      ),
    ),
  )
}

/** `pintarEdicion`: la edición depende de la obra y se vuelve a pintar después de ella (ver edicion.ts). */
export function parteObra(f: Formulario, pintarEdicion: () => void): { seccion: () => HTMLElement; pintar: () => void } {
  const { repo, s, cambio, registrar, idListaObras } = f
  const zonaObra = h('div', { class: 'zona-obra' })

  const textoObraNueva = h('p', { class: 'ayuda' })
  let firmaObra: string | null = null
  // Solo se vuelve a pintar si cambia lo que hay que mostrar; mientras se escribe el título,
  // los campos de la obra nueva no se tocan (así no se pierde el foco ni lo escrito).
  const pintarObra = () => {
    const r = resolverObra(repo.estado, s)
    // La obra registrada que se reconoce se recuerda por su identificador (ver EstadoFormulario.obraElegida).
    if (r.tipo === 'existente') s.obraElegida = r.obra.id
    textoObraNueva.textContent = yaGuardadoDe(repo.estado, 'obras', s.ids.obra)
      ? `El documento nuevo «${limpiar(s.obra)}» ya se había guardado: al guardar, queda con los datos que ves aquí.`
      : `Se creará el documento nuevo «${limpiar(s.obra)}». Completa sus datos:`
    const firma =
      r.tipo === 'existente'
        ? `e:${r.obra.id}:${r.hayOtras}`
        : r.tipo === 'varias'
          ? `v:${r.obras.map((o) => o.id).join(',')}`
          : r.tipo === 'nueva'
            ? `n:${r.hayParecidas}`
            : 'vacia'
    if (firma === firmaObra) return
    firmaObra = firma
    if (r.tipo === 'vacia') {
      vaciarYPoner(zonaObra, h('p', { class: 'ayuda' }, 'Si ya lo tienes, no hará falta repetir su autor ni su fecha.'))
    } else if (r.tipo === 'existente') {
      const o = r.obra
      const autor = o.autorId ? repo.estado.autores.get(o.autorId) : undefined
      const idCual = idUnico('registrado')
      vaciarYPoner(
        zonaObra,
        h(
          'div',
          { class: 'resumen-obra', 'data-campo': 'obraRegistrada' },
          icono('hecho'),
          h('p', { id: idCual }, h('strong', null, 'Documento registrado: '), h('cite', null, o.titulo)),
          h('p', null, `${autor?.nombre ?? 'sin autor'} · ${o.tipoDocumento || 'sin tipo de documento'} · `, conSuNumero(fechaCorta(o.fecha) || 'sin fecha')),
          h(
            'p',
            { class: 'acciones' },
            h('a', { class: 'boton llano', href: enlace({ vista: 'editar', tabla: 'obras', id: o.id }) }, 'Editar los datos del documento'),
            h(
              'button',
              {
                type: 'button',
                class: 'boton llano',
                // «Es otro…», sin más, no dice de qué se habla: un lector de pantalla lo lee con el documento registrado.
                'aria-describedby': idCual,
                onclick: () => {
                  s.obraElegida = 'nueva'
                  s.edicion = ''
                  cambio()
                  pintarObra()
                },
              },
              'Es otro con el mismo título',
            ),
          ),
        ),
      )
    } else if (r.tipo === 'varias') {
      vaciarYPoner(
        zonaObra,
        registrar(
          'obraElegida',
          grupoRadios({
            leyenda: 'Hay varios documentos con ese título: ¿cuál es?',
            opciones: [
              ...r.obras.map((o) => ({
                valor: o.id,
                etiqueta: `${o.titulo} — ${(o.autorId && repo.estado.autores.get(o.autorId)?.nombre) || 'sin autor'}${o.fecha ? ` (${fechaCorta(o.fecha)})` : ''}`,
              })),
              { valor: 'nueva', etiqueta: 'Ninguno: es otro más' },
            ],
            valor: s.obraElegida,
            alCambiar: (v) => {
              s.obraElegida = v
              s.edicion = ''
              cambio()
              pintarObra()
            },
          }),
        ),
      )
    } else {
      const nueva = h('div', { class: 'obra-nueva' })
      nueva.append(
        textoObraNueva,
        r.hayParecidas
          ? h(
              'p',
              null,
              h(
                'button',
                {
                  type: 'button',
                  class: 'boton-enlace',
                  onclick: () => {
                    s.obraElegida = ''
                    cambio()
                    pintarObra()
                  },
                },
                'Usar el documento ya registrado con este título',
              ),
            )
          : '',
      )
      pintarAutorNuevo(f, nueva)
      pintarDatosObraNueva(f, nueva)
      vaciarYPoner(zonaObra, nueva)
    }
    pintarEdicion()
  }

  const campoObra = campoTexto({
    etiqueta: 'Documento',
    valor: s.obra,
    lista: idListaObras,
    ayuda: 'El título del documento o del libro, p.\u00a0ej. «Regla» o «Catecismo».',
    nombre: 'obra',
    alCambiar: (v) => {
      s.obra = v
      s.obraElegida = ''
      pintarObra()
      cambio()
    },
  })

  return {
    seccion: () => tramo('obra', 'Documento y autor', registrar('obra', campoObra), zonaObra),
    pintar: pintarObra,
  }
}
