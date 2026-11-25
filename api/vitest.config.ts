import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { LOG_LEVEL: 'silent' },
    testTimeout: 30_000,
    // the first run downloads a MongoDB binary for the in-memory test database
    hookTimeout: 180_000,
  },
});
