import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@messages': fileURLToPath(new URL('./messages', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    // A test may send dozens of requests, and a busy computer needs longer for them.
    testTimeout: 15_000,
    setupFiles: ['tests/unit/setup.ts'],
    env: {
      NEXT_PUBLIC_API_MODE: 'live',
      NEXT_PUBLIC_API_BASE_URL: 'http://localhost/api/v1',
      NEXT_PUBLIC_DEMO_TOOLS: 'true',
    },
  },
});
