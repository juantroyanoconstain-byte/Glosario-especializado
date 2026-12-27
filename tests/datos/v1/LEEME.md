# La foto de la versión 1.0.0

Esta carpeta guarda **lo que la versión 1.0.0 dejaba en el navegador y en una copia**, con datos ficticios. Sirve para
probar que las versiones nuevas abren, importan y recuperan todo eso sin perder ni cambiar nada.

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
  localStorage. Los cuatro `.json` los escribió ese programa; ninguno se ha tocado a mano.
- **La orden que se usó** (26-12-2026): `PUERTO_E2E=4273 node tests/datos/v1/generar.mjs tests/datos/v1`.
- `generar.mjs` se guarda para que conste cómo se hicieron. **No forma parte de `npm run verificar`.** Se niega a
  escribir donde ya haya datos congelados, si el código de la app no es, archivo por archivo, el de ese commit, si el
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

## Quién los usa

- `tests/unit/datos-v1.test.ts`: abre la base, importa la copia y recupera los formularios con el código de ahora.
- `tests/e2e/datos-v1.spec.ts`: lo mismo en un navegador de verdad, con la app construida.
