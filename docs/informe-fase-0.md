# Informe de la fase 0: comprobar antes de construir

24 de diciembre de 2026 · versión 2 del glosario · **Cerrada sin tus pruebas en el iPhone o iPad, el Android y el Windows.**

Esta fase solo comprueba y mide. La app que usas sigue siendo la 1.0.0 y nadie ha tocado tus datos.

**Cómo se cierra.** El 24-12-2026, cuando te dije lo que faltaba, me contestaste «Llévalo tú» y me diste el visto bueno para construir la versión nueva. Por eso las decisiones del apartado 2 quedan tomadas con lo que yo recomendaba, menos dos: una necesita un sí tuyo expreso, y la otra la eliges tú en la fase 2. **Las pruebas en tus aparatos no se hicieron:** nada de este informe está probado en un iPhone, un iPad, un Android o un Windows, ni en el navegador Safari. Lo que dependía de ellas se verá con la app de verdad, en la fase 2 y en la 5.

## 1. En pocas palabras

- **Se puede hacer.** En mi computador, con una biblioteca de prueba (inventada) del tamaño que calculaba tu encargo, encontrar todos los lugares de una palabra tarda entre 12 y 21 milésimas de segundo. La búsqueda más lenta, de dos palabras y nada más abrir, tardó 279. El objetivo era menos de 300.
- **No se escapa nada de lo leído.** En los 276 documentos de la muestra, el localizador encuentra todas las palabras del texto que enseña un navegador. Las que la propia web escribe mal son otra cosa ([medidas](fase-0/medidas.md), punto 1).
- **La biblioteca entera pesará entre 80 y 90 MB** y traerá unos 221 000 lugares, según la muestra.
- **El localizador se construirá de la manera más sencilla** (la «manera B», sin piezas ajenas). En mi computador, la diferencia de velocidad con la otra no se nota. Si en la fase 2 tu iPhone dijera otra cosa, se puede cambiar.
- **Hay una duda que no es técnica, y sigue sin decidir:** las condiciones de GitHub no dicen con claridad si se pueden usar sus máquinas para leer otra web cada semana. El riesgo me parece bajo, pero podría afectar a tu cuenta. Mientras no digas un sí claro, no se lee nada desde allí (apartado 4).
- **No se ha visto en tus aparatos** nada de esto: los tiempos, la memoria, el espacio, si dejan proteger los datos y si se puede enviar una copia grande. Lo demás que falta está en el apartado 10.

## 2. Lo que queda decidido

Me encargaste decidir a mí (24-12-2026). Todo queda como yo lo recomendaba, menos dos cosas que siguen sin decidir: la letra B y la forma de elegir una cita (última fila). **Nada de esto es definitivo:** si algo no te convence, dime la letra y lo cambio. Las que más cuesta cambiar después son la D y la E, porque obligan a rehacer la biblioteca; hasta la fase 2 no cuesta nada. Estas letras no son las de tu encargo.

