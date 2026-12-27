/**
 * Iconos y dibujos pequeños. h() solo crea HTML; los dibujos necesitan el espacio de nombres de SVG, y se crean aquí.
 *
 * Todos son adorno (`aria-hidden`): lo que dice un dibujo va siempre también con palabras, al lado o en el nombre del
 * botón. El color y el grosor los pone el estilo (`.i`, `.figura`, `.medidor`).
 */
const NS = 'http://www.w3.org/2000/svg'

type Pieza = [etiqueta: 'path' | 'circle' | 'rect', atributos: Record<string, string>]

/** Dibujados en un cuadro de 24 × 24, solo con trazo. */
const ICONOS = {
  abajo: [['path', { d: 'm6 9.5 6 6 6-6' }]],
  abierto: [['circle', { cx: '12', cy: '12', r: '8.5' }]],
  ajustes: [['path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0' }]],
  aviso: [['path', { d: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17h.01' }]],
  biblia: [['path', { d: 'M6 3.5h12.5v17H6.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM4.5 18.5a2 2 0 0 1 2-2h12M11.75 6.5v6.5M9.5 8.75H14' }]],
  compartir: [['path', { d: 'M12 15V3.5M8 7l4-3.5L16 7M6 11.5H5v9h14v-9h-1' }]],
  copia: [['path', { d: 'M12 3.5v11M8 11l4 3.5 4-3.5M5 16v4h14v-4' }]],
  copiar: [['rect', { x: '8.5', y: '8.5', width: '11', height: '12', rx: '1.5' }], ['path', { d: 'M15.5 8.5v-4a1 1 0 0 0-1-1H5.5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3' }]],
  cruz: [['path', { d: 'm6 6 12 12M18 6 6 18' }]],
  der: [['path', { d: 'm9.5 6 6 6-6 6' }]],
  escudo: [['path', { d: 'M12 3.5 5 6v6c0 4.3 3 7.2 7 8.5 4-1.3 7-4.2 7-8.5V6zM9 12l2.2 2.2L15.2 10' }]],
  estrella: [['path', { d: 'm12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.7L7 19l1.1-5.5L4 9.7 9.6 9z' }]],
  filtro: [['path', { d: 'M4 7h16M7 12h10M10 17h4' }]],
  fuera: [['path', { d: 'M14 4.5h5.5V10M19.5 4.5l-9 9M10 5.5H5.5v13h13V14' }]],
  glosario: [['path', { d: 'M4 6h1M4 12h1M4 18h1M9 6h11M9 12h11M9 18h7' }]],
  hecho: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'm8 12.3 2.7 2.7L16 9.5' }]],
  info: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M12 11v5M12 8h.01' }]],
  inicio: [['path', { d: 'M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z' }]],
  izq: [['path', { d: 'm14.5 6-6 6 6 6' }]],
  lapiz: [['path', { d: 'm4.5 19.5 1-4.5L16 4.5l3.5 3.5L9 18.5z' }]],
  libro: [['path', { d: 'M4 5.5h4v14H4zM10 5.5h4v14h-4zM16.2 6.2l3.6-.8 2.2 13.3-3.7.7z' }]],
  localizar: [['circle', { cx: '10.5', cy: '10.5', r: '6.5' }], ['path', { d: 'm15.5 15.5 5 5' }]],
  mas: [['path', { d: 'M5 12h.01M12 12h.01M19 12h.01', 'stroke-width': '3' }]],
  nada: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M8 12h8' }]],
  ok: [['path', { d: 'm5 12.5 4.5 4.5L19 7.5' }]],
  papelera: [['path', { d: 'M4.5 6.5h15M9 6.5v-3h6v3M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6' }]],
  reloj: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M12 7v5l3 2' }]],
  suma: [['path', { d: 'M12 5v14M5 12h14' }]],
} satisfies Record<string, Pieza[]>

export type Icono = keyof typeof ICONOS

function dibujo(clase: string, cuadro: string | null, piezas: Pieza[]): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', clase)
  svg.setAttribute('aria-hidden', 'true')
  if (cuadro) svg.setAttribute('viewBox', cuadro)
  for (const [etiqueta, atributos] of piezas) {
    const pieza = document.createElementNS(NS, etiqueta)
    for (const [nombre, valor] of Object.entries(atributos)) pieza.setAttribute(nombre, valor)
    svg.appendChild(pieza)
  }
  return svg
}

/** Un icono de línea; `pequeno`, el que va dentro de un renglón o de un botón con palabras. */
export function icono(nombre: Icono, pequeno = false): SVGSVGElement {
  return dibujo(pequeno ? 'i s' : 'i', '0 0 24 24', ICONOS[nombre])
}

/** Cómo va cada dato de un término: nada aún, a medias, hecho o cerrado. */
export type Figura = 'nada' | 'media' | 'llena' | 'cerrada'

const FIGURAS: Record<Figura, Pieza[]> = {
  nada: [['circle', { cx: '9', cy: '9', r: '7', 'stroke-dasharray': '2.6 2.6' }]],
  media: [
    ['circle', { cx: '9', cy: '9', r: '7' }],
    ['path', { class: 'relleno', d: 'M9 2a7 7 0 0 0 0 14z' }],
  ],
  llena: [
    ['circle', { class: 'relleno', cx: '9', cy: '9', r: '7.9' }],
    ['path', { class: 'signo', d: 'm5.5 9.2 2.5 2.5 4.5-5' }],
  ],
  cerrada: [
    ['circle', { cx: '9', cy: '9', r: '7' }],
    ['path', { d: 'M6 9h6', 'stroke-linecap': 'round' }],
  ],
}

export function figura(cual: Figura): SVGSVGElement {
  return dibujo(`figura ${cual}`, '0 0 18 18', FIGURAS[cual])
}

/** Una barra de avance. Los números van siempre escritos al lado: la barra sola no dice nada a quien no la ve. */
export function medidor(hechos: number, total: number): SVGSVGElement {
  const parte = total > 0 ? Math.min(1, Math.max(0, hechos / total)) : 0
  return dibujo('medidor', null, [['rect', { width: `${Math.round(parte * 1000) / 10}%`, height: '100%' }]])
}
