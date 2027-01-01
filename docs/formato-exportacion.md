# Formato del archivo de copia

Este documento describe el archivo que crean «Descargar copia» y «Enviar o guardar en Archivos». Todo lo que dice sale del código (sobre todo de `src/datos/copias.ts`): si el código cambia, hay que actualizarlo. Su ejemplo lo comprueba una prueba automática (ver el apartado 10).

> **En obras (versión 2, fase 1).** Desde la versión 2 la app escribe el formato **2** y sigue leyendo el **1**. Todo lo que sigue, menos el primer ejemplo del apartado 10, describe todavía el formato 1, el de la versión 1.0.0; el documento se reescribe entero al cerrar la fase. Mientras tanto, lo que dice de verdad qué lleva el formato 2 es su código (`src/datos/formato2.ts`) y ese ejemplo. Lo que más cambia para el dueño: lo que se vacía de la papelera deja de verse, pero **sigue dentro del archivo, con su texto**.

## En pocas palabras

La copia es un archivo con **todo lo que la app guarda en este dispositivo**: los términos, los autores y organizaciones, las obras, las ediciones y las definiciones (también las que están en «Borradores»). Lleva además **lo que está en la papelera** y unas *marcas de borrado*: cuando vacías la papelera, de cada cosa borrada queda solo una señal mínima (un código y dos fechas, sin su texto), para que al juntar una copia antigua lo borrado no vuelva. Si cambiaste las listas de tipos de autor o de documento, también van. La hacen los botones «Descargar copia» y «Enviar o guardar en Archivos» de Ajustes (en «Copias de seguridad»), y se llama `glosario-AAAA-MM-DD.json` (o `.txt`), con la fecha del día.

Es **texto sin cifrar**: quien abra el archivo puede leer todo lo que guardaste, también tus notas personales y lo que está en la papelera. Como dice la app: «La copia es un archivo de texto sin cifrar: guárdalo en un lugar de confianza.»

**No conviene editarlo a mano.** Al importarlo, la app lo revisa entero: si algo no cuadra (un dato mal escrito, un enlace que no empieza por `http://` o `https://`, unos recuentos que ya no coinciden con lo que hay…), lo rechaza todo y no cambia nada. Y aunque lo aceptara, al fusionar la app decide qué versión de cada cosa se queda según unas fechas internas que no se ven, así que un cambio hecho a mano puede no servir de nada. Si algo está mal, corrígelo en la app y haz una copia nueva.

Lo que **no** va en la copia: la fecha de tu última copia y los demás ajustes de este dispositivo (salvo las listas de tipos), las instantáneas que la app guarda sola y lo que hayas escrito en un formulario sin guardarlo.

---

Lo que sigue es el detalle técnico, para quien mantenga la app. Entre «» van textos tal como aparecen en la app; los mensajes que cambian según el caso van en `código`, con `…` o `N` en la parte que cambia.

## 1. El archivo

- Es JSON: `textoCopia` lo escribe con `JSON.stringify(copia, null, 2)` (sangría de 2 espacios) y un salto de línea al final (`src/datos/copias.ts`).
- «Descargar copia» lo descarga como `application/json`. «Enviar o guardar en Archivos» lo comparte como `.json` (`application/json`) o, si el navegador no deja compartir ese tipo, como `.txt` (`text/plain`), con el mismo contenido (`src/ui/componentes/exportar.ts`).
- La app crea el archivo a partir de texto (`Blob`/`File`) y lo lee con `File.text()`, que lo interpreta como UTF-8. Si empieza por la marca BOM (U+FEFF), se ignora.
- Al importar, el selector de archivos acepta `.json,.txt,application/json,text/plain`. Un archivo de más de 50 MB (`50 * 1024 * 1024` bytes) se rechaza sin leerlo: «No se importó nada: el archivo es demasiado grande para ser una copia del glosario.» (`src/ui/vistas/ajustes.ts`).
- `schemaVersion`, `exportedAt` y `appVersion` van en inglés, con los mismos nombres que les da la especificación (`docs/prompt-mejorado.md`, §6, apartado “Exportar”); los demás campos, en español.

**Nombre:** `glosario-AAAA-MM-DD.json` (o `.txt`), con la fecha **local** del dispositivo al hacer la copia (`nombreArchivo` y `hoyISO`). `exportedAt` va en hora UTC, así que cerca de la medianoche puede llevar otro día. Al importar, la app no mira el nombre: solo lo usa para describir la instantánea de antes (p. ej., «Antes de importar «glosario-2026-12-01.json» (Reemplazar)», como en `src/datos/instantaneas.ts`) y la línea de «Deshacer la última importación».

## 2. Cabecera

