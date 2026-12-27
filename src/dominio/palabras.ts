/**
 * LA función única que parte un texto en palabras y las «pliega» para buscar (fase 0, propuesta).
 *
 * La usan igual el programa lector (Node) y la app (Safari, Chrome, Firefox). Para que dé EXACTAMENTE
 * lo mismo en todos, hoy y dentro de años:
 *
 * - No pregunta nada al motor sobre Unicode ni sobre el idioma del aparato: ni `\p{L}`, ni `\p{M}`, ni
 *   `toLowerCase`, ni `toLocaleLowerCase`, ni `Intl`, ni `\w`, ni `\b`. Qué es una letra, una cifra, un
 *   espacio o un carácter invisible, y cómo se pliega cada letra, sale de las tablas fijas de este archivo.
 * - `partir`, `plegar` y `palabrasPlegadas` solo comparan números (códigos de carácter): no pueden dar un
 *   resultado distinto en otro motor.
 * - La única operación que se deja al motor es `normalize('NFC')`, y solo en dos sitios: `normalizarTexto`
 *   (que se aplica una vez al texto al sacarlo de la página y a lo que el dueño escribe) y el cotejo de
 *   citas. La norma Unicode garantiza que NFC no cambia nunca para los caracteres ya existentes, y
 *   `autocomprobar()` lo verifica en el aparato con una tabla fija de casos.
 * - Fuera de los comentarios, este archivo solo lleva caracteres ASCII: ninguna herramienta que lo copie,
 *   lo empaquete o lo cambie de codificación puede estropear una tabla sin que `autocomprobar()` lo note.
 *
 * Cambiar cualquier regla o tabla es un cambio de formato: sube VERSION_PARTIR y hay que rehacer la
 * biblioteca (sección 8 del encargo).
 *
 * Sin dependencias. Las posiciones (`inicio`, `fin`) son índices de cadena de JavaScript (unidades
 * UTF-16), de modo que `texto.slice(inicio, fin)` devuelve el trozo.
 */

/** Versión de las reglas y de las tablas. El manifiesto de la biblioteca dice con cuál se preparó. */
export const VERSION_PARTIR = 1

/** Huella de las tablas de la versión 1 (la calcula `huellaDeTablas`). */
export const HUELLA_TABLAS = 'feacfbb5'

// ---------------------------------------------------------------------------------------------------
// Tablas fijas
// ---------------------------------------------------------------------------------------------------

