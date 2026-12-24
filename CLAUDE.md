# Glosario espiritual: guía para agentes

Resumen para trabajar en este repositorio. **Manda el encargo de la versión 2, `docs/prompt-v2-glosario-biblico.md`**
(aprobado el 22-12-2026; se ejecuta por fases). El encargo anterior, `docs/prompt-mejorado.md`, sigue valiendo en
todo lo que el nuevo no cambie. Aquí solo se resume; para el detalle, y ante cualquier choque, valen ellos
(primero el nuevo).

## Versión 2, en construcción

- **Qué será:** un glosario de palabras de la Biblia (empezando por Lucas) definidas con citas literales de
  documentos de la Santa Sede, con una «biblioteca de fuentes» privada que el dueño carga en cada aparato y un
  «localizador» que enseña todos los lugares donde aparece una palabra. Fases 0 a 5 (sección 11 del encargo nuevo).
- **Dónde estamos:** el código publicado sigue siendo la versión 1.0.0, y lo que esta guía dice más abajo de la
  app, de sus datos y de sus reglas describe esa versión. La fase 0 solo comprueba y mide: no toca el código de
  la app ni sus pruebas. Cada fase que cambie una regla pone al día esta guía en su mismo pull request.
- **Cómo se cerró la fase 0** (24-12-2026): el dueño encargó decidir a quien trabajaba entonces aquí («Llévalo
  tú») y dio el visto bueno para construir. Ese encargo valió solo para las decisiones abiertas de ese informe:
  las listas de «Consulta al dueño antes de» siguen enteras (también fusionar en `main`). Lo decidido está en el
  apartado 2 de `docs/informe-fase-0.md`. Siguen sin decidir dos cosas: leer la web de la Santa Sede desde las
  máquinas de GitHub (la letra B de ese informe, que no es la «manera B» del localizador; necesita un sí expreso
  suyo y, mientras tanto, no se hace) y la forma de elegir una cita (la elige él en la fase 2). Las pruebas en
  sus aparatos no se hicieron: nada está probado en iPhone, iPad, Android ni Windows. La página de prueba se
  retiró.
- **Reglas del encargo nuevo que ya valen** (secciones 5, 10 y 13):
  - Ni el texto de la Biblia ni el de los documentos de la Santa Sede entran en este repositorio, en el sitio
    publicado, en los pull requests, en los informes, en los mensajes de commit, en los registros ni en las
    capturas: nunca una serie de 8 o más palabras seguidas (salvo las excepciones admitidas, que solo se añaden
    preguntando al dueño; hoy, cinco títulos y la lista de los doce meses, admitidas por encargo suyo el
    24-12-2026: apartado 9 del informe de la fase 0). Antes de cada commit se comprueba con un programa, no a
    ojo.
    Excepción hasta la fase 1: las dos citas de los 4 ejemplos, que siguen en `src/datos/ejemplos.ts`,
    `tests/unit/ejemplos.test.ts` y `tests/e2e/consulta.spec.ts`.
  - Las direcciones de documentos de la Santa Sede solo van en la documentación técnica (y, desde la fase 2, en
    la configuración del programa lector) y siempre en formato de código, para que no se puedan pulsar; nunca en
    títulos o descripciones de pull requests, comentarios ni mensajes de commit. Las de los ejemplos y sus
    pruebas desaparecen en la fase 1.
  - No se lee de forma automática la web de la Santa Sede ni la de la Conferencia Episcopal sin permiso expreso
    del dueño. Cuando se lea: una página cada 2 segundos o más, nunca varias a la vez, nunca desde la
    integración continua de este repositorio, y sin esquivar un rechazo (se para y se avisa).
  - Las páginas leídas y cualquier biblioteca con texto real viven solo en la carpeta de trabajo temporal o en
    el almacén privado del dueño; los programas que las manejan se niegan a escribir dentro de este repositorio.
  - Los datos de prueba son siempre ficticios: «biblioteca de prueba» con la marca «de prueba» y direcciones
    de `fuentes.invalid`; en las pruebas no hay ninguna dirección del servidor real.
  - Consulta al dueño, además de lo que dice «Forma de trabajar», antes de: crear repositorios; cualquier
    lectura automática de esas dos webs o cambiar su ritmo; cambiar la política de seguridad de contenido;
    cambiar, una vez aprobadas, la función que parte las palabras o la regla para contar párrafos; añadir una
    excepción al control de fragmentos o reescribir el historial; y cualquier cosa que lleve texto de las
    fuentes o de la Biblia a un sitio que no sea uno de sus aparatos, su almacén privado o la carpeta de trabajo.
  - El informe de cada fase lleva capturas en teléfono y computador, en claro y en oscuro, siempre con datos
    ficticios.

