# La copia y tus decisiones: medidas y propuesta

*Anexo del [informe de la fase 0](../informe-fase-0.md). Esta hoja se escribió para preguntarte. El 24-12-2026 me encargaste decidir a mí, así que cada pregunta de abajo queda contestada con lo que recomiendo en ella (apartado 2 del informe). Puedes cambiar lo que quieras.*

Todo está **medido aquí** el 23-12-2026, en Chromium 158 de Playwright y con datos inventados. **Nada se ha probado todavía en un teléfono ni en Safari.** La máquina hacía otros trabajos a la vez, así que los tiempos pueden bailar un poco.

> **Revisado después por otro.** La fusión, los tiempos y los tamaños son ciertos, pero el prototipo tiene siete fallos que la fase 1 debe resolver: están, con su regla, en la segunda parte de esta hoja. Donde aquí se diga otra cosa, vale aquello.

## Lo que propongo

1. **Un solo registro por término** con todas sus decisiones en un texto corto, no una ficha por decisión.
2. **El mismo texto en la copia**, y una cosa por línea, sin sangrías ni campos vacíos.
3. **Las instantáneas, comprimidas.** La copia que descargas sigue siendo texto normal; comprimida pesaría la tercera parte, y la app puede leer las dos.
4. **Exportar, importar y fusionar, fuera de la página** (en un «Worker»), para que la pantalla no se pare.

## Cómo queda en el archivo

```
"decisiones":{
"0b9d6c1e-1111-4222-8333-444455556666":"k3f9a:tu0co0N2337N2338.5Ta7kq.1c p02xd:tu27c0Rc4d0"}
```

Son cuatro decisiones de un término en dos documentos. Se lee así:

- `k3f9a` es el documento y `tu0co0`, la fecha más antigua de ese grupo, en segundos (escrita con cifras y letras para que ocupe menos).
- `N2337`: el n.º 2337 «no es una definición». `N2338.5`: el 2338 tampoco, decidido 5 segundos después. `Ta7kq.1c`: el lugar `a7kq`, «para más tarde», 48 segundos después.
- `Rc4d0`: devuelto a «por revisar». Es la marca de borrado: impide que una copia vieja resucite la decisión.

**Identidad de un lugar.** Documento: 5 letras o cifras. Lugar: su número oficial o, si no tiene, una letra y 3 signos sacados de la huella del texto. Con 391 502 lugares inventados hubo que alargar 18 por coincidir dentro de su documento, y cabe esperar 3 o 4 coincidencias entre documentos. Las resuelve el programa lector al dar el identificador, y quedan en su tabla. No conviene agrupar por año o por parte: si a un documento se le corrige la fecha, cambiaría de grupo y sus decisiones se partirían en dos.

## Comparación (300 000 decisiones; el término mayor, 42 000)

| Manera de guardarlas | En la copia | Comprimidas | En las 3 instantáneas, comprimidas | En la base (disco) | Abrir el término mayor | Memoria al abrirlo | Cambiar una decisión | Guardarlas todas |
|---|---|---|---|---|---|---|---|---|
| Una ficha por decisión | 74,4 MB (90,3 con sangría) | 5,0 MB | 15,0 MB | 80 MB | 357 ms | 12 MB | 0,8 ms | 23,9 s |
| Un registro por término y documento | 8,3 MB | 2,0 MB | 5,9 MB | 21 MB | 54 ms | 4,7 MB | 0,8 ms | 7,5 s |
| **Un registro por término** | **3,2 MB** | **1,8 MB** | **5,4 MB** | **4 MB** | **13 ms** | **3,5 MB** | 6,3 ms | **0,2 s** |
| Por término, en 8 trozos | 3,2 MB | 1,8 MB | 5,4 MB | 11 MB | 13 ms | 3,5 MB | 1,3 ms | 0,9 s |

Lo único peor de la recomendada es que cada decisión reescribe el registro entero (358 KB en el término mayor; casi nada en los demás: la mitad tiene 27 decisiones o menos). Si en tu teléfono se notara, se pasa a 8 trozos sin cambiar el archivo de copia.

