/**
 * 生成 db/schema.sql 与 db/schema-sql.generated.ts。
 *
 * 单一真源：utils/db/sqlite/schema.ts 的 ALL_DDL / SEED_VERSION。
 * 由于 schema.ts 必须零 import（node 原生 type-strip 约束），这里用 esbuild
 * 把常量提取为临时 ESM 再动态 import，避免复制 DDL 造成双份真源。
 *
 * 运行：node server/generate-schema-sql.mjs
 */
import { build } from 'esbuild';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = dirname(fileURLToPath(import.meta.url));
const schemaTs = resolve(serverRoot, 'utils/db/sqlite/schema.ts');
const tmp = resolve(serverRoot, '.schema-extract.mjs');

await build({
  entryPoints: [schemaTs],
  outfile: tmp,
  format: 'esm',
  platform: 'node',
  bundle: true,
  logLevel: 'silent',
});

try {
  const { ALL_DDL, SEED_VERSION } = await import(`file://${tmp}`);
  const sqlText = [
    '-- server 数据库初始化脚本（由 server/generate-schema-sql.mjs 生成，勿手改）',
    '-- 单一真源：server/utils/db/sqlite/schema.ts',
    '-- 执行方式：Hono 启动时由 db-init.ts 执行 SCHEMA_SQL',
    '-- 全部语句可重复执行（CREATE IF NOT EXISTS / INSERT OR REPLACE）',
    `-- seed_version = ${SEED_VERSION}`,
    '',
    '-- ========== 建库级 PRAGMA ==========',
    'PRAGMA journal_mode = WAL;',
    'PRAGMA busy_timeout = 5000;',
    '-- 外键声明用于表达模型关联；运行时关闭强制，因业务删除为软删除、写入经仓储层。',
    'PRAGMA foreign_keys = OFF;',
    '',
    ...ALL_DDL.flatMap((ddl) => [`-- ---- DDL ----`, ddl, '']),
  ].join('\n');

  writeFileSync(resolve(serverRoot, 'db/schema.sql'), sqlText, 'utf8');
  writeFileSync(
    resolve(serverRoot, 'db/schema-sql.generated.ts'),
    [
      '/**',
      ' * 数据库初始化脚本常量（由 server/generate-schema-sql.mjs 生成，勿手改）。',
      ' * 源 SQL：server/db/schema.sql',
      ' * 用途：Hono 启动时由 db-init.ts 执行 SCHEMA_SQL 一次建库建表。',
      ' */',
      `export const SCHEMA_SQL = ${JSON.stringify(sqlText)};`,
      '',
    ].join('\n'),
    'utf8',
  );
  console.log(`[schema] 生成 schema.sql / schema-sql.generated.ts（${ALL_DDL.length} 条 DDL，seed_version=${SEED_VERSION}）`);

  // 校验：生成结果必须包含所有已知表
  const check = readFileSync(resolve(serverRoot, 'db/schema.sql'), 'utf8');
  const missing = ['tb_user', 'tb_permission', 'tb_app_data'].filter(
    (t) => !check.includes(`CREATE TABLE IF NOT EXISTS ${t} (`),
  );
  if (missing.length) throw new Error(`[schema] 生成结果缺表: ${missing.join(', ')}`);
} finally {
  unlinkSync(tmp);
}
