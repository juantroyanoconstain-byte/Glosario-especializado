# Mantenimiento del glosario

Para quien mantenga la app: el dueño con ayuda de Claude, u otra persona.

## En pocas palabras

- Cada cambio que llega a `main` en GitHub se prueba solo y, si pasan todas las pruebas, se publica en https://juantroyanoconstain-byte.github.io/Glosario-especializado/ (apartado 2).
- Los datos de cada persona están solo en su navegador. Publicar una versión, o volver a una anterior, no los toca. Lo delicado es cambiar la forma en que se guardan (apartado 3).
- La app usa piezas de software hechas por otros (dependencias), fijadas a una versión exacta. Se actualizan de una en una y solo si pasan todas las pruebas (apartado 1).
- Si una versión sale mal, se deshace con el botón **Revert** de GitHub o se arregla con otra versión (apartado 4).
- Si el uso sin conexión deja los dispositivos atascados, hay un interruptor de emergencia que lo apaga sin tocar los datos (apartado 5).
- Nada se fusiona en `main` sin el permiso del dueño. Ninguna prueba se desactiva ni se debilita (apartado 6).

## Cómo leer este documento

- Entre «» va el texto exacto que muestra la app: botones, pantallas y mensajes. Donde dentro de las comillas pongo …, la app pone un número o el resto del mensaje.
- En **negrita** van los botones y las pestañas de GitHub, que salen en inglés.
- En `este tipo de letra` van nombres de archivos, órdenes para escribir en la terminal, nombres que salen en el código y textos de GitHub Actions (trabajos, pasos y mensajes de error).
- Palabras que salen a menudo:
  - *pull request*: una propuesta de cambio en GitHub. Se revisa y, si se aprueba, se fusiona en `main`.
  - *CI*: las comprobaciones automáticas que hace GitHub con cada cambio (GitHub Actions).
  - *build*: la app preparada para publicar (la carpeta `dist/`).
  - *service worker*: la pieza que el navegador guarda para que la app funcione sin internet. Lleva consigo una *caché*: copias de los archivos de la app, no de los datos.
  - *IndexedDB*: el almacén del navegador donde la app guarda los datos. *localStorage*: otro almacén, pequeño, donde anota lo escrito a medias en un formulario y alguna preferencia.

## 1. Dependencias

Son las piezas de software hechas por otros que usa la app. Sus versiones están fijadas: `package.json` da la versión exacta de cada una (sin `^`), y `package-lock.json` fija además todas las piezas que estas traen consigo. `npm ci` instala exactamente eso; es lo que hace GitHub.

### De ejecución (`dependencies`)

| Paquete | Versión | Para qué sirve |
|---|---|---|
| `dexie` | 4.4.7 | Guarda los datos en el navegador (IndexedDB): `src/datos/bd.ts`, `src/datos/apertura.ts` y `src/datos/instantaneas.ts`. |
| `minisearch` | 7.2.0 | El buscador. Solo lo usa `src/busqueda/buscador.ts`, detrás de una interfaz propia, para poder cambiarlo sin tocar lo demás. |
| `workbox-window` | 7.4.1 | La pide `vite-plugin-pwa` (la declara en su `package.json`). La app no la usa directamente: registra el service worker con lo que trae el navegador (`src/pwa/registro.ts`). |

### De desarrollo (`devDependencies`: para construir y probar la app)

| Paquete | Versión | Para qué sirve |
|---|---|---|
| `vite` | 8.4.4 | Construye la app (`npm run build`, en `dist/`) y la sirve para probarla (`npm run dev`, `npm run preview`). |
| `vite-plugin-pwa` | 2.0.0 | Prepara el uso sin conexión y la instalación: genera el service worker (`sw.js`) y el manifiesto. También genera el `sw.js` de emergencia del apartado 5. |
| `typescript` | 7.0.2 | Comprueba los tipos (`npm run tipos`). |
| `vitest` | 5.1.2 | Pruebas unitarias (`tests/unit/`). |
| `fake-indexeddb` | 6.2.9 | IndexedDB simulada para las pruebas unitarias, que corren fuera del navegador (se carga en `tests/unit/preparar.ts`). |
| `@playwright/test` | 1.63.0 | Pruebas en un navegador de verdad, Chromium (`tests/e2e/`). Trae `playwright`, que también usa `scripts/generar-iconos.mjs` para dibujar los iconos. |
| `@types/node` | 24.19.5 | Tipos de Node para TypeScript (archivos de configuración y pruebas). |

