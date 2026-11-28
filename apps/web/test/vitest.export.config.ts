import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/** 独立配置：仅用于在全新库上触发 seed 并导出 SQL，不加载前端 jsdom setup。 */
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['test/export-seed.spec.ts'],
  },
});
