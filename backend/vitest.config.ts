import { defineConfig } from 'vitest/config';
// AI_SERVICE_URL points at a dead port so the 503 AI_SERVICE_UNAVAILABLE path is
// tested deterministically even when a real ai-service is running locally.
export default defineConfig({
  test: {
    environment: 'node', testTimeout: 120000, hookTimeout: 120000,
    env: { AI_SERVICE_URL: 'http://127.0.0.1:9', AI_SERVICE_TIMEOUT_MS: '3000' },
  },
});