| Campo | Tipo | ¿Obligatorio al importar? | Qué es |
|---|---|---|---|
| `formato` | texto | sí | Siempre `"glosario-espiritual"` (`FORMATO`). |
| `schemaVersion` | número entero ≥ 1 | sí | Versión del formato. Hoy, `1` (`VERSION_ESQUEMA`). |
| `exportedAt` | texto | no | Momento de la copia, en ISO 8601 y hora UTC (`toISOString()`), p. ej. `"2026-12-19T10:00:00.000Z"`. La app no lo comprueba (una copia no se rechaza por él): solo lo enseña al importar. Si es una fecha y hora en ISO 8601 que existe (también sin las milésimas o con el desfase de otra zona horaria, como `+01:00`), con su fecha y su hora en la hora de este dispositivo: `Copia del DD-MM-AAAA a las HH:MM (versión … de la app).` Si falta o no lo es (p. ej., `"1"`, `"2026-02-30T10:00:00.000Z"` o `"2026-12-19"`, sin hora): `Copia de fecha desconocida (versión … de la app).` Si falta `appVersion`, va sin el paréntesis (`textoCopiaElegida` en `src/ui/textos-ajustes.ts`). |
| `appVersion` | texto | no | Versión de la app que hizo la copia: la de `package.json`, la misma que se ve en Ajustes (con esta versión, `Glosario espiritual, versión 1.0.0.`). Solo se enseña; no decide nada. |
| `recuentos` | objeto | sí | Cuántos elementos lleva cada lista de `datos`, contando los de la papelera: `terminos`, `autores`, `obras`, `ediciones`, `definiciones` y `marcas` (números). Tienen que coincidir exactamente con las listas. |
| `listas` | objeto o `null` | no | Las listas editables de tipos: `{ "tiposAutor": [textos], "tiposDocumento": [textos] }`, o `null` si se usan las de serie (`LISTAS_POR_DEFECTO` en `src/dominio/tipos.ts`). |
| `datos` | objeto | sí | Las seis listas: `terminos`, `autores`, `obras`, `ediciones`, `definiciones` y `marcas`. Tienen que estar todas, aunque estén vacías. |

Al exportar, cada lista va ordenada por `creadoEn` y por identificador, y las marcas por `borradoEn` y por identificador (`datosDesdeEstado` en `src/datos/estado.ts`). Al importar, el orden da igual.

## 3. Campos comunes de los registros

Los términos, autores, obras, ediciones y definiciones llevan estos cuatro campos (`Registro` en `src/dominio/tipos.ts`):

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `id` | texto | sí | Identificador único: de 1 a 100 caracteres; solo letras sin tilde (A–Z, a–z), cifras, `-` y `_`, y el primero tiene que ser letra o cifra. No puede repetirse en todo el archivo (tampoco entre tablas distintas ni en las marcas). El mismo identificador en dos dispositivos es el mismo registro: así se fusiona sin duplicar. |
| `creadoEn` | número ≥ 0 | sí | Cuándo se creó, en milisegundos desde el 1-1-1970 (UTC). |
| `actualizadoEn` | número ≥ 0 | sí | Cuándo cambió por última vez (mismas unidades). Mandar a la papelera y restaurar también cuentan como cambio. Es lo que compara «Fusionar». |
| `borradoEn` | número ≥ 0 o `null` | no (si falta, `null`) | `null`: el registro está vivo. Un número: está en la papelera desde ese momento. |

La app crea los identificadores con `crypto.randomUUID()` (`nuevoId` en `src/datos/operaciones.ts`). Los 4 ejemplos de «Cargar ejemplos» llevan identificadores fijos (`ID_EJEMPLOS` en `src/datos/ejemplos.ts`, p. ej. `ejemplo-termino-obediencia`): por eso, si se cargan en dos dispositivos y después se fusionan, no se duplican.

El reloj con que la app marca los cambios nunca retrocede ni repite, y una edición queda siempre por delante de la versión que modifica, aunque esa versión venga de un dispositivo con la hora adelantada (`src/datos/reloj.ts`).

**Lo que la app arregla sola al leer** (`limpiar…` en `src/datos/operaciones.ts`):

- Los textos se guardan sin espacios al principio ni al final y unificados a NFC (misma forma interna de las tildes). Las citas y las notas conservan sus saltos de línea.
- En las listas de textos (`variantes`, `tipos`) se quitan los vacíos y los repetidos (sin distinguir mayúsculas, tildes ni diéresis); de `variantes`, también la que coincide con el nombre del término.
- De cada fecha se quedan solo los campos de su precisión (apartado 5).
- Un texto que falta o es `null` cuenta como texto vacío, y una lista que falta o es `null`, como lista vacía.
- Los campos que la app no conoce se ignoran: no se importan.

## 4. Las tablas

En las columnas, “identificador” es un texto con la forma de `id`. Donde dice “identificador o `null`”, un texto vacío también cuenta como `null`.

### 4.1. `terminos`

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `nombre` | texto | sí, no vacío | El término. Si está vacío: «Escribe el término.» |
| `variantes` | lista de textos | no | Otras grafías, el término en latín… |

### 4.2. `autores`

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `nombre` | texto | sí, no vacío | El nombre tal como se quiere ver. Si está vacío: «Escribe el nombre del autor u organización.» |
| `clase` | `"persona"` u `"organizacion"` | sí | Persona u organización (en el archivo, sin tilde). |
| `tipos` | lista de textos | no | Varios a la vez (p. ej., «Papa» y «Santo/a»). Son textos libres; la app los propone desde la lista `tiposAutor`. |
| `notaFechas` | texto | no | Fechas de vida o pontificado, en texto libre. |

### 4.3. `obras`

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `titulo` | texto | sí, no vacío | Título. Si está vacío: «Escribe el título de la obra.» |
| `autorId` | identificador o `null` | no | Su autor (persona u organización). Sin autor, sus definiciones quedan en «Borradores». |
| `promulgadoPorId` | identificador o `null` | no | Quién la promulgó, si es el caso. |
| `tipoDocumento` | texto | no | Tipo de documento (textos libres; la app los propone desde la lista `tiposDocumento`). Vacío se acepta, pero entonces sus definiciones quedan en «Borradores». |
| `fecha` | fecha o `null` | no | Fecha del texto (apartado 5). |
| `notaFecha` | texto | no | De dónde sale esa datación. |
| `idiomaOriginal` | texto | no | Idioma original. |
| `url` | texto | no | Enlace general de la obra. Solo `http://` o `https://`. |

