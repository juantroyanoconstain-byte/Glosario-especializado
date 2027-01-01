# Las fotos de la versión 1.0.0

Esta carpeta guarda **lo que la versión 1.0.0 dejaba en el navegador y en una copia**, con datos ficticios. Sirve para
probar que las versiones nuevas abren, importan y recuperan todo eso sin perder ni cambiar nada.

Son dos fotos. La primera es la de los archivos que acaban en `1.0.0.json` y es de la que hablan los tres apartados que
siguen. La segunda, la «b» (`1.0.0-b.json`), tiene las formas que puede dejar la 1.0.0 y que en la primera no estaban
(las echó en falta una revisión): va en su propio apartado, más abajo, con la base de un aparato en el que solo se
abrió la app (`base-1.0.0-recien-estrenada.json`). **Quien cambie cómo se guardan los datos tiene que probar con las
dos y con esa base.**

> **Estos archivos no se regeneran nunca, ni se retocan.** Son la foto de la 1.0.0: con otra versión del programa ya no
> lo serían. `tests/unit/datos-v1.test.ts` comprueba su huella (SHA-256) letra por letra. Si una prueba que los usa
> falla, lo que hay que mirar es el código de la app, no estos archivos.

Todo es inventado y lo parece («Autor Ficticio…», «Regla Inventada», direcciones de `ejemplo.invalid`). No hay ninguna
cita, documento ni dirección de verdad.

## Cómo se hicieron

- **Con qué código:** el del commit `3373961e3fc8701d4f8548b19e22533a40d2066c`, cuya app es, archivo por archivo, la
  1.0.0 publicada (commit `75788e7648522950a6b6d32c1f8ff247998584e2`): entre los dos solo cambian documentos.
- **Con qué navegador:** Chromium 158.0.8127.88, manejado con Playwright; zona horaria UTC.
- **Cómo:** `generar.mjs` construye la app, la sirve en local y la maneja como una persona (formularios, papelera,
  «Unir», importar, deshacer…). Al final pulsa «Descargar copia» y lee, tal cual, lo que hay en IndexedDB y en
  localStorage. Los cuatro `.json` de esta foto los escribió ese programa; ninguno se ha tocado a mano.
- **La orden que se usó** (26-12-2026): `PUERTO_E2E=4273 node tests/datos/v1/generar.mjs tests/datos/v1`.
- `generar.mjs` se guarda para que conste cómo se hicieron. **No forma parte de `npm run verificar`.** Se niega a
  escribir donde ya estén sus archivos, si el código de la app no es, archivo por archivo, el de ese commit, si el
  puerto lo usa otro programa y si lo que se sirve no es lo que acaba de construir (esto lo hace `app-1.0.0.mjs`, y lo
  prueba `tests/unit/generador-v1.test.ts`). Esas comprobaciones se añadieron después de hacer los archivos: lanzado
  otra vez, ya con ellas, da los mismos datos (solo cambian los identificadores, que son al azar, y la hora exacta).
- Para lanzarlo hace falta una copia aparte del repositorio con el código de ese commit y sus dependencias instaladas,
  con los `.mjs` de esta carpeta copiados en el mismo sitio.

Los gestos se reparten en varios días ficticios, para que las fechas no sean todas la misma:

| Día (UTC) | Qué se hizo |
|---|---|
| 10-01-2026, 18:00 (en «el teléfono», otro aparato) | Un sermón y su autora que también estarán en el computador; tres términos, dos de ellos también en el computador (uno, con otras mayúsculas); una copia |
| 05-01-2026, 10:00 | El término principal, «palabra ficticia», con cinco definiciones; se pliega el aviso de instalar |
| 06-01-2026, 10:00 | Más términos, autores y documentos; variantes; borradores; tipos propios; lo que se borra del todo, y se vacía la papelera |
| 12-01-2026, 16:00 | Una copia intermedia; términos y documentos para las huellas; una definición a la papelera a mano |
| 13-01-2026, 10:00 | Se fusiona la copia del teléfono; se unen dos autoras, dos términos y dos documentos |
| 20-01-2026, 16:30 | Dos términos enteros, dos definiciones sueltas y un documento con su edición a la papelera; se restaura una definición |
| 27-01-2026, 10:00 | Se corrige una definición ya verificada; cambian dos preferidas; se reemplaza todo por la copia intermedia y se deshace |
| 03-02-2026, 10:00 | Se fusiona la copia con registros «ejemplo-…»; tres formularios se quedan a medias; «Descargar copia» y volcado |

## Qué lleva cada archivo

