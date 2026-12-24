# Versión 1 → versión 2: qué pasa con cada pantalla, cada filtro y cada dato

*Anexo del [informe de la fase 0](../informe-fase-0.md). Esta hoja se escribió para preguntarte. El 24-12-2026 me encargaste decidir a mí, así que cada pregunta de abajo queda contestada con lo que recomiendo en ella (apartado 2 del informe). Puedes cambiar lo que quieras.*

Fase 0 · 22-12-2026 · La pide el encargo en sus líneas 94 y 339. **Quedó como aquí se recomienda, por encargo tuyo del 24-12-2026.**

## Cómo leerla

He recorrido la app de hoy (versión 1.0.0) entera y he apuntado todo lo que se ve o se guarda. De cada cosa digo qué pasa en la versión 2:

- **Igual:** hace lo mismo y sigue en su sitio.
- **Rediseñado:** hace lo mismo; cambia de aspecto o de sitio.
- **Cambia:** cambia lo que hace o lo que dice (explico qué).
- **Retirado:** desaparece.
- **A decidir por ti:** el encargo no lo dice; te doy mi recomendación y el motivo.

La última columna es la línea del encargo (`docs/prompt-v2-glosario-biblico.md`) que lo dice. Toda la app cambia de aspecto y de navegación (línea 93), así que «igual» no quiere decir «con la misma pinta».

No propongo quitar nada que el encargo no mande quitar. Lo único que se retira son los 4 ejemplos y el botón «Cargar ejemplos» (línea 89).

## Resumen

Son **185 elementos**: 132 «igual», 10 «rediseñado», 37 «cambia», 2 «retirado», 4 «a decidir por ti».

| Grupo | Igual | Rediseñado | Cambia | Retirado | A decidir | Total |
|---|---|---|---|---|---|---|
| Pantallas | 10 | 4 | 8 | 0 | 2 | 24 |
| Filtros, órdenes e interruptores | 19 | 3 | 4 | 0 | 2 | 28 |
| Datos | 44 | 0 | 7 | 0 | 0 | 51 |
| Acciones | 22 | 0 | 11 | 1 | 0 | 34 |
| Avisos | 24 | 3 | 5 | 1 | 0 | 33 |
| Ajustes | 13 | 0 | 2 | 0 | 0 | 15 |

Lo que más cambia, en pocas palabras:

- La barra de arriba («Inicio», «Añadir», «Borradores», «Ajustes») pasa a ser cinco destinos: Inicio, Biblia, Glosario, Localizar y Más.
- En la ficha, el selector por autor pasa a ser por fuente y por Papa. Los cinco filtros siguen como están.
- «Obra» pasa a llamarse «documento» (solo la palabra; los datos no cambian).
- «Borradores» queda solo para definiciones incompletas; los términos sin definir se ven en «Biblia».
- Una definición podrá ser de varios términos de la misma familia.
- Todos los datos que guardas hoy, campo por campo, se conservan.

## 1. Pantallas

Cada pantalla o cuadro de la app de hoy. (Las pantallas nuevas de la versión 2 —Biblia, Glosario, Localizar, Más, Fuentes, Ayuda— no están aquí: esta tabla es solo de lo que ya existe.)

| N.º | Lo que ves hoy (versión 1) | Dónde está | En la versión 2 | Línea del encargo |
|---|---|---|---|---|
| P01 | Nombre de la app: «Glosario espiritual» (arriba, en el título de la pestaña y, ya instalada, bajo el icono: «Glosario») | En todas las pantallas | **A decidir por ti.** El encargo no nombra la app en ninguna de sus 514 líneas. Recomendación: «Glosario bíblico», que dice mejor lo que va a ser; bajo el icono sigue poniendo «Glosario». No afecta a tus datos ni obliga a instalarla otra vez. (Decisión 1.) | no lo dice |
| P02 | Barra de arriba: «Inicio», «Añadir», «Borradores (N)», «Ajustes» | En todas las pantallas | **Cambia.** Pasa a tener cinco destinos fijos: Inicio, Biblia, Glosario, Localizar y Más (dentro de «Más»: Fuentes, Copias, Borradores, Papelera, Ajustes y Ayuda). En el teléfono va abajo; en el computador, a un lado. «Añadir» y «Borradores» dejan de estar en la barra (ver decisión 5). | 266 |
| P03 | Inicio (se titula «Glosario»): buscador, botones «Añadir definición» y «Borradores (N)», y el índice A–Z | Primera pantalla | **Cambia.** Con la app vacía enseña «Primeros pasos»; después, el buscador, «seguir donde lo dejé», los pendientes y los avisos. El índice A–Z deja de estar aquí (ver F03 y decisión 5). | 65, 238, 266 |
| P04 | Inicio sin nada guardado: «Aún no hay términos con definiciones documentadas.» y el botón «Cargar ejemplos» | Inicio | **Cambia.** Se sustituye por «Primeros pasos», sin ejemplos, y explicando además cómo recuperar tus datos desde una copia. | 89, 238, 511 |
| P05 | Ficha del término: el término, «También: (variantes)», «Añadir definición», «Editar término» y sus definiciones | Al tocar un término | **Cambia.** Sigue siendo la ficha, con la cita como lo primero que se ve. Cambia el selector (ver F07) y se le añaden «De su familia», las expresiones enlazadas y los versículos donde aparece. | 94, 240, 241, 242, 243, 244, 268 |
| P06 | Ficha de un término sin definiciones: «Este término aún no tiene definiciones documentadas.» | Ficha del término | **Cambia.** El término enseña sus dos datos con las palabras nuevas: definiciones («sin definir», «solo borradores»…) y lugares («sin localizar todavía»…). | 109, 110, 111, 205 |
| P07 | «Añadir definición» (partes: «Término», «Obra y autor», «Cita» y, plegadas, «Dónde consultarla», «Verificación» y «Más datos») | Barra de arriba («Añadir»), Inicio y ficha | **Cambia.** Sigue existiendo. Si el documento está en tu biblioteca, lo eliges por su título o su fecha y la app rellena los datos; si no, usas el formulario completo de hoy y la definición lleva la marca «sin enlazar con la biblioteca». Además: se ve en vivo lo que falta, se limpian las citas pegadas de un PDF y hay un atajo «otra cita del mismo documento». | 219, 234, 508, 512, 513 |
| P08 | «Editar definición» | Botón «Editar» de cada definición; «Completar» en Borradores | **Igual.** Además, si cambias la cita, la localización o el documento, la app vuelve a cotejarla sola (cuando el documento está en la biblioteca). | 85, 213 |
| P09 | «Borradores»: definiciones a las que les falta algún dato y, debajo, «Términos sin definiciones documentadas» | Barra de arriba | **Cambia.** Queda solo para las definiciones a las que les falta algún dato y pasa a estar dentro de «Más». Los términos sin definir se van a «Biblia» y a la lista de pendientes «Términos sin definir». | 96, 205, 235, 266 |
| P10 | «Ajustes», con estos bloques: «Tus datos», «Copias de seguridad», «Importar una copia», «Protección de tus datos», «Instantáneas», «Instalar y usar sin conexión», «Papelera», «Posibles duplicados», «Ejemplos» y «Acerca de» | Barra de arriba | **A decidir por ti.** El encargo reparte esta pantalla dentro de «Más» (Fuentes, Copias, Borradores, Papelera, Ajustes, Ayuda), pone «Vaciar el glosario» en «Copias» y quita «Ejemplos», pero no dice dónde va cada uno de los demás bloques. Recomendación: en «Copias», todo lo que cuida tus datos («Tus datos», copias, importar, «Protección de tus datos», «Instantáneas» y «Posibles duplicados»); en «Ajustes», lo del aparato («Instalar y usar sin conexión» y «Acerca de», junto a lo nuevo: claro u oscuro y tamaño de letra). Motivo: así nada se pierde y lo que protege tus datos queda junto. (Decisión 2.) | 89, 254, 256, 259, 266 |
| P11 | «Papelera» | Ajustes → «Abrir la papelera» | **Rediseñado.** Hace lo mismo; pasa a estar en «Más» → «Papelera». | 87, 254, 266 |
| P12 | Página de un autor u organización: sus etiquetas, «Editar autor», «Sus definiciones (N)» y «Documentos que promulgó (N)» | Al tocar el nombre de un autor (en una definición o en el buscador) | **Igual.** Se mantiene, con «documentos que promulgó». | 94, 384 |
| P13 | «Editar término» («Término» y «Variantes (una por línea)») | Ficha → «Editar término» | **Igual.** Lo que hay hoy sigue. En la versión 2 el término tiene además cosas nuevas (versículos, familia…), que no existían en la 1. | 51, 85, 103, 107 |
| P14 | «Editar autor u organización» | Página del autor → «Editar autor» | **Igual.** Para los autores que escribas tú. Los de la biblioteca se crean solos la primera vez que guardas una cita suya. | 85, 221 |
| P15 | «Editar obra» (con la lista «Ediciones de esta obra») | «Añadir definición» → «Editar los datos de la obra» | **Cambia.** Solo cambia la palabra que se ve: «obra» pasa a llamarse «documento». Los datos guardados no cambian. | 58 |
| P16 | «Editar edición» | «Editar obra» → «Ediciones de esta obra» → «Editar» | **Igual.** La edición identificada sigue valiendo como en la versión 1. | 203 |
| P17 | «Cómo instalar» (pasos para iPhone o iPad, Mac, Android, Windows y Linux; «Después de instalar»; «Si ya guardaste datos en la pestaña»; «Qué puede borrar tus datos») | Ajustes → «Cómo instalar»; aviso de instalación | **Igual.** Se mantiene. Dónde se abre depende de la decisión 2. | 87, 261 |
| P18 | «No encontrado» (una dirección que no existe, o un término o autor borrado) | Al abrir una dirección que ya no vale | **Rediseñado.** Hace lo mismo, con el estado de error diseñado como el resto. | 85, 270 |
| P19 | «Definición no encontrada» | Al abrir una definición borrada | **Rediseñado.** Hace lo mismo, con el estado de error diseñado como el resto. | 85, 270 |
| P20 | «No se pudo abrir el glosario» (con «Recargar») | Al abrir la app, si el navegador no deja guardar o falla | **Igual.** Forma parte de cómo se guardan los datos, que se conserva. | 87, 270 |
| P21 | «Falta un paso para terminar de actualizar» | Al abrir la app, si tiene que poner al día cómo guarda los datos y sigue abierta en otra pestaña o ventana | **Igual.** Forma parte de cómo se guardan los datos, que se conserva. | 87 |
| P22 | Cuadro «Copiar o compartir la cita» | Botón «Copiar o compartir» de cada definición | **Igual.** Se mantiene. Se arregla que se corte en teléfonos bajos y, la primera vez que compartas, recuerda de quién son los textos. | 223, 249, 503 |
| P23 | Cuadros de confirmación («¿Vaciar la papelera?», «¿Reemplazar todos tus datos?»…), con «Cancelar» | Antes de cada acción que no se deshace sola | **Rediseñado.** Hacen lo mismo, con el aspecto nuevo. | 85, 93, 267 |
| P24 | Enlace «Saltar al contenido» | Al principio de la página (para teclado y lector de pantalla) | **Igual.** Todo debe seguir siendo usable con teclado y con lector de pantalla. | 271 |

