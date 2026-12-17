import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: {
    __VERSION_APP__: JSON.stringify('pruebas'),
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/unit/preparar.ts'],
  },
})