- **`copia-1.0.0.json`**: el archivo que dio «Descargar copia» (la app lo llamó `glosario-2026-02-03.json`). Lleva 11
  términos, 13 autores, 18 obras, 6 ediciones y 31 definiciones, contando lo que está en la papelera, y 6 marcas de
  borrado definitivo. Hay de todo: autores persona y organización, con varios tipos; fechas de cada precisión (día,
  mes, año, intervalo exacto y aproximado, antes de, después de, siglo, desconocida a propósito y un año antes de
  Cristo); un documento promulgado por otro autor; ediciones; definiciones documentadas y borradores; verificadas, por
  cotejar y sin verificar; una «tomada de»; una con fecha propia y texto en el idioma original; una cita de dos
  párrafos con signos especiales; acepciones; dos preferidas en el mismo término, una por acepción; y tipos propios:
  «Personaje inventado» y «Predicadora ficticia» (de autor) y «Crónica ficticia» (de documento).
- **`base-1.0.0.json`**: todo lo que la app tenía en IndexedDB en ese mismo momento. Son dos bases,
  `glosario-espiritual` y `glosario-espiritual-instantaneas`, las dos en la versión 10 del navegador (la versión 1 de
  la app), cada una con sus almacenes, sus claves, sus índices y sus filas, una por línea.
- **`formularios-a-medias-1.0.0.json`**: todo lo que la app tenía en localStorage, con las claves y los valores
  exactos. En `casos` se dice cuál es cada formulario a medias: una definición nueva, la edición de una definición y la
  edición de un autor. Van también, porque estaban, el recordatorio de copia aplazado y el aviso de instalar plegado.
- **`huellas-1.0.0.json`**: qué registros llevan cada huella (la tabla de abajo), para no escribir los identificadores
  en las pruebas.
- **`cargar.ts`**: lee esos archivos y los pone en un navegador vacío, o en la IndexedDB simulada de Vitest. No usa
  código de la app ni Dexie, a propósito: así lo cargado sigue siendo lo que dejó la 1.0.0 aunque la app cambie.

## Las huellas

Son las señales que deja usar la 1.0.0 y que una migración puede estropear. Las siete primeras las pidió el plan de la
fase 1; las tres últimas se añadieron.

