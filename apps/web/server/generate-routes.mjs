/**
 * 路由清单生成器：扫描 server/api 下的 handler 文件，生成 Hono 显式路由注册文件。
 *
 * 每个 handler 通过 defineRoute 附带 __route 元信息（method + path），
 * 注册器 import 全部 handler 后按 __route 注册到 Hono app。
 *
 * 运行：node server/generate-routes.mjs
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = fileURLToPath(new URL('.', import.meta.url));
const apiRoot = join(serverRoot, 'api');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else if (name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(apiRoot);
const imports = [];
const handlers = [];

for (const file of files) {
  let rel = relative(serverRoot, file).replace(/\\/g, '/').replace(/\.ts$/, '');
  // routes.generated.ts 与 api 同在 server/ 下 → './api/...'
  const spec = `./${rel}`;
  const varName = rel.split('/').map((s) => s.replace(/[^\w]/g, '_')).join('_');
  imports.push(`import ${varName} from '${spec}';`);
  handlers.push(`  ${varName},`);
}

const content = [
  '/**',
  ' * 路由注册清单（由 server/generate-routes.mjs 生成，勿手改）。',
  ` * 共 ${files.length} 个 handler，按各自 __route 元信息注册。`,
  ' * 注册器内部按路径 specificity 排序，保证静态路径优先于 /:id 动态段。',
  ' */',
  "import type { Hono } from 'hono';",
  "import { registerAll } from './registry';",
  '',
  ...imports,
  '',
  'export function registerRoutes(app: Hono): void {',
  '  registerAll(app, [',
  ...handlers,
  '  ]);',
  '}',
  '',
].join('\n');

const outFile = join(serverRoot, 'routes.generated.ts');
writeFileSync(outFile, content, 'utf8');
console.log(`[routes] 生成 ${files.length} 条路由 → ${outFile}`);
