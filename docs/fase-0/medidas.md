# Las medidas de la fase 0

*Anexo del [informe de la fase 0](../informe-fase-0.md). Esta hoja se escribió para preguntarte. El 24-12-2026 me encargaste decidir a mí, así que cada pregunta de abajo queda contestada con lo que recomiendo en ella (apartado 2 del informe). Puedes cambiar lo que quieras.*

Todo lo de esta hoja es *prueba automática* en mi computador (no en el tuyo), salvo donde se dice otra cosa. Las velocidades son del navegador Chromium, que es la base de Chrome y de Edge. En otras tandas, con el computador ocupado, casi todo tardó alrededor del doble.

## 1. ¿Se lee bien la web?

Con tu permiso se leyeron 44 páginas más (42 meditaciones y las dos de condiciones de uso), y dos veces el archivo de reglas de la web. Fueron 46 peticiones, con 3 segundos o más entre una y otra, y ningún rechazo. Lo demás ya estaba leído, desde que preparé tu encargo (unas 1 400 páginas). Un fallo mío de entonces: el 20 de diciembre coincidieron dos programas y unas 30 de esas páginas se leyeron con menos de 2 segundos de separación. La web no rechazó ninguna, y el lector definitivo llevará un cerrojo que lo impide.

| | Fuentes fijas (sin *Magnifica humanitas*) | Muestra de los Papas (con ella) |
|---|---|---|
| Documentos | 21 | 255 |
| Lugares | 9 681 | 17 732 |
| Palabras que ve un navegador y faltan sin explicación | 0 | 0 |

- **Los números oficiales están todos,** una vez y en orden: Catecismo 1–2865, su Compendio 1–598, Compendio de la Doctrina Social 1–583 y los del Concilio. Solo falta uno: la página en español de *Christus Dominus* no trae el n.º 41.
- **La web tiene errores suyos.** En las fuentes fijas, 34 palabras pegadas, partidas o con una letra cambiada, y 38 letras «Â» que sobran. En los documentos de los Papas se han visto unos diez, pero falta buscarlos a fondo.
- **Una sorpresa buena:** muchos textos cortos también llevan números impresos (34 de los 40 de Juan Pablo II en la muestra). Se citarán por ese número, que es más fácil de encontrar que «párrafo 5».
- **Meditaciones diarias:** leídas 56 de las 613. Las 49 de 2013 a 2019 dicen que su texto es de *L'Osservatore Romano*; las 7 de 2020, no: su página las titula homilía del Papa. Si no me dices otra cosa, saldrán también como «meditación diaria», sin la marca de crónica.

## 2. ¿Se encuentra todo?

De punta a punta, desde la página de la web hasta el resultado de la búsqueda:

- Un navegador sin conexión enseñó las 383 páginas de los 276 documentos. Busqué con el localizador (manera B) **las 42 853 palabras distintas**, una por una, y comparé en qué documentos sale cada una.
- Coinciden **323 841 parejas** de palabra y documento. El navegador enseña otras 2 327, pero no falta ninguna del texto: son del aviso de derechos, de la lista de idiomas o de botones y enlaces, y 12 llevan pegada una «Â» que la biblioteca ya quita.
- Un revisor lo repitió por otro camino y lugar a lugar, con las palabras y los números de la muestra, uno por uno. Ninguna diferencia.
- Con la biblioteca de prueba, las dos maneras de construir el localizador dieron los mismos lugares en 800 búsquedas al azar.

**Qué no demuestra:** que la muestra tenga todas las rarezas de los 15 000 documentos que faltan. Por eso esta comprobación se repite en las fases 2 y 3.

## 3. ¿Cuántos lugares saldrán?

Con la biblioteca entera. Es una estimación hecha con la muestra; entre paréntesis, lo que cabe esperar 9 de cada 10 veces.

| Palabra | Lugares |
|---|---|
| testigo | 1 800 (900 a 2 800) |
| testigos | 3 600 (2 400 a 4 900) |
| ocular | 3 (2 a 6) |
| oculares | 60 (1 a 170) |
| testigos oculares | 60 (1 a 170) |
| castidad | 330 (160 a 540) |
| gracia | 9 500 (7 800 a 11 300) |
| palabra | 12 300 (10 000 a 14 900) |
| Dios | 54 000 (49 000 a 59 000) |

## 4. ¿Qué manera de construir el localizador?

Medidas con la misma biblioteca de prueba: 15 203 documentos y 395 594 lugares. Las búsquedas son desde la segunda vez, salvo la fila de la más lenta.

| | A · SQLite, una pieza ya hecha | B · Formato propio |
|---|---|---|
| Descarga | 96 MB | 94 MB |
| Ocupa en el aparato | 115 MB (162 recién cargada) | 93 MB |
| Cargarla la primera vez | 1,3 segundos | 0,9 segundos |
| Abrirla cada día | 0,16 segundos | 0,07 segundos |
| Buscar una palabra | 3 a 33 milésimas | 12 a 21 milésimas |
| Buscar una expresión de dos palabras | 2 a 14 milésimas | 29 a 73 milésimas |
| La búsqueda más lenta, nada más abrir | 36 a 65 milésimas | 121 a 279 milésimas |
| Bajar deprisa por dos listas larguísimas (54 560 y 298 667 lugares): la pausa más larga | 29 milésimas | 33 milésimas |
| Memoria tras muchas búsquedas | unos 280 MB | unos 370 MB |
| En dos pestañas a la vez | No: solo en una | Sí |
| Con un archivo dañado, un corte o el navegador cerrado de golpe | Lo resiste | Lo resiste |