### 4.4. `ediciones`

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `obraId` | identificador | sí | La obra de la que es edición o traducción (puede haber varias por obra). |
| `titulo` | texto | uno de los tres | Título de la edición, si difiere. |
| `traductor` | texto | uno de los tres | Traductor. |
| `editorial` | texto | uno de los tres | Editorial. |
| `lugar` | texto | no | Lugar. |
| `anio` | **texto** | no | Año de la edición, como texto (no como número). |
| `detalles` | texto | no | Otros datos: número de edición, tomo… |
| `url` | texto | no | Enlace de la edición. Solo `http://` o `https://`. |

Al menos uno de `titulo`, `traductor` o `editorial` no puede estar vacío: «Indica al menos el título, el traductor o la editorial de la edición.»

### 4.5. `definiciones`

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `terminoId` | identificador | sí | El término al que pertenece. |
| `acepcion` | texto | no | Acepción (un sentido concreto del término). |
| `obraId` | identificador o `null` | no | La obra de donde sale la cita. |
| `edicionId` | identificador o `null` | no | La edición que se usó; tiene que ser de la misma obra. |
| `cita` | texto | no | La cita literal (conserva los saltos de línea). |
| `textoOriginal` | texto | no | Texto en el idioma original. |
| `localizacion` | texto | no | Localización exacta: número, capítulo y versículos, cuestión y artículo, canon… |
| `pagina` | texto | no | Página en la edición usada; si no hay páginas fijas, la posición o el minuto. |
| `fecha` | fecha o `null` | no | Fecha propia, cuando no coincide con la de la obra. Si existe, es la que se muestra. |
| `clase` | `"formal"`, `"ensenanza"` o `"sin"` | no (si falta, `"sin"`) | «Definición formal», «Enseñanza o descripción» o «Sin clasificar». |
| `url` | texto | no | Enlace concreto de la cita. Solo `http://` o `https://`. Si está vacío, vale el de la edición o, si no, el de la obra. |
| `fechaConsulta` | texto `AAAA-MM-DD` o vacío | no | Cuándo se consultó el enlace. Si no está vacío, tiene que ser una fecha que exista. |
| `tomadaDe` | texto | no | Fuente de segunda mano: obra, página o URL de donde se tomó la cita. |
| `estado` | `"verificada"`, `"por-cotejar"` o `"sin-verificar"` | no (si falta, `"sin-verificar"`) | «Verificada», «Por cotejar» o «Sin verificar». |
| `fechaVerificacion` | texto `AAAA-MM-DD` o vacío | solo si `estado` es `"verificada"` | Fecha del cotejo. |
| `cotejadaCon` | texto | solo si `estado` es `"verificada"` | Con qué se cotejó. |
| `notaVerificacion` | texto | no | Nota de verificación. |
| `miNota` | texto | no | Paráfrasis o comentario personal («Mi nota (opcional)» en el formulario). Nunca se copia con la cita. |
| `preferida` | `true` o `false` | no (si falta, `false`) | Preferida para su término y acepción. Como máximo una por término y acepción. |

Reglas que rechazan el archivo entero (`erroresDefinicion` en `src/dominio/validacion.ts`):

- `"verificada"` sin `fechaVerificacion` válida: «Para marcarla como verificada, indica la fecha del cotejo.»
- `"verificada"` sin `cotejadaCon`: «Para marcarla como verificada, indica con qué la cotejaste.»
- `"verificada"` con `tomadaDe`: «Una cita tomada de segunda mano no puede marcarse como verificada hasta cotejarla en el original.»
- `fechaConsulta` no vacía que no es una fecha: «La fecha de consulta no es válida.»
- `fechaVerificacion` no vacía que no es una fecha (sin estar verificada): «La fecha de verificación no es válida.»

**El archivo no exige que una definición esté documentada:** una incompleta se importa igual y queda en «Borradores». Para estar documentada (`faltantes` en `src/dominio/validacion.ts`) necesita: un término vivo; una obra viva con un autor vivo y con tipo de documento; cita; localización; fecha (la propia o la de su obra; `"desconocida"` cuenta, porque se marca a propósito); y dónde consultarla: un enlace (el suyo, el de su edición o el de su obra) con `fechaConsulta`, o, sin enlace, una edición de esa obra con `editorial` y `anio`, más `pagina`.

Si al importar quedan dos definiciones preferidas para el mismo término y acepción, se queda la marcada más recientemente: «Había dos definiciones preferidas para el mismo término y acepción: queda solo la marcada más recientemente.»

### 4.6. `marcas`: las marcas mínimas de borrado

Al vaciar la papelera, cada registro que había en ella se borra definitivamente y queda de él solo una marca (`vaciarPapelera` en `src/datos/operaciones.ts`; `Marca` en `src/dominio/tipos.ts`). No guarda su nombre ni su texto. Las marcas no llevan `creadoEn`.

