import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { groups } from './scripts/test-architecture/groups.ts';

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations') },
            },
          })),
        ],
        test: {
          ...groups.worker,
          setupFiles: ['./src/worker/test-setup.ts'],
        },
      },
      { test: { ...groups.react, environment: 'happy-dom' } },
      { test: groups.unit },
      { test: groups.contract },
    ],
  },
});