Las acciones de GitHub que usa `.github/workflows/publicar.yml` también son dependencias. Cada una va fijada a un commit concreto, con su versión en un comentario: `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `actions/configure-pages` v6.0.0, `actions/upload-pages-artifact` v5.0.1 y `actions/deploy-pages` v5.0.1. La prueba `tests/unit/publicacion.test.ts` comprueba que todas sigan fijadas así.

### Node

- `.nvmrc` dice `26`: es la versión de Node con la que GitHub prueba y publica (`node-version-file: '.nvmrc'`). `tests/unit/publicacion.test.ts` exige que sea 24 o 26.
- `engines` en `package.json` dice `>=22.12.0`: en tu computador hace falta Node 22.12.0 o posterior; mejor, la misma de `.nvmrc`. Ojo: `vitest`, el de las pruebas unitarias, solo declara `^22.12.0 || ^24.0.0 || >=26.0.0` (se ve en `package-lock.json`), es decir, Node 22, 24 o 26 en adelante, no 23 ni 25. No hay `engine-strict`: con otra versión, npm solo avisa.

### Cómo actualizarlas sin riesgo

1. Trabaja en una rama aparte, nunca directamente en `main`.
2. Mira qué hay nuevo: `npm outdated`.
3. Actualiza **una sola** dependencia cada vez:
   - de ejecución: `npm install --save-exact paquete@versión`;
   - de desarrollo: `npm install --save-dev --save-exact paquete@versión`.

   `--save-exact` mantiene la versión fijada: sin él, npm escribiría `^versión` en `package.json`.
4. Si cambia el primer número de la versión (versión mayor), puede traer cambios que rompan algo: lee antes las notas de cambios del paquete.
5. Si actualizaste `@playwright/test`, instala su navegador: `npx playwright install chromium` (GitHub lo instala en cada ejecución).
6. Pasa todas las comprobaciones: `npm run verificar` (apartado 6).
7. Guarda `package.json` y `package-lock.json` en el mismo commit y abre un pull request.
8. Comprueba que la CI pasa: en el pull request, el trabajo `pruebas` en verde. Fusionar en `main` necesita el permiso del dueño.
9. Si actualizaste `dexie` o `vite-plugin-pwa` (los datos o el uso sin conexión), pide además las pruebas a mano de `docs/pruebas-manuales.md`: Playwright no reproduce Safari de iPhone.

**Añadir una dependencia de ejecución** distinta de `dexie`, `minisearch` y lo que necesite `vite-plugin-pwa` requiere la aprobación del dueño, igual que usar cualquier servicio externo (encargo, `docs/prompt-mejorado.md`, §9). La app tampoco puede cargar nada de otro sitio (servidores, CDN, Google Fonts…): la política de seguridad de `vite.config.ts` solo permite el propio origen, y `tests/e2e/seguridad.spec.ts` falla si la app pide algo a otro.

## 2. Publicación

La hace GitHub Actions con `.github/workflows/publicar.yml`, que en GitHub se llama `Pruebas y publicación`. Parte del flujo oficial de Vite para GitHub Pages, con tres cambios: espera a que pasen las pruebas, solo publica desde `main` y nunca publica un commit que ya no sea el último de `main` (lo explica el comentario del principio del archivo).

### Cuándo se ejecuta y qué hace

Se ejecuta con cada envío (*push*) a cualquier rama, con cada pull request y, a mano, desde la pestaña **Actions**. Tiene dos trabajos:

1. `pruebas`, siempre: descarga el código, prepara Node (la versión de `.nvmrc`), instala las dependencias exactas (`npm ci`), instala el Chromium de Playwright (`npx playwright install --with-deps chromium`) y ejecuta `npm run verificar`.
2. `publicar`, solo en `main` (nunca en un pull request) y solo si `pruebas` terminó bien:
   1. Paso `Comprobar que es el último commit de main`: pregunta a GitHub cuál es ahora el último commit de `main`. Si es otro (llegó uno más nuevo, o se relanzó una ejecución antigua), no publica: los pasos siguientes salen como saltados y se publicará el más reciente. Si no puede preguntarlo, el paso falla en rojo, para poder relanzarlo; nunca se salta en silencio.
   2. Si es el último: prepara Node, `npm ci`, `npm run build`, sube la carpeta `dist/` como un paquete (*artefacto*) llamado `github-pages-` más el número de intento (`github.run_attempt`), y el paso `Deploy to GitHub Pages` publica ese mismo paquete.

Las ejecuciones van por grupos: uno por rama y, aparte, uno por pull request. En cada grupo solo corre una a la vez. Un envío a una rama que tiene un pull request abierto lanza dos ejecuciones, una en cada grupo (la de la rama y la del pull request), y esas dos sí pueden correr a la vez. En `main` no se cancela la que está en marcha (podría ser la del último commit): van una detrás de otra y, si se acumulan, la pendiente más nueva sustituye a la anterior. En las demás ramas y en los pull requests, un envío nuevo cancela la ejecución anterior.

### No uses `[skip ci]` en `main`

Si el mensaje de un commit lleva `[skip ci]`, GitHub no ejecuta este flujo para él. En `main` eso significa que:

- ese commit no se prueba ni se publica;
- y si la ejecución del commit anterior aún no había publicado, tampoco lo hará: su paso `Comprobar que es el último commit de main` ve que ya no es el último.

Resultado: la web se queda con una versión anterior, y lo último de `main` no se prueba ni se publica hasta que llegue otro commit.

### Si algo falla

- **Falla `pruebas`:** no se publica nada. En la pestaña **Actions**, abre esa ejecución y mira qué prueba falló. Se arregla con otro commit; nunca desactivando ni debilitando la prueba (apartado 6).
- **Falla `publicar` con un error que empieza por `No artifacts named`:** en la pestaña **Actions**, abre esa ejecución y pulsa **Re-run failed jobs**. Cada intento sube y publica su propio paquete, con su número de intento, así que el del intento fallido no estorba (con el mismo nombre, la publicación fallaría al encontrar dos). Si mientras tanto llegó otro commit a `main`, el nuevo intento no publicará: lo hará la ejecución de ese commit, y está bien así.

### Qué versión está publicada

- **En la app:** Ajustes › «Acerca de» dice «Glosario espiritual, versión …» (hoy, «Glosario espiritual, versión 1.0.0.»). Es la versión que tiene abierta ese dispositivo. Si hay otra más nueva publicada, al abrir la app con internet sale arriba el aviso «Hay una versión nueva —» con el botón «Actualizar».
- **En GitHub:** en la pestaña **Actions**, la última ejecución de `Pruebas y publicación` en `main`. Si sus dos trabajos están en verde y el paso `Deploy to GitHub Pages` se ejecutó (no salió como saltado), lo publicado es ese commit.
- El número sale del campo `version` de `package.json` (lo lee `vite.config.ts` al construir). Si se publica un cambio sin subirlo, Ajustes seguirá diciendo el mismo número. Para distinguir una publicación de otra, súbelo en el mismo pull request, en `package.json` y en `package-lock.json` (que también lo guarda).

## 3. Base de datos y formato de copia

Los datos se guardan en el navegador de cada dispositivo, en una base de datos llamada `glosario-espiritual` (`NOMBRE_BD` en `src/datos/bd.ts`). Ese nombre no se cambia nunca: la app dejaría de ver los datos. Las instantáneas van en otra base aparte, `glosario-espiritual-instantaneas`, que conserva las 3 últimas.

### Cambiar la estructura de la base

- Las versiones de la estructura están en `VERSIONES_BD` (`src/datos/bd.ts`). Hoy solo existe la 1, con las tablas `terminos`, `autores`, `obras`, `ediciones`, `definiciones`, `marcas` y `ajustes`.
- **Una versión publicada nunca se modifica.** Para cambiar algo se añade otra al final, con su conversión de los datos (`migrar`) y una prueba de esa conversión, y se ponen al día `FORMATO_DE_VERSION_BD` y, si hace falta, `copiaDesdeVolcado` (`src/datos/apertura.ts`).
- **Una versión nueva solo puede añadir tablas e índices**; nunca quitarlos ni cambiarlos. Si no, una pestaña que siguiera abierta con la versión anterior, al reconectarse, vería que le faltan y Dexie los volvería a crear por su cuenta: subiría la versión de la base y echaría a las pestañas que están al día. Lo vigila `problemasDeVersiones` (en `src/datos/bd.ts`) y lo comprueba `tests/unit/versiones-bd.test.ts`.
- **Antes de convertir los datos, la app guarda sola una instantánea** de cómo estaban (`abrirBaseDatos`, en `src/datos/apertura.ts`). En Ajustes › «Instantáneas» sale como «Antes de actualizar la estructura de los datos (de la versión … a la …)», y se puede volver a ella con «Restaurar una instantánea». Si no se puede guardar, no convierte nada y deja los datos como estaban; si es por falta de espacio, sale «No queda espacio en este dispositivo para abrir tus datos con seguridad, así que no se ha tocado nada. Libera espacio y pulsa «Recargar».». Lo prueban `tests/unit/instantaneas.test.ts` (sus pruebas de antes de migrar) y `tests/unit/instantaneas-pendientes.test.ts`; el mensaje de falta de espacio, `tests/unit/error-inicio.test.ts`.
- Si para convertir los datos hay que esperar a que se cierren otras pestañas o ventanas con la app abierta, sale «Falta un paso para terminar de actualizar», y la app sigue sola en cuanto se cierran.
- Cambiar la estructura de los datos con riesgo de perderlos exige consultar antes al dueño (encargo, §9).

### Cambiar el formato de las copias

- El formato de los archivos de copia lleva número: `VERSION_ESQUEMA`, en `src/datos/copias.ts` (hoy, 1). Cada copia lo guarda en su campo `schemaVersion`.
- Si cambia el formato, se sube `VERSION_ESQUEMA` y se añade en `MIGRACIONES` la conversión desde la versión anterior, con su prueba: así las copias y las instantáneas antiguas se siguen pudiendo importar y restaurar. Hay que poner al día también `docs/formato-exportacion.md`; su apartado 11 lo explica paso a paso.
- Una copia hecha con una versión más nueva de la app se rechaza sin tocar nada: «Esta copia se hizo con una versión más nueva de la app (formato …; esta app lee hasta el …). Actualiza la app y vuelve a importarla.»

### Datos guardados por una versión más nueva

Si la base del navegador la dejó una versión de la app más nueva que la que se está abriendo (por ejemplo, tras volver a una versión anterior: apartado 4), la app no la abre, para no estropearla. Sale la pantalla «No se pudo abrir el glosario», con el botón «Recargar» y este texto (`MENSAJE_DATOS_MAS_NUEVOS`, en `src/datos/apertura.ts`):

> «Tus datos los guardó una versión más nueva de la app. Para no estropearlos, esta versión no los abre: recarga la página con internet para actualizar la app.»

Los datos no se tocan: siguen en el navegador hasta que se abra una versión que los entienda. Lo comprueba `tests/unit/instantaneas.test.ts`, en la prueba `si los datos son de una versión más nueva que la app, no los abre`.

## 4. Cómo volver a una versión anterior

Volver atrás solo cambia la app publicada: **los datos de los dispositivos no se tocan**.

1. En GitHub, abre el pull request ya fusionado que trajo el problema (pestaña **Pull requests**, filtro **Closed**).
2. Pulsa **Revert**. GitHub crea otro pull request que deshace esos cambios.
3. Ese pull request pasa por la CI como cualquier otro. Al fusionarlo en `main` (con el permiso del dueño), se prueba y, si todo pasa, se publica.
4. En los dispositivos, al abrir la app con internet, sale el aviso «Hay una versión nueva —» con el botón «Actualizar». Al pulsarlo, pasan a la versión anterior. Si el pull request deshecho subía el número de versión, Ajustes › «Acerca de» vuelve a mostrar el de antes.

### Cuándo no volver atrás

Antes, mira si el pull request que vas a deshacer cambió `VERSIONES_BD` (`src/datos/bd.ts`) o `VERSION_ESQUEMA` (`src/datos/copias.ts`):

- **Si añadía una versión de la estructura de la base** (en `VERSIONES_BD`): los dispositivos que ya abrieron esa versión tienen sus datos convertidos. La versión anterior no los abre: muestra «No se pudo abrir el glosario» con «Tus datos los guardó una versión más nueva de la app…» (apartado 3). Recargar no lo arregla mientras siga publicada la versión anterior. Los datos no se pierden, pero no se ven hasta que se publique una versión que entienda esa estructura.
- **Si subía `VERSION_ESQUEMA`** (el formato de las copias): la versión anterior rechaza las copias hechas con la nueva («Esta copia se hizo con una versión más nueva de la app…») y tampoco puede usar las instantáneas que guardó la nueva («La instantánea no se puede usar, así que no se cambió nada.»).

En esos casos, **arregla hacia delante**: corrige el problema en una versión nueva que mantenga la estructura y el formato nuevos, y publícala. Si lo que falla es el uso sin conexión y los dispositivos no llegan a recibir la versión corregida, usa el interruptor de emergencia.

## 5. El interruptor de emergencia

### Para qué sirve

Para un problema grave que no se arregle publicando una versión corregida: por ejemplo, que la app se quede atascada en una versión vieja (lo dice el comentario de `DESACTIVAR_SIN_CONEXION` en `vite.config.ts`). No arregla problemas de los datos: no los toca. Para un fallo corriente, mejor volver atrás o arreglar hacia delante (apartado 4).

### Qué hace

Con el interruptor encendido, la versión que se publique:

1. **Cambia el service worker por uno de emergencia.** `vite.config.ts` pasa el interruptor a la opción `selfDestroying` de `vite-plugin-pwa`. Con ella, `sw.js` pasa a ser este (`generateServiceWorker`, en `node_modules/vite-plugin-pwa/dist/index.js`, versión 2.0.0):
   - al instalarse, se activa enseguida, sin esperar a «Actualizar»;
   - al activarse, se quita a sí mismo, recarga una vez las páginas que tenía a su cargo y borra todas las cachés del origen.
2. **Hace que la app no registre ningún service worker.** `vite.config.ts` también se lo dice a la app (`__SIN_CONEXION_DESACTIVADA__`), y `src/main.ts` se lo pasa a `src/pwa/registro.ts`, que ya nunca registra nada. Si aún queda el service worker de esta app, quita su registro: solo el suyo (el que tiene el alcance de la app o su `sw.js`), nunca el de otros sitios del mismo origen. La app no toca cachés, datos ni localStorage.
3. **Lo dice.** El indicador de Inicio, de Ajustes y de «Cómo instalar» pasa a decir, resaltado (en color de atención y en negrita): «Uso sin conexión desactivado temporalmente: por ahora necesita internet». Y «Cómo instalar» deja de prometer que funciona sin internet y, para cuando vuelva la versión normal, añade: «Si sigue diciendo que necesita internet, espera unos minutos, ciérrala del todo y vuelve a abrirla.» (el porqué, en «Cómo apagarlo», paso 3).

### Qué no toca y qué sí borra

No toca:

- la base de datos `glosario-espiritual` (términos, autores, obras, ediciones, definiciones, marcas de borrado y ajustes);
- la base aparte de instantáneas, `glosario-espiritual-instantaneas`;
- nada de localStorage: ni lo escrito a medias en un formulario, ni cuándo se plegó el aviso de instalar, ni hasta cuándo se pospuso el recordatorio de copia;
- los service workers de otros sitios del mismo origen.

Sí borra **todas las cachés del origen** `https://juantroyanoconstain-byte.github.io`. Las de esta app son copias de sus archivos para abrirla sin internet, no datos. Pero también borra las de cualquier otro sitio que se publique en la misma cuenta de GitHub (el README recomienda no publicar ninguno), con lo que cada uno guardara en ellas. A esos sitios no les quita su service worker ni les toca IndexedDB ni localStorage.