| Campo | Tipo | ¿Obligatorio? | Qué es |
|---|---|---|---|
| `id` | identificador | sí | El del registro borrado. |
| `tabla` | `"terminos"`, `"autores"`, `"obras"`, `"ediciones"` o `"definiciones"` | sí | De qué tabla era. |
| `borradoEn` | número ≥ 0 | sí | Cuándo se mandó a la papelera (el `borradoEn` que tenía). |
| `actualizadoEn` | número ≥ 0 | sí | Su último cambio antes de borrarlo (el `actualizadoEn` que tenía). Es lo que compara «Fusionar». |

Sirven para que ninguna copia antigua resucite lo borrado (apartado 8). Al usar la app y al fusionar, una marca solo desaparece si vuelve una versión del registro: un cambio posterior que llega al fusionar, una reparación que lo recupera (apartado 8) o «Cargar ejemplos», que vuelve a crear un ejemplo borrado definitivamente (`insertarEjemplos` en `src/datos/ejemplos.ts`). En cambio, «Reemplazar mis datos», restaurar una instantánea y «Deshacer la última importación» dejan las marcas que trae la copia o la instantánea, con las reparaciones del apartado 8 que hagan falta (`#planReemplazo` en `src/datos/repositorio.ts`): las de este dispositivo que no estén en ella desaparecen.

## 5. Fechas con su precisión

Una fecha es un objeto `{ "precision": …, … }` o `null` (sin fecha). Los años son números enteros; los de antes de Cristo, negativos (−400 = 400 a. C.). La app nunca completa un dato que no se introdujo (`src/dominio/fechas.ts`).

| `precision` | En el formulario | Campos | Se muestra | Valor para ordenar |
|---|---|---|---|---|
| `"dia"` | «Día exacto» | `anio`, `mes` (1–12), `dia` (tiene que existir en ese mes) | breve: `AAAA`; completa: `D de mes de AAAA` | `anio + (mes − 1)/12 + (dia − 1)/372` |
| `"mes"` | «Mes y año» | `anio`, `mes` | breve: `AAAA`; completa: `mes de AAAA` | `anio + (mes − 1)/12` |
| `"anio"` | «Año» | `anio`; `aprox` opcional | `AAAA` o `c. AAAA` | `anio` |
| `"intervalo"` | «Intervalo de años» | `anio` (inicio) y `anioFin` (posterior al inicio); `aprox` opcional | `AAAA–AAAA` o `c. AAAA–AAAA` | `anio` (el inicio) |
| `"antes"` | «Antes de un año» | `anio` | `antes de AAAA` | `anio − 0,5` |
| `"despues"` | «Después de un año» | `anio` | `después de AAAA` | `anio + 0,5` |
| `"siglo"` | «Siglo» | `siglo` (6 = s. VI) | `s. VI` | la mitad del siglo: s. VI → 550 |
| `"desconocida"` | «Desconocida (a propósito)» | ninguno | `fecha desconocida` | al final |
| (`null`) | «(sin fecha)» | — | nada | al final |

En la columna “Se muestra”, `AAAA` es el año y `D`, el día (`fechaCorta` y `fechaLarga`).

- **Antes de Cristo:** año negativo (se muestra `400 a. C.`); en un intervalo con los dos años negativos, la marca va una vez al final (`500–450 a. C.`); siglo negativo (−4 se muestra `s. IV a. C.` y ordena como −350).
- **Límites:** el año 0 no existe («El año 0 no existe: usa 1 o 1 a. C.»); los años van de −5000 a 3000 (`Revisa el año: parece fuera de rango.`; en un intervalo, con `el año inicial` y `el año final`); el siglo, de −50 a 50 y nunca 0; el día tiene que existir en ese mes, con los años bisiestos («Revisa el día: no existe en ese mes.»); el año final de un intervalo tiene que ser posterior al inicial («El año final debe ser posterior al inicial.»).
- **«c.» (aproximada)** solo existe en `"anio"` e `"intervalo"`: en las demás precisiones, `aprox` se quita al leer, igual que cualquier campo que no corresponda a la precisión (`limpiarFecha`).
- **El año para ordenar no va en el archivo:** la app lo calcula cada vez a partir de la fecha (`valorOrden`), con la fórmula de la tabla. Las fechas desconocidas y las que faltan van siempre al final. Una definición se ordena por su fecha propia o, si no tiene, por la de su obra.

Así quedan las fechas de los ejemplos que trae la app (`src/datos/ejemplos.ts`): la *Regla*, `{"precision": "siglo", "siglo": 6}`, se muestra «s. VI»; la *Suma Teológica*, `{"precision": "intervalo", "anio": 1271, "anioFin": 1272, "aprox": true}`, «c. 1271–1272»; el Catecismo, `{"precision": "dia", "dia": 11, "mes": 10, "anio": 1992}`, «1992» en forma breve y «11 de octubre de 1992» en forma completa.

## 6. Cómo se valida al importar

Al elegir un archivo con «Elegir archivo de copia…» (Ajustes, «Importar una copia»), `leerCopia` (`src/datos/copias.ts`) lo lee y lo comprueba **entero antes de cambiar nada**. Al primer problema, lo rechaza todo: no se importa nada a medias. En la app el motivo sale detrás de «No se importó nada.». Si todo está bien, la app enseña lo que contiene (fecha, versión de la app y recuentos, también de la papelera y de las marcas) y los botones «Fusionar con mis datos», «Reemplazar mis datos» y «Cancelar».

Se comprueba, en este orden:

1. Que sea JSON. Si no: «El archivo no se puede leer como copia del glosario: no es un JSON válido o está incompleto.» (p. ej., un archivo cortado).
2. Que sea un objeto (si no, por ejemplo una lista o un número: `El archivo: no tiene el formato esperado.`) con `formato` igual a `"glosario-espiritual"`. Si es de otra cosa: «Este archivo no es una copia del glosario.»
3. Que `schemaVersion` sea un entero de 1 en adelante: «La copia no indica una versión de formato válida.» Si es de una versión futura (mayor que la que lee la app), se rechaza: `Esta copia se hizo con una versión más nueva de la app (formato N; esta app lee hasta el 1). Actualiza la app y vuelve a importarla.`
4. Si es de una versión anterior, se convierte primero (apartado 7).
5. Que `datos` sea un objeto (si no: `Los datos: no tiene el formato esperado.`) con las seis listas: `Falta la lista «…»: el archivo parece incompleto o dañado.` Cada lista se comprueba justo antes de leer sus registros (punto 6), tabla por tabla: si falla un registro de los términos, ese es el error, aunque falte una lista de más adelante.
6. Cada registro, tabla por tabla (términos, autores, obras, ediciones, definiciones y marcas), con lo dicho en los apartados 3 a 5. El mensaje empieza por el registro que falla, con su posición en la lista desde 1 (`Término n.º 1`, `Obra n.º 2`, `Marca de borrado n.º 1`…), y sigue con el motivo. Los más habituales (`…` es ese principio):
   - un enlace que no es `http://` ni `https://` (por ejemplo, uno que empieza por `javascript:`): `…: tiene un enlace no permitido (solo se aceptan enlaces http:// o https://).`;
   - un identificador mal formado: `…: el identificador «id» no es válido.` (o `obraId`, `terminoId`…);
   - un campo con otro tipo: `…: el campo «nombre» debería ser texto.`, `…: el campo «variantes» debería ser una lista de textos.`, `…: el campo «creadoEn» no es válido.`, `…: la fecha de borrado no es válida.`;
   - una fecha mal hecha: `…: la fecha no es válida (…)`, con el motivo entre paréntesis;
   - un valor que no está en su lista: `…: debe ser persona u organización.`, `…: la clase no es válida.`, `…: el estado no es válido.`, `…: «preferida» no es válido.`, `…: la tabla no es válida.`;
   - las reglas de las definiciones del apartado 4.5.
7. Que ningún identificador se repita: «El archivo tiene identificadores repetidos: parece dañado.»
8. Que `recuentos` sea un objeto (si no: `Los recuentos: no tiene el formato esperado.`) y coincida con lo que hay: «Los recuentos del archivo no coinciden con su contenido: puede estar incompleto o dañado.»
9. Que `listas`, si está y no es `null`, sea un objeto (si no: `Listas de tipos: no tiene el formato esperado.`) en el que `tiposAutor` y `tiposDocumento` sean listas de textos; si falta una de las dos, se toma vacía.

Cualquier otro fallo inesperado: «El archivo no se puede leer como copia del glosario.»

**Lo que no se comprueba al leer** (se arregla después, al importar): que lo que apunta a otro registro (un término, una obra, un autor…) exista y esté vivo. De eso se encarga la reparación del apartado 8, que avisa de todo lo que toca. Tampoco se rechazan nombres repetidos: salen en Ajustes, en «Posibles duplicados».

Después de elegir «Fusionar» o «Reemplazar», todavía puede no importarse nada: si la copia trae un identificador que en este dispositivo es de otra tabla (solo al fusionar: «La copia tiene identificadores que en este dispositivo pertenecen a otra cosa: no se puede fusionar.»), o si no se puede guardar la instantánea de antes (apartado 9).

## 7. Copias antiguas: migraciones

**Hoy solo existe la versión 1 del formato.** `VERSION_ESQUEMA` vale `1` y la lista de migraciones (`MIGRACIONES` en `src/datos/copias.ts`) está vacía; es así desde que se creó la capa de datos (commit `69f6897`, 17-12-2026).

Cómo funciona para cuando haga falta:

- `MIGRACIONES[n]` convierte una copia del formato `n` en una del `n + 1`. Una copia antigua pasa por todas las que necesite, una tras otra, y después se valida como cualquier otra. Al importarla, la app lo dice: `(convertida desde el formato N)`. Si falta un paso: `No se sabe convertir copias del formato N.`
- Una copia de una versión **posterior** a la de la app se rechaza sin tocar nada (apartado 6, punto 3): hay que actualizar la app.
- Las **instantáneas** guardan una copia en este mismo formato (`src/datos/instantaneas.ts`), quizá de uno antiguo. Al restaurarlas o al deshacer una importación pasan por la misma lectura y las mismas migraciones (`leerCopiaObjeto`).
- La **estructura de la base de datos** del navegador tiene su propia numeración (`VERSIONES_BD` en `src/datos/bd.ts`). `FORMATO_DE_VERSION_BD` (hoy `{ 1: 1 }`) dice qué formato de copia corresponde a cada versión de la base; con él, antes de actualizar esa estructura, la app guarda una instantánea de los datos tal como estaban (`copiaDesdeVolcado` en `src/datos/apertura.ts`).

## 8. «Fusionar»

«Fusionar con mis datos» junta la copia con lo que hay en este dispositivo (`fusionar` en `src/datos/fusion.ts`). La app lo resume así:

> «Fusionar» junta la copia con lo que ya tienes: por cada elemento se queda el cambio más reciente, sin duplicar ni resucitar lo borrado. «Reemplazar» deja exactamente lo de la copia.

