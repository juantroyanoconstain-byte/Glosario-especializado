# Informe de la fase 0: comprobar antes de construir

23 de diciembre de 2026 · versión 2 del glosario · **Provisional: faltan tus pruebas en el iPhone o iPad, el Android y el Windows.**

Esta fase solo comprueba y mide. La app que usas sigue siendo la 1.0.0 y nadie ha tocado tus datos.

## 1. En pocas palabras

- **Se puede hacer.** En mi computador, con una biblioteca de prueba (inventada) del tamaño que calculaba tu encargo, encontrar todos los lugares de una palabra tarda entre 12 y 21 milésimas de segundo. La búsqueda más lenta, de dos palabras y nada más abrir, tardó 279. El objetivo era menos de 300.
- **No se escapa nada de lo leído.** En los 276 documentos de la muestra, el localizador encuentra todas las palabras del texto que enseña un navegador. Las que la propia web escribe mal son otra cosa ([medidas](fase-0/medidas.md), punto 1).
- **La biblioteca entera pesará entre 80 y 90 MB** y traerá unos 221 000 lugares, según la muestra.
- **Recomiendo la manera más sencilla de construir el localizador** (la «manera B», sin piezas ajenas), salvo que tu iPhone diga otra cosa.
- **Hay una duda que no es técnica:** las condiciones de GitHub no dicen con claridad si se pueden usar sus máquinas para leer otra web cada semana. El riesgo me parece bajo, pero podría afectar a tu cuenta: lo decides tú (apartado 4).
- **Falta ver en tus aparatos** los tiempos, la memoria, el espacio, si dejan proteger los datos y si se puede enviar una copia grande. Lo demás que falta está en el apartado 10.

## 2. Lo que te pido decidir

Si estás de acuerdo con todo, basta con que contestes «acepto lo recomendado». Con eso me das también permiso para leer **una sola página** de la web de la Santa Sede desde las máquinas de GitHub (B). Si no, dime solo la letra que cambias. Estas letras no son las de tu encargo. La A ya está decidida y hecha.

| | Decisión | Lo que recomiendo |
|---|---|---|
| A | **Dónde se publica la página de prueba** (apartado 6) | **Decidido el 23-12:** en un repositorio aparte de tu cuenta, que borras tú al terminar, con mis pasos. Ya está publicada |
| B | **Las condiciones de GitHub** (apartado 4) | Seguir con prudencia y parar si GitHub pone cualquier pega. El riesgo: que limite o cierre tu cuenta, que es también la de tu app. Si no quieres correrlo, la biblioteca se pone al día solo cuando me lo pidas. El primer paso sería ver, con una sola página, si la web de la Santa Sede responde a sus máquinas |
| C | **El diseño y el nombre de la app** (apartado 7) | El estilo de las láminas y «Glosario bíblico». Debajo del icono seguiría poniendo «Glosario» |
| D | **Cómo se parten las palabras** ([propuesta](fase-0/palabras.md)) | Sí a las cuatro preguntas. De esto depende qué se encuentra al buscar, y cambiarlo después obliga a rehacer la biblioteca |
| E | **Cómo se cuentan los párrafos** ([regla](fase-0/regla-parrafos.md)) | Aprobar la regla, sus cuatro excepciones y quitar las 60 llamadas de nota repetidas de *Dilexi te* |
| F | **Autor, tipo y fecha de las fuentes fijas** ([tabla](fase-0/fuentes-fijas.md)) | Lo que propone la tabla. Son nueve preguntas; las de más peso, que el autor del Catecismo sea «Iglesia Católica» y su fecha, el 15-08-1997 |
| G | **Errores de la propia web** ([medidas](fase-0/medidas.md), punto 1) | Enseñar el texto como está, pero encontrar también la palabra bien escrita; quitar las «Â» que sobran; avisar del número que falta |
| H | **Las marcas de «posible definición»** ([lista](fase-0/senales.md)) | La lista nueva. «Está en el título del documento» se dice una vez, junto al documento, y no en cada lugar |
| I | **El reparto de la biblioteca** ([partes](fase-0/partes.md)) | 60 partes: 4 de fuentes fijas, 4 de encíclicas y exhortaciones, y una por Papa y año para todo lo demás. Así, para ponerte al día bajarás casi siempre una sola, de unos 2 MB |
| J | **Qué pasa con cada cosa de la versión 1** ([tabla](fase-0/pantallas-version-1.md)) | Lo que dice la tabla. No se pierde ningún dato. Son cinco preguntas, y una es el nombre de la app |
| K | **Los límites que vigilarán las pruebas** ([objetivos](fase-0/objetivos.md) y [la copia](fase-0/copia.md)) | Los de la lista. Los 15 MB de la copia son un objetivo para 5 000 definiciones, no un tope: con más, pesará más. Y que la app sepa también hacerla comprimida |
| L | **Dos permisos para el control de textos** (apartado 9) | Admitir los nombres de los meses y cinco títulos, que no son texto copiado |

