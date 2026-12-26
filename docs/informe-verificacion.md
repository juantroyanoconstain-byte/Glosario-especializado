# Informe de verificación de los 4 ejemplos sobre «obediencia»

**Recotejo hecho el 17-12-2026, hacia las 17:07 (hora UTC).**

> **Nota del 22-12-2026 (versión 2).** Este informe es de la versión 1. Al empezar la versión 2 solo se ha cambiado su forma: las direcciones de la web de la Santa Sede van escritas de manera que no se puedan pulsar y se ha retirado una frase copiada de uno de sus documentos (encargo nuevo, `docs/prompt-v2-glosario-biblico.md`, secciones 2 y 5). Los resultados del cotejo no cambian.

## Resultado

Las 4 citas **coinciden palabra por palabra** con su fuente. No cambia ninguna palabra: solo el formato.
Por eso las cargué en la app tal como pide el encargo:

- con el estado indicado en el encargo;
- con mi fecha de consulta, el 17-12-2026.

## Cómo lo comprobé

1. Descargué el texto en bruto de cada enlace con `curl`. No guardé las descargas en el repositorio.
2. Pasé el PDF a texto con `pdftotext` (versión 24.02.0).
3. Leí cada página con su codificación real: UTF-8 o ISO-8859-1, la que declara la propia página.
4. Antes de comparar, normalicé solo el formato:
   - uní las palabras partidas a final de línea;
   - igualé los espacios y las comillas;
   - convertí las entidades HTML (`&aacute;` → «á»);
   - quité los números de versículo volados o pegados a la palabra.
5. Busqué la cita entera, letra por letra, en el texto normalizado.
6. No usé herramientas que resumen o recortan el texto.

Los 4 enlaces respondieron sin error (código HTTP 200).

## Detalle por ejemplo

### 1. San Benito de Nursia — *Regla*, cap. V, vv. 1–2

- **Enlace:** https://manquehue.org/wp-content/uploads/sites/8/2023/06/Regla-de-san-Benito-_digital.pdf (en la app va en la edición de 2008, que es la que usa la definición).
- **Fechas de consulta y de cotejo:** según el encargo, se verificó en su fuente el 11-12-2026; la recotejé el 17-12-2026. En la app lleva el 17-12-2026 como «Fecha de consulta» y como «Fecha del cotejo».
- **Resultado:** coincide palabra por palabra.
- **Diferencias de formato:**
  - el número de versículo «2» aparece pegado a la palabra siguiente («2Esta obediencia…»);
  - la frase sigue en la línea siguiente.
- **Datos de la edición que vi en el PDF:**
  - «Tercera Edición 2008»;
  - «Traducción autorizada: G.M.Colombás m.b.»;
  - «García M. Colombás, m.b.»;
  - «Movimiento Apostólico Manquehue»;
  - el capítulo se titula «CAPÍTULO V – LA OBEDIENCIA»;
  - la cita está en la p. 51 del PDF, que lleva impreso al pie el número 53.
- **Estado cargado:** verificada, cotejada con el PDF de la edición de 2008 (p. 51 del PDF).
- **Dudas:** la editorial: dejé la que dice el encargo (lo explico al final, en *Dudas y decisiones*).

### 2. Santo Tomás de Aquino — *Suma Teológica*, II-II, q. 104, a. 2, respondo

- **Enlace:** https://hjg.com.ar/sumat/c/c104.html
- **Fechas de consulta y de cotejo:** según el encargo, se verificó en su fuente el 11-12-2026; la recotejé el 17-12-2026. En la app lleva el 17-12-2026 como «Fecha de consulta». No lleva «Fecha del cotejo» ni «Cotejada con», porque está «Por cotejar»: el recotejo consta en su nota de verificación.
- **Resultado:** coincide palabra por palabra.
- **Diferencias de formato:** solo los saltos de línea dentro de la frase.
- **Ubicación:** la página se titula «Suma Teológica - II-IIae - Cuestión 104». La cita está en el bloque «Respondo» del artículo 2.
- **Estado cargado:** **por cotejar**, como pide el encargo, porque la web no identifica la traducción. Lo explica la nota de verificación.
- **Dudas:**
  - la traducción: la web no dice de quién es, así que queda «Por cotejar» hasta cotejarla con una edición identificada;
  - el tipo de documento de la obra, «Tratado» (lo explico al final);
  - su nota de verificación no menciona la verificación original del 11-12-2026, a diferencia de las otras tres. No la cambié; si quieres que conste, dímelo.

### 3. Iglesia Católica — *Catecismo de la Iglesia Católica*, n. 144

- **Enlace:** `https://www.vatican.va/archive/catechism_sp/p1s1c3a1_sp.html`
- **Fechas de consulta y de cotejo:** según el encargo, se verificó en su fuente el 11-12-2026; la recotejé el 17-12-2026. En la app lleva el 17-12-2026 como «Fecha de consulta» y como «Fecha del cotejo».
- **Resultado:** coincide palabra por palabra.
- **Diferencias de formato:**
  - la página está en ISO-8859-1;
  - los acentos vienen como entidades HTML («est&aacute;»);
  - «ob-audire» va en cursiva.
- **Ubicación:** artículo 1, apartado I («La obediencia de la fe»), número 144.
- **Estado cargado:** verificada, cotejada con ese mismo enlace.
- **Dudas:** ninguna.

### 4. San Juan Pablo II — *Vita consecrata*, n. 91, 2.º párrafo

- **Enlace:** `https://www.vatican.va/content/john-paul-ii/es/apost_exhortations/documents/hf_jp-ii_exh_25031996_vita-consecrata.html`
- **Fechas de consulta y de cotejo:** según el encargo, se verificó en su fuente el 11-12-2026; la recotejé el 17-12-2026. En la app lleva el 17-12-2026 como «Fecha de consulta» y como «Fecha del cotejo».
- **Resultado:** coincide palabra por palabra.
- **Diferencias de formato:** ninguna relevante, más allá de las etiquetas HTML.
- **Fecha del texto:** la página cierra con el lugar y la fecha: Roma, 25 de marzo de 1996 (la frase literal se retiró de este informe en la versión 2).
- **Estado cargado:** verificada, cotejada con ese mismo enlace.
- **Dudas:** la canonización de san Juan Pablo II (27-04-2014), que guardé como nota de fechas del autor (lo explico al final).

## Dudas y decisiones (puedes cambiarlas en la app)

- **Tipo de documento de la *Suma Teológica*.** El encargo no lo indica. Elegí «Tratado», el más cercano de la lista. Se puede cambiar editando la obra.
- **Editorial de la *Regla*.** En la página de créditos del PDF también figura «© Corporación Benedictina de Manquehue». Dejé como editorial «Movimiento Apostólico Manquehue», que es lo que dice el encargo.
- **Canonización de san Juan Pablo II (27-04-2014).** La guardé como nota de fechas del autor. No forma parte de la fecha de la obra.
- **Fechas de consulta y de cotejo.** Las 4 definiciones llevan como «Fecha de consulta» la del recotejo, el 17-12-2026, y las 3 verificadas, también como «Fecha del cotejo». La nota de verificación de esas 3 conserva además la fecha de la verificación original, el 11-12-2026; la de santo Tomás no la menciona (ver su apartado).
