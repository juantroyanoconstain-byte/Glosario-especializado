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
  },
})
