/**
 * Hono 服务端构建：用 esbuild 把 TS 后端打包成单个 ESM 文件。
 *
 * 产物：.hono/server.mjs（可被 node 直接运行）
 * 外部依赖：node:* 内置模块不打包；其余（hono/db0/zod/dayjs 等）打包进去，
 *   避免产物目录缺少 node_modules 时无法运行。
 *
 * 运行：node server/build.mjs
 */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(webRoot, '.hono');
mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [join(webRoot, 'server/index.ts')],
  outfile: join(outDir, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'bundle',
  // ws 内部用 CJS require('events')，打包成 ESM 会触发 "Dynamic require not supported"；
  // 保持 external，运行时从 node_modules 加载其原生实现。
  external: ['node:*', 'ws'],
  logLevel: 'info',
  define: { 'process.env.NODE_ENV': '"production"' },
});

console.log('[build] Hono server → .hono/server.mjs');