// <tablas-generadas>
// Generado por generar-tablas.mjs con Unicode 17.0. NO editar a mano.
// 1529 letras en 49 tramos; 1146 letras con plegado propio.
const TRAMOS_DE_LETRAS: readonly number[] = [
  0x0041, 0x005a, 0x0061, 0x007a, 0x00b5, 0x00b5, 0x00c0, 0x00d6, 0x00d8, 0x00f6, 0x00f8, 0x02af,
  0x0370, 0x0373, 0x0376, 0x0377, 0x037b, 0x037d, 0x037f, 0x037f, 0x0386, 0x0386, 0x0388, 0x038a,
  0x038c, 0x038c, 0x038e, 0x03a1, 0x03a3, 0x03f5, 0x03f7, 0x0481, 0x048a, 0x052f, 0x05d0, 0x05ea,
  0x05ef, 0x05f2, 0x1e00, 0x1f15, 0x1f18, 0x1f1d, 0x1f20, 0x1f45, 0x1f48, 0x1f4d, 0x1f50, 0x1f57,
  0x1f59, 0x1f59, 0x1f5b, 0x1f5b, 0x1f5d, 0x1f5d, 0x1f5f, 0x1f7d, 0x1f80, 0x1fb4, 0x1fb6, 0x1fbc,
  0x1fbe, 0x1fbe, 0x1fc2, 0x1fc4, 0x1fc6, 0x1fcc, 0x1fd0, 0x1fd3, 0x1fd6, 0x1fdb, 0x1fe0, 0x1fec,
  0x1ff2, 0x1ff4, 0x1ff6, 0x1ffc, 0x2126, 0x2126, 0x212a, 0x212b, 0xfb00, 0xfb06, 0xfb1d, 0xfb1d,
  0xfb1f, 0xfb28, 0xfb2a, 0xfb36, 0xfb38, 0xfb3c, 0xfb3e, 0xfb3e, 0xfb40, 0xfb41, 0xfb43, 0xfb44,
  0xfb46, 0xfb4f,
]
// [primer código, plegados de ese código y de los siguientes, separados por comas]
const PLEGADOS: readonly (readonly [number, string])[] = [
  [0x0041, 'a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v,w,x,y,z'],
  [0x00b5, '\u03bc'],
  [0x00c0, 'a,a,a,a,a,a,ae,c,e,e,e,e,i,i,i,i,d,\u00f1,o,o,o,o,o'],
  [0x00d8, 'o,u,u,u,u,y,th,ss,a,a,a,a,a,a,ae,c,e,e,e,e,i,i,i,i,d'],
  [0x00f2, 'o,o,o,o,o'],
  [0x00f8, 'o,u,u,u,u,y,th,y,a,a,a,a,a,a,c,c,c,c,c,c,c,c,d,d,d,d,e,e,e,e,e,e,e,e,e,e,g,g,g,g,g,g,g,g,h,h,h,h,i,i,i,i,i,i,i,i,i,i,ij,ij,j,j,k,k'],
  [0x0139, 'l,l,l,l,l,l,l,l,l,l,n,n,n,n,n,n,n,\u014b'],
  [0x014c, 'o,o,o,o,o,o,oe,oe,r,r,r,r,r,r,s,s,s,s,s,s,s,s,t,t,t,t,t,t,u,u,u,u,u,u,u,u,u,u,u,u,w,w,y,y,y,z,z,z,z,z,z,s'],
  [0x0181, '\u0253,\u0183'],
  [0x0184, '\u0185'],
  [0x0186, '\u0254,\u0188'],
  [0x0189, '\u0256,\u0257,\u018c'],
  [0x018e, '\u01dd,\u0259,\u025b,\u0192'],
  [0x0193, '\u0260,\u0263'],
  [0x0196, '\u0269,\u0268,\u0199'],
  [0x019c, '\u026f,\u0272'],
  [0x019f, '\u0275,o,o,\u01a3'],
  [0x01a4, '\u01a5'],
  [0x01a6, '\u0280,\u01a8'],
  [0x01a9, '\u0283'],
  [0x01ac, '\u01ad'],
  [0x01ae, '\u0288,u,u,\u028a,\u028b,\u01b4'],
  [0x01b5, '\u01b6'],
  [0x01b7, '\u0292,\u01b9'],
  [0x01bc, '\u01bd'],
  [0x01c4, 'dz,dz,dz,lj,lj,lj,nj,nj,nj,a,a,i,i,o,o,u,u,u,u,u,u,u,u,u,u'],
  [0x01de, 'a,a,a,a,ae,ae,\u01e5'],
  [0x01e6, 'g,g,k,k,o,o,o,o,\u0292,\u0292,j,dz,dz,dz,g,g,\u0195,\u01bf,n,n,a,a,ae,ae,o,o,a,a,a,a,e,e,e,e,i,i,i,i,o,o,o,o,r,r,r,r,u,u,u,u,s,s,t,t,\u021d'],
  [0x021e, 'h,h,\u019e'],
  [0x0222, '\u0223'],
  [0x0224, '\u0225'],
  [0x0226, 'a,a,e,e,o,o,o,o,o,o,o,o,y,y'],
  [0x0237, 'j'],
  [0x023b, '\u023c'],
  [0x023d, '\u019a'],
  [0x0241, '\u0242'],
  [0x0243, '\u0180,\u0289,\u028c,\u0247'],
  [0x0248, '\u0249'],
  [0x024a, '\u024b'],
  [0x024c, '\u024d'],
  [0x024e, '\u024f'],
  [0x0370, '\u0371'],
  [0x0372, '\u0373'],
  [0x0376, '\u0377'],
  [0x037f, '\u03f3'],
  [0x0386, '\u03b1'],
  [0x0388, '\u03b5,\u03b7,\u03b9'],
  [0x038c, '\u03bf'],
  [0x038e, '\u03c5,\u03c9,\u03b9,\u03b1,\u03b2,\u03b3,\u03b4,\u03b5,\u03b6,\u03b7,\u03b8,\u03b9,\u03ba,\u03bb,\u03bc,\u03bd,\u03be,\u03bf,\u03c0,\u03c1'],
  [0x03a3, '\u03c3,\u03c4,\u03c5,\u03c6,\u03c7,\u03c8,\u03c9,\u03b9,\u03c5,\u03b1,\u03b5,\u03b7,\u03b9,\u03c5'],
  [0x03c2, '\u03c3'],
  [0x03ca, '\u03b9,\u03c5,\u03bf,\u03c5,\u03c9,\u03d7,\u03b2,\u03b8,\u03c5,\u03c5,\u03c5,\u03c6,\u03c0'],
  [0x03d8, '\u03d9'],
  [0x03da, '\u03db'],
  [0x03dc, '\u03dd'],
  [0x03de, '\u03df'],
  [0x03e0, '\u03e1'],
  [0x03e2, '\u03e3'],
  [0x03e4, '\u03e5'],
  [0x03e6, '\u03e7'],
  [0x03e8, '\u03e9'],
  [0x03ea, '\u03eb'],
  [0x03ec, '\u03ed'],
  [0x03ee, '\u03ef'],
  [0x03f0, '\u03ba,\u03c1,\u03c3'],
  [0x03f4, '\u03b8,\u03b5'],
  [0x03f7, '\u03f8'],
  [0x03f9, '\u03c3,\u03fb'],
  [0x03fd, '\u037b,\u037c,\u037d,\u0435,\u0435,\u0452,\u0433,\u0454,\u0455,\u0456,\u0456,\u0458,\u0459,\u045a,\u045b,\u043a,\u0438,\u0443,\u045f,\u0430,\u0431,\u0432,\u0433,\u0434,\u0435,\u0436,\u0437,\u0438,\u0438,\u043a,\u043b,\u043c,\u043d,\u043e,\u043f,\u0440,\u0441,\u0442,\u0443,\u0444,\u0445,\u0446,\u0447,\u0448,\u0449,\u044a,\u044b,\u044c,\u044d,\u044e,\u044f'],
  [0x0439, '\u0438'],
  [0x0450, '\u0435,\u0435'],
  [0x0453, '\u0433'],
  [0x0457, '\u0456'],
  [0x045c, '\u043a,\u0438,\u0443'],
  [0x0460, '\u0461'],
  [0x0462, '\u0463'],
  [0x0464, '\u0465'],
  [0x0466, '\u0467'],
  [0x0468, '\u0469'],
  [0x046a, '\u046b'],
  [0x046c, '\u046d'],
  [0x046e, '\u046f'],
  [0x0470, '\u0471'],
  [0x0472, '\u0473'],
  [0x0474, '\u0475'],
  [0x0476, '\u0475,\u0475,\u0479'],
  [0x047a, '\u047b'],
  [0x047c, '\u047d'],
  [0x047e, '\u047f'],
  [0x0480, '\u0481'],
  [0x048a, '\u048b'],
  [0x048c, '\u048d'],
  [0x048e, '\u048f'],
  [0x0490, '\u0491'],
  [0x0492, '\u0493'],
  [0x0494, '\u0495'],
  [0x0496, '\u0497'],
  [0x0498, '\u0499'],
  [0x049a, '\u049b'],
  [0x049c, '\u049d'],
  [0x049e, '\u049f'],
  [0x04a0, '\u04a1'],
  [0x04a2, '\u04a3'],
  [0x04a4, '\u04a5'],
  [0x04a6, '\u04a7'],
  [0x04a8, '\u04a9'],
  [0x04aa, '\u04ab'],
  [0x04ac, '\u04ad'],
  [0x04ae, '\u04af'],
  [0x04b0, '\u04b1'],
  [0x04b2, '\u04b3'],
  [0x04b4, '\u04b5'],
  [0x04b6, '\u04b7'],
  [0x04b8, '\u04b9'],
  [0x04ba, '\u04bb'],
  [0x04bc, '\u04bd'],
  [0x04be, '\u04bf'],
  [0x04c0, '\u04cf,\u0436,\u0436,\u04c4'],
  [0x04c5, '\u04c6'],
  [0x04c7, '\u04c8'],
  [0x04c9, '\u04ca'],
  [0x04cb, '\u04cc'],
  [0x04cd, '\u04ce'],
  [0x04d0, '\u0430,\u0430,\u0430,\u0430,\u04d5'],
  [0x04d6, '\u0435,\u0435,\u04d9'],
  [0x04da, '\u04d9,\u04d9,\u0436,\u0436,\u0437,\u0437,\u04e1'],
  [0x04e2, '\u0438,\u0438,\u0438,\u0438,\u043e,\u043e,\u04e9'],
  [0x04ea, '\u04e9,\u04e9,\u044d,\u044d,\u0443,\u0443,\u0443,\u0443,\u0443,\u0443,\u0447,\u0447,\u04f7'],
  [0x04f8, '\u044b,\u044b,\u04fb'],
  [0x04fc, '\u04fd'],
  [0x04fe, '\u04ff'],
  [0x0500, '\u0501'],
  [0x0502, '\u0503'],
  [0x0504, '\u0505'],
  [0x0506, '\u0507'],
  [0x0508, '\u0509'],
  [0x050a, '\u050b'],
  [0x050c, '\u050d'],
  [0x050e, '\u050f'],
  [0x0510, '\u0511'],
  [0x0512, '\u0513'],
  [0x0514, '\u0515'],
  [0x0516, '\u0517'],
  [0x0518, '\u0519'],
  [0x051a, '\u051b'],
  [0x051c, '\u051d'],
  [0x051e, '\u051f'],
  [0x0520, '\u0521'],
  [0x0522, '\u0523'],
  [0x0524, '\u0525'],
  [0x0526, '\u0527'],
  [0x0528, '\u0529'],
  [0x052a, '\u052b'],
  [0x052c, '\u052d'],
  [0x052e, '\u052f'],
  [0x1e00, 'a,a,b,b,b,b,b,b,c,c,d,d,d,d,d,d,d,d,d,d,e,e,e,e,e,e,e,e,e,e,f,f,g,g,h,h,h,h,h,h,h,h,h,h,i,i,i,i,k,k,k,k,k,k,l,l,l,l,l,l,l,l,m,m,m,m,m,m,n,n,n,n,n,n,n,n,o,o,o,o,o,o,o,o,p,p,p,p,r,r,r,r,r,r,r,r,s,s,s,s,s,s,s,s,s,s,t,t,t,t,t,t,t,t,u,u,u,u,u,u,u,u,u,u,v,v,v,v,w,w,w,w,w,w,w,w,w,w,x,x,x,x,y,y,z,z,z,z,z,z,h,t,w,y,a,s'],
  [0x1e9e, 'ss'],
  [0x1ea0, 'a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,a,e,e,e,e,e,e,e,e,e,e,e,e,e,e,e,e,i,i,i,i,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,o,u,u,u,u,u,u,u,u,u,u,u,u,u,u,y,y,y,y,y,y,y,y,\u1efb'],
  [0x1efc, '\u1efd'],
  [0x1efe, '\u1eff'],
  [0x1f00, '\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b5,\u03b5,\u03b5,\u03b5,\u03b5,\u03b5'],
  [0x1f18, '\u03b5,\u03b5,\u03b5,\u03b5,\u03b5,\u03b5'],
  [0x1f20, '\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03bf,\u03bf,\u03bf,\u03bf,\u03bf,\u03bf'],
  [0x1f48, '\u03bf,\u03bf,\u03bf,\u03bf,\u03bf,\u03bf'],
  [0x1f50, '\u03c5,\u03c5,\u03c5,\u03c5,\u03c5,\u03c5,\u03c5,\u03c5'],
  [0x1f59, '\u03c5'],
  [0x1f5b, '\u03c5'],
  [0x1f5d, '\u03c5'],
  [0x1f5f, '\u03c5,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03b1,\u03b1,\u03b5,\u03b5,\u03b7,\u03b7,\u03b9,\u03b9,\u03bf,\u03bf,\u03c5,\u03c5,\u03c9,\u03c9'],
  [0x1f80, '\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03b7,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03c9,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1'],
  [0x1fb6, '\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1,\u03b1'],
  [0x1fbe, '\u03b9'],
  [0x1fc2, '\u03b7,\u03b7,\u03b7'],
  [0x1fc6, '\u03b7,\u03b7,\u03b5,\u03b5,\u03b7,\u03b7,\u03b7'],
  [0x1fd0, '\u03b9,\u03b9,\u03b9,\u03b9'],
  [0x1fd6, '\u03b9,\u03b9,\u03b9,\u03b9,\u03b9,\u03b9'],
  [0x1fe0, '\u03c5,\u03c5,\u03c5,\u03c5,\u03c1,\u03c1,\u03c5,\u03c5,\u03c5,\u03c5,\u03c5,\u03c5,\u03c1'],
  [0x1ff2, '\u03c9,\u03c9,\u03c9'],
  [0x1ff6, '\u03c9,\u03c9,\u03bf,\u03bf,\u03c9,\u03c9,\u03c9'],
  [0x2126, '\u03c9'],
  [0x212a, 'k,a'],
  [0xfb00, 'ff,fi,fl,ffi,ffl,st,st'],
  [0xfb1d, '\u05d9'],
  [0xfb1f, '\u05f2,\u05e2,\u05d0,\u05d3,\u05d4,\u05db,\u05dc,\u05dd,\u05e8,\u05ea'],
  [0xfb2a, '\u05e9,\u05e9,\u05e9,\u05e9,\u05d0,\u05d0,\u05d0,\u05d1,\u05d2,\u05d3,\u05d4,\u05d5,\u05d6'],
  [0xfb38, '\u05d8,\u05d9,\u05da,\u05db,\u05dc'],
  [0xfb3e, '\u05de'],
  [0xfb40, '\u05e0,\u05e1'],
  [0xfb43, '\u05e3,\u05e4'],
  [0xfb46, '\u05e6,\u05e7,\u05e8,\u05e9,\u05ea,\u05d5,\u05d1,\u05db,\u05e4,\u05d0\u05dc'],
]
// </tablas-generadas>

