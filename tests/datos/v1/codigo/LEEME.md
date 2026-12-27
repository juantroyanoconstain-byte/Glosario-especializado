# El código de la versión 1.0.0, congelado

Aquí está, tal como se publicó, la parte de la 1.0.0 que decide cómo quedan los datos sin guardarlos: editar, mandar a la papelera, restaurar, vaciar, unir, fusionar y leer copias.

- **De dónde sale:** del commit `75788e7` (versión 1.0.0), carpetas `src/dominio` y `src/datos`, con la misma estructura y sin cambiar ni una letra. Solo están los archivos que hacen
  falta; `duplicados.ts`, porque `unir.ts` usa uno de sus tipos.
- **Para qué sirve:** en las pruebas, para hacer de aparato que aún no se ha actualizado (sus copias seguirán llegando) y para comprobar que la versión 2 nunca sale peor parada que la 1
  en la misma historia.
- **No se toca nunca**, ni para arreglar un fallo suyo ni al cambiar el código de `src/`: dejaría de decir cómo se porta un aparato con la 1.0.0. Si cambia, falla
  `tests/unit/v1-congelado.test.ts`.