**Por identificador gana el cambio más reciente.** Para cada identificador, tabla por tabla, se juntan hasta cuatro versiones: el registro de aquí, la marca de aquí, el registro de la copia y la marca de la copia. Gana:

1. la de `actualizadoEn` mayor, sea una edición o un borrado (mandar a la papelera y restaurar cuentan como cambio; vaciar la papelera no: la marca conserva el `actualizadoEn` que tenía el registro);
2. si empatan, la que está borrada (en la papelera o con marca): **en empate gana el borrado**;
3. si siguen empatadas, la marca antes que lo que está en la papelera;
4. y, si aún empatan, la de este dispositivo.

Si gana un registro de la copia, sustituye al de aquí (y si aquí había una marca, se quita). Si gana una marca de la copia, el registro se borra aquí también, definitivamente, y queda la marca. Si gana lo de aquí, no cambia nada.

**Las marcas impiden resucitar lo borrado.** La marca conserva el `actualizadoEn` del registro borrado, y una copia antigua trae ese registro con ese mismo `actualizadoEn` o con uno anterior: pierde, porque en empate gana el borrado. Solo vuelve si en otro dispositivo se cambió *después* de que aquí se borrara (gana el cambio más reciente), y el informe lo cuenta como restaurado. Lo comprueban, entre otras, las pruebas `si borro en A y después edito en B, se conserva la edición`, `si edito en A y después borro en B, queda borrado`, `en empate gana el borrado` y `vaciar la papelera y fusionar una copia antigua no resucita nada` (`tests/unit/fusion.test.ts`).

**Si un registro vivo apunta a uno borrado, se restaura el borrado y se avisa.** Después de decidir, la app repara las referencias rotas (`repararIntegridad` en `src/datos/integridad.ts`; también al reemplazar, al restaurar una instantánea y al vaciar la papelera) y lo dice en el informe, bajo «Avisos:»:

- Si lo apuntado está en la papelera, sale de ella: `Se restauró de la papelera la obra «…», porque la usa una definición.` (o el término, el autor, la edición…).
- Si se borró definitivamente pero la copia (o este dispositivo) aún lo tiene, se recupera: `Se recuperó el término «…», que se había borrado definitivamente, porque lo usa una definición.` (o la obra, el autor…).
- Si no está en ninguna parte: al término de una definición se le crea uno provisional, «Término sin nombre (recuperado)», para no perderla; a una definición se le quita la obra («Una definición apuntaba a una obra que ya no existe: queda en Borradores, sin obra.») o la edición; a una obra, el autor o el «promulgado por»; y una edición cuya obra no existe va a la papelera. Cada caso tiene su aviso.

**Además:**

- Las listas de tipos se juntan, sin repetir (sin distinguir mayúsculas ni tildes); si aquí se usaban las de serie, pasan a ser las de la copia (`fusionarListas` en `src/datos/repositorio.ts`).
- Después, la app busca posibles duplicados (términos o autores con el mismo nombre normalizado, y obras con el mismo título normalizado y el mismo nombre de autor, aunque sean dos fichas de autor distintas), dice en el informe cuántos grupos hay y los enseña en Ajustes, en «Posibles duplicados» (`src/datos/duplicados.ts`).
- Si la copia no cambia nada, no se guarda nada (ni instantánea). Si cambia algo, antes se guarda una instantánea de lo de ahora, y la importación se puede deshacer (apartado 9).

## 9. «Reemplazar» y «Deshacer la última importación»

**«Reemplazar mis datos»** deja exactamente lo de la copia: sus registros, su papelera y sus marcas, y sus listas de tipos (si son `null`, las de serie). Solo se añaden las reparaciones del apartado 8 que hagan falta, con su aviso. Antes:

1. La app pregunta «¿Reemplazar todos tus datos?» y ofrece hacer una copia de lo actual fuera de la app, con «Descargar copia de lo actual» (y «Enviar o guardar en Archivos», si el navegador lo permite).
2. Si se confirma y la copia cambia algo, guarda una **instantánea** de los datos de ahora (`Antes de importar «…» (Reemplazar)`, con el nombre del archivo). Si no puede guardarla (por ejemplo, por falta de espacio), no importa nada. Si la copia es igual a lo que ya hay, no guarda nada (ni instantánea).

Lo mismo pasa con «Fusionar con mis datos»: si la copia cambia algo, antes se guarda una instantánea (`Antes de importar «…» (Fusionar)`).

**«Deshacer la última importación»** (Ajustes, «Instantáneas») deja los datos **exactamente** como estaban antes de la última importación, la hiciera «Fusionar» o «Reemplazar» (`deshacerUltimaImportacion` en `src/datos/repositorio.ts`):

- Antes de deshacer, guarda otra instantánea de lo de ahora (`Antes de deshacer la importación de «…»`), por si se quiere volver a ello.
- Solo deshace la importación que nombra su diálogo: si mientras tanto se importó otra copia o cambiaron los datos (quizá en otra pestaña), no deshace nada y explica por qué.
- Las instantáneas se guardan en este mismo navegador, en una base de datos aparte (`glosario-espiritual-instantaneas`), y solo se conservan las 3 últimas. Si la de antes de esa importación ya no está: «Ya no está la instantánea de antes de esa importación (solo se guardan las 3 últimas): no se puede deshacer.» No sustituyen a las copias: si el navegador borra sus datos, también las borra a ellas.