// Marcas que se colocan sobre o bajo el carácter anterior (tildes sueltas, puntos del hebreo...).
// Son bloques enteros de Unicode: los límites de un bloque no cambian nunca.
const TRAMOS_DE_MARCAS: readonly number[] = [
  0x0300, 0x034e, 0x0350, 0x036f, 0x0483, 0x0489, 0x0591, 0x05bd, 0x05bf, 0x05bf, 0x05c1, 0x05c2,
  0x05c4, 0x05c5, 0x05c7, 0x05c7, 0x1ab0, 0x1aff, 0x1dc0, 0x1dff, 0x20d0, 0x20ff, 0xfb1e, 0xfb1e,
  0xfe20, 0xfe2f,
]

// Espacios y saltos de línea: separan y no cuentan.
const TRAMOS_DE_BLANCOS: readonly number[] = [
  0x0009, 0x000d, 0x0020, 0x0020, 0x0085, 0x0085, 0x00a0, 0x00a0, 0x1680, 0x1680, 0x2000, 0x200a,
  0x2028, 0x2029, 0x202f, 0x202f, 0x205f, 0x205f, 0x3000, 0x3000,
]

// Caracteres que no se ven: se tratan como si no estuvieran (no separan una palabra y no cuentan).
// U+00AD es el guion de corte invisible; U+200B-U+200F y U+2060-U+206F, los de anchura cero y de
// dirección; U+FE00-U+FE0F, los selectores de variante; U+FEFF, la marca de inicio de archivo; el
// resto, caracteres de control. Por encima de U+FFFF, U+E0000-U+E0FFF (ver `claseDe`).
const TRAMOS_DE_INVISIBLES: readonly number[] = [
  0x0000, 0x0008, 0x000e, 0x001f, 0x007f, 0x0084, 0x0086, 0x009f, 0x00ad, 0x00ad, 0x034f, 0x034f,
  0x061c, 0x061c, 0x180b, 0x180f, 0x200b, 0x200f, 0x202a, 0x202e, 0x2060, 0x206f, 0xfe00, 0xfe0f,
  0xfeff, 0xfeff, 0xfff9, 0xfffb,
]

// Cifras voladas y subíndices: [código, cifra corriente a la que se pliega].
const CIFRAS_VOLADAS: readonly number[] = [
  0x00b2, 2, 0x00b3, 3, 0x00b9, 1, 0x2070, 0, 0x2074, 4, 0x2075, 5, 0x2076, 6, 0x2077, 7, 0x2078, 8,
  0x2079, 9,
]
const PRIMER_SUBINDICE = 0x2080 // U+2080-U+2089: del 0 al 9

// Solo para el cotejo: signos que cuentan como iguales entre sí.
// Comillas y apóstrofos: " ' ` y acento agudo suelto, angulares, tipográficas, primas y apóstrofos «letra».
const COMILLAS: readonly number[] = [
  0x0022, 0x0027, 0x0060, 0x00ab, 0x00b4, 0x00bb, 0x02b9, 0x02ba, 0x02bb, 0x02bc, 0x2018, 0x2019,
  0x201a, 0x201b, 0x201c, 0x201d, 0x201e, 0x201f, 0x2032, 0x2033, 0x2035, 0x2036, 0x2039, 0x203a,
]
// Guiones y rayas: - y sus variantes tipográficas, la raya, la barra horizontal y el signo menos.
const RAYAS: readonly number[] = [
  0x002d, 0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2212, 0xfe58, 0xfe63, 0xff0d,
]
const PUNTOS_SUSPENSIVOS = 0x2026 // vale por tres puntos seguidos

// ---------------------------------------------------------------------------------------------------
// Clase de cada carácter
// ---------------------------------------------------------------------------------------------------

const SIGNO = 0
const LETRA = 1
const CIFRA = 2
const VOLADA = 3
const SUBINDICE = 4
const MARCA = 5
const BLANCO = 6
const INVISIBLE = 7

const ENIE = '\u00f1'

const CLASES = new Uint8Array(0x10000)
const PLEGADO = new Map<number, string>()

function rellenar(tramos: readonly number[], clase: number): void {
  for (let t = 0; t + 1 < tramos.length; t += 2) {
    const desde = tramos[t] as number
    const hasta = tramos[t + 1] as number
    for (let cp = desde; cp <= hasta; cp++) CLASES[cp] = clase
  }
}

rellenar(TRAMOS_DE_LETRAS, LETRA)
rellenar(TRAMOS_DE_MARCAS, MARCA)
rellenar(TRAMOS_DE_BLANCOS, BLANCO)
rellenar(TRAMOS_DE_INVISIBLES, INVISIBLE)
rellenar([0x0030, 0x0039], CIFRA)
for (let t = 0; t + 1 < CIFRAS_VOLADAS.length; t += 2) {
  CLASES[CIFRAS_VOLADAS[t] as number] = VOLADA
  PLEGADO.set(CIFRAS_VOLADAS[t] as number, String.fromCharCode(0x30 + (CIFRAS_VOLADAS[t + 1] as number)))
}
for (let d = 0; d < 10; d++) {
  CLASES[PRIMER_SUBINDICE + d] = SUBINDICE
  PLEGADO.set(PRIMER_SUBINDICE + d, String.fromCharCode(0x30 + d))
}
for (const [primero, lista] of PLEGADOS) {
  const plegados = lista.split(',')
  for (let k = 0; k < plegados.length; k++) PLEGADO.set(primero + k, plegados[k] as string)
}

