# Encargo: glosario espiritual documentado (app web personal que funciona sin internet)

Quiero que construyas desde cero, en este repositorio (`Glosario-especializado`, hoy prácticamente vacío y **privado**), mi app web personal: un **glosario de términos espirituales documentados**. No soy programador: háblame en español sencillo y explícame brevemente cada decisión importante.

> **Aprobado el 17-12-2026** con estas decisiones: publicación en GitHub Pages (haré público el repositorio cuando llegue el momento), los 4 ejemplos de la sección 7 y mis dispositivos: **iPhone o iPad, Android y Windows**.
>
> **Nota del 22-12-2026.** Desde esa fecha manda el encargo de la versión 2, `docs/prompt-v2-glosario-biblico.md`, en todo lo que contradiga a este; lo que allí no cambie, sigue valiendo. En la sección 7 se han retirado las dos citas literales de la Santa Sede (queda su referencia) y sus direcciones se escriben de forma que no se puedan pulsar.

## Resumen (lo que estoy aprobando)

1. Una app que se abre en el navegador y se instala en el teléfono, la tableta y el computador; una vez instalada, **funciona sin internet**.
2. Cada término reúne definiciones de distintas personas u organizaciones; **elijo de quién quiero ver la definición**, y cada una muestra su fuente completa: quién, qué obra, cuándo, dónde exactamente, la cita literal y el enlace o la edición.
3. Solo se muestra lo documentado; lo incompleto queda en «Borradores».
4. Mis datos se guardan **solo en mis dispositivos**, sin cuentas ni nube. Para no perderlos y para pasarlos de un dispositivo a otro, exporto una copia (la app me lo recuerda).
5. Trae 4 definiciones reales sobre la «obediencia», verificadas en su fuente (se cargan con un botón y se pueden borrar). Nada inventado.
6. El código y esos 4 ejemplos estarán en GitHub; mis datos, nunca.
7. Se construye por fases, en una rama aparte; nada se publica ni se fusiona, ni se cambian ajustes de GitHub, sin mi permiso.

## 1. Lo que quiero

- Muchos términos, reunidos a lo largo de los años; cada uno con **al menos una definición**, y cada definición con **su fuente exacta**: quién la dio (persona u organización), en qué obra, cuándo, dónde exactamente y con qué palabras.
- Ejemplo: sobre la *obediencia*, lo que enseñó un papa (san Juan Pablo II, 1996) y lo que escribió un santo (santo Tomás de Aquino, hacia 1271–1272). Quiero **elegir la definición de la persona u organización que yo quiera** y ver su fuente completa.
- Que funcione en **cualquier dispositivo** y **sin internet**.

**Si algo choca, prioriza en este orden:** mis datos, la documentación, el uso sin internet, la sencillez y la estética.

## 2. Supuestos por defecto (cámbialos solo si te lo pido)

- **Tradición:** católica; los tipos de autor y de documento son listas editables y la estructura de datos admite otras tradiciones.
- **Contenido inicial:** los 4 ejemplos de la sección 7, que se cargan con el botón «Cargar ejemplos» (con identificadores fijos) y se pueden borrar.
- **Entre dispositivos:** solo yo, sin cuentas ni servidor; cada dispositivo guarda sus datos y se pasan exportando un archivo e importándolo con «Fusionar».
- **Publicación:** GitHub Pages, gratis, en `https://<usuario>.github.io/Glosario-especializado/`. Con el plan gratuito exige que el repositorio sea público, y hoy es privado: **NO cambies tú la visibilidad**; cuando llegue el momento, dame los pasos para hacerlo. El sitio publicado es público, pero mis datos NUNCA van al repositorio ni al sitio. La dirección DEBE quedar fija antes de que guarde datos reales (en otra dirección la app empieza vacía).
- **Búsqueda:** ignora mayúsculas, tildes y diéresis, pero distingue la ñ de la n.
- **Copias:** recordatorio si hubo cambios desde la última copia y pasaron 7 días.
- **Derechos:** en el repositorio solo habrá citas breves con su atribución completa, nunca textos completos. Si añades una licencia, que cubra solo el código e indique que las citas pertenecen a sus titulares.

## 3. Reglas de documentación (no negociables)