### Cómo encenderlo

1. Si puedes, haz antes una copia en cada dispositivo: Ajustes › «Copias de seguridad» › «Descargar copia».
2. En `vite.config.ts` (línea 19), cambia `const DESACTIVAR_SIN_CONEXION: boolean = false` por `const DESACTIVAR_SIN_CONEXION: boolean = true`.
3. Haz commit, abre un pull request y, con la CI en verde y el permiso del dueño, fusiónalo en `main`. El flujo de publicación lo prueba (`npm run verificar`) y, si pasa, lo construye y lo publica. Con el interruptor encendido las pruebas siguen pasando: las de navegador construyen aparte la app normal (con el interruptor apagado) y la de emergencia. `tests/unit/interruptor.test.ts` vigila que siga siendo así; si no, la publicación quedaría bloqueada.
4. Abre la app con internet en cada dispositivo y comprueba que el indicador dice «Uso sin conexión desactivado temporalmente: por ahora necesita internet».
5. **Déjalo encendido hasta que lo diga en todos tus dispositivos.** Solo actúa en los que abren la app con internet mientras está publicado; los demás siguen con la versión vieja (también sin conexión) hasta que lo hagan.

Para probarlo sin tocar el archivo, la variable de entorno `DESACTIVAR_SIN_CONEXION` manda sobre la constante: `1` lo enciende y `0` lo apaga (por ejemplo, `DESACTIVAR_SIN_CONEXION=1 npm run build`). Así lo usan las pruebas.