## El proyecto

- App web personal que funciona sin internet (PWA): un glosario de términos espirituales en el que cada definición lleva su fuente exacta. Los datos se guardan solo en el navegador (IndexedDB) y pasan de un aparato a otro con archivos de copia (`docs/formato-exportacion.md`).
- Vite 8 + TypeScript estricto, DOM sin framework (`src/ui/h.ts`), Dexie 4, MiniSearch 7 y vite-plugin-pwa 2 (`generateSW`, `registerType: 'prompt'`, `injectRegister: false`: la app registra `sw.js` en `src/pwa/registro.ts`).
- GitHub Actions (`.github/workflows/publicar.yml`) prueba cada push y pull request; solo `main` publica, en https://juantroyanoconstain-byte.github.io/Glosario-especializado/. El dueño no es programador: lo que escribas para él, en español sencillo y sin jerga.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm ci` | Instala las dependencias exactas de `package-lock.json` (las versiones van fijadas). |
| `npm run dev` | Servidor de desarrollo de Vite (sin la CSP, que solo se añade en la build). |
| `npm run build` | Build de producción en `dist/`, con la CSP y el service worker. |
| `npm run preview` | Sirve `dist/` en el puerto 4173 (`--strictPort`). |
| `npm run tipos` | `tsc --noEmit`. |
| `npm run test` | Vitest: `tests/unit/**/*.test.ts`, con IndexedDB simulada (fake-indexeddb). Un solo archivo: `npx vitest run tests/unit/<archivo>.test.ts`. |
| `npm run e2e` | Playwright en Chromium (`tests/e2e/`). No usa `dist/`: construye su propia build de producción en `.pruebas/normal`, con el interruptor de emergencia apagado (`DESACTIVAR_SIN_CONEXION=0`), y la sirve con `vite preview` y la ruta base real (fuera de CI, si ya hay algo en ese puerto, lo aprovecha). Arranca también `tests/e2e/servidor-dos-versiones.mjs`, que construye en `.pruebas/dos-versiones/` las versiones de prueba A y B (para el aviso de versión nueva) y C (con el interruptor encendido). |
| `npm run verificar` | tipos + test + build + e2e. Es lo que corre CI, tras `npx playwright install --with-deps chromium`. |

Si Playwright no puede descargar su navegador, usa el Chromium ya instalado en el entorno.

## Variables de entorno

- `RUTA_BASE`: ruta base (por defecto `/Glosario-especializado/`; `/` con dominio propio o Cloudflare). Se define en un único sitio, `ruta-base.ts`, y de ahí la toman Vite, el manifest, el service worker y las pruebas.
- `VERSION_APP`: solo para pruebas; la versión con la que se construye la app (por defecto, la de `package.json`; Vitest usa `pruebas`). La usa `servidor-dos-versiones.mjs`.
- `PUERTO_E2E` (4173) y `PUERTO_E2E_DOS_VERSIONES` (4174): puertos de las pruebas e2e; cámbialos para lanzar dos tandas a la vez desde copias distintas del repositorio.
- `DESACTIVAR_SIN_CONEXION`: interruptor de emergencia que quita el uso sin conexión (`selfDestroying` de vite-plugin-pwa) sin tocar los datos. Es una constante en `vite.config.ts` (normalmente `false`); la variable de entorno `DESACTIVAR_SIN_CONEXION`, si vale `1` o `0`, manda sobre ella (`interruptorEncendido`): las pruebas construyen así la app normal (`0`) y la de emergencia (`1`), valga lo que valga la constante. Encendido, la app no registra ningún service worker (`src/pwa/registro.ts`) y el `sw.js` de emergencia recarga una vez las páginas que controlaba, aunque haya un formulario a medias (lo escrito sigue anotado en localStorage): es la única excepción a no recargar nunca con un formulario a medias (comentario del principio de `src/pwa/registro.ts`). Cuándo y cómo usarlo: `docs/mantenimiento.md`.
- `CI`: Playwright usa 2 procesos en vez de 3, añade el informe para GitHub y no reutiliza un servidor ya abierto.

## Node

`.nvmrc` fija Node 26 para CI (`node-version-file`). En local, `engines` de `package.json` pide `>=22.12.0` (no hay `engine-strict`: npm solo avisa), pero Vitest declara `^22.12.0 || ^24.0.0 || >=26.0.0` (`package-lock.json`): usa Node 22 (desde 22.12), 24 o 26 en adelante; mejor, el de `.nvmrc`.

## Mapa