const ES_COMILLA = new Set<number>(COMILLAS)
const ES_RAYA = new Set<number>(RAYAS)

/** Carácter (punto de código) que empieza en la posición `i`; junta los pares de UTF-16 bien formados. */
function puntoEn(texto: string, i: number): number {
  const a = texto.charCodeAt(i)
  if (a >= 0xd800 && a <= 0xdbff && i + 1 < texto.length) {
    const b = texto.charCodeAt(i + 1)
    if (b >= 0xdc00 && b <= 0xdfff) return (a - 0xd800) * 0x400 + (b - 0xdc00) + 0x10000
  }
  return a
}

function claseDe(cp: number): number {
  if (cp < 0x10000) return CLASES[cp] as number
  return cp >= 0xe0000 && cp <= 0xe0fff ? INVISIBLE : SIGNO
}

function cadenaDe(cp: number): string {
  if (cp < 0x10000) return String.fromCharCode(cp)
  const resto = cp - 0x10000
  return String.fromCharCode(0xd800 + (resto >> 10), 0xdc00 + (resto & 0x3ff))
}

// ---------------------------------------------------------------------------------------------------
// Partir
// ---------------------------------------------------------------------------------------------------

/** Clase de un trozo: palabra (letras), número (cifras) o signo (cualquier otro carácter visible). */
export type ClaseTrozo = 'palabra' | 'numero' | 'signo'

export interface Trozo {
  clase: ClaseTrozo
  /** El trozo tal como está en el texto (si lleva un carácter invisible dentro, lo conserva). */
  texto: string
  /** Posición del primer carácter en el texto original. */
  inicio: number
  /** Posición siguiente a la del último carácter. */
  fin: number
}

/**
 * Recorre el texto y avisa de cada trozo, sin crear objetos (para preparar el índice de una biblioteca
 * entera). Reglas:
 *
 * - palabra: letras seguidas; número: cifras seguidas de la misma clase (corrientes, voladas o
 *   subíndices); signo: cualquier otro carácter visible, de uno en uno.
 * - Letras y cifras nunca van en el mismo trozo.
 * - Una marca suelta (una tilde que llega separada de su letra) pertenece al carácter que tiene delante.
 * - Los espacios separan y no forman trozo. Los caracteres invisibles no separan ni forman trozo: si
 *   están dentro de una palabra, la palabra sigue siendo una.
 */
export function recorrer(texto: string, visitar: (clase: ClaseTrozo, inicio: number, fin: number) => void): void {
  const largo = texto.length
  let i = 0
  while (i < largo) {
    const cp = puntoEn(texto, i)
    const clase = claseDe(cp)
    if (clase === BLANCO || clase === INVISIBLE) {
      i += cp > 0xffff ? 2 : 1
      continue
    }
    const seAlarga = clase === LETRA || clase === CIFRA || clase === VOLADA || clase === SUBINDICE
    let fin = i + (cp > 0xffff ? 2 : 1)
    for (;;) {
      // Se saltan los invisibles; el trozo solo sigue si detrás viene algo que lo continúa.
      let k = fin
      let otro = -1
      let claseOtro = -1
      while (k < largo) {
        otro = puntoEn(texto, k)
        claseOtro = claseDe(otro)
        if (claseOtro !== INVISIBLE) break
        k += otro > 0xffff ? 2 : 1
      }
      if (k >= largo) break
      if (claseOtro !== MARCA && !(seAlarga && claseOtro === clase)) break
      fin = k + (otro > 0xffff ? 2 : 1)
    }
    visitar(clase === LETRA ? 'palabra' : seAlarga ? 'numero' : 'signo', i, fin)
    i = fin
  }
}

/** Parte el texto en trozos: palabras, números y signos, con su posición en el texto original. */
export function partir(texto: string): Trozo[] {
  const trozos: Trozo[] = []
  recorrer(texto, (clase, inicio, fin) => {
    trozos.push({ clase, texto: texto.slice(inicio, fin), inicio, fin })
  })
  return trozos
}

// ---------------------------------------------------------------------------------------------------
// Plegar
// ---------------------------------------------------------------------------------------------------

/**
 * Pliega un texto para buscar: sin mayúsculas, tildes ni diéresis; la eñe se conserva.
 *
 * - Cada letra se cambia por la de la tabla («É» -> «e», «ü» -> «u», «Ñ» -> «ñ», «æ» -> «ae», «ß» -> «ss»).
 * - Las marcas sueltas se quitan, salvo la virgulilla que sigue a una «n»: esa «n» es una eñe.
 * - Las cifras voladas y los subíndices pasan a cifras corrientes.
 * - Los caracteres invisibles se quitan. Todo lo demás (espacios, signos) queda igual.
 */
export function plegar(texto: string): string {
  const largo = texto.length
  let salida = ''
  let trasEne = false // el caracter anterior era exactamente "n" o "N"
  let i = 0
  while (i < largo) {
    const cp = puntoEn(texto, i)
    i += cp > 0xffff ? 2 : 1
    if (cp >= 0x61 && cp <= 0x7a) {
      // camino rápido: minúscula corriente
      salida += String.fromCharCode(cp)
      trasEne = cp === 0x6e
      continue
    }
    const clase = claseDe(cp)
    if (clase === INVISIBLE) continue
    if (clase === MARCA) {
      if (cp === 0x0303 && trasEne) salida = salida.slice(0, -1) + ENIE
      trasEne = false
      continue
    }
    trasEne = cp === 0x4e
    const plegado = PLEGADO.get(cp)
    salida += plegado !== undefined ? plegado : cadenaDe(cp)
  }
  return salida
}

/** Una palabra o un número del texto, ya plegado, con su sitio. */
export interface Termino {
  clase: 'palabra' | 'numero'
  /** Lo que se guarda en el índice y lo que se busca. */
  plegada: string
  /** Posición en el texto original (para resaltar): `texto.slice(inicio, fin)`. */
  inicio: number
  fin: number
  /** Puesto entre las palabras y los números del texto: 0, 1, 2... (los signos no cuentan). */
  orden: number
  /** Va pegada al término anterior, sin espacio ni signo en medio: «Dios2», «448Juan», «COP28». */
  pegada: boolean
}

/**
 * Palabras y números del texto, plegados y con su posición: lo que se indexa y lo que se resalta.
 * Una búsqueda se prepara con esta misma función: «Dios2» son los términos «dios» y «2».
 */
export function palabrasPlegadas(texto: string): Termino[] {
  const terminos: Termino[] = []
  let finAnterior = -1 // fin del trozo anterior, si era palabra o numero
  recorrer(texto, (clase, inicio, fin) => {
    if (clase === 'signo') {
      finAnterior = -1
      return
    }
    let pegada = finAnterior >= 0
    for (let k = finAnterior; pegada && k < inicio; ) {
      const cp = puntoEn(texto, k)
      if (claseDe(cp) !== INVISIBLE) pegada = false
      k += cp > 0xffff ? 2 : 1
    }
    terminos.push({ clase, plegada: plegar(texto.slice(inicio, fin)), inicio, fin, orden: terminos.length, pegada })
    finAnterior = fin
  })
  return terminos
}

// ---------------------------------------------------------------------------------------------------
// NFC (lo único que se deja al motor)
// ---------------------------------------------------------------------------------------------------

/**
 * Unifica cómo se guardan las tildes (NFC), sin cambiar lo que se ve. El programa lector la aplica una
 * vez al texto de cada lugar, antes de guardarlo; la app, a lo que escribe el dueño.
 */