| | Decisión | Cómo queda |
|---|---|---|
| A | **Dónde se publica la página de prueba** (apartado 6) | Lo decidiste tú el 23-12: en un repositorio aparte de tu cuenta. Retirada el 24-12 |
| B | **Las condiciones de GitHub** (apartado 4) | **Sin decidir: necesita un sí tuyo expreso,** porque el riesgo es para tu cuenta, que es también la de tu app. Mientras tanto no se lee nada de la web de la Santa Sede desde las máquinas de GitHub, y la biblioteca se pondrá al día solo cuando me lo pidas. Te lo preguntaré en la fase 2 |
| C | **El diseño y el nombre de la app** (apartado 7) | El estilo de las láminas y «Glosario bíblico». Debajo del icono seguirá poniendo «Glosario» |
| D | **Cómo se parten las palabras** ([propuesta](fase-0/palabras.md)) | Sí a las cuatro preguntas. De esto depende qué se encuentra al buscar |
| E | **Cómo se cuentan los párrafos** ([regla](fase-0/regla-parrafos.md)) | La regla y sus cuatro excepciones, y fuera las 60 llamadas de nota repetidas de *Dilexi te* |
| F | **Autor, tipo y fecha de las fuentes fijas** ([tabla](fase-0/fuentes-fijas.md)) | Lo que propone la tabla. Lo de más peso: el autor del Catecismo es «Iglesia Católica» y su fecha, el 15-08-1997 |
| G | **Errores de la propia web** ([medidas](fase-0/medidas.md), punto 1) | Se enseña el texto como está, pero se encuentra también la palabra bien escrita; se quitan las «Â» que sobran; se avisa del número que falta |
| H | **Las marcas de «posible definición»** ([lista](fase-0/senales.md)) | La lista nueva. «Está en el título del documento» se dice una vez, junto al documento, y no en cada lugar |
| I | **El reparto de la biblioteca** ([partes](fase-0/partes.md)) | 60 partes: 4 de fuentes fijas, 4 de encíclicas y exhortaciones, y una por Papa y año para todo lo demás. Así, para ponerte al día bajarás casi siempre una sola, de unos 2 MB |
| J | **Qué pasa con cada cosa de la versión 1** ([tabla](fase-0/pantallas-version-1.md)) | Lo que dice la tabla. No se pierde ningún dato |
| K | **Los límites que vigilarán las pruebas** ([objetivos](fase-0/objetivos.md) y [la copia](fase-0/copia.md)) | Los de la lista. Los 15 MB de la copia son un objetivo para 5 000 definiciones, no un tope: con más, pesará más. La app sabrá también hacerla comprimida |
| L | **Dos permisos para el control de textos** (apartado 9) | Admitidos los nombres de los meses y cinco títulos, que no son texto copiado |
| — | **La manera de construir el localizador** (apartado 3) | La «manera B», que no tiene que ver con la letra B de esta tabla |
| — | **La forma de elegir una cita** | Sin decidir: la eliges en la fase 2, cuando puedas probar las tres en la app de verdad |

**Las meditaciones de 2020.** Tu encargo dejaba esta pregunta para ti: las de 2013 a 2019 que he leído son crónicas de *L'Osservatore Romano*; las de 2020, no: su página las titula homilía del Papa. Las de 2020 saldrán también como «meditación diaria», pero sin la marca de crónica.

**Dos cosas que solo sabes tú,** y que te preguntaré en la fase 2 porque antes no hacen falta: si te llegó un correo de GitHub titulado «Prueba: así te avisará tu almacén si algo falla», y si en tu cuenta de GitHub hay una tarjeta guardada.

## 3. Lo que he medido

| Pregunta | Respuesta corta |
|---|---|
| ¿Se lee bien la web? | Sí. En 276 documentos no falta ninguna palabra. Los números oficiales están todos menos uno: la página en español de *Christus Dominus* no trae el n.º 41 |
| ¿Se encuentra todo? | Sí. Busqué las 42 853 palabras distintas de la muestra, una por una, y no falta ninguna del texto |
| ¿Cuántos lugares saldrán? | Con la biblioteca entera, unos 3 para «ocular», 330 para «castidad», 9 500 para «gracia» y 54 000 para «Dios» |
| ¿Qué manera de construir el localizador? | La B busca en 12 a 21 milésimas de segundo; la A, en 3 a 33. En mi computador no se nota la diferencia, y la B es más sencilla: se construye la B. En tus aparatos no se ha medido |
| ¿Caben tus decisiones? | Sí, pero justo. Con 5 000 definiciones y 300 000 lugares decididos, la copia pesa 14,3 MB. Se hace en 0,5 segundos y se restaura en 3,7 |
| ¿Sirven las marcas de «posible definición»? | Para ordenar, sí: encuentran 8 de cada 10 definiciones. Nunca ocultan un lugar. Tu opinión no se llegó a recoger: podrás darla en la fase 2, viendo las marcas en la app |
| ¿Sirve GitHub para el almacén? | Sí, y gratis. La duda es de condiciones (apartado 4) |
| ¿Se pueden pulsar las direcciones de los documentos? | No, con formato de código |
| ¿Tardará más en abrirse la app? | Puede que algo más: con tus datos al máximo, solo leerlos cuesta 0,35 segundos. La 1.0.0 se abre en 0,1 a 0,4 con 5 000 definiciones; para la nueva propongo un límite de 1 segundo (letra K) |

El detalle, con todas las tablas, está en [las medidas](fase-0/medidas.md). Los límites que vigilarán las pruebas, y las medidas de tu encargo repetidas, están en [los objetivos](fase-0/objetivos.md).