- Una definición solo está **documentada** si tiene: término; autor (persona u organización); obra con su tipo de documento; **cita literal**; **localización exacta** (número, capítulo y versículos, cuestión y artículo, canon, página…); **fecha** del texto (propia o de su obra; «desconocida» solo si la marco a propósito); y **dónde consultarla**: una URL que lleve al texto citado (con fecha de consulta) o una edición identificada, impresa o digital (editorial y año), con la página; si no tiene páginas fijas, el capítulo, la sección o la posición; en audio o video, el minuto.
- Si falta algo, la app DEBE guardarla como **borrador** en la lista «Borradores», indicando qué falta, y NO DEBE mostrarla en la ficha del término. Un término sin ninguna definición documentada no aparece en el índice A–Z, sino en «Borradores» con el aviso «sin definiciones documentadas». El buscador también encuentra los borradores, pero aparte y marcados como «Borrador». Si mando a la papelera la última definición documentada de un término, la app me avisa.
- Cada **fecha** DEBE indicar su precisión: día, mes, año, intervalo (exacto o aproximado: «c. 1271–1272»), «antes de» o «después de», siglo («s. VI») o desconocida; se admiten años antes de Cristo. Lleva además un año numérico que solo sirve para ordenar (las desconocidas van al final). NUNCA se muestra un año exacto que yo no haya introducido.
- La **cita es literal**: los cortes se marcan «[…]» y los añadidos van entre corchetes. Mis paráfrasis y comentarios van en «Mi nota», separada, y NUNCA se incluyen al copiar la cita.
- **Fuente de segunda mano:** si tomé la cita de un libro o una web que cita al autor, se registra en «tomada de» (obra, página o URL). Una definición así no puede marcarse como verificada hasta cotejarla en el original.
- **Estado de verificación:** *verificada* (exige fecha y «cotejada con»), *por cotejar* o *sin verificar* (por defecto). No es lo mismo que «Borradores»: una definición completa *por cotejar* SÍ se muestra en la ficha, con su estado a la vista.
- La app NO DEBE generar ni sugerir definiciones, ni ordenar autores por autoridad doctrinal. Tú NO DEBES inventar citas, fechas, números, ediciones ni URL, ni redactar contenido doctrinal; los datos de prueba deben ser claramente ficticios.

## 4. Estructura de los datos

Cada registro lleva un identificador único, fecha de creación, fecha del último cambio y, si está en la papelera, fecha de borrado; así se pueden fusionar copias sin duplicar ni resucitar lo borrado.

- **Término:** nombre y variantes (otras grafías, el término en latín…).
- **Autor:** nombre tal como quiero verlo; persona u organización; **varios tipos a la vez** (Papa, Santo/a, Doctor/a de la Iglesia, Padre de la Iglesia, Concilio, Magisterio, Teólogo/a, Organización…); fechas opcionales de vida o pontificado. San Juan Pablo II es papa y santo.
- **Obra:** título; autor; «promulgado por» (opcional: el Catecismo lo promulgó san Juan Pablo II); tipo de documento; fecha del texto, con una nota de dónde sale esa datación; idioma original y URL general.
- **Edición o traducción** (opcional; puede haber varias por obra): traductor, editorial, lugar, año y URL. Por ejemplo, la *Regla* de san Benito (s. VI) en una traducción de 2008.
- **Definición:** término; acepción opcional («obediencia de la fe»); obra; edición usada (opcional); cita; texto en idioma original (opcional); localización; página; fecha propia (opcional, cuando no coincide con la de la obra; si existe, es la que se muestra); clase (*definición formal*, *enseñanza o descripción* o *sin clasificar*); URL concreta (si falta, vale la de la obra); fecha de consulta (por defecto, hoy); «tomada de» (opcional); estado, fecha de verificación, «cotejada con» y nota de verificación; «Mi nota»; y «preferida» (como máximo una por término y acepción: al marcar otra, se desmarca la anterior).

## 5. Funciones de la primera versión