## Objetivos, con todos los datos

5 000 términos, 20 000 versículos, 5 000 definiciones y 302 000 decisiones. Mediana de 3 veces (la última columna, una sola).

| | Objetivo | Fuera de la página | En la propia página | Página, con el procesador frenado 4 veces |
|---|---|---|---|---|
| Exportar | 10 s | 0,5 s | 0,5 s | 1,3 s |
| Importar en vacío | 10 s | 3,7 s | 3,3 s | 6,1 s |
| Fusionar | 10 s | 1,5 s | 1,4 s | 4,1 s |
| Guardar una instantánea | 10 s | 1,0 s | 0,8 s | 2,4 s |
| Pausa más larga de la pantalla | — | **0,014 s** | 0,27 s | 1,1 s |

- **Tamaño de la copia: 14,3 MB** (5,2 comprimida); tras fusionar, 14,5. Cumple los 15 MB, **pero con muy poco margen**.
- **Las tres instantáneas:** 15,5 MB de datos comprimidos (13,5 medidos en el disco). Sin comprimir, 42,9 MB de datos y unos 23 en el disco. Los datos ocupan otros 27 MB.
- **Memoria:** el proceso de la página llega a 331 MB al importar y a 310 al fusionar (108 en reposo), y después la suelta. Con todas las operaciones seguidas, sin pausa, llegó a 860 MB: hay que ver si el iPhone lo aguanta.
- **Arranque:** leer todo menos las decisiones, 0,35 s.

## El margen de la copia

- **Depende sobre todo de cuántas definiciones guardes:** con 5 000, 14,3 MB; con 6 000, 15,5; con 7 500, 17,5; con 10 000, 20,8 (7,2 comprimida).

- Cada definición guardada desde la biblioteca repite la dirección y el «cotejada con». Si la app los saca del documento y de la fecha, la copia baja unos 0,6 MB. **Lo recomiendo.**
- Si decidieras los 300 000 lugares de uno en uno, sin marcar varios a la vez, sube 0,4 MB.
- Si todas las citas tuvieran 120 palabras, se pasa: 15,5 MB, aun con el ahorro anterior. Comprimida seguiría en 5,1 MB. Si algún día hace falta, la salida es enviar la copia comprimida.

## Fusión: qué se ha probado

Con 20 000 tríos de aparatos minúsculos llenos de choques y empates, 40 medianos y uno a tamaño completo: exportar, importar y exportar da el mismo archivo byte a byte (con la misma fecha de copia); el orden no importa, ni con dos aparatos ni con tres; repetir no cambia nada. A tamaño completo se repitió en el navegador, pasando por su base. Para saber si las pruebas sirven, estropeé la fusión de cinco maneras: detectaron las cinco.

Para que esto se cumpla, la fase 1 tiene que cambiar tres cosas de la versión 1:

1. **Los empates de fecha.** Hoy gana «lo de este aparato», así que dos aparatos pueden acabar distintos (comprobado con el código actual). Debe decidir el contenido: gana lo borrado y, si no, siempre el mismo texto. En las decisiones gana la que menos esconde: «por revisar», luego «para más tarde».
2. **La marca que queda al vaciar la papelera** no se quita aunque el término vuelva, y se lleva lo que colgaba de él hasta esa fecha.
3. **«Una sola preferida»** se calcula al mirar, no se corrige escribiendo durante la fusión. (Esto no vale para «ninguna definición sin término»: ver el fallo 1 de la segunda parte.)

Además, la fecha de una decisión va en segundos: un cambio sobre el mismo lugar lleva siempre, como mínimo, un segundo más que el anterior.

## Dudas y lo que falta

- **Por decidir:** los apuntes sueltos (versículos, enlaces…) guardan la fecha de su último cambio, pero no la de creación. Si la quieres, la copia pesará 0,6 MB más. Si no dices nada, no se guarda.
- El estado de revisión de un término no se borra al vaciar la papelera (es pequeño y no se ve); si se borrara, el resultado dependería del orden de fusión.
- Cuántas decisiones se toman de una en una (40 %) y cómo se reparten entre familias son supuestos míos.
- **Sin comprobar:** iPhone, Android y Windows; enviar 14 MB desde el iPhone; que lo que escribe la app sola nunca gane a lo tuyo; «Unir»; pasar los datos de la versión 1; y juntar decisiones de dos términos de una familia al mostrarlas.