## 4. GitHub y tu almacén privado

*Leído el 22 y el 23 de diciembre en páginas oficiales de GitHub.*

- **Es gratis y sobra.** GitHub ya no regala minutos, sino 12 dólares de uso al mes, que son 2 000 minutos. La primera lectura completa gastaría entre el 40 % y el 62 % de un mes; después, alrededor del 10 % cada mes. **Si en tu cuenta no hay una tarjeta guardada,** no puede cobrarte: si se acaba, se para hasta el mes siguiente. Si la hay, sí podría, y antes habría que poner un tope de 0 dólares.
- **Los tamaños caben.** Las páginas leídas ocuparían unos 180 MB comprimidas; GitHub aconseja no pasar de 1 GB por repositorio y no admite archivos de más de 100 MB, salvo en las descargas, que llegan a casi 2 GB. Cada tanda de trabajo puede durar 6 horas como mucho, así que la primera lectura irá en varias.
- **Las tareas programadas se apagan solas a los 60 días sin cambios,** pero eso está escrito solo para los repositorios públicos, y tu almacén es privado: en principio no le afecta. Alguna semana la puesta al día puede retrasarse o saltarse: se recupera a la siguiente.
- **Guardar las páginas en privado no está prohibido,** aunque respondes tú de tener derecho a hacerlo. Es la misma duda que quiere despejar la carta al Dicasterio.
- **Lo privado no lo usa para entrenar inteligencia artificial,** salvo lo que tú mismo le des a sus funciones de ese tipo (Copilot). En tu almacén no se usa ninguna.
- **Usar sus máquinas para leer otra web cada semana no está claro.** Las condiciones dicen que son para hacer, probar y publicar el programa de ese repositorio. A favor: un equipo de GitHub publicó en 2021 una herramienta que hace justo eso, leer otras webs con horario y guardar lo leído. En contra: era un experimento, no un producto oficial, y hoy está archivada. En el peor caso podrían suspender o cerrar la cuenta, que es también la de tu app.

| Opción | Qué supone |
|---|---|
| **1. Seguir con prudencia** (recomendada) | La biblioteca se pone al día sola cada semana. El trabajo es pequeño y lento, y si GitHub pone cualquier pega se pasa a la opción 3 |
| 2. Preguntar antes | Con una cuenta gratuita solo se puede en un foro público y en inglés. Una respuesta de foro orienta, pero no obliga a nadie |
| 3. Sin automatismo | Desaparece la duda, porque las páginas se leen fuera de GitHub. El almacén solo guarda, y la biblioteca se pone al día cuando tú me lo pides |

**Cómo queda hoy:** no has elegido, así que vale la opción 3, que es la que no tiene esa duda. Te lo preguntaré en la fase 2, que es cuando hace falta.

## 5. Lo que cambia respecto a tu encargo

| Decía el encargo | Lo que he visto |
|---|---|
| Unos 400 000 lugares y 75 MB | Unos 221 000 lugares y de 80 a 90 MB. Las velocidades se han medido con el número grande |
| La manera A obliga a ampliar la política de seguridad | En Chromium, no |
| GitHub regala minutos | Regala dinero de uso |
| Abrir la app no tardará más que hoy | No lo puedo asegurar, porque se probará con diez veces más términos. Propongo un límite de 1 segundo |
| La biblioteca de muestra, como descarga privada de tu almacén | Desde aquí no puedo crear esas descargas. La dejé en un sitio temporal de tu almacén privado. Sigue ahí, porque desde aquí no puedo borrarlo (apartado 11); en la fase 2 las creará el propio almacén |
| La fase terminaba con tus pruebas en los tres aparatos y con tu repaso de las marcas de «posible definición» | No se hicieron: la fase se cerró por encargo tuyo. Se verá con la app de verdad, en las fases 2 y 5 |
| Cada lugar de un documento con la palabra en el título lleva su marca | Propongo ponerla una sola vez: en «Iglesia» marcaría la mitad de los lugares |

## 6. La página de prueba

Era una página pequeña que medía sola y decía qué hacer. **No llevaba ningún texto:** las bibliotecas las cargaba quien la usara. Estuvo publicada del 23 al 24-12-2026 en un repositorio aparte de tu cuenta, `prueba-glosario`. **Ya está retirada:** en su lugar hay un aviso de dos líneas, sin ningún programa. En un aparato donde la hubieras abierto puede seguir saliendo la página antigua; más abajo te digo qué hacer. Para que desaparezca del todo de internet, borra ese repositorio cuando quieras, con los pasos que te doy en la conversación.

