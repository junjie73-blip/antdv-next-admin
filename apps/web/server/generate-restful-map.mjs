/**
 * 生成 RESTful 路径映射表：扫描所有 handler 的 path，给出旧路径 → 新路径建议。
 *
 * 规则（保留子动作路径，只规范化 CRUD 主路径）：
 *  - GET  /X/list        → GET  /X
 *  - POST /X/save        → POST /X
 *  - POST /X/index       → POST /X   （文件名 index.post，path 已是 /X，无需改）
 *  - PUT  /X/save        → PUT  /X   （当 X 已用作 POST 语义时保留，见人工复核）
 *  - DELETE/GET/PUT /X/:id → 不变
 *  - 其余子资源（/tree /options /stats /list 之外的动作）→ 不变
 *
 * 输出：server/restful-map.json（供 codemod 与人工复核）
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = fileURLToPath(new URL('.', import.meta.url));
const apiRoot = join(serverRoot, 'api');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.ts')) out.push(full);
  }
  return out;
}

function toRestful(method, path) {
  const seg = path.split('/').filter(Boolean);
  const last = seg[seg.length - 1] ?? '';
  const parent = '/' + seg.slice(0, -1).join('/');
  if (method === 'GET' && last === 'list') return parent || '/';
  if (method === 'POST' && last === 'save') return parent || '/';
  return path;
}

const map = [];
for (const file of walk(apiRoot)) {
  const src = readFileSync(file, 'utf8');
  const pm = src.match(/method:\s*'([A-Z]+)'/);
  const pathMatch = src.match(/path:\s*'([^']+)'/);
  if (!pm || !pathMatch) continue;
  const method = pm[1];
  const oldPath = pathMatch[1];
  const newPath = toRestful(method, oldPath);
  map.push({
    file: relative(serverRoot, file).replace(/\\/g, '/'),
    method,
    oldPath,
    newPath,
    changed: newPath !== oldPath,
  });
}

const outFile = join(serverRoot, 'restful-map.json');
writeFileSync(outFile, JSON.stringify(map, null, 2) + '\n', 'utf8');
const changed = map.filter((m) => m.changed);
console.log(`[restful-map] ${map.length} 条路由，${changed.length} 条需改路径`);
for (const m of changed) {
  console.log(`  ${m.method.padEnd(6)} ${m.oldPath} → ${m.newPath}`);
}