## 2. Filtros, órdenes e interruptores

Todo lo que sirve para buscar, elegir, ordenar, filtrar, plegar o desplegar.

| N.º | Lo que ves hoy (versión 1) | Dónde está | En la versión 2 | Línea del encargo |
|---|---|---|---|---|
| F01 | Buscador: campo «Buscar» («Término, autor, obra o cita»), que responde mientras escribes desde la segunda letra | Inicio | **Igual.** Se mantiene (donde dice «obra» dirá «documento»). | 58, 64, 238, 239 |
| F02 | Cómo busca: sin distinguir mayúsculas ni tildes (la ñ sí cuenta), perdona una errata en palabras de 5 letras o más y exige todas las palabras | Inicio | **Igual.** Se mantiene. | 239, 384 |
| F03 | Índice A–Z: términos con alguna definición documentada, en orden alfabético español, con botones para ir a cada letra y el grupo «Otros» | Inicio | **Rediseñado.** Sigue saliendo solo lo que tiene alguna definición documentada. Entiendo que pasa de Inicio a «Glosario» (el encargo no lo dice con esas palabras: ver decisión 5). Se le añade el interruptor nuevo «Mostrar también los que faltan por definir», apagado al principio. | 104, 205, 238, 247, 266 |
| F04 | Al lado de cada término del índice: «N definiciones» | Inicio (índice y resultados del buscador) | **Cambia.** Se usan en toda la app las mismas palabras: «sin definir», «solo borradores» o «N definiciones». | 109, 110, 205 |
| F05 | Resultados del buscador en cuatro grupos: «Términos (N)», «Autores y organizaciones (N)», «Definiciones (N)» y, aparte, «Borradores (N)»; como mucho 20 por grupo («Y N más: añade otra palabra para afinar la búsqueda.») | Inicio | **Igual.** Los borradores se siguen encontrando aparte y marcados como «Borrador». | 204, 239 |
| F06 | En el buscador, un término sin definiciones documentadas sale en el grupo «Borradores», con las etiquetas «Borrador» y «sin definiciones documentadas» | Inicio | **A decidir por ti.** En la versión 2 esos términos ya no son «borradores», pero el encargo no dice en qué grupo del buscador salen. Recomendación: en el grupo «Términos», con su dato a la vista («sin definir» o «solo borradores»). Motivo: es lo que el encargo manda para esos términos en el resto de la app. (Decisión 4.) | 110, 204, 205 |
| F07 | Selector «Ver definición de:», con una etiqueta por autor («San … · s. VI», «Autor · 1992–1996 (2)») y «Todas (N)» | Ficha del término | **Cambia.** Pasa a ser «Ver definiciones de:», con una etiqueta por cada fuente de tu lista que tenga definiciones (Catecismo, Concilio, cada Papa…), con su recuento y sus fechas, y «Todas». Las definiciones sin enlazar con la biblioteca conservan su etiqueta por autor, como hoy (salvo las de un Papa de tu lista, que van con ese Papa). | 94, 241 |
| F08 | Al elegir un autor: sus definiciones con la fuente completa abierta y la nota «Definiciones de (autor), con su fuente completa. Ver la página de (autor).» | Ficha del término | **Cambia.** Lo mismo, pero al elegir una fuente o un Papa. Se arregla que en el teléfono la definición elegida quede fuera de la pantalla. | 94, 241, 503 |
| F09 | «Orden»: «De la más antigua a la más reciente» o «De la más reciente a la más antigua» | Ficha del término | **A decidir por ti.** El encargo dice que el orden y el orden inverso de la versión 1 siguen en pie, pero también que en «Todas» van primero las fuentes de tu lista en su orden y, dentro de cada una, por fecha. No dice cómo conviven. Recomendación: que «Orden» tenga tres opciones: «Por fuente» (la nueva, puesta al principio) y las dos de hoy. Motivo: así no se quita nada y se cumplen las dos cosas. (Decisión 3.) | 242, 384 |
| F10 | Regla fija del orden: la preferida va primero («La definición preferida va siempre primero.»); las de fecha desconocida, al final | Ficha del término | **Igual.** Se mantiene («primero la preferida»). | 242, 384 |
| F11 | «Filtros» (plegado; al usarlos dice «Filtros (N activos)»), que solo ofrecen los valores que existen en ese término | Ficha del término | **Igual.** Siguen como están: plegados y ofreciendo solo los valores que existen en ese término. | 94, 384 |
| F12 | Filtro «Tipo de autor» («Todos») | Ficha del término → Filtros | **Igual.** Sigue como está. | 94, 384 |
| F13 | Filtro «Tipo de documento» («Todos») | Ficha del término → Filtros | **Igual.** Sigue como está. | 94, 384 |
| F14 | Filtro «Siglo» («Todos») | Ficha del término → Filtros | **Igual.** Sigue como está. | 94, 384 |
| F15 | Filtro «Clase» («Todas»): «Definición formal», «Enseñanza o descripción», «Sin clasificar» | Ficha del término → Filtros | **Igual.** Sigue como está. | 94, 384 |
| F16 | Filtro «Estado» («Todos»): «Verificada», «Por cotejar», «Sin verificar» | Ficha del término → Filtros | **Igual.** Sigue como está. (La ficha distinguirá además «verificada por cotejo automático» de «verificada por mí».) | 94, 212, 384 |
| F17 | «Quitar filtros» y el recuento «Se muestran X de N definiciones.» | Ficha del término → Filtros | **Igual.** Sigue como está. | 94, 384 |
| F18 | En cada definición: «Ver fuente completa» (se despliega) | Ficha del término y página de autor | **Rediseñado.** Cada tarjeta sigue con la cita destacada, la referencia, la clase, el estado y sus marcas; el detalle se rediseña con el resto. | 93, 243, 268 |
| F19 | Orden fijo de la página de autor: por término (alfabético) y, dentro, por fecha; los documentos que promulgó, por fecha | Página de autor | **Igual.** La página de autor se mantiene. | 94, 384 |
| F20 | Orden fijo de «Borradores»: por término y, dentro, el cambiado más recientemente primero | Borradores | **Igual.** No lo toca el encargo: sigue valiendo. | 85 |
| F21 | Papelera agrupada por «Términos», «Definiciones», «Obras», «Ediciones» y «Autores y organizaciones»; lo borrado más recientemente, primero | Papelera | **Igual.** Igual, salvo que «Obras» se llamará «Documentos». | 58, 87 |
| F22 | Formato al copiar: «Breve» o «Completa» | Cuadro «Copiar o compartir la cita» | **Igual.** Se mantiene. | 249 |
| F23 | Al importar una copia, elegir entre «Fusionar con mis datos» y «Reemplazar mis datos» | Ajustes → «Importar una copia» | **Igual.** Se conserva. Antes de aceptar, la app dirá con nombres qué va a cambiar de lo tuyo. | 87, 509 |
| F24 | En posibles duplicados, elegir «¿Cuál se queda?» | Ajustes → «Posibles duplicados» | **Igual.** Se conserva. Nuevo: si uno de los dos es de la biblioteca, ese es siempre el que queda. | 87, 221, 254 |
| F25 | Partes plegadas del formulario: «Dónde consultarla», «Verificación», «Más datos» y «Más datos de la obra (opcional)» | «Añadir definición» y «Editar definición» | **Rediseñado.** El formulario completo sigue; se rediseña con el resto y se arreglan sus fallos en el teléfono (la cita empieza al final de la pantalla, las barras fijas ocupan el doble). | 93, 219, 503 |
| F26 | Aviso de instalación: «Plegar aviso» y «Mostrar aviso» | Arriba, en todas las pantallas (solo sin instalar) | **Igual.** La instalación y sus avisos se conservan. | 87 |
| F27 | Aviso de instalación: «Más cosas que pueden borrar tus datos» (se despliega) | Arriba, en todas las pantallas (solo sin instalar) | **Igual.** La instalación y sus avisos se conservan. | 87 |
| F28 | El número de «Borradores (N)»: cuenta las definiciones en borrador y también los términos sin ninguna definición | Barra de arriba e Inicio | **Cambia.** Contará solo las definiciones en borrador: los términos sin definir dejan de ser «borradores». Dónde se ve el número, en la decisión 5. | 205, 235 |