![La página de prueba en el teléfono y en el computador, en claro y en oscuro](fase-0/capturas/6-pagina-de-prueba.png)

Elegiste la opción 1. Lo que suponía cada una:

| | 1. Repositorio aparte (recomendada) | 2. Dentro de tu app |
|---|---|---|
| Qué hago yo | Creo en tu cuenta un repositorio, `prueba-glosario`, con la página dentro | Cambio la app para que la deje abrir y te pido fusionarlo |
| Qué haces tú | Dos cambios en sus ajustes: hacerlo público y activar su página, con mis pasos | Aprobar la fusión |
| ¿Obliga a publicar otra versión de tu app? | No | Sí: te saldrá «Hay una versión nueva» sin que cambie nada |
| En contra | Tu README aconseja no publicar otros sitios en esta cuenta, porque comparten sitio con tu glosario. Aquí serían unos días | Toca la app que usas |
| ¿Está aislada de tus datos? | No: para el navegador es el mismo sitio | No |
| Al terminar | Borras tú el repositorio, con mis pasos | Hay que publicar otra versión para quitarla |

**Cómo quedó publicada.** Hiciste público el repositorio y activaste su página. Quedó con la opción «GitHub Actions», que no publica nada por sí sola, así que añadí a ese repositorio la receta que esa opción necesita: un archivo que sube lo que hay, sin construir ni descargar nada, con las mismas piezas que publican tu glosario. La página no cambió.

**Comprobado con la página ya publicada** (prueba automática en Chromium, el 23-12):

- **Lo publicado es lo revisado.** Los 18 archivos son idénticos, byte a byte. No hay ninguna biblioteca ni carpeta interna a la vista, y la página no pide nada a otros sitios.
- **El camino entero sale bien:** cargar, medir, buscar, elegir una cita de las tres maneras, hacer la copia grande, usarla sin internet y borrarlo todo. Son 19 comprobaciones, sin ningún fallo. Repetido con los tres archivos que ibas a descargar tú (la biblioteca grande de las dos maneras y la muestra), tampoco falla nada.
- **Tu glosario publicado no cambia.** En un navegador de prueba, con datos inventados y las dos páginas en el mismo sitio, sus datos quedan idénticos después de cargar las dos bibliotecas, medir, hacer la copia grande y borrarlo todo. Son 12 comprobaciones, sin ningún fallo.

Lo que ya se sabía antes de publicarla:

- **No toca los datos de tu glosario.** Otro revisor (un programa, no una persona) lo comprobó con la app de verdad al lado: cargó las dos bibliotecas, cerró el navegador de golpe a media carga y lo borró todo. Los datos quedaron idénticos. También encontró dos fallos graves de la página, ya corregidos.
- **Compartía sitio con tu glosario.** Por eso la hoja de pasos pedía hacer antes una copia: si un aparato se queda sin espacio, el navegador puede borrarlo todo junto.
- **En el iPhone,** según una guía de Google (Apple no lo aclara), cada icono de la pantalla de inicio guarda lo suyo aparte: allí la prueba no compartiría espacio con tu glosario. No se ha confirmado en el tuyo.
- **Lo que guardaba.** Si llegaste a abrirla en algún aparato, puede haber dejado algo guardado. La app de la fase 1 lo borrará sola al abrirse, sin tocar nada más, buscándolo por estos nombres: las bases de datos `prueba-fase0-biblioteca` y `prueba-fase0-copia`; la carpeta privada `.prueba-fase0-sqlite`; en el almacén local, `prueba-fase0-resultados` y `prueba-fase0-resultados-en-curso`; las cachés que empiezan por `prueba-fase0-pagina-`; y el programa que la abre sin internet («service worker»), en la carpeta `/prueba-glosario/`.
- **Si la abriste en algún aparato,** allí puede seguir saliendo la página antigua en vez del aviso, porque quedó guardada para usarse sin internet. Si la ves, pulsa su botón «Borrar todo lo de la prueba»: borra todo lo de la lista anterior, y la próxima vez verás el aviso. Si no haces nada, lo borrará la app de la fase 1. Esto lo sé por cómo está hecha la página; no está probado en tus aparatos.
- **Si quitas el icono de la página de prueba y el aparato te pregunta si borra también los datos del sitio, di que no:** son también los de tu glosario.