**Dime también** si te llegó un correo de GitHub titulado «Prueba: así te avisará tu almacén si algo falla», y si en tu cuenta de GitHub hay una tarjeta guardada.

**Y una pregunta que tu encargo dejaba para ti:** las meditaciones de 2013 a 2019 que he leído son crónicas de *L'Osservatore Romano*; las de 2020, no: su página las titula homilía del Papa. Si no me dices otra cosa, las de 2020 saldrán también como «meditación diaria», pero sin la marca de crónica.

## 3. Lo que he medido

| Pregunta | Respuesta corta |
|---|---|
| ¿Se lee bien la web? | Sí. En 276 documentos no falta ninguna palabra. Los números oficiales están todos menos uno: la página en español de *Christus Dominus* no trae el n.º 41 |
| ¿Se encuentra todo? | Sí. Busqué las 42 853 palabras distintas de la muestra, una por una, y no falta ninguna del texto |
| ¿Cuántos lugares saldrán? | Con la biblioteca entera, unos 3 para «ocular», 330 para «castidad», 9 500 para «gracia» y 54 000 para «Dios» |
| ¿Qué manera de construir el localizador? | La B busca en 12 a 21 milésimas de segundo; la A, en 3 a 33. En mi computador no se nota la diferencia, y la B es más sencilla. Falta verlo en el tuyo y en tu iPhone |
| ¿Caben tus decisiones? | Sí, pero justo. Con 5 000 definiciones y 300 000 lugares decididos, la copia pesa 14,3 MB. Se hace en 0,5 segundos y se restaura en 3,7 |
| ¿Sirven las marcas de «posible definición»? | Para ordenar, sí: encuentran 8 de cada 10 definiciones. Nunca ocultan un lugar. **Falta tu opinión:** en la página de prueba hay 40 lugares para que contestes |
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

## 5. Lo que cambia respecto a tu encargo

| Decía el encargo | Lo que he visto |
|---|---|
| Unos 400 000 lugares y 75 MB | Unos 221 000 lugares y de 80 a 90 MB. Las velocidades se han medido con el número grande |
| La manera A obliga a ampliar la política de seguridad | En Chromium, no |
| GitHub regala minutos | Regala dinero de uso |
| Abrir la app no tardará más que hoy | No lo puedo asegurar, porque se probará con diez veces más términos. Propongo un límite de 1 segundo |
| La biblioteca de muestra, como descarga privada de tu almacén | Desde aquí no puedo crear esas descargas. Te la dejo en un sitio temporal de tu almacén, que se borra al terminar; en la fase 2 las creará el propio almacén |
| Cada lugar de un documento con la palabra en el título lleva su marca | Propongo ponerla una sola vez: en «Iglesia» marcaría la mitad de los lugares |

## 6. La página de prueba

Es una página pequeña que mide sola y te dice qué hacer. **No lleva ningún texto:** las bibliotecas las cargas tú. **Está publicada desde el 23-12-2026** en un repositorio aparte de tu cuenta, `prueba-glosario`, y se retira al terminar esta fase.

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
- **El camino entero sale bien:** cargar, medir, buscar, elegir una cita de las tres maneras, hacer la copia grande, usarla sin internet y borrarlo todo. Son 19 comprobaciones, sin ningún fallo. Repetido con los tres archivos que vas a descargar tú (la biblioteca grande de las dos maneras y la muestra), tampoco falla nada.
- **Tu glosario publicado no cambia.** En un navegador de prueba, con datos inventados y las dos páginas en el mismo sitio, sus datos quedan idénticos después de cargar las dos bibliotecas, medir, hacer la copia grande y borrarlo todo. Son 12 comprobaciones, sin ningún fallo.

Lo que ya se sabía antes de publicarla:

- **No toca los datos de tu glosario.** Otro revisor (un programa, no una persona) lo comprobó con la app de verdad al lado: cargó las dos bibliotecas, cerró el navegador de golpe a media carga y lo borró todo. Los datos quedaron idénticos. También encontró dos fallos graves de la página, ya corregidos.
- **Aun así, haz antes una copia.** Comparten sitio: si el aparato se queda sin espacio, el navegador puede borrarlo todo junto. Y si en el Android o el Windows quitas un icono y te pregunta si borra los datos del sitio, di que no.
- **En el iPhone,** según una guía de Google (Apple no lo aclara), cada icono de la pantalla de inicio guarda lo suyo aparte: allí la prueba no compartiría espacio con tu glosario. Se confirmará en el tuyo.
- **Lo que guarda** se borra con su botón «Borrar todo lo de la prueba». Por si algo quedara, la fase 1 lo limpiará por estos nombres: las bases de datos `prueba-fase0-biblioteca` y `prueba-fase0-copia`; la carpeta privada `.prueba-fase0-sqlite`; en el almacén local, `prueba-fase0-resultados` y `prueba-fase0-resultados-en-curso`; las cachés que empiezan por `prueba-fase0-pagina-`; y el programa que la abre sin internet («service worker»), en la carpeta `/prueba-glosario/`.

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
| Marcas de «posible definición» | Prueba automática. **Falta tu opinión** |
| Límites, precios y condiciones de GitHub | Leído en sus páginas; lo principal, dos veces |
| Direcciones que no se pueden pulsar | Revisado en navegador de escritorio |
| Diseño | Prueba automática y revisado en navegador de escritorio. **Pendiente en dispositivo real** |

## 9. Control de textos

Un programa compara cada archivo de este repositorio con todo lo leído (1 476 archivos, 5,4 millones de palabras) y busca series de 8 o más palabras iguales.

- **Páginas leídas o bibliotecas dentro del repositorio:** 0.
- **Series sin justificar:** 0, contando ya con los dos permisos que te pido abajo.
- **Las dos citas de los ejemplos** siguen, como estaba previsto, en `src/datos/ejemplos.ts`, `tests/unit/ejemplos.test.ts` y `tests/e2e/consulta.spec.ts`. Desaparecen en la fase 1.

**Dos permisos que te pido,** porque si no el control los confundiría con texto copiado: la lista de los doce meses (está en `src/dominio/fechas.ts`) y estos cinco títulos: «Catecismo de la Iglesia Católica», «Compendio del Catecismo de la Iglesia Católica», «Compendio de la Doctrina Social de la Iglesia», «Fundamentos y principios de la Doctrina Social de la Iglesia» y «Sagrada Biblia. Versión oficial de la Conferencia Episcopal Española».

## 10. Lo que no he podido comprobar

- **Nada de Safari, del iPhone, del Android ni del Windows.** Aquí solo hay Chromium.
- **Si la web de la Santa Sede responde a las máquinas de GitHub.** No lo pruebo hasta que decidas la letra B.
- **Si te llega el aviso** cuando algo falle en tu almacén.
- **El recuento de las listas oficiales** (15 184 documentos) no se ha repetido: serían otras 800 páginas. Se repite en la fase 3.
- **557 meditaciones** siguen sin leer.
- **Los capítulos y versículos de los demás libros de la Biblia,** y sus abreviaturas en esa edición. No hacen falta para Lucas. Leer esa web necesita otro permiso tuyo.
- **Que una persona cuente los párrafos igual que el programa.** Hasta ahora solo lo han probado programas. En 65 de los 255 documentos de los Papas, dos personas que no conozcan la regla podrían contar distinto.
- **La app de GitHub para el teléfono:** no he mirado si allí las direcciones se pueden pulsar.

**Un fallo pequeño de la app que usas,** encontrado de paso: si el navegador se cierra de golpe justo después de escribir, lo que tenías a medias en un formulario se pierde. A los 10 segundos ya está guardado. Se arregla en la fase 1.

## 11. Qué viene ahora

1. Contestas a las decisiones del apartado 2. En la conversación te doy lo que no puede ir en un informe público: el borrador de la carta al Dicasterio, la tabla completa de las fuentes fijas y ejemplos reales de cómo se cuentan los párrafos.
2. La página de prueba ya está publicada. Haces la prueba en tus aparatos con la hoja de pasos, que está en tu almacén privado. Puedes hacerla en varios ratos.
3. Completo este informe con tus resultados, y entonces eliges dos cosas que hoy no te pregunto: la manera de construir el localizador (A o B) y la de elegir una cita. Después borro las páginas leídas de mi carpeta de trabajo y te doy los pasos para borrar la página de prueba.
4. Con tu visto bueno, se fusionan estos documentos (la app no cambia) y empieza la fase 1: la app nueva, vacía, con el trabajo por capítulos de Lucas.

Los programas de esta fase están guardados en tu almacén privado, sin textos de las fuentes.