## 10. Ejemplo

Dos copias pequeñas y válidas, con **datos claramente ficticios** (no es contenido real: no las importes en tu glosario). Sus identificadores empiezan por `ficticio-` para no chocar con los de los ejemplos reales, y sus enlaces son del dominio reservado `.invalid`. La definición de cada una está documentada: usa la fecha de su obra (se muestra `c. 1900–1901`) y su propio enlace, con fecha de consulta.

### El formato 2, el que escribe la app

Lleva algo de cada lista: una definición puesta en dos términos (en el primero es la preferida), un versículo, una familia, una expresión, un capítulo terminado, un término en la papelera y una definición que se vació de ella (su ficha sigue ahí, y su marca hace que no se vea). Va una cosa por línea, sin los campos vacíos.

```json
{"formato":"glosario-espiritual",
"schemaVersion":2,
"exportedAt":"2026-12-19T10:00:00.000Z",
"appVersion":"2.0.0",
"recuentos":{"terminos":4,"autores":1,"obras":1,"ediciones":1,"definiciones":2,"enlaces":3,"versiculos":1,"familias":1,"expresiones":1,"capitulos":1,"marcas":1},
"listas":null,
"huella":"f945e416d94ed445bf1e200f86a787ded22d6df7a3e73f8a6ddf6eb02eb9912d",
"datos":{
"terminos":[
{"id":"ficticio-termino-1","creadoEn":1796119200000,"actualizadoEn":1796119200000,"existeEn":1796119200000,"nombre":"Término de prueba","variantes":["Variante de prueba"]},
{"id":"ficticio-termino-2","creadoEn":1796119260000,"actualizadoEn":1796119260000,"existeEn":1796119260000,"nombre":"Otro término de prueba"},
{"id":"ficticio-termino-3","creadoEn":1796119320000,"actualizadoEn":1796119320000,"existeEn":1796119320000,"nombre":"Expresión de prueba"},
{"id":"ficticio-termino-4","creadoEn":1796119380000,"actualizadoEn":1796119380000,"existeEn":1796120100000,"borradoEn":1796120100000,"nombre":"Término de prueba en la papelera"}
],
"autores":[
{"id":"ficticio-autor-1","creadoEn":1796119440000,"actualizadoEn":1796119440000,"existeEn":1796119440000,"nombre":"Autor ficticio","clase":"persona","tipos":["Teólogo/a"]}
],
"obras":[
{"id":"ficticio-obra-1","creadoEn":1796119500000,"actualizadoEn":1796119500000,"existeEn":1796119500000,"titulo":"Obra ficticia de prueba","autorId":"ficticio-autor-1","tipoDocumento":"Tratado","fecha":{"precision":"intervalo","anio":1900,"anioFin":1901,"aprox":true},"notaFecha":"Fecha inventada para el ejemplo.","url":"https://ejemplo.invalid/obra-ficticia"}
],
"ediciones":[
{"id":"ficticio-edicion-1","creadoEn":1796119560000,"actualizadoEn":1796119560000,"existeEn":1796119560000,"obraId":"ficticio-obra-1","editorial":"Editorial ficticia","lugar":"Ciudad ficticia","anio":"2000"}
],
"definiciones":[
{"id":"ficticio-definicion-1","creadoEn":1796119620000,"actualizadoEn":1796119620000,"existeEn":1796119620000,"obraId":"ficticio-obra-1","edicionId":"ficticio-edicion-1","cita":"Texto de prueba, no es una cita real.","localizacion":"cap. 1","pagina":"10","url":"https://ejemplo.invalid/obra-ficticia/cap-1","fechaConsulta":"2026-12-01","miNota":"Nota personal de prueba."},
{"id":"ficticio-definicion-vaciada","creadoEn":1796119680000,"actualizadoEn":1796119680000,"existeEn":1796119980000,"borradoEn":1796119980000,"cita":"Texto de prueba que se vació de la papelera."}
],
"enlaces":[
{"definicionId":"ficticio-definicion-1","terminoId":"ficticio-termino-1","nombre":"Término de prueba","preferida":true,"preferidaEn":1796119620000,"actualizadoEn":1796119620000},
{"definicionId":"ficticio-definicion-1","terminoId":"ficticio-termino-3","nombre":"Expresión de prueba","preferidaEn":0,"actualizadoEn":1796119620000},
{"definicionId":"ficticio-definicion-vaciada","terminoId":"ficticio-termino-2","nombre":"Otro término de prueba","preferidaEn":0,"actualizadoEn":1796119680000}
],
"versiculos":[
{"terminoId":"ficticio-termino-1","libro":"lucas","capitulo":1,"versiculo":"1","actualizadoEn":1796119740000}
],
"familias":[
{"a":"ficticio-termino-1","b":"ficticio-termino-2","actualizadoEn":1796119800000}
],
"expresiones":[
{"expresionId":"ficticio-termino-3","palabraId":"ficticio-termino-1","actualizadoEn":1796119860000}
],
"capitulos":[
{"libro":"lucas","capitulo":1,"actualizadoEn":1796119920000}
],
"marcas":[
{"id":"ficticio-definicion-vaciada","tabla":"definiciones","borradoEn":1796119980000,"actualizadoEn":1796119980000}
]
}}
```

### El formato 1, el de la versión 1.0.0, que se sigue leyendo

Lleva un registro de cada tabla, un término en la papelera y una marca de borrado.