1. **Inicio:** buscador que responde mientras escribo (busca en término, variantes, cita, autor y obra, con más peso para el término), índice A–Z, «Borradores», «Añadir» y el indicador «Lista para usar sin conexión».
2. **Ficha del término:** selector **«Ver definición de:»** con una etiqueta por autor u organización (su nombre tal como está registrado y la fecha de su definición; si tiene varias, el intervalo y el número: «Autor · AAAA–AAAA (n)») y la opción «Todas». Al elegir un autor, solo se ven sus definiciones, cada una con su fuente completa. En «Todas», la preferida primero y luego en orden cronológico (o el inverso). Cada tarjeta muestra la cita destacada, la referencia breve, la clase, el estado y «Ver fuente completa». Filtros: tipo de autor, tipo de documento, siglo, clase y estado.
3. **Copiar o compartir la cita:** breve — `«cita» — Autor, Obra, localización (fecha).` — o completa, con edición, página, URL y «consultado el DD-MM-AAAA».
4. **Página de autor:** sus definiciones y, aparte, los documentos que promulgó.
5. **Formulario rápido:** autocompleta autores, obras y ediciones; deja crearlos sin salir del formulario; con una obra ya registrada solo pide cita y localización; conserva lo escrito si me interrumpo y avisa de posibles duplicados.
6. **Ajustes:** recuentos, fecha de la última copia, espacio usado y estado de protección de los datos, versión, exportar, importar, papelera (restaurar o vaciar), posibles duplicados (con «Unir», que deja uno, le pasa las definiciones del otro y manda el otro a la papelera), «Deshacer la última importación», «Restaurar instantánea» y «Cómo instalar».
7. **Borrar** pide confirmación y manda a la papelera; no se puede borrar un autor ni una obra que estén en uso.

Pensada primero para el teléfono, legible y accesible, con las fuentes del sistema (nada descargado de internet).

**Fuera de la primera versión** (no lo construyas ahora): comparar definiciones lado a lado, relaciones entre términos o definiciones, línea de tiempo, etiquetas temáticas, importar hojas de cálculo, exportar a PDF y sincronización automática (necesitaría servidor y cuentas).

## 6. Requisitos técnicos (para el agente; no necesito entenderlos)

Versiones comprobadas el 11-12-2026 (Vite 8, vite-plugin-pwa 2, Dexie 4, MiniSearch 7): **compruébalas de nuevo, no las escribas de memoria**, y fíjalas con `package-lock.json` y `npm ci`.