### Cómo apagarlo

1. Arregla el problema que lo hizo necesario (puede ir en el mismo pull request).
2. Vuelve a poner `false` en esa misma línea, y haz commit y publícalo como antes.
3. Abre la app con internet en cada dispositivo: se prepara otra vez para usarla sin conexión y vuelve a decir «Lista para usar sin conexión». Los datos y lo escrito a medias siguen ahí. Si ya estaba abierta, recárgala o ciérrala del todo y vuelve a abrirla: la versión de emergencia no busca versiones nuevas por su cuenta (no tiene service worker; `src/pwa/registro.ts`). Si aun así sigue diciendo «Uso sin conexión desactivado temporalmente: por ahora necesita internet», espera unos minutos y vuelve a abrirla: GitHub Pages deja que el navegador reutilice hasta 10 minutos la página ya descargada (cabecera `cache-control: max-age=600`, comprobada el 19-12-2026). Las pruebas del interruptor no reproducen esa espera: su servidor (`tests/e2e/servidor-dos-versiones.mjs`) pide al navegador que no reutilice nada sin preguntar (`no-cache`), así que está *pendiente en dispositivo real*.

### Qué notará la persona

Cada punto dice cómo se comprobó, con las marcas del encargo (§9): *prueba automática* (Playwright, en Chromium de escritorio), *revisado en navegador de escritorio* (visto en Chromium por quien lo programó, en un experimento; ninguna prueba lo comprueba) o *pendiente en dispositivo real*.