- `src/main.ts` (arranque) y `src/configuracion.ts` (lo que se decide al publicar, como `VERSION_DE_PRUEBA`).
- `src/dominio/`: reglas, sin almacenamiento. `tipos.ts` (estructura de los datos), `validacion.ts` (qué le falta a una definición para estar documentada), `fechas.ts` (precisión de las fechas y año para ordenar), `normalizar.ts` (NFC, plegado para buscar, `urlSegura`, orden con `Intl.Collator('es')`), `cita.ts` (copiar la cita).
- `src/datos/`: almacenamiento. `bd.ts` (Dexie: `NOMBRE_BD`, `VERSIONES_BD`), `apertura.ts` (abrir y migrar), `repositorio.ts` (acceso a los datos; guarda cada cambio al momento), `operaciones.ts`, `copias.ts` (exportar e importar), `fusion.ts`, `integridad.ts`, `instantaneas.ts`, `duplicados.ts`, `unir.ts`, `ejemplos.ts` (los 4 ejemplos de la sección 7), `proteccion.ts`, `recordatorio.ts`, `errores.ts`, `reloj.ts`, `estado.ts`.
- `src/busqueda/buscador.ts`: MiniSearch escondido detrás de `crearBuscador` / `Buscador`.
- `src/pwa/`: registro del service worker, aviso de versión nueva e instalación.
- `src/ui/`: `h.ts` (crea el DOM), `app.ts`, `rutas.ts` (rutas con `#`), `vistas/` (pantallas), `componentes/`, `estilos.css`.
- `tests/unit/`: Vitest (`preparar.ts` carga fake-indexeddb; `ayudas*.ts`, datos ficticios). `formato-exportacion.test.ts` comprueba que el ejemplo de `docs/formato-exportacion.md` sigue siendo una copia válida.
- `tests/e2e/`: Playwright (`sinteticos.ts` genera copias ficticias; `servidor-dos-versiones.mjs`).
- `docs/`: los dos encargos (`prompt-v2-glosario-biblico.md`, que manda, y `prompt-mejorado.md`), `formato-exportacion.md`, `informe-verificacion.md`, `mantenimiento.md`, `pruebas-manuales.md` y lo de la fase 0 de la versión 2: `informe-fase-0.md` y, en `fase-0/`, sus medidas y sus propuestas (decididas el 24-12-2026 por encargo del dueño, con lo que se recomendaba, menos la letra B del informe, que no es la «manera B» del localizador; la función que parte las palabras y la regla para contar párrafos ya no cambian sin consultarle).

## Reglas de documentación (sección 3 del encargo anterior; no negociables)

- Una definición solo está **documentada** si tiene: término; autor (persona u organización); obra con su tipo de documento; cita literal; localización exacta (número, capítulo y versículos, cuestión y artículo, canon, página…); fecha del texto (propia o de su obra; desconocida solo si se marca a propósito); y dónde consultarla: una URL que lleve al texto citado (con fecha de consulta) o una edición identificada, impresa o digital (editorial y año), con la página; si no tiene páginas fijas, el capítulo, la sección o la posición; en audio o video, el minuto.
- Si falta algo, se guarda como **borrador** en «Borradores», indicando qué falta, y NO se muestra en la ficha del término. Un término sin ninguna definición documentada no sale en el índice A–Z, sino en «Borradores» con el aviso «sin definiciones documentadas». El buscador también encuentra los borradores, pero aparte y marcados como «Borrador». Si se manda a la papelera la última definición documentada de un término, la app avisa.
- Cada **fecha** indica su precisión: día, mes, año, intervalo (exacto o aproximado: «c. 1271–1272»), antes de o después de, siglo («s. VI») o desconocida; se admiten años antes de Cristo. Lleva además un año numérico que solo sirve para ordenar (las desconocidas van al final; en el código se calcula con `valorOrden`, en `src/dominio/fechas.ts`). NUNCA se muestra un año exacto que el dueño no haya introducido.
- La **cita es literal**: los cortes se marcan «[…]» y los añadidos van entre corchetes. Paráfrasis y comentarios van en «Mi nota», separada, y NUNCA se incluyen al copiar la cita.
- **Fuente de segunda mano**: si la cita se tomó de un libro o una web que cita al autor, se registra en «Tomada de» (obra, página o URL). Esa definición no puede marcarse como verificada hasta cotejarla en el original.
- **Estado de verificación**: «Verificada» (exige fecha y «Cotejada con»), «Por cotejar» o «Sin verificar» (por defecto). No es lo mismo que «Borradores»: una definición completa «Por cotejar» SÍ se muestra en la ficha, con su estado a la vista.
- La app NO genera ni sugiere definiciones, ni ordena autores por autoridad doctrinal. Tú NO inventas citas, fechas, números, ediciones ni URL, ni redactas contenido doctrinal; los datos de prueba son claramente ficticios.

