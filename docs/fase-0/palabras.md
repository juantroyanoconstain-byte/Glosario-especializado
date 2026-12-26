# Cómo parte la app el texto en palabras: propuesta para tu aprobación

*Anexo del [informe de la fase 0](../informe-fase-0.md). Esta hoja se escribió para preguntarte. El 24-12-2026 me encargaste decidir a mí, así que cada pregunta de abajo queda contestada con lo que recomiendo en ella (apartado 2 del informe). Puedes cambiar lo que quieras.*

La app necesita una regla fija para decidir dónde empieza y acaba cada palabra. La misma regla se usa al
preparar la biblioteca, al buscar y al comparar tus citas. **Una vez aprobada, cambiarla obliga a rehacer la
biblioteca y a pedirte permiso**; por eso te la enseño ahora. Todos los ejemplos de esta página son inventados.

## Las reglas

**Al partir el texto**

1. Una palabra es una serie de letras seguidas. Un número es una serie de cifras seguidas.
   Una cifra pequeña volada pegada a un número va aparte: «1973³» es «1973» y «3».
2. Letras y cifras nunca forman una sola palabra: «Zapato2» es «Zapato» y «2».
3. Todo lo demás (puntos, comas, comillas, guiones, apóstrofos, «º», «ª») separa palabras.
4. Los caracteres que no se ven, como el guion invisible que algunas páginas llevan dentro de una palabra, se
   tratan como si no estuvieran: no parten la palabra.

**Al buscar**

5. No importan las mayúsculas, las tildes ni las diéresis. La «ñ» sí es distinta de la «n»: «año» y «ano» no se
   mezclan.
6. Se busca la palabra entera: «testarudo» no encuentra «testarudos» (la app te enseñará aparte las otras formas).
7. Una expresión de varias palabras las busca seguidas y en ese orden, sin mirar los signos que haya en medio.

**Al comparar una cita con el documento**

8. Aquí sí cuentan las mayúsculas, las tildes, la «ñ» y todos los signos. Una cita cortada a mitad de una palabra,
   de un número como «1.234» o de unos puntos suspensivos, no coincide.
9. No cuentan los espacios de más, los saltos de línea ni los caracteres invisibles. Valen como iguales las
   distintas comillas (también los apóstrofos), las distintas rayas y guiones, y los puntos suspensivos escritos
   como «…» o como «...»; la app te dirá que solo cambia eso.
10. «[…]» o «[...]» indica que te has saltado texto; lo que sigue tiene que venir después en el documento.
11. Lo que escribas entre corchetes se admite como añadido tuyo, salvo si solo lleva cifras o puntos («[12]», «[..]»)
    o si el documento tiene ahí su propio corchete.
12. Un número de llamada de nota solo se pasa por alto si el programa lector lo anotó en ese mismo sitio, y una
    sola vez.
13. Si la cita no coincide, la app señala las palabras que no están. Si todas están pero no seguidas, señala la
    primera palabra en la que se rompe.

## Ejemplos

El punto « · » separa los trozos. Las tres últimas columnas las ha comprobado el propio programa.

| Texto | Cómo se parte | Se encuentra buscando | No se encuentra buscando |
|---|---|---|---|
| El PINGÜINO comió maíz | El · PINGÜINO · comió · maíz | «pinguino», «comio», «Maíz» | «pingüinos» |
| Un año entero | Un · año · entero | «año», «AÑO» | «ano» |
| ¿Quién?¡Nadie! | ¿ · Quién · ? · ¡ · Nadie · ! | «quien», «nadie» | — |
| los testarudos | los · testarudos | «testarudos» | «testarudo» |
| Zapato2 (número pegado) | Zapato · 2 | «zapato» | — |
| 448Zapato (número delante) | 448 · Zapato | «zapato» | — |
| zapato¹² rojo | zapato · ¹² · rojo | «zapato», «12» | «zapato rojo» |
| un tema físico-químico | un · tema · físico · - · químico | «químico», «físico-químico», «físico químico» | «fisicoquímico» |
| el pan —blando— y seco | el · pan · — · blando · — · y · seco | «blando», «pan blando» | — |
| d’Abeto | d · ’ · Abeto | «abeto», «d’Abeto», «d'Abeto» | «dAbeto» |
| véase el n.º 3 | véase · el · n · . · º · 3 | «3», «n.º 3», «nº 3» | «número 3» |
| la 1.ª parte | la · 1 · . · ª · parte | «1», «1.ª parte», «parte» | «primera parte» |
| M.ª Ficticia | M · . · ª · Ficticia | «ficticia», «M.ª Ficticia» | «María Ficticia» |
| la A.B.C. | la · A · . · B · . · C · . | «A.B.C.», «a b c» | «ABC» |
| 1.234 panes | 1 · . · 234 · panes | «1.234», «234» | «1234» |
| Zutano XIV | Zutano · XIV | «XIV», «zutano xiv» | «14» |
| Fic 3,14-15 | Fic · 3 · , · 14 · - · 15 | «Fic 3,14», «14» | «3,15» |
| Se fue. Lejos quedó | Se · fue · . · Lejos · quedó | «fue lejos» | «fue quedó» |
| Straße, Provença, cœur | Straße · , · Provença · , · cœur | «strasse», «provenca», «coeur» | — |
| ΛΌΓΟΣ y λόγος | ΛΌΓΟΣ · y · λόγος | «λογος», «λόγος» | «logos» |
| migaja (con un guion invisible dentro) | migaja | «migaja» | «gaja» |