## 3. Datos

Todo lo que la app guarda, campo por campo, con el nombre que tiene en el formulario. Ningún dato de los de hoy se pierde.

| N.º | Lo que ves hoy (versión 1) | Dónde está | En la versión 2 | Línea del encargo |
|---|---|---|---|---|
| D01 | De cada cosa guardada (no se ve): su identificador, cuándo se creó, cuándo cambió por última vez y, si está en la papelera, desde cuándo | Interno; se nota en «añadido el…» y «borrado el…» | **Igual.** Cómo se guardan los datos se conserva. | 87 |
| D02 | Término · «Término» (su nombre) | «Añadir definición», «Editar término» | **Cambia.** Se guarda igual, pero pasa a ser una palabra o expresión de la Biblia, con sus versículos. Los términos que ya tengas de la versión 1 siguen ahí, en el grupo «Sin versículo», hasta que les pongas uno. | 50, 91, 102, 108 |
| D03 | Término · «Variantes (una por línea)»; en la ficha, «También: …» | «Editar término»; ficha | **Igual.** Como en la versión 1: otras grafías del mismo término, que sirven para encontrarlo en el buscador (no afectan al localizador). | 51 |
| D04 | Autor · «Autor (persona u organización)» / «Nombre (tal como quieres verlo)» | «Añadir definición», «Editar autor u organización», «Editar obra» | **Igual.** Sigue siendo obligatorio para que una definición esté documentada. Los de la biblioteca se crean solos y llevan la marca «de la biblioteca». | 87, 203, 221 |
| D05 | Autor · «¿Es una persona o una organización?» («Persona» / «Organización») | «Añadir definición», «Editar autor u organización» | **Igual.** Sigue («autor (persona u organización)»). | 87, 203 |
| D06 | Autor · «Tipos (puedes marcar varios)»: Papa, Santo/a, Beato/a, Doctor/a de la Iglesia, Padre de la Iglesia, Concilio, Magisterio, Dicasterio, Conferencia episcopal, Obispo, Fundador/a, Místico/a, Teólogo/a, Orden religiosa, Organización; y «Otro tipo (se añadirá a la lista)» | «Añadir definición», «Editar autor u organización» | **Igual.** Sigue: es lo que usa el filtro «Tipo de autor». | 87, 94 |
| D07 | Autor · «Fechas de vida o pontificado (opcional)» | «Editar autor u organización»; página de autor | **Igual.** El encargo no lo nombra: sigue valiendo y el dato se conserva. | 85, 87 |
| D08 | Obra · «Obra» / «Título» | «Añadir definición», «Editar obra» | **Cambia.** Solo cambia la palabra: «documento». Los datos guardados no cambian. | 58 |
| D09 | Obra · su autor | «Añadir definición», «Editar obra» | **Igual.** Sigue. | 87, 203 |
| D10 | Obra · «Promulgado por» | «Añadir definición» → «Más datos de la obra (opcional)»; «Editar obra» | **Igual.** Sigue: de ahí sale «documentos que promulgó» en la página de autor. | 87, 384 |
| D11 | Obra · «Tipo de documento» (Encíclica, Exhortación apostólica, Carta apostólica, Constitución, Decreto, Declaración, Catecismo, Código, Audiencia general, Homilía, Mensaje, Regla, Tratado, Sermón, Carta, Obra mística, Libro, Diccionario, Otro; o el que escribas) | «Añadir definición», «Editar obra» | **Igual.** Sigue siendo obligatorio («documento con su tipo») y es lo que usa el filtro «Tipo de documento». | 87, 94, 203 |
| D12 | Obra · «Fecha del texto», con su «Precisión»: «Día exacto», «Mes y año», «Año», «Intervalo de años», «Antes de un año», «Después de un año», «Siglo» o «Desconocida (a propósito)»; casillas «a. C.» y «Aproximada (c.)» | «Añadir definición», «Editar obra» | **Igual.** Igual. Nuevo: en los documentos de la biblioteca vale la fecha de la lista oficial o la de la tabla que apruebes; si no figura, queda «fecha por confirmar» y la app no inventa ninguna. | 96, 206 |
| D13 | Obra · «¿De dónde sale esa fecha? (opcional)» | «Añadir definición», «Editar obra» | **Igual.** El encargo no lo nombra: sigue valiendo y el dato se conserva. | 85, 87 |
| D14 | Obra · «Idioma original» | «Añadir definición» → «Más datos de la obra (opcional)»; «Editar obra» | **Igual.** El encargo no lo nombra: sigue valiendo y el dato se conserva. | 85, 87 |
| D15 | Obra · «Enlace general de la obra (opcional)» | «Añadir definición», «Editar obra» | **Igual.** Sigue. Una definición citada de una edición impresa no pasa a mostrar el enlace del documento de la biblioteca como si la hubieras consultado allí. | 87, 203, 221 |
| D16 | Edición · a qué obra pertenece | «Añadir definición», «Editar edición» | **Igual.** La edición identificada sigue como en la versión 1. | 87, 203 |
| D17 | Edición · «Título de la edición (si difiere)» | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D18 | Edición · «Traductor» | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D19 | Edición · «Editorial» | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D20 | Edición · «Lugar» | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D21 | Edición · «Año de la edición» | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D22 | Edición · «Otros datos» (número de edición, tomo…) | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D23 | Edición · «Enlace de la edición (opcional)» | «Añadir definición», «Editar edición» | **Igual.** Como en la versión 1. | 87, 203 |
| D24 | Definición · a qué término pertenece (uno solo) | «Añadir definición» | **Cambia.** Una definición podrá pertenecer a varios términos de la misma familia: es una sola, no se copia, y si la corriges cambia en todos. | 96, 104 |
| D25 | Definición · «Acepción (opcional)» | «Añadir definición»; etiqueta en la tarjeta | **Igual.** Sigue («Preferida» se marca por término y acepción). | 87, 104 |
| D26 | Definición · de qué obra sale | «Añadir definición» | **Igual.** Sigue (se llamará «documento»). Nuevo: puede quedar enlazada a un documento y a un lugar de la biblioteca. | 58, 87, 219 |
| D27 | Definición · «Edición o traducción que usaste» («No indicar edición», una ya registrada o «Añadir la edición que usé») | «Añadir definición» → «Dónde consultarla» | **Igual.** Como en la versión 1. | 87, 203 |
| D28 | Definición · «Cita literal» | «Añadir definición» | **Igual.** Sigue siendo literal (cortes con «[…]», añadidos entre corchetes). Nuevo: se limpia lo que arrastra un PDF sin cambiar ninguna palabra, y se coteja sola con la biblioteca. | 87, 207, 208, 512 |
| D29 | Definición · «Texto en el idioma original (opcional)» | «Añadir definición» → «Más datos» | **Igual.** El encargo no lo nombra: sigue valiendo y el dato se conserva. | 85, 87 |
| D30 | Definición · «Localización exacta» | «Añadir definición» | **Igual.** Sigue siendo obligatoria. Nuevo: si la cita abarca varios lugares seguidos, la localización es el intervalo («párrafos 5–6»). | 87, 203, 211 |
| D31 | Definición · «Página» | «Añadir definición» | **Igual.** Como en la versión 1 (con la edición identificada). | 87, 203 |
| D32 | Definición · «Fecha propia de esta cita (opcional)» | «Añadir definición» → «Más datos» | **Igual.** Sigue, con su precisión; nunca se muestra un año exacto que no hayas introducido. | 87, 206 |
| D33 | Definición · «Clase»: «Definición formal», «Enseñanza o descripción» o «Sin clasificar» | «Añadir definición»; etiqueta en la tarjeta | **Igual.** Sigue: sale en la tarjeta y en el filtro «Clase». | 87, 94, 243 |
| D34 | Definición · «Enlace concreto de la cita» (si falta, vale el de la edición o el de la obra) | «Añadir definición» → «Dónde consultarla» | **Igual.** Sigue («una dirección que lleve al texto citado»). | 87, 203 |
| D35 | Definición · «Fecha de consulta» (por defecto, hoy) | «Añadir definición» → «Dónde consultarla» | **Cambia.** En las citas que salen de la biblioteca será el día en que el programa lector leyó la página, no el día en que la guardas. Se arregla además que pueda quedar con un día en que el enlace aún no estaba puesto. | 96, 203, 501 |
| D36 | Definición · «Tomada de (si es de segunda mano)» | «Añadir definición» → «Dónde consultarla» | **Igual.** Sigue: no puede marcarse como verificada hasta cotejarla en el original. | 87, 216 |
| D37 | Definición · «Estado de verificación»: «Sin verificar», «Por cotejar» o «Verificada» | «Añadir definición» → «Verificación»; etiqueta en la tarjeta | **Cambia.** Los tres estados siguen. Nuevo: si el documento está en la biblioteca, la app la coteja sola, y la ficha distingue «verificada por cotejo automático» de «verificada por mí». Al pasar de la versión 1 no se cambia el estado de ninguna. | 96, 212, 214, 215, 217 |
| D38 | Definición · «Fecha del cotejo» | «Añadir definición» → «Verificación» (al marcar «Verificada») | **Igual.** Sigue siendo obligatoria para «Verificada». Se arregla que pueda quedar una fecha anterior al último cambio de la cita. | 87, 217, 500 |
| D39 | Definición · «Cotejada con» | «Añadir definición» → «Verificación»; «Ver fuente completa» | **Cambia.** Sigue siendo obligatoria para «Verificada», pero solo se mostrará cuando el estado sea «Verificada» (hoy se ve aunque esté «Por cotejar»). | 217, 500 |
| D40 | Definición · «Nota de verificación (opcional)» | «Añadir definición» → «Verificación» | **Igual.** El encargo no lo nombra: sigue valiendo y el dato se conserva. | 85, 87 |
| D41 | Definición · «Mi nota (opcional)» (nunca se copia con la cita) | «Añadir definición» → «Más datos»; «Ver fuente completa» | **Igual.** Sigue, separada, y nunca se incluye al copiar la cita. | 87, 207 |
| D42 | Definición · «Preferida para este término (y acepción)» (como mucho una; al marcar otra, la anterior deja de serlo) | «Añadir definición» → «Más datos»; etiqueta «★ Preferida» | **Cambia.** Sigue siendo por término y acepción, pero como una definición podrá ser de varios términos, podrá ser la preferida de uno («testigo») y no de otro («testigos»). | 104 |
| D43 | La señal que queda al vaciar la papelera, para que una copia antigua no resucite lo borrado (en el resumen de una copia: «N marcas de borrado») | Interno; se nombra al elegir una copia para importar | **Igual.** El dato se conserva. La expresión «marcas de borrado» desaparece de los mensajes. | 87, 514 |
| D44 | Tus listas de tipos de autor y de tipos de documento (las de serie más lo que añadas) | Interno; se ven al elegir tipos | **Igual.** Se conservan y viajan en tus copias, como hoy. | 87, 94 |
| D45 | Lo que la app anota para sí en el aparato: último cambio («Último cambio: …»), primer cambio, última copia («Última copia: …»), qué llevaba esa copia, última importación («Última importación: …») y varios contadores internos | Ajustes → «Copias de seguridad», «Instantáneas» y «Acerca de» | **Igual.** Se conserva. «Vaciar el glosario» no toca estos ajustes. | 87, 256 |
| D46 | Las instantáneas (las 3 últimas): cuándo se guardó cada una, por qué, con qué versión y todos tus datos de ese momento | Ajustes → «Instantáneas» | **Igual.** Se conservan. «Vaciar el glosario» guarda una antes y no borra las que haya. Nuevo: la app te dice cuánto ocupan las tres. | 87, 256, 318 |
| D47 | Lo escrito a medias en un formulario (se anota en el aparato para no perderlo si la app se recarga) | «Añadir definición» y pantallas «Editar…» | **Igual.** Se conserva. (El versículo que pegues en el recuadro de paso de la versión 2 no se anotará aquí.) | 87, 106 |
| D48 | El archivo de copia «glosario-AAAA-MM-DD.json» (al enviarlo, .txt si el aparato no admite el otro): todos tus datos, tus listas de tipos, la fecha y la versión de la app | Ajustes → «Copias de seguridad» | **Igual.** Las copias se conservan. En la versión 2 llevarán además lo nuevo (tus decisiones sobre términos y lugares, los enlaces con la biblioteca…). | 87, 113, 219 |
| D49 | Los 4 ejemplos de «obediencia», si los cargaste en algún aparato | Donde los hayas cargado | **Igual.** Se quedan en ese aparato hasta que tú los borres (la app nueva ya no los trae ni los ofrece). | 11, 89 |
| D50 | El almacén de la app en el navegador (se llama «glosario-espiritual»; guarda términos, autores, obras, ediciones, definiciones, señales de borrado y ajustes) | Interno | **Igual.** Cómo se guardan los datos se conserva; lo que ya tienes sigue ahí después de actualizar. | 11, 87 |
| D51 | Lo que la app calcula y no guarda: si una definición está documentada o es borrador y qué le falta; qué fecha y qué enlace se muestran; la dirección de cada término (#/termino/…) | Ficha, Borradores, tarjetas | **Igual.** Las reglas de documentación siguen valiendo palabra por palabra, salvo lo marcado como nuevo. | 201, 203, 204 |

## 4. Acciones

Lo que puedes hacer con un botón (y lo que la app hace sola).

| N.º | Lo que ves hoy (versión 1) | Dónde está | En la versión 2 | Línea del encargo |
|---|---|---|---|---|
| A01 | «Guardar» una definición (si le falta algo, no se guarda y dice qué falta) | «Añadir definición», «Editar definición» | **Cambia.** Sigue. Nuevo: avisa si esa cita ya está guardada (y, si está en otro término de la familia, ofrece enlazarla); pregunta con casillas a qué términos de la familia pertenece; y la coteja sola si el documento está en la biblioteca. Se arregla que la tecla «Ir» o Intro intente guardar el formulario a medias. | 104, 213, 219, 502, 503 |
| A02 | «Guardar como borrador» | «Añadir definición», «Editar definición» | **Igual.** Si falta algo, se guarda como borrador y no sale en la ficha. | 204 |
| A03 | «Cancelar» (pregunta «¿Descartar lo escrito?») | «Añadir definición», «Editar definición» y pantallas «Editar…» | **Igual.** No lo toca el encargo: sigue valiendo. | 85 |
| A04 | Crear sobre la marcha el término, el autor, la obra y la edición al escribir un nombre nuevo («Se creará el término nuevo…», «Se creará la obra nueva…») | «Añadir definición» | **Cambia.** Sigue en el formulario completo. Se arregla que se dupliquen por una tilde, una errata, las mayúsculas o un carácter invisible. Los autores y documentos de la biblioteca se crean solos. | 219, 221, 502 |
| A05 | Elegir entre obras con el mismo título («Hay varias obras con ese título: ¿cuál es?», «Es otra obra con el mismo título», «Usar la obra ya registrada con este título») | «Añadir definición» | **Igual.** Igual, diciendo «documento». | 58, 85 |
| A06 | «Borrar» una definición («¿Mandar esta definición a la papelera?»), avisando si es la última documentada del término | Tarjeta de la definición; Borradores | **Cambia.** El aviso sigue. Cambia su texto: hoy dice que el término «pasará a Borradores», y en la versión 2 ya no es así (queda «sin definir» o «solo borradores»). | 204, 205 |
| A07 | «Copiar o compartir»: «Copiar» y, si el aparato lo permite, «Compartir»; «Mi nota» nunca va | Tarjeta de la definición | **Igual.** Se mantiene, breve o completa. Nuevo: una cita de una meditación diaria que sea crónica de L'Osservatore Romano lleva esa marca también al copiarla, y la primera vez que compartas la app recuerda de quién son los textos. | 207, 216, 223, 249 |
| A08 | Abrir el enlace de la fuente en otra pestaña, sin decirle a esa web desde dónde llegas | «Ver fuente completa» → «Enlace» | **Igual.** Igual. Nuevo: el botón «Abrir en la web oficial» junto a las definiciones de la biblioteca. | 212, 223 |
| A09 | «Editar término» → «Guardar», «Cancelar» y «Mandar a la papelera» (se lleva sus definiciones; al restaurarlo, vuelven) | Ficha → «Editar término» | **Cambia.** La papelera se conserva. Como una definición podrá ser de varios términos, con el término se van solo las que no tengan otro término fuera de la papelera; las compartidas siguen en los demás y, si restauras el término, vuelve a tenerlas. | 87, 104, 315 |
| A10 | «Editar autor» → «Guardar», «Cancelar», «Mandar a la papelera» | Página de autor | **Igual.** Igual. Si un autor de la biblioteca está en la papelera cuando hace falta, se restaura con aviso. | 87, 221 |
| A11 | «Editar obra» → «Guardar», «Cancelar», «Mandar a la papelera» (con sus ediciones sin usar) | «Añadir definición» → «Editar los datos de la obra» | **Igual.** Igual, diciendo «documento». | 58, 87 |
| A12 | «Editar edición» → «Guardar», «Cancelar», «Mandar a la papelera» | «Editar obra» → «Ediciones de esta obra» | **Igual.** Igual. | 87, 203 |
| A13 | «Restaurar» algo de la papelera (vuelve también lo que necesita: su término, su obra…) | Papelera | **Igual.** La papelera se conserva. | 87, 254 |
| A14 | «Vaciar la papelera» («¿Vaciar la papelera?»: se borra definitivamente) | Papelera | **Igual.** La papelera se conserva. | 87, 254 |
| A15 | «Descargar copia» | Ajustes → «Copias de seguridad»; recordatorio de copia; aviso de datos borrados | **Cambia.** Se conserva. Cambia lo que dice después: te pide comprobar que el archivo está en tu carpeta de descargas y te ofrece «Comprobar la copia» (eliges el archivo y la app dice si está completo, sin cambiar nada). Dice además hace cuántos días fue la última. | 87, 254, 510 |
| A16 | «Enviar o guardar en Archivos» | Junto a «Descargar copia», si el aparato lo permite | **Igual.** Se conserva. | 87, 256 |
| A17 | «Elegir archivo de copia…» y ver lo que contiene antes de cambiar nada | Ajustes → «Importar una copia» | **Cambia.** Se conserva. Antes de aceptar dirá con nombres qué va a cambiar de lo tuyo, y una copia vieja o vacía no se verá igual que una buena. Sin palabras técnicas («JSON», «registros», «marcas de borrado»). | 87, 509, 514 |
| A18 | «Fusionar con mis datos» (de cada cosa se queda el cambio más reciente, sin duplicar ni resucitar lo borrado) | Ajustes → «Importar una copia» | **Cambia.** Se conserva, con una regla más: lo que la app escribe sola nunca gana a lo que tú cambiaste a mano. | 87, 96, 221 |
| A19 | «Reemplazar mis datos» («¿Reemplazar todos tus datos?», con «Descargar copia de lo actual») | Ajustes → «Importar una copia» | **Igual.** Se conserva (y es como funcionará «Vaciar el glosario»: reemplazar por un glosario vacío). | 87, 256, 509 |
| A20 | Informe de la importación («Fusión terminada: …», «Datos reemplazados por los de la copia.») | Ajustes → «Importar una copia» | **Cambia.** Se conserva. Se arregla que el informe viejo siga en pantalla tras «Deshacer» o «Restaurar», y deja de decir «registros». | 87, 504, 514 |
| A21 | «Deshacer la última importación» | Ajustes → «Instantáneas» | **Igual.** Se conserva. | 87 |
| A22 | «Restaurar» una instantánea («¿Restaurar esta instantánea?») | Ajustes → «Instantáneas» | **Igual.** Se conserva (con ella se recupera también lo de antes de «Vaciar el glosario»). | 87, 256 |
| A23 | Instantánea automática antes de importar, de deshacer, de restaurar o de actualizar la estructura de los datos | Sola; se ven en Ajustes → «Instantáneas» | **Igual.** Se conserva; además se guardará una antes de «Vaciar el glosario». | 87, 256 |
| A24 | «Pedir al navegador que los conserve» (y la app lo pide sola tras el primer guardado) | Ajustes → «Protección de tus datos» | **Igual.** Es una de las funciones que protegen tus datos: se conserva. Dónde queda, en la decisión 2. | 11, 87 |
| A25 | Posibles duplicados → «Unir» («¿Unir estos duplicados?»): el que se queda recibe lo de los otros, y los otros van a la papelera | Ajustes → «Posibles duplicados» | **Cambia.** Se conserva. Nuevo: se detectan también los que solo se diferencian por una tilde, una errata, las mayúsculas o un carácter invisible; si uno es de la biblioteca, ese es el que queda y recibe tus correcciones. La barrera que impide que una cita sin enlace herede el enlace de otro documento sigue valiendo. | 87, 220, 221, 254, 502 |
| A26 | «Cargar ejemplos» | Inicio (vacío) y Ajustes → «Ejemplos» | **Retirado.** Desaparece de la app, con los 4 ejemplos. Lo que ya tengas cargado se queda hasta que lo borres. | 89, 384 |
| A27 | «Instalar» | Aviso de instalación; «Cómo instalar» | **Igual.** La instalación se conserva. | 87, 261 |
| A28 | «Actualizar» cuando hay una versión nueva (nunca recarga con un formulario a medias) | Aviso «Hay una versión nueva» | **Igual.** Se conserva (en la versión 2, tener un versículo escrito en el recuadro de paso también cuenta como formulario a medias). | 87, 106, 384 |
| A29 | «Recargar» cuando hay un problema con el almacenamiento | Aviso de arriba | **Igual.** Forma parte de cómo se guardan los datos, que se conserva. | 87 |
| A30 | Lo que escribes en un formulario se anota solo; al volver: «Se recuperó lo que estabas escribiendo la última vez.» y «Descartar lo recuperado» | «Añadir definición» y pantallas «Editar…» | **Igual.** Se conserva. | 87, 106 |
| A31 | Arreglo automático de datos incompletos al importar o restaurar (lo cuenta en «Avisos:») | Ajustes, tras importar o restaurar | **Igual.** Forma parte de las copias, que se conservan. | 87 |
| A32 | En Borradores: «Completar» y «Borrar» | Borradores | **Igual.** «Borradores» sigue para las definiciones a las que les falta algún dato. | 204, 205 |
| A33 | En Borradores: «Añadir definición» junto a cada término sin definiciones | Borradores → «Términos sin definiciones documentadas» | **Cambia.** Se muda con esos términos a «Biblia» y a la lista de pendientes «Términos sin definir». | 205, 235 |
| A34 | Abrir un término por su dirección (#/termino/…), también con un autor ya elegido (…?autor=…) | Dirección de la página; resultados del buscador | **Cambia.** La dirección de la app se conserva. Lo que se elige en la ficha pasa a ser una fuente o un Papa; recomiendo que una dirección antigua con autor siga abriendo la ficha (como hoy cuando el autor no vale: «Se muestran todas»). | 87, 241 |

## 5. Avisos

Lo que la app te dice sin que se lo pidas.

| N.º | Lo que ves hoy (versión 1) | Dónde está | En la versión 2 | Línea del encargo |
|---|---|---|---|---|
| V01 | «Hay una versión nueva — Actualizar»; con un formulario a medias: «Primero guarda o cancela el formulario: la app se actualizará sola al salir de él.»; «Actualizando…» | Arriba, en todas las pantallas | **Igual.** Se conserva. | 87, 106, 384 |
| V02 | Recordatorio de copia: «Haz una copia de tus datos.» (si hay cambios sin copiar y han pasado 7 días), con los botones de copia y «Ahora no» | Arriba, en todas las pantallas | **Igual.** Se conserva; dirá además hace cuántos días fue la última copia. | 87, 510 |
| V03 | Aviso de instalación: «Instálala antes de guardar datos reales.» con «Instalar» y «Cómo instalar»; plegado: «Aquí la usas en el navegador, sin instalar: tus datos pueden borrarse.»; tras instalar: «App instalada. Ábrela desde su icono…» | Arriba, en todas las pantallas (solo sin instalar) | **Igual.** La instalación y sus avisos se conservan. | 87 |
| V04 | Datos borrados fuera de la app: «Los datos guardados en este navegador se han borrado o sustituido fuera de esta ventana… haz una copia ahora…», con los botones de copia, «Recargar» y la pregunta «¿Recargar sin guardar una copia?» | Arriba, en todas las pantallas | **Igual.** Es una de las funciones que protegen tus datos: se conserva. | 11, 87 |
| V05 | «Se perdió la conexión con el almacenamiento del navegador. Pulsa «Recargar»…» | Arriba, en todas las pantallas | **Igual.** Se conserva. | 87 |
| V06 | «La app se actualizó en otra pestaña o ventana. Recarga esta para seguir…» | Arriba, en todas las pantallas | **Igual.** Se conserva. | 87 |
| V07 | «Versión de prueba: aún no guardes datos reales» (hoy apagado: lo enciende quien publica) | Arriba, en todas las pantallas | **Igual.** El encargo no lo nombra: el aviso sigue existiendo, apagado. | 85 |
| V08 | Estado sin conexión: «Lista para usar sin conexión», «Ábrela una vez con internet para prepararla», «Este navegador no deja prepararla…» o «Uso sin conexión desactivado temporalmente…» | Inicio, Ajustes y «Cómo instalar» | **Rediseñado.** El uso sin conexión se conserva; el sitio donde se ve se rediseña con el resto. | 87, 93 |
| V09 | Mensajes breves que salen abajo tras cada acción («Definición guardada.», «Cambios guardados.», «Restaurado.»…), con «×» para cerrarlos; los de error no se cierran solos | Abajo, en todas las pantallas | **Rediseñado.** Hacen lo mismo, con el aspecto nuevo y sin palabras técnicas. | 93, 267, 514 |
| V10 | «Los datos cambiaron en otra pestaña o ventana. Al guardar se tendrán en cuenta.» y «Mientras se guardaba, los datos cambiaron en otra pestaña o ventana, así que no se guardó nada…» | Mensaje breve | **Igual.** Forma parte de cómo se guardan los datos. | 87 |
| V11 | «No queda espacio en este dispositivo para guardar. Libera espacio y vuelve a intentarlo.» | Mensaje breve | **Igual.** Forma parte de cómo se guardan los datos. | 87 |
| V12 | «Tus datos los guardó una versión más nueva de la app. Para no estropearlos, esta versión no los abre…» | Al abrir la app | **Igual.** Forma parte de cómo se guardan los datos. | 87 |
| V13 | «Error inesperado: …» | Mensaje breve | **Rediseñado.** Sigue avisando; los mensajes deben ir en español llano y sin palabras técnicas. | 270, 514 |
| V14 | Al guardar con datos sin completar: «No se guardó: faltan datos para que esté documentada» (con la lista y «usa «Guardar como borrador»») o «No se guardó: revisa estos datos» | «Añadir definición», «Editar definición» | **Cambia.** Lo que falta se verá en vivo, mientras escribes, y cada error llevará al dato que falta. | 234, 508 |
| V15 | Pistas del formulario: «Para que salga en la ficha necesita: término, obra con su autor y tipo, cita literal, localización, fecha y dónde consultarla.», «Sin autor, la definición quedará en Borradores.» | «Añadir definición» | **Igual.** Las reglas son las mismas (donde dice «obra» dirá «documento»). | 58, 203, 204 |
| V16 | Aviso de segunda mano: «Una cita tomada de segunda mano no puede marcarse como verificada hasta cotejarla en el original.» | «Añadir definición» | **Igual.** La regla sigue. | 216 |
| V17 | En la ficha: «(Autor) no tiene definiciones documentadas de «(término)». Se muestran todas.» | Ficha del término | **Cambia.** Se adapta al selector nuevo, por fuente y por Papa. | 241 |
| V18 | En la ficha: «Hay N borradores de este término sin completar: ver Borradores.» | Ficha del término | **Igual.** Los borradores siguen sin mostrarse en la ficha; el aviso sigue. | 110, 204 |
| V19 | En la ficha: «Ninguna definición cumple estos filtros.» con «Quitar filtros» | Ficha del término | **Igual.** Los filtros siguen como están. | 94 |
| V20 | En Borradores: «Definiciones guardadas a las que les falta algún dato…», «Para estar documentada:» y la lista de lo que falta | Borradores | **Igual.** La regla sigue: se guarda como borrador «indicando qué falta». | 204 |
| V21 | La etiqueta «sin definiciones documentadas» y «(término) no sale en el índice A–Z hasta que tenga al menos una definición documentada.» | Borradores y buscador | **Cambia.** Se sustituye por las palabras nuevas («sin definir», «solo borradores»). La regla del índice A–Z sigue (con el interruptor nuevo para ver también los que faltan). | 110, 205 |
| V22 | Tras descargar o enviar la copia: «Copia descargada: glosario-….json. Guárdala en un lugar de confianza (no va cifrada).»; «Copia enviada o guardada: …»; «…mientras se hacía se guardaron cambios… haz otra.» | Mensaje breve | **Cambia.** La app dirá solo lo que sabe: tras «Descargar copia» te pedirá comprobar que el archivo está en tu carpeta de descargas y ofrecerá «Comprobar la copia». | 510 |
| V23 | «Última copia: (fecha). Hay cambios posteriores a esa copia.» / «No hay cambios desde entonces.» / «Aún no has hecho ninguna copia…» | Ajustes → «Copias de seguridad» | **Cambia.** Dirá además hace cuántos días fue la última. | 510 |
| V24 | «Tus datos se guardan solo en este dispositivo, en este navegador. No hay cuentas ni nube.» y «La copia es un archivo de texto sin cifrar…» | Ajustes | **Igual.** Sigue siendo así: tus datos, solo en tus dispositivos, con copias que haces tú. | 17 |
| V25 | Protección: «El navegador ha aceptado conservar los datos de esta app…» / «El navegador no se ha comprometido a conservar los datos…»; «Espacio usado por la app y tus datos: unos …» | Ajustes → «Protección de tus datos» | **Igual.** Se conserva. Dónde queda, en la decisión 2. | 11, 87 |
| V26 | Al importar: «Importando…», «La copia no cambiaba nada.», «Copia fusionada con tus datos.», «No se importó nada…» y «Hay N grupos de posibles duplicados: revísalos más abajo.» | Ajustes → «Importar una copia» | **Igual.** Las copias se conservan. | 87 |
| V27 | «Última importación: «(archivo)», con «Fusionar», el (fecha).» / «No hay ninguna importación que deshacer.» / «Todavía no hay ninguna instantánea.» | Ajustes → «Instantáneas» | **Igual.** Se conserva. | 87 |
| V28 | En duplicados: «Tienen el mismo nombre (las obras, el mismo título y autor)…» / «No se encontraron posibles duplicados.»; y, al unir, por qué no se puede o qué dejaría de estar documentado | Ajustes → «Posibles duplicados» | **Igual.** Se conserva (diciendo «documentos»). | 58, 87, 221, 254 |
| V29 | Tras «Instalar»: «Instalando la app. Después, ábrela desde su icono.», «No se instaló…», «Este navegador ya no ofrece instalarla desde aquí…» | Mensaje breve | **Igual.** La instalación y sus avisos se conservan. | 87 |
| V30 | Mensajes de «Cargar ejemplos» («Ejemplos cargados: …», «Ya tenías todos los ejemplos…») y su explicación («Carga 4 definiciones reales de «obediencia»…») | Inicio (vacío) y Ajustes → «Ejemplos» | **Retirado.** Se van con «Cargar ejemplos». | 89 |
| V31 | Si lo que editabas ya no existe: «Lo que estabas escribiendo aquí no se ha perdido: sigue anotado en este dispositivo…» (y sus variantes) | «No encontrado» y «Definición no encontrada» | **Igual.** Se conserva. | 87 |
| V32 | «Esta app necesita JavaScript para funcionar.» | Si el navegador lo tiene apagado | **Igual.** El encargo no lo nombra: sigue valiendo. | 85 |
| V33 | En la papelera: «Lo que borras queda aquí hasta que vacías la papelera. Al restaurar algo, vuelve también lo que necesita…» / «La papelera está vacía.» | Papelera | **Igual.** La papelera se conserva. | 87 |

## 6. Ajustes

La versión 1 casi no tiene ajustes que puedas tocar. Apunto también lo que la app recuerda sola y los valores fijos.

| N.º | Lo que ves hoy (versión 1) | Dónde está | En la versión 2 | Línea del encargo |
|---|---|---|---|---|
| J01 | La pantalla «Ajustes» de la versión 1 no tiene ningún interruptor: es donde se cuidan los datos | Ajustes | **Cambia.** En la versión 2, «Ajustes» (dentro de «Más») tendrá ajustes de verdad: claro, oscuro o automático; tamaño de letra; y atajos de teclado en el computador. | 259, 266 |
| J02 | Claro u oscuro: hoy lo decide solo el aparato (sin ajuste) | Toda la app | **Cambia.** Podrás elegir: claro, oscuro o automático. | 259 |
| J03 | La lista de tipos de autor crece cuando escribes uno en «Otro tipo (se añadirá a la lista)» | «Editar autor u organización» | **Igual.** El encargo no lo toca: sigue valiendo. | 85, 94 |
| J04 | La lista de tipos de documento crece cuando guardas uno nuevo en «Editar obra» | «Editar obra» | **Igual.** El encargo no lo toca: sigue valiendo. | 85, 94 |
| J05 | «Plegar aviso» se recuerda en ese navegador; vuelve a desplegarse si pasan 7 días sin copia, y no se puede plegar si el navegador permite instalar | Aviso de instalación | **Igual.** La instalación y sus avisos se conservan. | 87 |
| J06 | «Ahora no» esconde el recordatorio de copia 24 horas (se recuerda en ese navegador) | Recordatorio de copia | **Igual.** Se conserva. | 87 |
| J07 | El recordatorio de copia sale a los 7 días con cambios sin copiar | Recordatorio de copia | **Igual.** Se conserva. | 87 |
| J08 | Se guardan las 3 últimas instantáneas | Ajustes → «Instantáneas» | **Igual.** Se conserva. | 87 |
| J09 | Al volver a Inicio se recuerda la última búsqueda (mientras la app siga abierta) | Inicio | **Igual.** Va en la línea de «volver atrás conserva el sitio donde estaba». | 85, 266 |
| J10 | Los filtros y el orden se recuerdan mientras sigas en el mismo término | Ficha del término | **Igual.** Va en la línea de «volver atrás conserva el sitio donde estaba». | 85, 94, 266 |
| J11 | Una copia para importar puede ser .json o .txt y pesar como mucho 50 MB | Ajustes → «Importar una copia» | **Igual.** Se conserva (el texto dejará de decir «.json»: sin palabras técnicas). | 87, 514 |
| J12 | La app mira si hay versión nueva cada hora mientras está abierta (y al volver a ella, como mucho cada 5 minutos) | Sola | **Igual.** Se conserva. | 87 |
| J13 | «Glosario espiritual, versión 1.0.0.» y «Último cambio: …» | Ajustes → «Acerca de» | **Igual.** Se sigue viendo qué versión tienes. Dónde queda, en la decisión 2 (y el nombre, en la decisión 1). | 85 |
| J14 | Lo decide quien publica, no tú: el interruptor de emergencia que quita el uso sin conexión sin tocar los datos | No se ve en la app | **Igual.** El uso sin conexión y la publicación se conservan. | 87 |
| J15 | Lo decide quien publica, no tú: la dirección de la app | No se ve en la app | **Igual.** La dirección de la app se conserva. | 87 |

## Lo que te pido decidir

Son cinco cosas: cuatro que el encargo no decide y una confirmación, la 5. En cada una va mi recomendación; si te parece bien, basta con que digas «de acuerdo».

1. **¿La app sigue llamándose «Glosario espiritual» (y «Glosario» bajo el icono)?** El encargo no nombra la app en ninguna línea (lo he buscado en las 514). *Recomiendo:* Llamarla «Glosario bíblico». Bajo el icono sigue poniendo «Glosario». *Motivo:* Dice mejor lo que va a ser: palabras de la Biblia. Tus datos no se tocan (por dentro, su almacén conserva el nombre de siempre) y no hay que instalarla otra vez. Las maquetas del diseño ya llevan ese nombre; si prefieres el de hoy, se cambia en un momento. (Elementos: P01, J13.)
2. **¿Dónde va cada bloque de la pantalla «Ajustes» de hoy?** El encargo crea «Más» → Fuentes, Copias, Borradores, Papelera, Ajustes y Ayuda, pone «Vaciar el glosario» en «Copias» y quita «Ejemplos», pero no reparte el resto. *Recomiendo:* En «Copias»: «Tus datos», las copias, «Importar una copia», «Protección de tus datos», «Instantáneas» y «Posibles duplicados». En «Ajustes»: «Instalar y usar sin conexión» (con «Cómo instalar») y «Acerca de», junto a lo nuevo (claro u oscuro, tamaño de letra y el plazo del aviso de biblioteca antigua). *Motivo:* No se pierde nada y todo lo que protege tus datos queda en un mismo sitio. (Elementos: P10, P17, A24, V25, J13.)
3. **En la ficha, ¿cómo quieres el selector «Orden»?** El encargo mantiene el orden por fecha y el inverso de la versión 1 (línea 384), y a la vez dice que en «Todas» van primero las fuentes de tu lista, en su orden (línea 242). No dice cómo conviven. *Recomiendo:* Tres opciones: «Por fuente» (la nueva, puesta al principio), «De la más antigua a la más reciente» y «De la más reciente a la más antigua». *Motivo:* No se quita nada de lo que tienes y se cumplen las dos líneas del encargo. (Elementos: F09.)
4. **En el buscador, ¿dónde salen los términos que aún no tienen definición?** Hoy salen en el grupo «Borradores». En la versión 2 dejan de ser «borradores» (línea 205), pero el encargo no dice en qué grupo del buscador salen. *Recomiendo:* En el grupo «Términos», con su dato a la vista («sin definir» o «solo borradores»). *Motivo:* Es como el encargo manda enseñarlos en el resto de la app. (Elementos: F06.)
5. **Confírmame tres cambios de sitio que deduzco del encargo (no los dice con estas palabras).** La barra nueva tiene cinco destinos fijos (línea 266) e Inicio ya no lista el índice (línea 238). *Recomiendo:* (a) El índice A–Z pasa de Inicio a «Glosario». (b) «Añadir» sale de la barra y queda como botón «Añadir definición» en Inicio, en «Glosario» y en cada ficha. (c) El número de borradores deja de verse en la barra y se ve en los pendientes de Inicio y junto a «Borradores», dentro de «Más». *Motivo:* Es la lectura más directa de las líneas 238 y 266, y no quita ninguna función. (Elementos: P02, P03, F03, F28.)

Y una confirmación general: que todo lo marcado «igual», «rediseñado» y «cambia» en las tablas queda como digo.

## Qué he comprobado y qué no

- **Medido aquí:** he leído el código de la app (versión 1.0.0) pantalla por pantalla. De cada elemento apunté el archivo y la línea donde está; un programa ha abierto las 405 referencias y ha comprobado que en cada línea está el texto que digo.
- **Medido aquí:** la expresión «Glosario espiritual» no aparece en ninguna línea del encargo (decisión 1).
- **Leído en el encargo:** entero. Cada cosa cita la línea que la decide.
- **Sin comprobar:** no he abierto la app en un navegador ni en ningún aparato; los nombres salen del código, que es de donde los toma la pantalla.