## Estructura de los datos (sección 4 del encargo anterior; en el código, `src/dominio/tipos.ts`)

- Cada registro lleva identificador único, fecha de creación, fecha del último cambio y, si está en la papelera, fecha de borrado (`id`, `creadoEn`, `actualizadoEn`, `borradoEn`): así se pueden fusionar copias sin duplicar ni resucitar lo borrado.
- **Término**: nombre y variantes (otras grafías, el término en latín…).
- **Autor**: nombre tal como se quiere ver; persona u organización; varios tipos a la vez (Papa, Santo/a, Doctor/a de la Iglesia, Padre de la Iglesia, Concilio, Magisterio, Teólogo/a, Organización…); fechas opcionales de vida o pontificado.
- **Obra**: título; autor; promulgado por (opcional); tipo de documento; fecha del texto, con una nota de dónde sale esa datación; idioma original y URL general.
- **Edición o traducción** (opcional; puede haber varias por obra): traductor, editorial, lugar, año y URL.
- **Definición**: término; acepción (opcional); obra; edición usada (opcional); cita; texto en idioma original (opcional); localización; página; fecha propia (opcional, cuando no coincide con la de la obra; si existe, es la que se muestra); clase (definición formal, enseñanza o descripción, o sin clasificar); URL concreta (si falta, vale la de la edición usada y, si tampoco la tiene, la de la obra: `urlEfectiva`, en `src/dominio/validacion.ts`); fecha de consulta (por defecto, hoy); tomada de (opcional); estado, fecha de verificación, cotejada con y nota de verificación; mi nota; y preferida (como máximo una por término y acepción: al marcar otra, se desmarca la anterior).

## Forma de trabajar (secciones 6 y 9 del encargo anterior; sección 13 del nuevo)

- Trabaja en tu propia rama, con commits pequeños en español, y abre un pull request que explique al dueño cómo revisarlo y aprobarlo.
- Consulta al dueño antes de: fusionar en `main`; tocar ajustes del repositorio en GitHub (visibilidad o Pages: dale los pasos); añadir dependencias de ejecución distintas de Dexie, MiniSearch y lo que necesite vite-plugin-pwa (hoy, `workbox-window`), o servicios externos; cambiar la estructura de los datos con riesgo de perderlos.
- NUNCA `innerHTML`: el texto del dueño o importado entra como texto (`textContent`, nodos de texto: `src/ui/h.ts`).
- En los campos URL, solo `http:` y `https:`, al guardar y al importar (`urlSegura`).
- Nada de otros orígenes (backend, CDN, Google Fonts…): la CSP de producción (`vite.config.ts`) solo permite el propio origen, y `tests/e2e/seguridad.spec.ts` falla si la app pide algo a otro.
- Base de datos: una versión publicada NUNCA se modifica; una versión nueva solo AÑADE tablas e índices (`problemasDeVersiones` en `src/datos/bd.ts`, comprobado en `tests/unit/versiones-bd.test.ts`) y su migración se prueba. Antes de migrar y antes de importar se guarda una instantánea (se conservan las 3 últimas).
- Si cambia el formato de las copias: `VERSION_ESQUEMA` y `MIGRACIONES` en `src/datos/copias.ts`, y la lista del apartado 11 de `docs/formato-exportacion.md`.
- El aviso de versión nueva NUNCA recarga con un formulario a medias (`src/pwa/actualizacion.ts`).
- No desactives ni debilites ninguna prueba. Si una no puede ejecutarse en tu entorno, déjala en CI y márcala como "no ejecutable aquí" en el informe, con el motivo.
- No inventes citas, fechas, números, ediciones ni URL. Los datos de prueba, claramente ficticios (dominios `.invalid`, `Autor Ficticio`…).
- No uses `[skip ci]` en `main` (no lo dice la especificación: sale de cómo publica `publicar.yml`; ver `docs/mantenimiento.md`): ese commit no se probaría ni se publicaría y, si la ejecución anterior aún no había publicado, tampoco lo haría, porque su paso `Comprobar que es el último commit de main` vería que ya no es el último.
- NUNCA publiques una versión que permita guardar datos sin poder exportarlos.
- En los informes, marca cada comprobación como *prueba automática*, *revisado en navegador de escritorio* o *pendiente en dispositivo real*, y no digas que algo funciona en iPhone sin haberlo probado en uno.