```json
{
  "formato": "glosario-espiritual",
  "schemaVersion": 1,
  "exportedAt": "2026-12-19T10:00:00.000Z",
  "appVersion": "1.0.0",
  "recuentos": {
    "terminos": 2,
    "autores": 1,
    "obras": 1,
    "ediciones": 1,
    "definiciones": 1,
    "marcas": 1
  },
  "listas": null,
  "datos": {
    "terminos": [
      {
        "id": "ficticio-termino-1",
        "creadoEn": 1796119200000,
        "actualizadoEn": 1796119200000,
        "borradoEn": null,
        "nombre": "Término de prueba",
        "variantes": [
          "Variante de prueba"
        ]
      },
      {
        "id": "ficticio-termino-2",
        "creadoEn": 1796205600000,
        "actualizadoEn": 1796292000000,
        "borradoEn": 1796292000000,
        "nombre": "Término de prueba en la papelera",
        "variantes": []
      }
    ],
    "autores": [
      {
        "id": "ficticio-autor-1",
        "creadoEn": 1796119260000,
        "actualizadoEn": 1796119260000,
        "borradoEn": null,
        "nombre": "Autor ficticio",
        "clase": "persona",
        "tipos": [
          "Teólogo/a"
        ],
        "notaFechas": ""
      }
    ],
    "obras": [
      {
        "id": "ficticio-obra-1",
        "creadoEn": 1796119320000,
        "actualizadoEn": 1796119320000,
        "borradoEn": null,
        "titulo": "Obra ficticia de prueba",
        "autorId": "ficticio-autor-1",
        "promulgadoPorId": null,
        "tipoDocumento": "Tratado",
        "fecha": {
          "precision": "intervalo",
          "anio": 1900,
          "anioFin": 1901,
          "aprox": true
        },
        "notaFecha": "Fecha inventada para el ejemplo.",
        "idiomaOriginal": "",
        "url": "https://ejemplo.invalid/obra-ficticia"
      }
    ],
    "ediciones": [
      {
        "id": "ficticio-edicion-1",
        "creadoEn": 1796119380000,
        "actualizadoEn": 1796119380000,
        "borradoEn": null,
        "obraId": "ficticio-obra-1",
        "titulo": "",
        "traductor": "",
        "editorial": "Editorial ficticia",
        "lugar": "Ciudad ficticia",
        "anio": "2000",
        "detalles": "",
        "url": ""
      }
    ],
    "definiciones": [
      {
        "id": "ficticio-definicion-1",
        "creadoEn": 1796119440000,
        "actualizadoEn": 1796119440000,
        "borradoEn": null,
        "terminoId": "ficticio-termino-1",
        "acepcion": "",
        "obraId": "ficticio-obra-1",
        "edicionId": "ficticio-edicion-1",
        "cita": "Texto de prueba, no es una cita real.",
        "textoOriginal": "",
        "localizacion": "cap. 1",
        "pagina": "10",
        "fecha": null,
        "clase": "sin",
        "url": "https://ejemplo.invalid/obra-ficticia/cap-1",
        "fechaConsulta": "2026-12-01",
        "tomadaDe": "",
        "estado": "sin-verificar",
        "fechaVerificacion": "",
        "cotejadaCon": "",
        "notaVerificacion": "",
        "miNota": "Nota personal de prueba.",
        "preferida": false
      }
    ],
    "marcas": [
      {
        "id": "ficticio-definicion-vaciada",
        "tabla": "definiciones",
        "borradoEn": 1796378400000,
        "actualizadoEn": 1796378400000
      }
    ]
  }
}
```

**Lo comprueba una prueba:** `tests/unit/formato-exportacion.test.ts` lee este documento, saca los dos bloques marcados como `json` y comprueba que `leerCopia` los acepta (el del formato 2, sin convertirlo; el del 1, convertido), que los recuentos coinciden con las listas, que cada uno es exactamente lo que se escribe al exportar esos datos (el del formato 2, con la app de hoy; el del 1, con el código congelado de la 1.0.0: mismos campos, en el mismo orden, y cada lista ordenada igual), que llevan papelera y marca de borrado, que su definición está documentada y que no usan los identificadores de los ejemplos reales ni enlaces fuera de `.invalid`. Se ejecuta con `npm run test` (y con `npm run verificar`), o sola:

```
npx vitest run tests/unit/formato-exportacion.test.ts
```

Si cambia el formato y el primer ejemplo se queda atrás, esa prueba falla: hay que poner al día el ejemplo y este documento.

## 11. Si algún día cambia el formato

1. Sube `VERSION_ESQUEMA` y añade en `MIGRACIONES` la conversión desde la versión anterior, con su prueba: las copias y las instantáneas antiguas se tienen que seguir pudiendo importar, y las de una versión futura se siguen rechazando (comentario de `FORMATO` en `src/datos/copias.ts`).
2. Si cambia también la estructura de la base de datos, añade una versión nueva al final de `VERSIONES_BD`: solo puede añadir tablas e índices (lo vigila `problemasDeVersiones`) y una versión publicada nunca se modifica. Actualiza `FORMATO_DE_VERSION_BD` y, si hace falta, `copiaDesdeVolcado` (comentario de `VERSIONES_BD` en `src/datos/bd.ts`).
3. Pon al día este documento y su ejemplo.
4. Cambiar la estructura de los datos con riesgo de perderlos exige consultar antes al dueño (`docs/prompt-mejorado.md`, §9).