## Segunda parte: lo que la fase 1 tiene que resolver

El prototipo sirve para medir y para probar en tus aparatos; **no se copia tal cual a la app**. Un revisor independiente lo atacó con un modelo propio (24 000 historias al azar de 2, 3 y 4 aparatos): la fusión apunte a apunte aguanta, pero encontró siete fallos. Aquí están, con su caso mínimo y la regla que se propone. Cada uno será una prueba automática de la fase 1.

| | Caso mínimo | Regla para la fase 1 |
|---|---|---|
| 1 | B guarda una definición de un término; A, sin saberlo, lo vacía de la papelera; se fusiona. La definición queda viva y sin término. | Cada enlace entre una definición y un término guarda también el **nombre** del término (unos 60 KB en total). Un término vaciado que tiene una definición viva enlazada **vuelve**, con ese nombre, y la app lo dice. Se calcula igual en todos los aparatos, a partir de los datos, no del orden. |
| 2 | Se decide sobre un lugar mientras se está fusionando; la decisión se pierde. | Leer, juntar y escribir van en **una sola operación** de la base; lo que llegue entre tanto espera o se vuelve a leer. Prueba: decidir cada 40 ms durante la fusión. |
| 3 | Una forma o una palabra relacionada con «&#124;», o una dirección que empieza por `HTTPS://`: la copia sale y luego se rechaza entera. | Todo lo que se puede guardar se puede importar: los separadores se escriben protegidos y las direcciones se comparan sin distinguir mayúsculas en `https`. Prueba: textos al azar con todos los signos. |
| 4 | Un término vaciado con el reloj adelantado vuelve; una decisión nueva sobre él desaparece al fusionar. | Un cambio nuevo lleva siempre una fecha posterior a la de **todo** lo que toca, también la marca del vaciado. |
| 5 | A vacía una obra que B usa después; o A manda a la papelera un término y B corrige su única definición. | La misma reparación que hoy hace la versión 1 (devuelve la obra o el término y avisa), calculada a partir de los datos. |
| 6 | Las listas propias (tipos de autor y de documento) no viajan en la copia del prototipo. | Viajan, como en la versión 1. |
| 7 | Una copia de un formato futuro se rechaza, pero con otro mensaje. | «Actualiza la app y vuelve a importarla», palabra por palabra. |

**Además, de las dudas:**

- **Huella dentro de la copia.** Al cambiar una sola letra del archivo, 3 de cada 4 veces entra sin aviso. Propuesta: la copia lleva su huella; si no coincide, la app avisa de que el archivo está dañado o se ha tocado a mano y **pregunta** antes de seguir (es tu única copia: no se rechaza sin más).
- **Valores que no existen** (un estado inventado, una anotación sin fecha) se rechazan al importar, con el mensaje de siempre.
- **«Unir», el paso de los datos de la versión 1 y los lugares nuevos** no están en el prototipo.
- **Memoria:** en varias operaciones seguidas llegó a 860 MB; con una sola, a 331. Hay que ver si el iPhone lo aguanta.

### Tamaño: qué hace falta decidir

La copia pesa 14,3 MB con 5 000 términos, 5 000 definiciones y 300 000 decisiones. Lo que más pesa son las definiciones: con 6 000 son 15,5 MB; con 10 000, 20,8 MB. El encargo pone el límite en 15 MB y no dice cuántas definiciones.

**Recomendación:** dejar el objetivo en 15 MB **con 5 000 definiciones**, no repetir en cada definición la dirección y el «cotejada con» (0,6 MB menos), y que la app sepa hacer y leer la copia **comprimida** (la tercera parte: 5 MB; con 10 000 definiciones, 7 MB). Si en tu iPhone el envío de la grande va bien, la normal sigue siendo la de texto; si no, se envía la comprimida.
