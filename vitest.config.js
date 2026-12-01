import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['apps/**/*.test.{js,jsx}'],
    reporters: ['default'],
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/validators/task.js'],
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: 'reports/coverage',
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
})