Si ya tenía la app preparada para usarla sin conexión:

1. Al abrirla con internet (o, si ya estaba abierta, cuando el navegador busca una versión nueva), el navegador descarga el `sw.js` de emergencia. Puede verse un momento el aviso «Hay una versión nueva —» con el botón «Actualizar»: en Chromium duró cerca de 1 segundo. No hace falta pulsarlo. *Revisado en navegador de escritorio.*
2. La página se recarga sola **una vez**, aunque haya un formulario a medias. Es la única excepción a la regla de no recargar nunca con un formulario a medias, porque esa recarga no la hace la app, sino el `sw.js` de emergencia. *Prueba automática.*
3. Lo escrito a medias no se pierde: la app lo va anotando en el navegador mientras se escribe, 300 ms después de cada cambio y al salir de la página (`src/ui/componentes/borrador-local.ts`). Lo anotado es idéntico tras la recarga. *Prueba automática.*
4. Tras la recarga, el indicador dice «Uso sin conexión desactivado temporalmente: por ahora necesita internet», no sale el aviso de versión nueva y están todos los datos (el índice A–Z muestra los términos). *Prueba automática.* Aparece la pantalla con la que se abrió la app, no necesariamente la que se estaba usando: abierta en Inicio y estando en «Añadir», volvió a Inicio. *Revisado en navegador de escritorio.*
5. Al volver a «Añadir» sale «Se recuperó lo que estabas escribiendo la última vez.», con lo que estaba a medias. *Prueba automática.*
6. Desde entonces necesita internet. No vuelve a recargarse sola (ninguna recarga en 5 segundos, tampoco después de recargarla otra vez) y no se vuelve a registrar nada. *Prueba automática.*

