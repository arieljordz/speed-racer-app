import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.js'],
    // The in-memory MongoDB download can be slow on the first run.
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
})