| Huella | Qué pasó | Registros |
|---|---|---|
| i | Un término con tres definiciones: una se mandó a la papelera a mano y, después, el término entero, que arrastró las otras dos (comparten con él la fecha de borrado) | Término `f919b863-c787-4caa-814c-6c7f57fdc793`; borrada a mano, `68434793-02d4-49fe-8289-baba6ad78935`; arrastradas, `8d8332ba-c5bf-44dd-9e61-d4e32b3e2bb1` y `c47889cc-ea89-4e24-94ff-5bd6354be2b6` |
| ii | Un término con dos definiciones, a la papelera; después se restauró sola una de ellas, que trajo de vuelta el término, pero no a su compañera | Término `063fa821-ec98-46f6-aeec-810b47451e2e`; restaurada, `66b251f8-30d4-43bb-b430-772e6a439c98`; sigue en la papelera, `dc6cc001-719b-489d-b139-6474ccf7095e` |
| iii | La papelera se vació una vez: quedan 6 marcas de borrado definitivo y un término sin ninguna definición. Después fueron a la papelera una definición suelta y un documento con su edición (y, antes que él, su única definición) | Marcas: definiciones `11cc6526-d615-485a-a3d7-268725fa8298` y `17147fab-14e2-4ebe-8148-f5fb65103fdc`, edición `b9efd86b-f5ec-4af9-87b1-0b9bb099c7a2`, obra `fd6ebe44-5c30-499a-bda6-3e55dd7187c2`, autor `5983b577-008e-4f76-9d7b-ef2f2e646852`, término `0a3d4c39-97f8-482b-adc2-53e8ec6446f1`. Término sin definiciones, `6059fcc7-5f97-4052-b52f-58eaf4a11c4f`. Después: definición suelta `9dd25877-1d20-4430-931c-d9f488b5f4ad`; obra `23c540c7-1494-409b-9b38-e19a1d6e4428`, su edición `d32eb590-d067-46e1-b4cc-90c875d4272a` y su definición `158d43d5-3a9a-40c0-8c3f-d5fa16f18db7` |
| iv | Dos autoras unidas con «Unir», y dos documentos unidos mientras una definición de uno de ellos estaba en la papelera: también esa cambió de documento | Autoras: se queda `4adfdbc5-a74a-4e9b-9955-c59eed9c0db8`, a la papelera `7d82f442-7442-46c9-860d-0bab1841f94e`. Obras: se queda `f5094e84-0896-424d-89c6-30bf8f2a4032`, a la papelera `fb18b865-de6b-43ef-ac60-7518d617fc7c`; definición que estaba en la papelera, `fba27988-3a26-4417-bec2-db4815f23a2a`; definiciones vivas que cambiaron de obra, `253f344d-6c7b-413e-abf9-1888aca95141`, `a6818cdc-2c26-4a8b-bb91-41d2d6c18531` y `9bb7c8d0-2f44-4d67-8e0a-7c0017bc4011`; edición que cambió de obra, `29366fe3-780a-4ab2-b238-ff1eba1e933b` |
| v | Una definición «verificada» el 05-01-2026 cuya cita se corrigió el 27-01-2026, después del cotejo | Definición `c02118a2-9c67-40fe-8bdc-622638a4904c` |
| vi | Registros con identificadores «ejemplo-…», que una versión nueva no debe borrar | Término `ejemplo-termino-obediencia`; los demás (4 autores, 4 obras, 1 edición y 4 definiciones), en `huellas-1.0.0.json` |
| vii | Las tres instantáneas que quedan guardadas (la app conserva las tres últimas), con su contenido | `cb7af6f5-6af6-4997-8332-fe9fc2752285` (antes de «Reemplazar»), `eccbccd4-1f5e-4a89-8d94-993a0c1c8742` (antes de deshacer esa importación) y `4be81dbc-6df9-433c-ad78-39c5a5082cfe` (antes de «Fusionar») |
| viii | Dos términos con el mismo nombre, unidos, cada uno con su definición preferida: queda la del que se queda | Término que se queda, `9b090a54-efce-4565-bb3a-846f20b1e1b9`; a la papelera, `1158be80-df06-4585-9f3f-6ef800166e91`; la definición que cambió de término y dejó de ser la preferida, `a6818cdc-2c26-4a8b-bb91-41d2d6c18531`; la preferida que se quedó, `dd8c4113-76de-43cd-8a0e-dd07d718bfef` |
| ix | Dos términos vivos con el mismo nombre, salvo las mayúsculas, sin unir | `3b5c24b1-3ee0-4814-8cb1-e601325b3a61` y `2f9fc912-f05d-49f4-8e35-df3160b8f370` (con la definición `9bb7c8d0-2f44-4d67-8e0a-7c0017bc4011`) |
| x | Una preferida en la papelera y otra viva, del mismo término y la misma acepción | Término `3b5c24b1-3ee0-4814-8cb1-e601325b3a61`; en la papelera, `9dd25877-1d20-4430-931c-d9f488b5f4ad`; viva, `6de27e89-3299-4127-9853-bdeae64f3237` |

**Por qué los identificadores de la huella vi se llaman así.** Son los mismos que ponía el botón de los ejemplos de la
1.0.0, pero el contenido es inventado de principio a fin: no es el de aquellos ejemplos. Con ellos se puede probar que
una versión nueva, que ya no trae ese botón, no borra lo que alguien tenga cargado con él: ni por cómo empiezan esos
identificadores ni buscándolos uno a uno.

## La segunda foto

Se hizo igual que la primera: con el mismo código, el mismo navegador y los gestos de una persona. El programa es
`generar-b.mjs`, que toma de `generar.mjs` y de `app-1.0.0.mjs` casi todo lo que sabe hacer, comprobaciones incluidas.

- **La orden que se usó** (27-12-2026), en una copia aparte con el código de la 1.0.0:
  `PUERTO_E2E=4373 node tests/datos/v1/generar-b.mjs <esta carpeta>`.

| Día (UTC) | Qué se hizo |
|---|---|
| 02-03-2026, 09:00 | Un término con dos definiciones, cada una de un documento; una copia para el otro aparato. (Aparte, en un navegador nuevo, solo se abre la app: es la base «recién estrenada») |
| 03-03-2026, 18:00 (en el otro aparato) | Se fusiona esa copia; se añaden al mismo término otras dos definiciones, que se mandan a la papelera; una copia. Después, un término más y otra copia: la de la importación que se cortará al final |
| 05-03-2026, 10:00 | Se borran del todo el término y los dos documentos, y llega la copia del otro aparato; se reemplaza todo por otra copia y se vuelve atrás restaurando una instantánea |
| 10-03-2026, 10:00 | La papelera: un término entero; un documento con dos ediciones, y su autor; ediciones sueltas. Se unen dos documentos y dos términos con cosas suyas en la papelera |
| 16-03-2026, 10:00 | Lo que está vivo de formas poco corrientes: sin que nadie lo use, un borrador sin nada más que el término, dos que ya no están verificadas, un tipo de documento propio, documentos y autores repetidos |
| 23-03-2026, 10:00 | Ocho documentos con fechas de antes de Cristo y una definición con todos los campos rellenos |
| 30-03-2026, 10:00 | Seis formularios a medias, sin ningún campo vacío; «Descargar copia»; una importación que se corta; y el volcado |