Quien la abre por primera vez mientras el interruptor está publicado ve el mismo texto en Inicio, en Ajustes y en «Cómo instalar», y la app no se prepara para usarla sin conexión. *Prueba automática.*

Si alguien la abre saltándose el service worker (recarga forzada, como Mayúsculas + Recargar en el computador), la app quita su registro y deja el de otros sitios. La caché vieja de la app se queda, sin uso, hasta la siguiente versión normal, que la aprovecha y quita lo que sobra. *Prueba automática.*

Al apagarlo y publicar otra versión, quien abre la app con internet la tiene preparada de nuevo («Lista para usar sin conexión»), con los datos y lo escrito a medias. *Prueba automática.*

**Pendiente en dispositivo real:** todo lo anterior en Safari de iPhone y iPad (en la pestaña y en la app instalada), en Safari de Mac, en Chrome de Android, en Chrome o Edge de Windows y en Firefox. Solo se ha probado en Chromium de escritorio, con Playwright. En particular, no se sabe:

- si el `sw.js` de emergencia llega a borrar todas las cachés: lo hace sin pedir al navegador que espere a que termine (en Chromium termina);
- a qué pantalla vuelve la app tras la recarga;
- si el navegador sigue ofreciendo instalar la app (el manifiesto se sigue publicando).

### La comprobación de que no borra los datos

Lo demuestran estas pruebas automáticas (las de `tests/e2e/`, en Chromium; las de `tests/unit/`, sin navegador):

- **La prueba principal**, en `tests/e2e/actualizacion.spec.ts`: `Interruptor de emergencia (versión C, con DESACTIVAR_SIN_CONEXION) › quita el service worker y la caché sin bucle y sin tocar los datos; al apagarlo (versión B), todo vuelve`. Usa tres builds reales: A (normal), C (con el interruptor) y B (normal otra vez). En A, ya lista sin conexión, pone datos de todo tipo, todos ficticios salvo los 4 ejemplos: una definición propia, una marca de borrado (tras vaciar la papelera), una instantánea (al importar una copia), un formulario a medias, el aviso de instalar plegado y el recordatorio de copia pospuesto. Antes de publicar C copia el contenido entero de todas las bases IndexedDB del origen y de localStorage; después de la recarga lo copia otra vez y exige que sea idéntico. Comprueba también que no queda ningún service worker ni ninguna caché (tampoco la de un sitio ficticio del mismo origen), que no hay bucle de recargas y que, al publicar B, todo vuelve.
- `tests/unit/registro.test.ts`: con el interruptor encendido, `src/pwa/registro.ts` no registra nada, quita solo los registros de esta app y no usa cachés, IndexedDB ni localStorage (se vigila cualquier uso).
- La prueba de la recarga forzada, también en `tests/e2e/actualizacion.spec.ts`: la app quita solo su registro, el de otro sitio ficticio sigue y las cachés no se tocan.
- `tests/unit/interruptor.test.ts`: con el interruptor encendido se puede seguir publicando, porque las pruebas siguen probando la app normal.

