/**
 * 把 Netlify Function 入口连同 Hono 服务端一起打进 dist。
 *
 * 发布链路只上传 apps/web/dist，函数源码留在仓库里不会被部署；
 * 因此在 vite build 之后把 apps/web/netlify/functions/api.mjs 及其
 * 全部运行时依赖打包成 dist/.netlify/functions/api.mjs。
 */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const entry = join(webRoot, 'netlify', 'functions', 'api.mjs');
const outfile = join(webRoot, 'dist', '.netlify', 'functions', 'api.mjs');

mkdirSync(dirname(outfile), { recursive: true });

await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'bundle',
  // node:* 是内置模块；ws 只在常驻服务的 WebSocket 路径用到，
  // 这里不打进函数，避免 CJS require 在 ESM 产物里炸掉。
  external: ['node:*', 'ws'],
  logLevel: 'warning',
});

console.log('[netlify] Hono API function → dist/.netlify/functions/api.mjs');