## 7. El diseño

![Localizar una palabra, elegir la cita, guardarla y verla en su ficha, en el teléfono](fase-0/capturas/2-localizar-elegir-y-ficha.png)

Son maquetas con datos inventados. Hay cinco láminas:

1. [Inicio, Biblia y Fuentes, en el teléfono](fase-0/capturas/1-inicio-y-biblia.png)
2. [Localizar, elegir la cita y la ficha, en el teléfono](fase-0/capturas/2-localizar-elegir-y-ficha.png)
3. [Lo mismo, en oscuro](fase-0/capturas/3-lo-mismo-en-oscuro.png)
4. [En el computador](fase-0/capturas/4-computador.png)
5. [En el computador, en oscuro](fase-0/capturas/5-computador-oscuro.png)

Se compararon tres estilos y ganó el que mejor enseña los lugares. Comprobado con programas: contraste, tamaño de los botones, teclado, pantallas estrechas y letra al doble. Queda por resolver en la fase 2 cómo elegir una cita solo con el teclado.

## 8. Qué está comprobado y cómo

| Qué | Cómo |
|---|---|
| Que al sacar el texto de las páginas no se pierden palabras ni números | Prueba automática, con un segundo programa y un navegador |
| Que el localizador encuentra todas las palabras de la muestra | Prueba automática |
| Tamaños, tiempos y memoria de las dos maneras | Prueba automática en Chromium. **Pendiente en dispositivo real** |
| Que lo publicado es la página revisada | Prueba automática: los 18 archivos, idénticos byte a byte |
| Que las dos funcionan sin internet y con la política de seguridad de tu app | Prueba automática en Chromium, también con la página ya publicada. **Pendiente en dispositivo real** |
| Descargar la biblioteca de tu almacén, cargarla y buscar sin que la página se cierre sola | **Pendiente en dispositivo real** |
| Cuál de las tres maneras de elegir una cita es más cómoda | **Pendiente en dispositivo real** |
| Copia grande: hacer, restaurar y fusionar | Prueba automática en Chromium. **Pendiente en dispositivo real** |
| Enviar o guardar la copia grande desde el teléfono | **Pendiente en dispositivo real** |
| Que los datos de tu glosario no cambian al usar la página de prueba | Prueba automática en Chromium, con la app de verdad al lado; repetida con las dos ya publicadas. **Pendiente en dispositivo real** |
| Si el navegador protege los datos con la biblioteca cargada, cuánto espacio deja y, en el iPhone, si lo comparte con tu glosario | **Pendiente en dispositivo real** |
| Marcas de «posible definición» | Prueba automática. Tu opinión no se recogió: podrás darla en la fase 2 |
| Que la página de prueba está retirada | Prueba automática en Chromium, con la página publicada: sale el aviso, no hay ningún programa y las piezas antiguas ya no están. En un aparato que la hubiera abierto antes, **pendiente en dispositivo real** |
| Que en mi carpeta de trabajo no queda texto de las fuentes | Prueba automática: un programa la repasó archivo por archivo (apartado 9) |
| Límites, precios y condiciones de GitHub | Leído en sus páginas; lo principal, dos veces |
| Direcciones que no se pueden pulsar | Revisado en navegador de escritorio |
| Diseño | Prueba automática y revisado en navegador de escritorio. **Pendiente en dispositivo real** |

Donde dice «pendiente en dispositivo real», no se ha probado en ninguno de tus aparatos.

## 9. Control de textos

Un programa compara cada archivo de este repositorio con todo lo leído (1 476 archivos, 5,4 millones de palabras) y busca series de 8 o más palabras iguales.

- **Páginas leídas o bibliotecas dentro del repositorio:** 0.
- **Series sin justificar:** 0, contando con los dos permisos de abajo.
- **Las dos citas de los ejemplos** siguen, como estaba previsto, en `src/datos/ejemplos.ts`, `tests/unit/ejemplos.test.ts` y `tests/e2e/consulta.spec.ts` (8 series, todas de esas dos citas). Desaparecen en la fase 1.