- **Base:** Vite + TypeScript estricto, sin framework salvo que lo justifiques. `.nvmrc` con Node 24 o 26 (LTS) para CI; en local sirve cualquier versión que admitan Vite y vite-plugin-pwa (este entorno tiene Node 22.23), sin `engine-strict`. NADA de backend, CDN, Google Fonts ni recursos de otro origen. La ruta base se define en un único sitio (`/Glosario-especializado/` en GitHub Pages; `/` con dominio propio o Cloudflare) y de ahí la toman el manifest y el service worker. **Rutas con hash** (Pages no reescribe rutas).
- **Sin conexión:** vite-plugin-pwa en modo `generateSW` con `registerType: 'prompt'` (el aviso «Hay una versión nueva — Actualizar» NUNCA recarga con un formulario a medias); precarga de js, css, html, ico, png, svg, webmanifest y woff2; `navigateFallback` y `cleanupOutdatedCaches`. Manifest con `lang: 'es'`, `start_url` y `scope` relativos a la base, `display: 'standalone'`, iconos de 192 y 512 px más uno maskable, y `apple-touch-icon`. El indicador «Lista para usar sin conexión» solo aparece cuando el service worker controla la página y terminó la precarga (`onOfflineReady`); si no, muestra «Ábrela una vez con internet para prepararla».
- **Datos:** Dexie (IndexedDB) con un nombre de base único, esquema versionado y migraciones probadas (una versión publicada NUNCA se modifica) y guardado inmediato de cada cambio. Antes de importar y antes de migrar, guarda una instantánea completa en una base local aparte (conserva las 3 últimas). Ante «Connection to Indexed Database server lost» (iOS), reintenta y ofrece «Recargar» sin perder lo escrito; ante `QuotaExceededError`, un mensaje claro.
- **Protección:** `navigator.storage.persist()` tras el primer guardado; Ajustes muestra el resultado y `estimate()`, sin prometer nada.
- **Seguridad:** nunca insertes texto mío ni importado con `innerHTML` (usa `textContent` o el escape del framework). En los campos URL acepta solo `http:` y `https:`, al guardar y al importar. Si no complica la build, añade en producción una Content-Security-Policy en `<meta>` que solo permita el propio origen (p. ej. `default-src 'self'; img-src 'self' data:`).
- **Búsqueda:** MiniSearch detrás de una interfaz propia (para poder cambiarla), con el mismo `processTerm` al indexar y al buscar (NFD, sin tildes ni diéresis, conservando la ñ); búsqueda por prefijo y aproximada solo en palabras de 5 letras o más (p. ej. `fuzzy: t => t.length >= 5 ? 0.2 : false`); listas ordenadas con `Intl.Collator('es')`; texto guardado normalizado a NFC.
- **Exportar:** JSON versionado (`schemaVersion`, `exportedAt`, `appVersion`, recuentos; papelera y marcas de borrado incluidas) con nombre `glosario-AAAA-MM-DD.json`. Se decide por lo que admite el navegador, nunca por el dispositivo: «Descargar copia» siempre; y si `navigator.canShare({ files })` acepta el archivo (.json o, si no, .txt), también «Enviar o guardar en Archivos» (Web Share), recomendado en la app instalada en iPhone o iPad. Prepara el archivo antes del toque para llamar a `share()` sin esperas. La «última copia» se anota solo si `share()` termina sin error o si se inicia la descarga. NUNCA abras el archivo dentro de la app.
- **Importar:** acepta `.json` y `.txt` (sin restringir demasiado `accept`); valida, muestra recuentos y deja elegir «Fusionar» o «Reemplazar» (antes de reemplazar, ofrece descargar una copia); migra copias antiguas; rechaza las corruptas o de una versión futura sin tocar nada.
- **Fusionar:** por identificador gana el cambio más reciente, sea una edición o un borrado (borrar y restaurar cuentan como cambio; en empate gana el borrado). Al vaciar la papelera se conserva una marca mínima (identificador y fecha de borrado) para que ninguna copia antigua resucite nada. Si un registro vivo apunta a otro borrado, se restaura el borrado y me avisas. Tras fusionar o cargar ejemplos, detecta posibles duplicados (término, autor u obra con el mismo nombre normalizado) y muéstralos en Ajustes. «Cargar ejemplos» solo inserta los que no existan (tampoco en la papelera) y nunca sobrescribe ni restaura nada.
- **Avisos:** detecta si está instalada con `matchMedia('(display-mode: standalone)')` y `navigator.standalone` (nunca por el user agent); el botón «Instalar» aparece solo si existe `beforeinstallprompt`. Mientras no esté instalada, aviso visible: «Instálala antes de guardar datos reales. Sin instalar, el navegador puede borrar tus datos (Safari, tras 7 días sin usarla), y en iPhone, iPad y Mac lo que guardes en la pestaña no aparece en la app instalada». Si el navegador no permite instalar, el aviso se puede plegar, pero vuelve si pasan 7 días sin copia. Explica también que en Apple reinstalar puede empezar vacío, que en Android borrar los datos de Chrome borra el glosario y que en una ventana privada o de incógnito los datos se pierden.
- **Cómo instalar** (pantalla de la app): iPhone/iPad, desde Safari: Compartir → Añadir a pantalla de inicio (en iOS 26 o posterior, deja activado «Abrir como app web»); Mac con macOS Sonoma o posterior: Safari → Archivo → Añadir al Dock; Android: Chrome; Windows y Linux: Chrome o Edge. Después, abrirla una vez con internet hasta ver «Lista para usar sin conexión».
- **Publicación:** GitHub Actions con el flujo oficial vigente de Vite para Pages; pruebas en cada push y pull request; solo `main` publica, y solo si las pruebas pasan. Si GitHub rechaza el archivo de `.github/workflows` por falta de permisos, no intentes saltarte la restricción: guarda su contenido en `docs/` y dame los pasos para crearlo desde la web de GitHub.

## 7. Contenido inicial verificado: «obediencia»

Estas 4 citas se verificaron en su fuente el 11-12-2026. Cárgalas **literalmente** y no añadas otras. Antes, vuelve a cotejarlas: lee el texto en bruto (con curl; el PDF, con `pdftotext`, que está instalado) sin guardarlo en el repositorio, decodifícalo con su codificación real y compáralo después de unir las palabras partidas a final de línea y de normalizar espacios, comillas y números de versículo volados. No uses herramientas que resumen o recortan el texto. Si solo cambia el formato, cuenta como coincidencia: usa el estado indicado y tu fecha de consulta. Si cambia alguna palabra, no cargues ese ejemplo, explícalo en `docs/informe-verificacion.md` y pregúntame antes de adaptar los criterios de aceptación. Si la URL no abre, cárgalo como *por cotejar* (consultado el 11-12-2026, con la nota de verificación «no recomprobada»).

