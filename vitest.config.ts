import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: {
    __VERSION_APP__: JSON.stringify('pruebas'),
    // Interruptor de emergencia apagado (ver vite.config.ts); las pruebas de registro.ts lo encienden con su opción.
    __SIN_CONEXION_DESACTIVADA__: JSON.stringify(false),
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/unit/preparar.ts'],
    // Solo es una red, por si algo se queda colgado: con la máquina muy cargada, las pruebas que recorren todo Unicode
    // pasaban de los 5 segundos que Vitest da por defecto. Las que vigilan la velocidad miden ellas mismas su tiempo.
    testTimeout: 20_000,
  },
})