export function normalizarTexto(texto: string): string {
  return texto.normalize('NFC')
}

// ---------------------------------------------------------------------------------------------------
// Cotejo: comparar sin plegar, trozo a trozo
// ---------------------------------------------------------------------------------------------------

/** Signos que cuentan como iguales aunque cambie su forma. */
export type Familia = 'comillas' | 'rayas' | 'puntos suspensivos'

interface Atomo {
  /** Lo que se compara. */
  clave: string
  /** Lo que había (sin invisibles), para saber si solo cambia la forma del signo. */
  visto: string
  familia: Familia | null
  /** Índice del trozo en la lista de `partir`. */
  trozo: number
  numero: boolean
}

/** El trozo sin caracteres invisibles y con las tildes unificadas (NFC solo si hace falta). */
function formaVisible(texto: string): string {
  let limpio = ''
  let unificar = false
  let i = 0
  while (i < texto.length) {
    const cp = puntoEn(texto, i)
    const ancho = cp > 0xffff ? 2 : 1
    if (claseDe(cp) !== INVISIBLE) {
      // Por debajo de U+0300 no hay nada que NFC pueda cambiar.
      if (cp >= 0x0300) unificar = true
      limpio += texto.slice(i, i + ancho)
    }
    i += ancho
  }
  return unificar ? limpio.normalize('NFC') : limpio
}

function atomosDe(trozos: readonly Trozo[]): Atomo[] {
  const atomos: Atomo[] = []
  for (let k = 0; k < trozos.length; k++) {
    const trozo = trozos[k] as Trozo
    const visto = formaVisible(trozo.texto)
    if (trozo.clase !== 'signo') {
      atomos.push({ clave: visto, visto, familia: null, trozo: k, numero: trozo.clase === 'numero' })
      continue
    }
    const cp = visto.length === 1 ? visto.charCodeAt(0) : -1
    if (cp === PUNTOS_SUSPENSIVOS) {
      for (let v = 0; v < 3; v++) atomos.push({ clave: '.', visto, familia: 'puntos suspensivos', trozo: k, numero: false })
    } else if (ES_COMILLA.has(cp)) {
      atomos.push({ clave: '"', visto, familia: 'comillas', trozo: k, numero: false })
    } else if (ES_RAYA.has(cp)) {
      atomos.push({ clave: '-', visto, familia: 'rayas', trozo: k, numero: false })
    } else {
      atomos.push({ clave: visto, visto, familia: visto === '.' ? 'puntos suspensivos' : null, trozo: k, numero: false })
    }
  }
  return atomos
}

function anotarCambio(cambios: Familia[], a: Atomo, b: Atomo): void {
  if (a.visto === b.visto) return
  const familia = a.familia !== null ? a.familia : b.familia
  if (familia !== null && cambios.indexOf(familia) < 0) cambios.push(familia)
}

export interface Comparacion {
  /** Los dos textos tienen los mismos trozos, en el mismo orden. */
  iguales: boolean
  /** Si son iguales: qué signos cambian de forma («coincide; solo cambia el tipo de comillas»). */
  soloCambia: Familia[]
  /** Si no lo son: el primer trozo que no coincide en cada texto (null si ese texto ya se acabó). */
  diferencia: { enA: Trozo | null; enB: Trozo | null } | null
}

/**
 * Compara dos textos enteros trozo a trozo, sin plegar: cuentan las mayúsculas, las tildes y la
 * puntuación. No cuentan los espacios (ni cuántos ni de qué clase) ni los caracteres invisibles, y
 * las distintas formas de comillas, rayas y puntos suspensivos valen como iguales.
 */
export function compararTextos(a: string, b: string): Comparacion {
  const trozosA = partir(a)
  const trozosB = partir(b)
  const atomosA = atomosDe(trozosA)
  const atomosB = atomosDe(trozosB)
  const soloCambia: Familia[] = []
  const comunes = Math.min(atomosA.length, atomosB.length)
  for (let k = 0; k < comunes; k++) {
    const x = atomosA[k] as Atomo
    const y = atomosB[k] as Atomo
    if (x.clave !== y.clave) {
      return { iguales: false, soloCambia: [], diferencia: { enA: trozosA[x.trozo] as Trozo, enB: trozosB[y.trozo] as Trozo } }
    }
    anotarCambio(soloCambia, x, y)
  }
  if (atomosA.length !== atomosB.length) {
    const x = atomosA[comunes]
    const y = atomosB[comunes]
    return {
      iguales: false,
      soloCambia: [],
      diferencia: { enA: x ? (trozosA[x.trozo] as Trozo) : null, enB: y ? (trozosB[y.trozo] as Trozo) : null },
    }
  }
  return { iguales: true, soloCambia, diferencia: null }
}

/** Una llamada de nota que el programa lector quitó del texto del lugar y guardó aparte. */
export interface LlamadaDeNota {
  /** El número de la nota, en cifras: «12». */
  numero: string
  /** Posición del texto del lugar donde estaba la llamada. */
  posicion: number
}

export interface Tramo {
  inicioCita: number
  finCita: number
  inicioLugar: number
  finLugar: number
}

export interface Cotejo {
  coincide: boolean
  /**
   * '' si coincide. 'cita vacia': no hay nada que comparar. 'no encontrada': hay trozos de la cita
   * que no están en el lugar (ver `noEncontrados`). 'no seguidas': todos están y en ese orden, pero
   * no seguidos (falta un corte «[...]» o sobra texto).
   */
  motivo: '' | 'cita vacia' | 'no encontrada' | 'no seguidas'
  /** Si coincide: qué signos cambian de forma. */
  soloCambia: Familia[]
  /**
   * Si coincide: cada tramo seguido del lugar (para resaltarlo) y a qué parte de la cita corresponde. Un
   * añadido o una llamada de nota en medio no cortan el tramo: la parte de la cita puede llevarlos dentro.
   */
  tramos: Tramo[]
  /** Si no coincide: los trozos de la cita que no se encuentran, en su orden. */
  noEncontrados: Trozo[]
  /**
   * Si no coincide: el primer trozo de la cita que ya no casa con el lugar (lo anterior sí coincide,
   * seguido). Sirve para señalar algo también cuando `noEncontrados` está vacío: una palabra cambiada
   * por otra que aparece en otro punto del mismo lugar. null si coincide o si la cita está vacía.
   */
  seRompeEn: Trozo | null
}

interface Salto {
  /** Primer átomo después del grupo. */
  hasta: number
  clase: 'corte' | 'anadido' | 'llamada'
  numero: string
}

/**
 * Coteja una cita con el texto de un lugar (o de varios lugares seguidos, unidos con un espacio).
 *
 * - La cita tiene que estar en el lugar trozo a trozo y seguida; empieza y acaba en trozo entero (una
 *   cita cortada a mitad de palabra, o de un número como «1.234», no coincide).
 * - «[...]» o «[…]» en la cita es un corte: salta texto del lugar, sin cambiar el orden. Si el propio
 *   lugar lleva ese corte escrito, vale como texto.
 * - Un corchete con palabras (o con un signo: «[?]») es un añadido del dueño y se admite; un corchete que
 *   solo lleva cifras («[12]», «[1.234]», «[1965-1966]») o solo puntos («[..]») nunca es un añadido.
 * - Un número de la cita (suelto, entre corchetes o entre paréntesis) se pasa por alto solo si el lugar
 *   tiene anotada ahí una llamada de nota con ese número (`llamadas`), y una sola vez por llamada.
 * - Los corchetes del propio lugar son texto: un corchete de la cita no vale como añadido si es igual a
 *   uno del lugar, ni si ocupa el sitio de uno del lugar («uno [doz]» por «uno [dos]»).
 * - Unos puntos suspensivos no se pueden cortar por la mitad: «uno.» no coincide con «uno...».
 * - Tiene que casar al menos una palabra o un número: una cita de solo signos o de solo añadidos no vale
 *   (si el lugar lleva ese corchete escrito, no es un añadido, sino texto).
 */
