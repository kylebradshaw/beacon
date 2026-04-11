import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['api/**/*.spec.js'],
    globals: true,
  },
});