1. **San Benito de Nursia** (santo). *Regla*, cap. V, vv. 1–2; trad. García M. Colombás (Movimiento Apostólico Manquehue, 3.ª ed., 2008), p. 53 de la edición (p. 51 del PDF). Siglo VI. Sin clasificar; verificada. https://manquehue.org/wp-content/uploads/sites/8/2023/06/Regla-de-san-Benito-_digital.pdf — «El primer grado de humildad es la obediencia sin demora. Esta obediencia es propia de quienes nada estiman más que a Cristo.»
2. **Santo Tomás de Aquino** (santo; Doctor de la Iglesia). *Suma Teológica*, II-II, q. 104, a. 2, respondo. c. 1271–1272 (datación según fuentes secundarias). Definición formal; *por cotejar* (la web no identifica la traducción). https://hjg.com.ar/sumat/c/c104.html — «Por tanto, la obediencia es virtud especial, y su objeto especial es el mandato tácito o expreso.»
3. **Iglesia Católica** (organización; Magisterio). *Catecismo de la Iglesia Católica*, promulgado por san Juan Pablo II, n. 144. 11-10-1992. Acepción «obediencia de la fe». Definición formal; verificada. `https://www.vatican.va/archive/catechism_sp/p1s1c3a1_sp.html` — (la cita se retiró en la versión 2)
4. **San Juan Pablo II** (papa; santo, canonizado el 27-04-2014). Exhortación apostólica postsinodal *Vita consecrata*, n. 91, 2.º párrafo. 25-03-1996. Enseñanza o descripción; verificada. `https://www.vatican.va/content/john-paul-ii/es/apost_exhortations/documents/hf_jp-ii_exh_25031996_vita-consecrata.html` — (la cita se retiró en la versión 2)

## 8. Criterios de aceptación

**Automáticos**, con un solo comando `npm run verificar` (tipos; Vitest con fake-indexeddb; Playwright en Chromium sobre la build de producción servida con `vite preview` y la ruta base real):

1. **Validación:** sin localización (u otro dato obligatorio) no se guarda como documentada y el error aparece junto al campo; como borrador va a «Borradores» y no a la ficha; un término sin definiciones documentadas no sale en la A–Z; una definición con «tomada de» no se puede marcar como verificada.
2. **Orden:** con los ejemplos, «obediencia» muestra a Benito (s. VI), Tomás (c. 1271–1272), el Catecismo (1992) y Juan Pablo II (1996), con las fechas tal cual; funciona el orden inverso y la preferida va primero.
3. **Elegir por autor:** «San Juan Pablo II» muestra solo *Vita consecrata*, con su fuente completa, y su página lista aparte el Catecismo como documento que promulgó; «Iglesia Católica» muestra solo el Catecismo.
4. **Filtros:** «Papa» → Juan Pablo II; «Santo» → Benito, Tomás y Juan Pablo II; «Siglo XX» → Catecismo y Juan Pablo II.
5. **Búsqueda:** «OBEDIENCIA» y «obediéncia» encuentran «obediencia»; «aquino» encuentra a santo Tomás; «oracion» encuentra «oración» (datos de prueba); «pingüino» se pliega a «pinguino», pero «ano» no devuelve «año»; en la A–Z la ñ va después de la n. Con 5.000 definiciones sintéticas, en el Chromium de Playwright, la mediana de 20 búsquedas queda por debajo de 300 ms; anota también el tiempo de arranque hasta ver la A–Z (si es lento, guarda el índice ya construido).
6. **Sin conexión:** con el service worker controlando la página, cortar la red y recargar: responde el service worker; sin red se crea, edita, busca, elige por autor y exporta; todo persiste al recargar y `#/termino/obediencia` abre.
7. **Copias y fusión:** exportar e importar en un contexto nuevo (otro «dispositivo») reproduce exactamente los datos; si borro en A y después edito en B, se conserva la edición; si edito en A y después borro en B, queda borrado; vaciar la papelera y fusionar una copia antigua no resucita nada; un mismo término creado en dos contextos aparece como posible duplicado; un archivo corrupto o de una versión futura se rechaza sin cambios; importar con «Reemplazar» y deshacer deja todo exactamente como estaba.
8. **Actualización y origen:** el aviso de nueva versión no recarga con un formulario a medias (prueba unitaria y, si es viable, de extremo a extremo con dos builds); y una prueba falla si la app pide algo a otro origen.
9. **Seguridad:** una cita con `<b>&</b>` se ve tal cual y un enlace `javascript:` se rechaza.
10. **Ejemplos:** ninguno está «verificada» sin fecha y «cotejada con», y sus referencias coinciden con valores fijados en las pruebas.

