import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@protocol': fileURLToPath(new URL('./packages/protocol/src', import.meta.url)),
      '@web': fileURLToPath(new URL('./apps/web/src', import.meta.url))
    }
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts']
  }
});
