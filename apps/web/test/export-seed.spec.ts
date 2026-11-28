/**
 * 内置数据导出器（非断言测试，靠 vitest 的 Vite 解析加载 TS 源码）。
 *
 * 从一个已有的完整 SQLite 库导出所有实体表 / 关联表数据，
 * 生成可直接执行的 server/db/seed-data.sql 与运行时常量 seed-data.generated.ts。
 *
 * 新结构：强类型业务列 + data JSON 兜底 + tenant_id + 显式外键关联表。
 * 兼容旧结构（仅 _pk/biz_id/data/...）：强类型列从 data JSON 展开。
 *
 * 源库通过 SOURCE_DB 环境变量指定（默认 apps/web/.data/app.sqlite）。
 * 运行：SOURCE_DB=.data/xxx.sqlite pnpm exec vitest run --config test/vitest.export.config.ts
 *
 * 注意：本脚本已从常规单测中排除（见 vitest.config.ts），只在需要刷新种子时手动运行。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDb = resolve(root, process.env.SOURCE_DB ?? '.data/app.sqlite');

function sql(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `'${text.replace(/'/g, "''")}'`;
}

/** 按字段 kind 把 JSON 值编码为强类型列存储值 */
function encode(field: { kind: string }, value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (field.kind === 'json') return JSON.stringify(value);
  if (field.kind === 'text') return typeof value === 'string' ? value : String(value);
  if (field.kind === 'integer') {
    return typeof value === 'boolean' ? (value ? 1 : 0) : Number(value) || 0;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

it('从已有库导出全部内置数据为 seed-data.sql', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(sourceDb, { readOnly: true });
  const {
    ENTITY_TABLES,
    LINK_TABLES,
    SEED_VERSION,
    DEFAULT_TENANT_ID,
    ENTITY_COLUMNS,
    typedFields,
  } = await import('../server/utils/db/sqlite/schema');

  const reserved = new Set<string>(ENTITY_COLUMNS);
  const lines: string[] = [
    '-- 内置数据初始化脚本（由 test/export-seed.spec.ts 生成，勿手改）',
    `-- 数据源：${process.env.SOURCE_DB ?? '.data/app.sqlite'} 的完整快照`,
    `-- seed_version = ${SEED_VERSION}`,
    '-- 全部语句为 INSERT OR REPLACE，重复执行幂等',
    '',
    'BEGIN TRANSACTION;',
    '',
  ];

  let totalRows = 0;
  for (const table of ENTITY_TABLES) {
    const physical = new Set(
      (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name),
    );
    const fields = typedFields(table).filter((f) => !reserved.has(f.name));
    const typed = fields.filter((f) => physical.has(f.name));
    const hasTenant = physical.has('tenant_id');
    const selectCols = [
      '_pk', 'biz_id',
      ...(hasTenant ? ['tenant_id'] : []),
      ...typed.map((f) => `"${f.name}"`),
      'data', 'deleted', 'deleted_at', 'created_at', 'updated_at',
    ];
    const rows = db
      .prepare(`SELECT ${selectCols.join(', ')} FROM ${table} ORDER BY rowid`)
      .all() as Array<Record<string, unknown>>;
    if (rows.length === 0) continue;
    lines.push(`-- ---- ${table}（${rows.length} 行）----`);
    for (const r of rows) {
      let data: Record<string, unknown> = {};
      try { data = JSON.parse(String(r.data)); } catch { data = {}; }
      const outCols = ['_pk', 'biz_id', 'tenant_id', ...fields.map((f) => `"${f.name}"`),
        'data', 'deleted', 'deleted_at', 'created_at', 'updated_at'];
      const values = [
        r._pk,
        r.biz_id,
        hasTenant ? r.tenant_id : DEFAULT_TENANT_ID,
        ...fields.map((f) =>
          typed.some((t) => t.name === f.name) && r[f.name] !== null && r[f.name] !== undefined
            ? r[f.name]
            : encode(f, data[f.name]),
        ),
        r.data,
        r.deleted,
        r.deleted_at,
        r.created_at,
        r.updated_at,
      ];
      lines.push(
        `INSERT OR REPLACE INTO ${table} (${outCols.join(', ')}) VALUES (` +
          values.map(sql).join(', ') + ');',
      );
    }
    lines.push('');
    totalRows += rows.length;
  }

  for (const def of LINK_TABLES) {
    const physical = new Set(
      (db.prepare(`PRAGMA table_info(${def.table})`).all() as Array<{ name: string }>).map((c) => c.name),
    );
    const cols = [
      '_pk',
      ...(physical.has('tenant_id') ? ['tenant_id'] : []),
      def.left, def.right,
      ...(physical.has('payload') ? ['payload'] : []),
      'deleted', 'deleted_at', 'created_at',
    ];
    const rows = db
      .prepare(`SELECT ${cols.join(', ')} FROM ${def.table} ORDER BY rowid`)
      .all() as Array<Record<string, unknown>>;
    if (rows.length === 0) continue;
    lines.push(`-- ---- ${def.table}（${rows.length} 行）----`);
    for (const r of rows) {
      const outCols = ['_pk', 'tenant_id', def.left, def.right, 'payload', 'deleted', 'deleted_at', 'created_at'];
      const values = [
        r._pk,
        physical.has('tenant_id') ? r.tenant_id : DEFAULT_TENANT_ID,
        r[def.left],
        r[def.right],
        physical.has('payload') ? r.payload : '{}',
        r.deleted,
        r.deleted_at,
        r.created_at,
      ];
      lines.push(
        `INSERT OR REPLACE INTO ${def.table} (${outCols.join(', ')}) VALUES (` +
          values.map(sql).join(', ') + ');',
      );
    }
    lines.push('');
    totalRows += rows.length;
  }

  lines.push(
    `INSERT OR REPLACE INTO __meta (key, value) VALUES ('seed_version', '${SEED_VERSION}');`,
    '',
    'COMMIT;',
    '',
  );

  const sqlText = lines.join('\n');
  writeFileSync(resolve(root, 'server/db/seed-data.sql'), sqlText, 'utf8');
  writeFileSync(
    resolve(root, 'server/db/seed-data.generated.ts'),
    [
      '/**',
      ' * 内置数据初始化 SQL 常量（由 test/export-seed.spec.ts 生成，勿手改）。',
      ' * 源 SQL：server/db/seed-data.sql',
      ' * 用途：服务启动时执行 SEED_SQL 灌入内置数据。',
      ' */',
      `export const SEED_SQL = ${JSON.stringify(sqlText)};`,
      '',
    ].join('\n'),
    'utf8',
  );
  db.close();

  console.log(`[export] 从 ${sourceDb} 导出 ${totalRows} 行 → seed-data.sql`);
});