**Al cerrar la fase (24-12-2026)** borré de mi carpeta de trabajo las páginas leídas, la biblioteca de muestra y todo lo demás que llevaba texto de las fuentes. Otro programa lo comprobó después, archivo por archivo: antes señalaba 2 076 archivos; ahora señala 12, todos explicados: la lista de las direcciones leídas, cuatro tablas de compatibilidad de navegadores, cuatro copias de la lista de los libros de la Biblia y tres copias de los archivos de los ejemplos, con sus dos citas de siempre. Ningún otro lleva texto de las fuentes. En tu almacén privado quedan guardadas las huellas de lo leído: un número por cada serie de 8 palabras, del que no se puede sacar ningún texto. Con ellas el control sigue funcionando.

**Dos permisos, admitidos el 24-12-2026 por encargo tuyo,** porque si no el control los confundiría con texto copiado: la lista de los doce meses (está en `src/dominio/fechas.ts`) y estos cinco títulos: «Catecismo de la Iglesia Católica», «Compendio del Catecismo de la Iglesia Católica», «Compendio de la Doctrina Social de la Iglesia», «Fundamentos y principios de la Doctrina Social de la Iglesia» y «Sagrada Biblia. Versión oficial de la Conferencia Episcopal Española».

## 10. Lo que no he podido comprobar

- **Nada de Safari, del iPhone o iPad, del Android ni del Windows.** Aquí solo hay Chromium, y tus pruebas con la página de prueba no se hicieron.
- **Tu opinión** sobre las marcas de «posible definición» y sobre la forma de elegir una cita.
- **Si la web de la Santa Sede responde a las máquinas de GitHub.** No se prueba hasta que decidas la letra B.
- **Si te llega el aviso** cuando algo falle en tu almacén.
- **El recuento de las listas oficiales** (15 184 documentos) no se ha repetido: serían otras 800 páginas. Se repite en la fase 3.
- **557 meditaciones** siguen sin leer.
- **Los capítulos y versículos de los demás libros de la Biblia,** y sus abreviaturas en esa edición. No hacen falta para Lucas. Leer esa web necesita otro permiso tuyo.
- **Que una persona cuente los párrafos igual que el programa.** Hasta ahora solo lo han probado programas. En 65 de los 255 documentos de los Papas, dos personas que no conozcan la regla podrían contar distinto.
- **La app de GitHub para el teléfono:** no he mirado si allí las direcciones se pueden pulsar.

**Un fallo pequeño de la app que usas,** encontrado de paso: si el navegador se cierra de golpe justo después de escribir, lo que tenías a medias en un formulario se pierde. A los 10 segundos ya está guardado. Se arregla en la fase 1.

## 11. Qué viene ahora

1. En la conversación te di (24-12-2026) lo que no puede ir en un informe público: el borrador de la carta al Dicasterio, la tabla completa de las fuentes fijas y ejemplos reales de cómo se cuentan los párrafos. **La carta la envías tú,** cuando quieras: hace falta antes de la fase 3.
2. **Falta un paso tuyo:** aprobar el pull request de esta fase, que solo lleva estos documentos. Tu visto bueno para construir no lo sustituye, porque cada fusión vuelve a publicar la app. Esta vez la app no cambia.
3. Empieza la fase 1, para la que ya tengo tu visto bueno: la app nueva, vacía, con el trabajo por capítulos de Lucas. No se publica nada hasta que apruebes su pull request. Antes de pedírtelo te lo repetiré: un aparato que abra la versión nueva ya no podrá volver a la anterior con sus datos, salvo empezando de nuevo y restaurando una copia hecha antes.
4. Cuando quieras, y sin prisa, borra dos cosas que ya no hacen falta y que yo no puedo borrar desde aquí: el repositorio `prueba-glosario` y, en tu almacén privado, el sitio temporal `entrega-fase-0`, donde dejé las tres bibliotecas de la prueba. Te doy los pasos en la conversación.

Los programas de esta fase están guardados en tu almacén privado; con ellos no va ningún texto de las fuentes. Lo único con texto real que queda allí es la biblioteca de muestra, en el sitio temporal `entrega-fase-0` (punto 4). Las páginas leídas y la biblioteca de muestra se borraron de mi carpeta de trabajo el 24-12-2026 (apartado 9).
