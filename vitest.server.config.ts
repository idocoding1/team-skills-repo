import { defineConfig } from 'vitest/config';

/** Server tests run in Node (the app's own tests run through `ng test` in jsdom). */
export default defineConfig({
  test: { include: ['server/**/*.spec.ts'], environment: 'node' },
});