export function cotejarCita(cita: string, lugar: string, llamadas: readonly LlamadaDeNota[] = []): Cotejo {
  const trozosCita = partir(cita)
  const trozosLugar = partir(lugar)
  const A = atomosDe(trozosCita)
  const L = atomosDe(trozosLugar)
  const numerosDeNota = new Set<string>()
  for (const llamada of llamadas) numerosDeNota.add(plegar(llamada.numero))

  // Corchetes del propio lugar que llevan palabras o números: dónde empiezan, dónde acaban y qué dicen.
  const abreLugar = new Uint8Array(L.length)
  const cierraLugar = new Uint8Array(L.length)
  const corchetesLugar = new Set<string>()
  const contenido = (atomos: readonly Atomo[], desde: number, hasta: number): string => {
    let texto = ''
    for (let r = desde; r < hasta; r++) texto += (atomos[r] as Atomo).clave + ' '
    return texto
  }
  for (let j = 0, abierto = -1, terminos = false; j < L.length; j++) {
    const atomo = L[j] as Atomo
    if (atomo.clave === '[') {
      abierto = j
      terminos = false
    } else if (atomo.clave === ']') {
      if (abierto >= 0 && terminos) {
        abreLugar[abierto] = cierraLugar[j] = 1
        corchetesLugar.add(contenido(L, abierto + 1, j))
      }
      abierto = -1
    } else if ((trozosLugar[atomo.trozo] as Trozo).clase !== 'signo') terminos = true
  }

  // Grupos de la cita que pueden no ser texto: cortes, añadidos y llamadas de nota.
  const saltos: (Salto | undefined)[] = []
  const fueraDelInforme = new Uint8Array(A.length) // cortes y anadidos: no se dan por "no encontrados"
  for (let p = 0; p < A.length; p++) {
    const atomo = A[p] as Atomo
    if (atomo.clave === '[') {
      let q = p + 1
      while (q < A.length && (A[q] as Atomo).clave !== ']' && (A[q] as Atomo).clave !== '[') q++
      if (q >= A.length || (A[q] as Atomo).clave !== ']') continue
      const dentro = q - p - 1
      let soloPuntos = dentro === 3
      for (let r = p + 1; soloPuntos && r < q; r++) soloPuntos = (A[r] as Atomo).clave === '.'
      if (soloPuntos) saltos[p] = { hasta: q + 1, clase: 'corte', numero: '' }
      else if (dentro === 1 && (A[p + 1] as Atomo).numero) saltos[p] = { hasta: q + 1, clase: 'llamada', numero: plegar((A[p + 1] as Atomo).clave) }
      else if (dentro > 0) {
        // Con cifras y sin ninguna palabra («[1.234]», «[1965-1966]») no es un añadido: es texto.
        let palabras = false
        let numeros = false
        let puntos = false // «[..]» o «[....]»: un corte mal escrito, no un añadido
        for (let r = p + 1; r < q; r++) {
          if ((A[r] as Atomo).numero) numeros = true
          else if ((A[r] as Atomo).clave === '.') puntos = true
          else if ((trozosCita[(A[r] as Atomo).trozo] as Trozo).clase === 'palabra') palabras = true
        }
        if ((palabras || (!numeros && !puntos)) && !corchetesLugar.has(contenido(A, p + 1, q))) saltos[p] = { hasta: q + 1, clase: 'anadido', numero: '' }
      }
      const salto = saltos[p]
      if (salto !== undefined && salto.clase !== 'llamada') for (let r = p; r <= q; r++) fueraDelInforme[r] = 1
    } else if (atomo.clave === '(' && p + 2 < A.length && (A[p + 1] as Atomo).numero && (A[p + 2] as Atomo).clave === ')') {
      saltos[p] = { hasta: p + 3, clase: 'llamada', numero: plegar((A[p + 1] as Atomo).clave) }
    } else if (atomo.numero) {
      saltos[p] = { hasta: p + 1, clase: 'llamada', numero: plegar(atomo.clave) }
    }
  }
  // Un número solo puede ser una llamada de nota si el lugar tiene anotada una con ese número.
  for (let p = 0; p < saltos.length; p++) {
    const salto = saltos[p]
    if (salto !== undefined && salto.clase === 'llamada' && !numerosDeNota.has(salto.numero)) saltos[p] = undefined
  }

  // Átomos de la cita que van justo detrás de un añadido.
  const trasAnadido = new Uint8Array(A.length + 1)
  for (const salto of saltos) if (salto !== undefined && salto.clase === 'anadido') trasAnadido[salto.hasta] = 1

  // ¿Se puede cortar el lugar justo antes del átomo j (`queda`: qué lado se cita)? No, si es a mitad de unos puntos suspensivos o de un
  // número escrito con punto o coma («1.234,56»): sería como cortar a mitad de palabra.
  const seguidos = (j: number): boolean => {
    if (j < 1 || j >= L.length) return false
    const hasta = (trozosLugar[(L[j] as Atomo).trozo] as Trozo).inicio
    for (let k = (trozosLugar[(L[j - 1] as Atomo).trozo] as Trozo).fin; k < hasta; ) {
      const cp = puntoEn(lugar, k)
      if (claseDe(cp) !== INVISIBLE) return false
      k += cp > 0xffff ? 2 : 1
    }
    return true
  }
  const sePuedeCortar = (j: number, queda: 'antes' | 'despues'): boolean => {
    if (j === 0 || j >= L.length) return true
    if ((L[j] as Atomo).trozo === (L[j - 1] as Atomo).trozo) return false
    // Puntos seguidos escritos de uno en uno («...», o «....» si además acaba la frase): el lado que se
    // cita se tiene que quedar con grupos enteros de tres, o con ninguno.
    if ((L[j - 1] as Atomo).visto === '.' && (L[j] as Atomo).visto === '.' && seguidos(j)) {
      let puntos = 1
      if (queda === 'antes') for (let k = j - 1; k > 0 && (L[k - 1] as Atomo).visto === '.' && seguidos(k); k--) puntos++
      else for (let k = j; k + 1 < L.length && (L[k + 1] as Atomo).visto === '.' && seguidos(k + 1); k++) puntos++
      if (puntos % 3 !== 0) return false
    }
    // m: el átomo que tendría que ser el punto o la coma.
    for (const m of [j - 1, j]) {
      const signo = (L[m] as Atomo).visto
      if ((signo === '.' || signo === ',') && seguidos(m) && seguidos(m + 1) && (L[m - 1] as Atomo).numero && (L[m + 1] as Atomo).numero) return false
    }
    return true
  }
  // Átomos del lugar por los que puede seguir la cita tras una llamada con ese número: el que viene justo
  // detrás de ella. Si no se puede saltar texto (`suelto`), la llamada tiene que estar justo antes de `j`.
  // `usada`: la última llamada que ya ha gastado la cita desde el último texto (cada una vale una vez, y en
  // su orden). Devuelve parejas [átomo del lugar, llamada].
  const enOrden = llamadas.slice().sort((a, b) => a.posicion - b.posicion)
  const trasLlamada = (numero: string, j: number, suelto: boolean, usada: number): [number, number][] => {
    const desde = j > 0 ? (trozosLugar[(L[j - 1] as Atomo).trozo] as Trozo).fin : 0
    const destinos: [number, number][] = []
    for (let n = usada + 1; n < enOrden.length; n++) {
      const llamada = enOrden[n] as LlamadaDeNota
      if (llamada.posicion < desde || plegar(llamada.numero) !== numero) continue
      let k = j
      while (k < L.length && (trozosLugar[(L[k] as Atomo).trozo] as Trozo).inicio < llamada.posicion) k++
      if (!suelto && k !== j) break
      if (!destinos.some((d) => d[0] === k)) destinos.push([k, n])
    }
    return destinos
  }

  const esTermino = (p: number): boolean => (trozosCita[(A[p] as Atomo).trozo] as Trozo).clase !== 'signo'
  const pares: number[] = [] // [atomo de la cita, atomo del lugar, ...]
  const fallidos = new Set<string>()
  // Si desde el átomo p, pudiendo saltar texto, no se casa a partir de j, tampoco desde más adelante.
  const topeSuelto = new Map<string, number>()
  let lejos = 0 // el átomo de la cita más avanzado al que se llega casando
  // p: átomo de la cita; j: átomo del lugar; suelto: antes del siguiente trozo se puede saltar texto
  // del lugar (al principio y tras un corte); usada: ver `trasLlamada` (-1 si después ya ha casado texto);
  // hayTermino: ya ha casado alguna palabra o número.
  const casar = (p: number, j: number, suelto: boolean, usada: number, hayTermino: boolean): boolean => {
    for (;;) {
      lejos = Math.max(lejos, Math.min(p, A.length - 1))
      if (p === A.length) return hayTermino && sePuedeCortar(j, 'antes')
      if (suelto || saltos[p] !== undefined) break
      if (j >= L.length || (L[j] as Atomo).clave !== (A[p] as Atomo).clave) return false
      pares.push(p, j)
      if (esTermino(p)) hayTermino = true
      p++
      j++
      usada = -1
    }
    const llaveSuelta = p + ' ' + usada + (hayTermino ? ' t' : '')
    const llave = llaveSuelta + ' ' + j
    const tope = suelto ? (topeSuelto.get(llaveSuelta) ?? L.length + 1) : 0
    if (suelto ? j >= tope : fallidos.has(llave)) return false
    const base = pares.length
    const salto = saltos[p]
    const clave = (A[p] as Atomo).clave
    // 1) Como texto.
    if (suelto) {
      for (let k = j; k < L.length && k < tope; k++) {
        if ((L[k] as Atomo).clave !== clave || !sePuedeCortar(k, 'despues')) continue
        if (k > 0 && trasAnadido[p] === 1 && cierraLugar[k - 1] === 1) continue
        pares.push(p, k)
        if (casar(p + 1, k + 1, false, -1, hayTermino || esTermino(p))) return true
        pares.length = base
      }
    } else if (j < L.length && (L[j] as Atomo).clave === clave) {
      pares.push(p, j)
      if (casar(p + 1, j + 1, false, -1, hayTermino || esTermino(p))) return true
      pares.length = base
    }
    // 2) Como corte, añadido o llamada de nota.
    if (salto !== undefined) {
      const vale =
        salto.clase === 'corte' ? sePuedeCortar(j, 'antes') && casar(salto.hasta, j, true, usada, hayTermino)
        : salto.clase === 'anadido' ? (suelto || abreLugar[j] !== 1) && casar(salto.hasta, j, suelto, usada, hayTermino)
        : trasLlamada(salto.numero, j, suelto, usada).some((d) => casar(salto.hasta, d[0], false, d[1], hayTermino))
      if (vale) return true
      pares.length = base
    }
    if (suelto) topeSuelto.set(llaveSuelta, j)
    else fallidos.add(llave)
    return false
  }

  const vacio: Cotejo = { coincide: false, motivo: 'cita vacia', soloCambia: [], tramos: [], noEncontrados: [], seRompeEn: null }
  let hayTexto = false
  for (let p = 0; p < A.length; p++) if (fueraDelInforme[p] === 0 && esTermino(p)) hayTexto = true

  if (casar(0, 0, true, -1, false)) {
    const soloCambia: Familia[] = []
    const tramos: Tramo[] = []
    for (let k = 0; k < pares.length; k += 2) {
      const a = A[pares[k] as number] as Atomo
      const l = L[pares[k + 1] as number] as Atomo
      anotarCambio(soloCambia, a, l)
      const enCita = trozosCita[a.trozo] as Trozo
      const enLugar = trozosLugar[l.trozo] as Trozo
      const ultimo = tramos[tramos.length - 1]
      const sigue = k > 0 && (pares[k + 1] as number) === (pares[k - 1] as number) + 1
      if (ultimo !== undefined && sigue) {
        ultimo.finCita = enCita.fin
        ultimo.finLugar = enLugar.fin
      } else {
        tramos.push({ inicioCita: enCita.inicio, finCita: enCita.fin, inicioLugar: enLugar.inicio, finLugar: enLugar.fin })
      }
    }
    return { coincide: true, motivo: '', soloCambia, tramos, noEncontrados: [], seRompeEn: null }
  }

  if (!hayTexto) return vacio

  // No coincide: se dice qué trozos de la cita no están en el lugar (la subsecuencia común más larga
  // marca los que sí están y en su orden).
  const propios: number[] = []
  for (let p = 0; p < A.length; p++) if (fueraDelInforme[p] === 0) propios.push(p)
  const n = propios.length
  const m = L.length
  const hallado = new Uint8Array(n)
  if (n * m <= 6000000) {
    const ancho = m + 1
    const tabla = new Uint16Array((n + 1) * ancho)
    for (let x = n - 1; x >= 0; x--) {
      const clave = (A[propios[x] as number] as Atomo).clave
      for (let y = m - 1; y >= 0; y--) {
        tabla[x * ancho + y] =
          clave === (L[y] as Atomo).clave
            ? (tabla[(x + 1) * ancho + y + 1] as number) + 1
            : Math.max(tabla[(x + 1) * ancho + y] as number, tabla[x * ancho + y + 1] as number)
      }
    }
    for (let x = 0, y = 0; x < n && y < m; ) {
      if ((A[propios[x] as number] as Atomo).clave === (L[y] as Atomo).clave) {
        hallado[x] = 1
        x++
        y++
      } else if ((tabla[(x + 1) * ancho + y] as number) >= (tabla[x * ancho + y + 1] as number)) x++
      else y++
    }
  } else {
    // Textos enormes: se mira solo si cada trozo de la cita está en algún sitio del lugar.
    const claves = new Set<string>()
    for (const atomo of L) claves.add(atomo.clave)
    for (let x = 0; x < n; x++) if (claves.has((A[propios[x] as number] as Atomo).clave)) hallado[x] = 1
  }
  // Una llamada de nota reconocida no es lo que falla, salvo que no quede otra cosa que señalar.
  const deLlamada = new Uint8Array(A.length)
  for (let p = 0; p < saltos.length; p++) {
    const salto = saltos[p]
    if (salto !== undefined && salto.clase === 'llamada') for (let r = p; r < salto.hasta; r++) deLlamada[r] = 1
  }
  let soloLlamadas = true
  for (let x = 0; x < n; x++) if (hallado[x] === 0 && deLlamada[propios[x] as number] === 0) soloLlamadas = false
  const noEncontrados: Trozo[] = []
  let ultimoTrozo = -1
  for (let x = 0; x < n; x++) {
    const trozo = (A[propios[x] as number] as Atomo).trozo
    if (!soloLlamadas && deLlamada[propios[x] as number] === 1) continue
    if (hallado[x] === 0 && trozo !== ultimoTrozo) {
      noEncontrados.push(trozosCita[trozo] as Trozo)
      ultimoTrozo = trozo
    }
  }
  return {
    coincide: false,
    motivo: noEncontrados.length > 0 ? 'no encontrada' : 'no seguidas',
    soloCambia: [],
    tramos: [],
    noEncontrados,
    seRompeEn: trozosCita[(A[lejos] as Atomo).trozo] as Trozo,
  }
}