## Lo que te pido que confirmes

1. **¿Los signos en medio de una expresión se pasan por alto?** Con «Se fue. Lejos quedó», buscar «fue lejos» lo
   encuentra, aunque haya un punto en medio. *Recomiendo que sí*: sobrará algún resultado, que verás enseguida en
   el pasaje, pero no se perderá ninguno.
2. **¿Las palabras con guion, apóstrofo o puntos se guardan por partes?** Así «químico» encuentra
   «físico-químico», pero la sigla «ABC» no encuentra «A.B.C.» y «1234» no encuentra «1.234»: hay que buscarlas
   como están escritas, o de las dos formas. *Recomiendo que sí*, porque es la única opción que no esconde
   ninguna palabra dentro de otra.
3. **¿Se simplifican las letras de otras lenguas?** «ç» se busca como «c», «ß» como «ss», «œ» como «oe» y «ł» como
   «l». El griego y el hebreo se buscan en su alfabeto. *Recomiendo que sí*: podrás buscar esos nombres con un
   teclado español.
4. **Cambiar una mayúscula con corchetes, como «[C]ruzó la plaza», ¿deja la cita «por cotejar»?** *Recomiendo que
   sí*: la app no puede saber qué había antes del corchete. Puedes marcarla tú como «verificada por mí».

## Tres límites que conviene saber

- **Los añadidos y los cortes no se comparan con nada.** La app no puede saber si un añadido tuyo cambia el sentido, ni
  si en un corte falta más de lo que crees. Pasa también cuando el propio documento trae escrito «[...]»: si lo copias
  y te dejas una palabra pegada a él, la app la dará por saltada a propósito.
- **Un número que se quede pegado a una palabra rompe una expresión.** En «zapato¹² rojo», buscar «zapato» funciona,
  pero «zapato rojo» no. Se evita quitando antes las llamadas de nota, que es trabajo del programa lector; por eso
  la lista de números pegados se revisa entera.
- **Las letras árabes, chinas y de otros alfabetos no previstos no se pueden buscar.** En las páginas en español
  examinadas solo aparecen en el menú de idiomas, no en los documentos.

## Qué se ha comprobado

- *Medido aquí:* 89 pruebas automáticas con frases inventadas, todas superadas (10 son de una revisión hecha por
  separado para buscar fallos).
- *Medido aquí:* en todo el texto extraído hasta ahora (2 923 560 palabras y números, contando títulos y direcciones),
  la función parte y simplifica igual que otro programa escrito aparte solo con estas reglas. La única diferencia, en
  3 sitios, era la cifra volada pegada a un año, que la regla 1 no aclaraba y ahora sí.
- *Medido aquí:* todas las letras que aparecen en las 337 páginas en español examinadas están previstas,
  salvo las del menú de idiomas.
- *Medido aquí:* el resultado es idéntico en Node (el programa que prepara la biblioteca) y en Chromium (la base de
  Chrome), con esos textos y parte de las páginas guardadas (323 950 textos, 3 780 629 palabras y números) y con
  265 536 textos de prueba (200 000 de ellos al azar).
- *Sin comprobar:* Safari y Firefox, y tus tres aparatos. La función está hecha para no depender del navegador y
  lleva una autocomprobación que la app hará al abrirse; se verá en la app, en la fase 2.
