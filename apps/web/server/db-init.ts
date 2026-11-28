/**
 * 数据库初始化（框架无关）
 *
 * 内置数据唯一真源是 server/db/seed-data.sql。启动时：
 * 1. 执行 SCHEMA_SQL 建表；
 * 2. 若 seed_version 与代码不一致，清表后灌入 SEED_SQL 并写入版本戳。
 * 版本一致时不动数据，保住业务侧跨重启的增删改。
 */

import { SCHEMA_SQL } from './db/schema-sql.generated';
import { SEED_SQL } from './db/seed-data.generated';
import { getDb } from './utils/db/sqlite/connection';
import {
  ENTITY_TABLES,
  LINK_TABLES,
  META_TABLE,
  SEED_VERSION,
} from './utils/db/sqlite/schema';

const VERSION_KEY = 'seed_version';

function readVersion(): null | number {
  const row = getDb()
    .prepare(`SELECT value FROM ${META_TABLE} WHERE key = ?`)
    .get(VERSION_KEY) as undefined | { value: string };
  if (!row) return null;
  const n = Number(row.value);
  return Number.isFinite(n) ? n : null;
}

export function initializeDatabase(): void {
  // 先开裸连接：旧结构库上直接执行新索引会因缺少强类型列而报错，
  // 必须在读到 seed_version、确认要不要 DROP 重建之后再执行 SCHEMA_SQL。
  const db = getDb({ skipDdl: true });
  db.exec(`CREATE TABLE IF NOT EXISTS ${META_TABLE} (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  if (readVersion() === SEED_VERSION) {
    db.exec(SCHEMA_SQL);
    return;
  }

  // 版本升级可能改变表结构（如 v9→v10：data JSON → 强类型列 + tenant_id）。
  // CREATE IF NOT EXISTS 不会给已存在的旧表补列，因此先 DROP 再按新 DDL 重建。
  // 版本戳一致时不走这里，业务侧跨重启的增删改会被保留。
  db.exec('PRAGMA foreign_keys = OFF;');
  for (const table of ENTITY_TABLES) db.exec(`DROP TABLE IF EXISTS ${table}`);
  for (const def of LINK_TABLES) db.exec(`DROP TABLE IF EXISTS ${def.table}`);
  db.exec(SCHEMA_SQL);

  // SEED_SQL 自带 BEGIN/COMMIT 事务（含版本戳写入），不要再包一层事务，
  // 否则 SQLite 报 "cannot start a transaction within a transaction"。
  // 重建放在事务外：失败时 SEED_SQL 自身的 ROLLBACK 无重建语句，
  // 但版本戳未写入，下次启动会再重建，最终一致。
  db.exec(SEED_SQL);
}
