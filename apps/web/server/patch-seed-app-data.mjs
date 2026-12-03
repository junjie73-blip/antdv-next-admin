/**
 * 把应用数据快照合并进干净 seed-data.sql（不污染开发库运行期脏数据）。
 *
 * 数据源：server/db/app-data.json（应用数据真源，与 seed-data.sql 同步）
 * 目标：server/db/seed-data.sql + server/db/seed-data.generated.ts
 *
 * 幂等：重复执行会先移除旧的 tb_app_data 段落再写入。
 * 运行：node server/patch-seed-app-data.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = dirname(fileURLToPath(import.meta.url));
const seedPath = resolve(serverRoot, 'db/seed-data.sql');
const generatedPath = resolve(serverRoot, 'db/seed-data.generated.ts');
const snapshot = JSON.parse(
  readFileSync(resolve(serverRoot, 'db/app-data.json'), 'utf8'),
);

function sql(value) {
  if (value === null || value === undefined) return 'NULL';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `'${text.replace(/'/g, "''")}'`;
}

let seed = readFileSync(seedPath, 'utf8');
// 移除旧版本戳与旧 tb_app_data 段落（幂等）
seed = seed.replace(/^-- seed_version = \d+$/m, '-- seed_version = 13');
// 逐行删除所有 tb_app_data 注释段与 INSERT 行（正则跨行匹配易漏，按行过滤最稳）
seed = seed
  .split('\n')
  .filter(
    (line) =>
      !line.startsWith('-- ---- tb_app_data') &&
      !line.startsWith('INSERT OR REPLACE INTO tb_app_data'),
  )
  .join('\n');
seed = seed.replace(
  /INSERT OR REPLACE INTO __meta \(key, value\) VALUES \('seed_version', '\d+'\);/,
  "INSERT OR REPLACE INTO __meta (key, value) VALUES ('seed_version', '13');",
);

const now = '2026-01-01 00:00:00';
const lines = [`-- ---- tb_app_data（${Object.keys(snapshot).length} 行）----`];
for (const [key, value] of Object.entries(snapshot)) {
  const data = JSON.stringify(value);
  lines.push(
    `INSERT OR REPLACE INTO tb_app_data ("_pk", "biz_id", "tenant_id", "id", "data", "deleted", "deleted_at", "created_at", "updated_at") VALUES (` +
      [
        sql(`appdata_${key}`),
        sql(key),
        sql('default'),
        sql(key),
        sql(data),
        0,
        'NULL',
        sql(now),
        sql(now),
      ].join(', ') +
      ');',
  );
}
lines.push('');

seed = seed.replace('COMMIT;', `${lines.join('\n')}\nCOMMIT;`);
writeFileSync(seedPath, seed, 'utf8');
writeFileSync(
  generatedPath,
  [
    '/**',
    ' * 内置数据初始化 SQL 常量（由 server/patch-seed-app-data.mjs 生成，勿手改）。',
    ' * 源 SQL：server/db/seed-data.sql',
    ' * 用途：服务启动时执行 SEED_SQL 灌入内置数据。',
    ' */',
    `export const SEED_SQL = ${JSON.stringify(seed)};`,
    '',
  ].join('\n'),
  'utf8',
);
console.log(`[patch-seed] 合并 ${Object.keys(snapshot).length} 个数据集 → seed-data.sql`);