**Recomiendo la B:** no trae piezas ajenas que vigilar, ocupa menos y funciona en varias pestañas. La A busca más rápido, pero en mi computador no se nota. **En tus aparatos puede ser distinto,** sobre todo en el iPhone: allí el navegador no deja medir la memoria, y la prueba es que la página no se cierre sola. Un detalle en contra de la B: al bajar muy deprisa por una lista enorme, alguna fila sale un instante con «…» mientras llega su texto; con la A, no. Además, en Safari hay fallos denunciados que afectan a las dos; el de la A está confirmado y el de la B no lo han podido repetir. Por eso iban a probarse las dos en tus aparatos antes de elegir. No se llegó a hacer, y se construye la B (apartado 2 del informe).

Lo que pedía comprobar el encargo:

- **Las dos funcionan sin internet** y con la misma política de seguridad que tu app (la lista de lo que el navegador le deja hacer).
- **El permiso extra que se daba por hecho para la A no hace falta** en Chromium si trabaja en segundo plano. En la propia página, sin ese permiso, no arranca. En Safari está sin comprobar.
- **Si al final fuera la A,** te pediría permiso para tres cosas: añadir esa pieza ajena (algo más de 1 MB), guardarla con la app para usarla sin internet y, si Safari lo exige, ampliar la política de seguridad.
- **GitHub no deja añadir instrucciones propias para el navegador** (las «cabeceras») en las páginas que publica. Ninguna de las dos maneras las necesita.
- **En el iPhone o iPad,** las dos necesitan la versión 16.4 del sistema o posterior.
- **Espacio:** según la documentación, cada sitio puede ocupar hasta el 60 % del disco, también en el iPhone (desde iOS 17).
- **Compresión:** los navegadores abren solos el formato gzip, que es el que se usa. El xz, que pesa menos, no.
- **La biblioteca nunca va en las cachés del navegador,** que es lo que borra el interruptor de emergencia.

## 5. ¿Caben tus decisiones?

Con datos inventados del tamaño máximo previsto: 5 000 términos, 20 000 versículos, 5 000 definiciones y 300 000 lugares decididos. El objetivo era menos de 10 segundos.

| Hacer una copia | Restaurarla | Fusionarla con otra | Copia interna (instantánea) |
|---|---|---|---|
| 0,5 segundos | 3,7 segundos (4,1 si ya hay datos) | 1,5 segundos | 1 segundo |

- **La copia pesa 14,3 MB** (5,2 comprimida). El objetivo era 15, así que cabe, pero justo: con 6 000 definiciones se pasaría. De esos 14,3, tus decisiones sobre los lugares son 3,2. Aparte, las tres copias internas ocupan 15,5 MB.
- **Restaurar es lo que va más justo:** con el computador ocupado llegó a 8 segundos. En un teléfono puede pasar de 10: se medirá en el tuyo con la app de verdad.
- **Memoria:** 331 MB en una operación, y hasta 860 si se hacen todas seguidas. Hay que ver si el iPhone lo aguanta.
- Otro revisor puso a prueba la fusión con 24 000 historias inventadas de varios aparatos. Aguanta, pero encontró siete fallos en el programa de ensayo (no en tu app) que la fase 1 tiene que evitar. Están en [el detalle](copia.md), cada uno con su regla.

## 6. ¿Sirven las marcas de «posible definición»?

- Las reglas del encargo marcaban 19 de cada 45 definiciones; las nuevas, 43 de cada 45. Los lugares marcados suben poco: de 156 a 178, de un total de 1 745.
- **Esa cifra es optimista,** porque las reglas se afinaron mirando esas palabras. Con palabras nuevas encuentran **8 de cada 10** definiciones: es lo que cabe esperar.
- Por eso las marcas solo ordenan. Nunca ocultan un lugar, y uno sin marca puede ser la mejor definición.
- Quién decidió qué era una definición: programas, no personas. De los 75 lugares que juzgaron dos por separado, coincidieron en 69. **Tu opinión no se llegó a recoger:** podrás darla en la fase 2, viendo las marcas en la app.
- **«castidad»** sale en 35 lugares del Catecismo (14 marcados) y en 12 de su Compendio (4 marcados).
- **Falta resolver la velocidad:** calcular las marcas de una lista como la de «Dios» (unos 54 000 lugares) costaría unos 2 segundos en mi computador, y más en un teléfono. La fase 2 tendrá que hacerlo sin parar la pantalla.

## 7. ¿Se pueden pulsar las direcciones?

- En los documentos, con formato de código, **no**. *Revisado en navegador de escritorio, también imitando en el computador un iPhone y un Android.*
- En los archivos de programa, la página de GitHub no las vuelve pulsables, pero uno de sus servicios para programadores sí. Por eso la lista de direcciones del programa lector irá en tu almacén privado, como decía el encargo.