// ---------------------------------------------------------------------------------------------------
// Autocomprobación (para la app, al arrancar, y para el programa lector, antes de empezar)
// ---------------------------------------------------------------------------------------------------

/**
 * Huella de todas las tablas: un número que cambia si cambia la clase o el plegado de cualquier
 * carácter. Sirve para detectar una copia estropeada de este archivo (por ejemplo, al empaquetarlo).
 */
export function huellaDeTablas(): string {
  let h = 0x811c9dc5
  const mezclar = (n: number): void => {
    h = Math.imul(h ^ (n & 0xff), 0x01000193)
    h = Math.imul(h ^ ((n >>> 8) & 0xff), 0x01000193)
    h = Math.imul(h ^ ((n >>> 16) & 0xff), 0x01000193)
  }
  for (let cp = 0; cp < 0x10000; cp++) {
    mezclar(CLASES[cp] as number)
    const plegado = PLEGADO.get(cp)
    if (plegado !== undefined) {
      mezclar(cp)
      for (let k = 0; k < plegado.length; k++) mezclar(plegado.charCodeAt(k))
    }
  }
  for (const cp of [0xe0000, 0xe0fff, 0x1f600]) mezclar(claseDe(cp))
  for (const cp of COMILLAS) mezclar(cp)
  for (const cp of RAYAS) mezclar(cp)
  mezclar(PUNTOS_SUSPENSIVOS)
  return ('0000000' + (h >>> 0).toString(16)).slice(-8)
}