**Manuales** (Playwright no reproduce Safari de iOS): mis dispositivos son iPhone o iPad, Android y Windows; escribe `docs/pruebas-manuales.md` solo para ellos, con pasos numerados en español llano, lo que debo ver en cada paso y una casilla «funciona / no funciona» para devolvértela. Deben cubrir: instalar, crear datos, reabrir en modo avión, volver del segundo plano, exportar, importar en otro dispositivo y actualizar.

## 9. Forma de trabajo

- **Antes de empezar:** revisa el repositorio y dame en 10 líneas tu plan y tus dudas bloqueantes; si no hay ninguna, sigue con estos supuestos.
- Trabaja en tu rama, con commits pequeños en español, y abre un pull request explicándome cómo revisarlo y aprobarlo.
- **Fases**, cada una funcionando y con todas las pruebas automáticas superadas: 1) núcleo con exportar e importar básicos; 2) consulta y ejemplos; 3) sin conexión e instalación; 4) protección de datos; 5) publicación y documentación. NUNCA publiques una versión que permita guardar datos sin poder exportarlos.
- **Pruebas:** no desactives ni debilites ninguna. Si alguna no puede ejecutarse en tu entorno, déjala en CI, márcala como «no ejecutable aquí» en el informe y explica el motivo. Si Playwright no puede descargar su navegador, usa el Chromium ya instalado en el entorno.
- **Consúltame antes de:** fusionar en `main`; tocar ajustes del repositorio (visibilidad o Pages: dame los pasos, p. ej. Settings → Pages → Source: GitHub Actions); añadir dependencias de ejecución distintas de las indicadas (Dexie, MiniSearch y lo que necesite vite-plugin-pwa) o servicios externos; cambiar la estructura de los datos con riesgo de perderlos.
- **Versión de prueba:** al terminar la fase 3 puedes pedirme fusionar para publicar una versión de prueba en la dirección definitiva, con el aviso visible «Versión de prueba: aún no guardes datos reales», que quitarás al terminar la fase 4.
- **Informe por fase** (breve, en español llano): qué funciona, capturas de pantalla de lo nuevo (en tamaño de teléfono y de escritorio), pasos que yo pueda seguir sin programar, decisiones, dudas y, aparte, lo que no pudiste verificar. Marca cada comprobación como «prueba automática», «revisado en navegador de escritorio» o «pendiente en dispositivo real»; no digas que algo funciona en iPhone sin haberlo probado en uno. Si algo es imposible o contradictorio, dímelo y propón una alternativa.

## 10. Entregables

- La app publicada (su dirección) o los pasos que me falten para publicarla.
- `README.md` sin jerga: qué es; su dirección; cómo instalarla en el teléfono, la tableta y el computador; cómo hacer y restaurar copias (el archivo de copia es texto sin cifrar: hay que guardarlo en un lugar de confianza); cómo pasar los datos a otro dispositivo (recomendación: uno principal para añadir y los demás para consultar); cómo actualizar; qué hacer si aparece vacía; no usarla en ventanas privadas o de incógnito; y que cualquier otro sitio que publique en `<usuario>.github.io`, ahora o más adelante, compartiría el almacenamiento con el glosario (y que un dominio propio debe tener la renovación automática activada).
- En `docs/`: `formato-exportacion.md`, `pruebas-manuales.md`, `mantenimiento.md` (dependencias, cómo volver a una versión anterior y el interruptor de emergencia `selfDestroying` de vite-plugin-pwa, comprobando que no borra mis datos) e `informe-verificacion.md` (por cada ejemplo cotejado: URL, fecha, resultado, estado y dudas).
- `CLAUDE.md` breve, con los comandos y las reglas de las secciones 3 y 4.
- **Informe final:** dirección, tabla con los criterios de la sección 8 (cumplido, no cumplido o no verificable aquí), limitaciones y próximos pasos.
