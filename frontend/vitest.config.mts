import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // `npm run test:cov` (CI). Floors sit a few points under the measured level (Dec 2026: 74/72/68/75),
    // so a PR that adds untested code fails while normal churn does not.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      exclude: [
        'e2e/**',
        'src/**/*.test.{ts,tsx}',
        'src/shared/api/schema.d.ts',
      ],
      thresholds: { statements: 70, branches: 68, functions: 65, lines: 71 },
    },
  },
});