Lo que lleva cada archivo es lo mismo que en la primera, con estas diferencias:

- **`copia-1.0.0-b.json`** (la app lo llamó `glosario-2026-03-30.json`): 9 términos, 6 autores, 15 obras, 7 ediciones y
  27 definiciones, contando la papelera, y 4 marcas de borrado definitivo. No lleva tipos propios (`"listas": null`):
  hay uno escrito en «Añadir definición», y la 1.0.0 no lo pasaba a la lista (huella xvii).
- **`base-1.0.0-b.json`**: se volcó después de cortar la importación. Por eso tiene cuatro instantáneas, y una de ellas
  «pendiente», que la app no enseña (huella xxii). Lo demás es lo mismo que hay en la copia.
- **`formularios-a-medias-1.0.0-b.json`**: los seis formularios que recuerda la 1.0.0 (definición nueva, edición de una
  definición, «Editar término», «Editar autor», «Editar obra» y «Editar edición»), **con todos los campos escritos**:
  si una versión nueva deja de recuperar uno, se nota. El término lleva a propósito espacios de más y una tilde aparte.
- **`huellas-1.0.0-b.json`**: las huellas xi a xxii (la tabla de abajo).
- **`base-1.0.0-recien-estrenada.json`**: lo que hay en IndexedDB en un aparato en el que solo se abrió la 1.0.0: las dos
  bases, con los almacenes vacíos menos tres ajustes que pone la app sola. En localStorage no deja nada.