/** Cómo quedan partido y plegado un texto, en una línea (para la tabla de control). */
export function resumen(texto: string): string {
  const trozos = partir(texto)
    .map((t) => t.clase.charAt(0) + t.inicio + '-' + t.fin)
    .join(' ')
  const terminos = palabrasPlegadas(texto)
    .map((t) => (t.pegada ? '+' : '') + t.plegada)
    .join(' ')
  return trozos + ' | ' + terminos
}

// Tabla de control: [texto, cómo debe quedar]. Frases ficticias; cada una ejercita una regla.
// (p = palabra, n = número, s = signo, con inicio-fin; tras la barra, los términos plegados; «+» = pegado.)
const TABLA_DE_CONTROL: readonly (readonly [string, string])[] = [
  ['Dios2 y 448Juan', 'p0-4 n4-5 p6-7 n8-11 p11-15 | dios +2 y 448 +juan'],
  ['\u00bfQu\u00e9 PING\u00dcINO, a\u00f1o o ano?', 's0-1 p1-4 p5-13 s13-14 p15-18 p19-20 p21-24 s24-25 | que pinguino a\u00f1o o ano'],
  ['an\u0303o y pingu\u0308ino\u0301', 'p0-4 p5-6 p7-17 | a\u00f1o y pinguino'],
  ['te\u00f3logo-moralista de 1965-1966', 'p0-7 s7-8 p8-17 p18-20 n21-25 s25-26 n26-30 | teologo moralista de 1965 1966'],
  ["L'Astro y d\u2019Abeto", 'p0-1 s1-2 p2-7 p8-9 p10-11 s11-12 p12-17 | l astro y d abeto'],
  ['n.\u00ba 3, 1.\u00ba, M.\u00aa y S.S.', 'p0-1 s1-2 s2-3 n4-5 s5-6 n7-8 s8-9 s9-10 s10-11 p12-13 s13-14 s14-15 p16-17 p18-19 s19-20 p20-21 s21-22 | n 3 1 m y s s'],
  ['1.234,56 y XIV', 'n0-1 s1-2 n2-5 s5-6 n6-8 p9-10 p11-14 | 1 234 56 y xiv'],
  ['nota\u00b9\u00b2 y H\u2082O', 'p0-4 n4-6 p7-8 p9-10 n10-11 p11-12 | nota +12 y h +2 +o'],
  ['C\u0153ur, c\u00e6li, \ufb01n, Stra\u00dfe, Wojty\u0142a', 'p0-4 s4-5 p6-10 s10-11 p12-14 s14-15 p16-22 s22-23 p24-31 | coeur caeli fin strasse wojtyla'],
  ['\u00e7 \u00e0 \u00f6 \u00e3 \u015f \u0130 \u0131', 'p0-1 p2-3 p4-5 p6-7 p8-9 p10-11 p12-13 | c a o a s i i'],
  ['\u039b\u039f\u0393\u039f\u03a3 \u03bb\u03cc\u03b3\u03bf\u03c2', 'p0-5 p6-11 | \u03bb\u03bf\u03b3\u03bf\u03c3 \u03bb\u03bf\u03b3\u03bf\u03c3'],
  ['\u05e9\u05b8\u05c1\u05dc\u05d5\u05b9\u05dd', 'p0-7 | \u05e9\u05dc\u05d5\u05dd'],
  ['mise\u00adricordia y luz\u200b.', 'p0-13 p14-15 p16-19 s20-21 | misericordia y luz'],
  ['uno\u00a0dos\u2003tres\n\u00abcuatro\u00bb\u2014cinco\u2026', 'p0-3 p4-7 p8-12 s13-14 p14-20 s20-21 s21-22 p22-27 s27-28 | uno dos tres cuatro cinco'],
  ['n\u00ba, 25\u1d52 y 2\u00b0', 'p0-1 s1-2 s2-3 n4-6 s6-7 p8-9 n10-11 s11-12 | n 25 y 2'],
  ['a_b @ \ud83d\ude00 \ud83d', 'p0-1 s1-2 p2-3 s4-5 s6-8 s9-10 | a b'],
]

// NFC: [como llega, como debe quedar]. Garantizado por la norma para estos caracteres.
const CONTROL_NFC: readonly (readonly [string, string])[] = [
  ['a\u0301e\u0301i\u0301o\u0301u\u0301', '\u00e1\u00e9\u00ed\u00f3\u00fa'],
  ['n\u0303N\u0303u\u0308U\u0308', '\u00f1\u00d1\u00fc\u00dc'],
  ['c\u0327a\u0300o\u0308a\u0303', '\u00e7\u00e0\u00f6\u00e3'],
  ['a\u0323\u0302e\u0302\u0303', '\u1ead\u1ec5'],
  ['a\u0301\u0323', '\u1ea1\u0301'],
  ['\u212b\u2126\u212a', '\u00c5\u03a9K'],
  ['\u03b1\u0301\u1f71', '\u03ac\u03ac'],
  ['\ufb35', '\u05d5\u05bc'],
  ['\u00e6\ufb01\u00df\u0142\u00ba\u2026', '\u00e6\ufb01\u00df\u0142\u00ba\u2026'],
]

/**
 * Comprueba, en el aparato donde se ejecuta, que esta copia de la función da lo que debe.
 * Devuelve la lista de fallos; vacía si todo está bien. Si no está vacía, la app no debe localizar
 * (ni el programa lector preparar una biblioteca) con esta copia.
 */
export function autocomprobar(): string[] {
  const fallos: string[] = []
  if (HUELLA_TABLAS !== huellaDeTablas()) fallos.push('tablas: la huella es ' + huellaDeTablas() + ' y deberia ser ' + HUELLA_TABLAS)
  for (let k = 0; k < TABLA_DE_CONTROL.length; k++) {
    const caso = TABLA_DE_CONTROL[k] as readonly [string, string]
    if (resumen(caso[0]) !== caso[1]) fallos.push('caso de control ' + (k + 1))
  }
  for (let k = 0; k < CONTROL_NFC.length; k++) {
    const caso = CONTROL_NFC[k] as readonly [string, string]
    if (normalizarTexto(caso[0]) !== caso[1] || normalizarTexto(caso[1]) !== caso[1]) fallos.push('NFC, caso ' + (k + 1))
  }
  const cita = compararTextos('\u00abuno\u00bb \u2014 dos...', '"uno" - dos\u2026')
  if (!cita.iguales || cita.soloCambia.length !== 3) fallos.push('cotejo: equivalencias de signos')
  if (compararTextos('cami\u00f3n', 'camion').iguales || compararTextos('Luz', 'luz').iguales) fallos.push('cotejo: tildes y mayusculas')
  return fallos
}