Todas van dentro de `npm run verificar`. Para lanzarlas solas: `npx playwright test tests/e2e/actualizacion.spec.ts -g "Interruptor de emergencia"` y `npx vitest run tests/unit/registro.test.ts tests/unit/interruptor.test.ts`.

Además, quien escribió la prueba principal comprobó una vez que esa prueba sí detecta un borrado: hizo a propósito que la app borrara localStorage, la prueba falló justo en esa comparación y después deshizo el cambio. Fue un experimento, no una prueba automática: no está en el repositorio ni se repite en `npm run verificar`. *Revisado en navegador de escritorio.*

## 6. Comprobaciones

### `npm run verificar`

Es la orden que lo comprueba todo, y la que ejecuta GitHub en cada envío. Hace esto, por este orden, y se para en el primer fallo:

1. `npm run tipos` (`tsc --noEmit`): revisa los tipos del código, de las pruebas y de la configuración (los archivos `.ts`), con TypeScript en modo estricto. No revisa los dos archivos `.mjs`, que son JavaScript: `scripts/generar-iconos.mjs` y `tests/e2e/servidor-dos-versiones.mjs`.
2. `npm run test` (`vitest run`): las pruebas unitarias de `tests/unit/`, sin navegador y con la IndexedDB simulada.
3. `npm run build` (`vite build`): la build de producción en `dist/`, con su política de seguridad y su service worker. (El trabajo `publicar` hace la suya.)
4. `npm run e2e` (`playwright test`): las pruebas de `tests/e2e/`, en Chromium. Arranca solo dos servidores:
   - la app normal, construida con el interruptor apagado en `.pruebas/normal` y servida con `vite preview` y la ruta base real, en `http://localhost:4173/Glosario-especializado/` (el puerto se cambia con `PUERTO_E2E`);
   - `tests/e2e/servidor-dos-versiones.mjs`, que construye en `.pruebas/dos-versiones/` las versiones de prueba A, B y C (C, con el interruptor encendido), para probar el aviso de versión nueva y el interruptor, en `http://127.0.0.1:4174/Glosario-especializado/` (el puerto se cambia con `PUERTO_E2E_DOS_VERSIONES`).

   En tu computador lanza 3 pruebas a la vez, y en GitHub 2. No repite las que fallan.

Antes de la primera vez: `npm ci` y `npx playwright install chromium`. Si Playwright no puede descargar su navegador, usa el Chromium ya instalado en el entorno (encargo, §9).

Para lanzar dos tandas a la vez desde copias distintas del repositorio, cambia los dos puertos; por ejemplo: `PUERTO_E2E=4273 PUERTO_E2E_DOS_VERSIONES=4274 npm run verificar`. Ojo: en tu computador (no en GitHub), si ya hay algo escuchando en el puerto de `PUERTO_E2E` (por ejemplo, un `npm run preview`, que también usa el 4173), Playwright lo aprovecha en vez de construir la app. Cierra antes lo que tengas abierto en ese puerto.

`npm run dev` sirve para ver los cambios al momento, pero sin service worker (`src/main.ts` solo lo registra en la build de producción) ni política de seguridad. Lo que cuenta se prueba sobre la build.

### Nunca desactivar ni debilitar pruebas

- Ninguna prueba se desactiva, se salta ni se debilita (por ejemplo, quitándole comprobaciones o haciendo que se repita hasta que pase). Si una falla, se arregla lo que falla.
- Si una prueba no puede ejecutarse en un entorno, se deja en GitHub y se marca como *no ejecutable aquí* en el informe, con el motivo (encargo, §9).

### Pruebas a mano