| Huella | Qué pasó | Registros |
|---|---|---|
| xi | Un término a la papelera con su única definición, que lleva la misma fecha de borrado; después, «Unir» cambió de documento esa definición dentro de la papelera (cambió más tarde de lo que se borró) | Término `6083fef6-fa2d-40c1-a234-a4f548f59c09`; definición `464b65c6-4485-463b-a58d-77e0ddc8e40b`; su documento de antes, en la papelera, `901b7b8d-7ee4-4205-92f9-d30591bfc096`; el de ahora, `285dd910-10d0-49fd-aaa0-a2d2f90e16bd` |
| xii | Un documento con dos ediciones: una se mandó antes a la papelera a mano; la otra la arrastró el documento (comparten la fecha). Después fue a la papelera su autor | Documento `d28d43cc-2b8a-4fef-91c7-320bf144be7d`; edición arrastrada, `d606018e-7c7b-47de-931f-e41a81b52745`; edición borrada antes a mano, `ce86c11c-b6f5-4479-a290-3ba8bd8f6e4f`; autor `e7ffd3f7-e733-4ff9-ab53-877834956d70`; sus dos definiciones, también en la papelera, `22dba1a6-0c6c-4530-abe8-e5f7fef6cee2` y `ee86e0b8-46df-4aad-95fb-fb6eac74ad72` |
| xiii | Una edición sola en la papelera, con su documento vivo y en uso. Y una edición y una definición que estaban en la papelera cuando «Unir» las cambió de documento | Documento `285dd910-10d0-49fd-aaa0-a2d2f90e16bd`; edición sola, `53289744-ef2f-46fb-a9b3-a97d1111761c`, y la definición que la usaba, en la papelera, `91614bc8-0f58-4ff3-9601-133b5b6f851f`; las cambiadas al unir, edición `a6eae4f3-7b8c-46d5-b9d4-7f5db379f340` y definición `e81d6955-5231-45cf-bc45-7e494c2d81dd` |
| xiv | Se borró del todo un término y, con «Fusionar», llegaron de otro aparato dos definiciones suyas que estaban en la papelera: están, pero su término ya no (es una marca). De una de ellas falta también el documento | Marca del término, `1307d802-15a1-48de-a6e0-0a8a71194504`. Con documento: definición `6faf21ee-2f16-47ca-87bf-e55431ae61b7`, documento `f77f8b1d-b2ae-4167-b0f8-b931b4fa697d` (también se había borrado del todo, pero volvió con la copia), edición `e2ae98a7-da9e-444c-aded-f7abde9b267a`. Sin documento: definición `ee2ca62f-6a38-4b4b-a051-2c87a97e838f`, marca del documento `7b13dd12-3ec3-4665-86df-2ee311af64a3` |
| xv | Un borrador que solo tiene el término | Término `ee5fa22c-55b3-4db2-922e-a60670decce8`; definición `df4fb769-0f95-4fb9-aa76-4a8a59262429` |
| xvi | Dos definiciones que estuvieron verificadas y ya no: conservan la fecha y con qué se cotejaron | Por cotejar, `d33ffd25-2713-4c86-b123-94746e0e3792`; sin verificar, `84f605e1-7eb8-449a-b390-87f806d18dd5` |
| xvii | Un documento con un tipo propio («Pergamino ficticio») que no está en ninguna lista | Documento `976334b4-44cf-4c38-b1cb-855dce93b472` |
| xviii | Fechas de antes de Cristo de todas las clases (día, mes, año, intervalo que cruza el cambio de era y aproximado, antes de, después de y siglo), como fecha del documento y como fecha propia de la cita | Documentos `2eac7ce4-6096-4e36-adf2-fb5782d1de1b`, `905515c3-dffb-4415-8528-6478e8f84d6b`, `69fab82f-8656-4b0e-b90c-c8c98217c18d`, `17da9211-31f9-46c4-a98d-9a94028ff5cd`, `4f1168c9-c7db-4f06-8d4b-b56ec5a40c64`, `d44191e6-42ef-491a-ba2b-2e428d57b0b4`, `f4334538-9a48-4255-80fd-757fbd99423f` y `b951ec17-de39-49f7-9bd2-2c440f5c131f`; definiciones `529eadaf-fe45-4e92-ac86-74e8362d4261`, `7b848da3-c122-44e8-b03e-e4d4b765af9c`, `166ad2e4-fde7-46aa-8fa8-c4cfaf8cd15f`, `d1e8202f-00d4-4ead-b848-58345d4299e5`, `8d342010-f0a0-4bd5-a8d6-5acabd098c15`, `b567a744-4232-48e9-b83a-9706ac934acd`, `b5d22c93-99eb-46a3-9b37-906a4e84acaa` y `cc257757-178a-4c9f-8b93-cafca369a428` |
| xix | Un término, un documento, su autor y una edición vivos que nadie usa: su única definición está en la papelera | Término `c08d79dc-84c4-43c2-904b-def50534c772`; documento `de3e76c9-8ee1-4848-a2e6-e2e7c8799e7e`; autor `8159e3dc-b338-4d44-ac0f-5e72a6a90993`; edición `59711bb8-8499-4d0d-a31c-e7cc1f50948c`; definición en la papelera, `fbd945ae-d691-44b5-bd3e-693036d5573f` |
| xx | Dos autores vivos con el mismo nombre y dos documentos vivos con el mismo título, sin unir | Autores `9997a444-9d4f-43d9-9363-74476408ed81` y `584c98b9-e9fb-4367-9d7a-aaae1dd8cc9f`; documentos `976334b4-44cf-4c38-b1cb-855dce93b472` y `79302db1-fc7e-4d0d-8307-f4964305950f` |
| xxi | La definición preferida de un término estaba en la papelera cuando «Unir» la cambió de término: sigue siendo preferida | Término que se queda, `23988ed6-1608-43ad-b95d-ec4cf5d404e1`; a la papelera, `10e721d7-9dff-49ae-bf41-4289afbcc54c`; definición, `5e14dd5e-eb61-47e6-9b32-448b7ba2a63b` |
| xxii | Cuatro instantáneas guardadas: las tres que se ven y otra «pendiente», de una importación que se cortó a medias (la app guardó cómo estaba todo y no llegó a cambiar nada) | `8b23b66b-ab8b-475f-a4fe-5c9a2717a379` (antes de «Fusionar»), `e7343436-9793-499c-932a-a51032e0cc35` (antes de «Reemplazar») y `53209516-921c-4bd9-b238-a0b6b34c8c0b` (antes de restaurar la anterior); pendiente, `e65cfaa1-0ec7-4bae-bbf8-1fa87f694d03` |

## Quién los usa

- `tests/unit/datos-v1.test.ts`: con las dos fotos, abre la base e importa la copia con el código de ahora; y abre la
  base recién estrenada.
- `tests/unit/formularios-v1.test.ts`: con las dos fotos, recupera los formularios a medias con el código de ahora. Los
  llenos los compara con lo anotado campo a campo, recorriendo todos los que hay en los archivos congelados.
- `tests/e2e/datos-v1.spec.ts`: lo mismo en un navegador de verdad, con la app construida, leyendo cada campo en
  pantalla.
