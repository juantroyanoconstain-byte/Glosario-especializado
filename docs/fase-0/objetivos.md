# Los objetivos, en números

*Anexo del [informe de la fase 0](../informe-fase-0.md). Esta hoja se escribió para preguntarte. El 24-12-2026 me encargaste decidir a mí, así que cada pregunta de abajo queda contestada con lo que recomiendo en ella (apartado 2 del informe). Puedes cambiar lo que quieras.*

Tu encargo pedía que ningún objetivo quedara en «con fluidez» o «no empeora». Esta es la lista, con el límite que comprobará una prueba en cada versión. Todo está medido con el navegador Chromium de este computador, así que **ninguno de estos números vale todavía para tus aparatos.**

## Lo que comprobará una prueba

| Qué | Límite que propongo | Lo medido |
|---|---|---|
| Localizar una palabra con la biblioteca grande inventada | La mitad de las veces, menos de 300 milésimas de segundo | 3 a 33 con la manera A y 12 a 21 con la B |
| La primera búsqueda, nada más abrir la app | Menos de 1 segundo | Hasta 0,28 segundos |
| Una lista larguísima (60 000 lugares, algo más que la de «Dios») | Nunca pinta más de 60 filas a la vez | 10, con una pantalla de teléfono simulada aquí |
| Bajar deprisa por esa lista | Ninguna pausa de más de 100 milésimas | 29 con la manera A y 33 con la B, en dos listas inventadas de 54 560 y 298 667 lugares; la peor de todas las pruebas, al bajar por «Dios» en la muestra, 63 |
| Los recuentos de esa lista, por fuente y por Papa | Salen con el resultado, dentro del mismo límite de 300 | Ya van incluidos en el tiempo de buscar |
| Una palabra que está en 200 000 lugares, como «de» | Los mismos límites que cualquier otra | 24 a 54 con la manera A y 21 a 41 con la B |
| Abrir la app hasta ver Inicio, con todos tus datos al máximo | Menos de 1 segundo | Versión 1.0.0, con 5 000 definiciones: 0,11 a 0,13 en las máquinas de GitHub y 0,38 aquí |
| Buscar en tu glosario con 5 000 definiciones | Menos de 300 milésimas, como hasta ahora | Versión 1.0.0: 85 a 91 |
| Hacer una copia, restaurarla, fusionarla y guardar una copia interna | Menos de 10 segundos cada una | 0,5 · 3,7 · 1,5 · 1 |
| Tamaño de la copia, con 5 000 definiciones | 15 MB | 14,3 |

- **El límite para abrir la app es holgado a propósito.** La versión 2 tendrá diez veces más términos que esa prueba, y leer todos sus datos, sin las decisiones, cuesta aquí 0,35 segundos. Las decisiones no se leen al abrir la app, sino al entrar en cada término.
- Si en tus aparatos algo va peor de lo razonable, cambiamos el límite o la manera de hacerlo, y lo decides tú.

## Las medidas de tu encargo, repetidas

| Medida del anexo A | Entonces | Ahora |
|---|---|---|
| Reglas de la web para programas | Una página cada 2 segundos o más | Igual |
| Números del Catecismo y de los dos Compendios | 1–2865, 1–598 y 1–583 | Igual |
| Números de los 16 documentos del Concilio | Todos | Igual, salvo uno: a *Christus Dominus* le falta el 41 |
| Marcas para enlazar a un número en el Compendio de la Doctrina Social | 581 de 583 (no la llevan el 274 y el 536) | Igual |
| Notas de ese Compendio con su número pegado a la primera palabra | 1 182 | 1 228 de 1 232 |
| Letras con cifras pegadas, en los documentos de los Papas | 78, en 210 documentos | 105, en 255. Revisadas todas: ninguna es una llamada de nota |
| Guiones invisibles dentro de una palabra | 4 | 4 |
| «castidad» en el Catecismo y en su Compendio | 34 y 12 lugares | 35 y 12 |
| De esos, los que llevaban marca de «posible definición» | 11 y 2 | 14 y 4, con la lista nueva |
| Meditaciones de 2013 a 2019 | 12 leídas, todas de *L'Osservatore Romano* | 49 leídas, todas igual |
| Meditaciones de 2020 | 2 leídas; no lo dicen | 7 leídas; ninguna lo dice |
| Lugares de la biblioteca entera | Unos 400 000 | Unos 221 000, con la regla que te propongo (letra E) |
| Peso de la biblioteca entera | Unos 75 MB | Entre 80 y 90 |
| Peso de las páginas de los Papas, tal como llegan | Unos 640 MB, y 180 comprimidas | 638 MB, y 180 comprimidas (calculado con la muestra) |
| El tiempo de una búsqueda | 1 milésima, fuera del navegador | 12 a 21, dentro del navegador |

**No se han repetido:** el recuento de las listas oficiales (serían otras 800 páginas; se hace en la fase 3) ni lo que se miró en la web de la Biblia (necesita otro permiso tuyo). Los recuentos de seis palabras y expresiones eran de una muestra más pequeña: los sustituye la comprobación con las 42 853 palabras ([medidas](medidas.md), punto 2).

## Lo que tu encargo daba por «sin comprobar»

| Qué | Qué se sabe ahora |
|---|---|
| Las abreviaturas, los capítulos y los versículos de los demás libros de la Biblia | Sigue sin comprobar. Para Lucas no hace falta |
| Las 599 meditaciones que no se habían leído | Leídas 42 más, de todos los años. El resto, en la fase 3 |
| Si la web de la Santa Sede responde a las máquinas de GitHub | Sin probar: espera tu decisión (letra B) |
| Si el plan gratuito de GitHub basta | Sí |
| Si sus condiciones permiten este uso | No lo dicen con claridad (letra B) |
| Cuánta memoria y cuánto sitio deja cada aparato, y si protege los datos | Lo dirán tus aparatos |
| Si GitHub vuelve pulsables las direcciones dentro de los archivos de programa | En su página, no; en uno de sus servicios para programadores, sí. Por eso esa lista irá en tu almacén privado |