Playwright no reproduce Safari de iPhone. `docs/pruebas-manuales.md` tiene las pruebas a mano para los dispositivos del dueño (iPhone o iPad con Safari, Android con Chrome y Windows con Chrome o Edge): instalar, crear datos, reabrir sin conexión, volver del segundo plano, exportar, importar en otro aparato y actualizar. Cada paso dice lo que se debe ver y tiene su casilla para marcar si funciona o no. Pídelas cuando una versión nueva cambie algo de eso; la de actualizar, solo cuando haya una versión nueva publicada. El interruptor de emergencia no está en esas pruebas: en dispositivos reales, está pendiente.

## 7. Mapa rápido

### En la raíz del repositorio

- `package.json` y `package-lock.json`: dependencias, órdenes (`npm run …`) y número de versión de la app.
- `.nvmrc`: la versión de Node para GitHub.
- `vite.config.ts`: cómo se construye la app: ruta base, política de seguridad, service worker y manifiesto (`vite-plugin-pwa`) y el interruptor de emergencia (`DESACTIVAR_SIN_CONEXION`).
- `ruta-base.ts`: la ruta base (`/Glosario-especializado/`), definida en un único sitio.
- `vitest.config.ts` y `playwright.config.ts`: configuración de las pruebas. `tsconfig.json`: TypeScript estricto.
- `index.html`: la página que carga la app. `public/`: los iconos. `scripts/generar-iconos.mjs`: dibuja los iconos PNG.
- `.github/workflows/publicar.yml`: pruebas y publicación (apartado 2).
- `README.md`: la guía para el dueño. `CLAUDE.md`: comandos y reglas para agentes.
- `docs/`: `prompt-mejorado.md` (la especificación aprobada), `formato-exportacion.md` (el archivo de copia), `pruebas-manuales.md`, `informe-verificacion.md` (el cotejo de los 4 ejemplos) y este documento.

### `src/` (el código de la app)

- `main.ts`: el arranque. Abre los datos, monta la app y, en la build de producción, registra el service worker.
- `configuracion.ts`: lo que se decide al publicar (`VERSION_DE_PRUEBA`, hoy en `false`). `env.d.ts`: las constantes que pone Vite al construir (`__VERSION_APP__` y `__SIN_CONEXION_DESACTIVADA__`).
- `dominio/`: las reglas, sin almacenamiento. `tipos.ts` (estructura de los datos), `validacion.ts` (qué le falta a una definición para estar documentada), `fechas.ts`, `normalizar.ts` y `cita.ts` (copiar la cita).
- `datos/`: el almacenamiento. `bd.ts` (la base y sus versiones), `apertura.ts` (abrirla y convertirla), `repositorio.ts` (acceso a los datos; guarda cada cambio al momento), `copias.ts` (exportar e importar), `fusion.ts`, `instantaneas.ts`, `ejemplos.ts` (los 4 ejemplos) y otros más pequeños.
- `busqueda/buscador.ts`: el buscador (MiniSearch, detrás de una interfaz propia).
- `pwa/`: el uso sin conexión y la instalación. `registro.ts` (registra el service worker; el interruptor), `actualizacion.ts` (el aviso de versión nueva, que nunca recarga con un formulario a medias), `estado.ts` (los textos del indicador), `instalacion.ts` y `aviso-instalar.ts`.
- `ui/`: las pantallas. `h.ts` (crea los elementos; todo el texto entra como texto, nunca con `innerHTML`), `app.ts`, `rutas.ts` (rutas con `#`), `vistas/` (una por pantalla), `componentes/`, `error-inicio.ts` (los textos de «No se pudo abrir el glosario») y `estilos.css`.

### `tests/`

- `unit/`: pruebas con Vitest (`preparar.ts` carga la IndexedDB simulada). Entre otras: `versiones-bd.test.ts`, `instantaneas.test.ts`, `copias.test.ts`, `formato-exportacion.test.ts` (que el ejemplo de `docs/formato-exportacion.md` sigue siendo una copia válida), `ejemplos.test.ts`, `publicacion.test.ts` (las reglas del flujo de publicación), `registro.test.ts` e `interruptor.test.ts`.
- `e2e/`: pruebas con Playwright. `servidor-dos-versiones.mjs` (el servidor de las versiones A, B y C), `actualizacion.spec.ts` (el aviso de versión nueva y el interruptor), `sin-conexion.spec.ts`, `seguridad.spec.ts`, `copias.spec.ts`, `fusion.spec.ts`, `proteccion.spec.ts` y otras.

### Lo que no va al repositorio

`node_modules/`, `dist/`, `.pruebas/`, `test-results/` y los informes de Playwright se crean al instalar, construir o probar, y `.gitignore` los deja fuera. Los datos del dueño tampoco van nunca al repositorio ni al sitio publicado.

---

Escrito el 19-12-2026, para la versión 1.0.0.
