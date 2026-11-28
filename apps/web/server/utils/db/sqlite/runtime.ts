/**
 * 仓储单例（SQLite 唯一实现）。
 *
 * 存储只有一个实现：`SqliteStore`。`STORE_DRIVER` / `MemoryStore` 已下线，
 * 所有接口无论环境都走 SQLite 真实读写。
 *
 * 内置数据的播种由框架启动入口 server/db-init.ts 统一执行 SEED_SQL 完成，
 * 本模块只负责仓储单例，不参与建表或播种，避免与启动初始化抢写版本戳。
 *
 * 单例挂在 globalThis[Symbol]，跨 dev 热重载保持同一连接与数据视图。
 */

import type { DataStore } from './store';

import { getDb } from './connection';
import { SqliteStore } from './store';

const STORE_KEY = Symbol.for('antdv.server.sqlite.store');

type GlobalWithStore = typeof globalThis & { [STORE_KEY]?: DataStore };

function globalRef(): GlobalWithStore {
  return globalThis as GlobalWithStore;
}

/** 当前生效的仓储（单例，跨热重载保持同一份数据视图） */
export function getStore(): DataStore {
  const g = globalRef();
  if (g[STORE_KEY]) return g[STORE_KEY]!;
  g[STORE_KEY] = new SqliteStore(getDb());
  return g[STORE_KEY]!;
}

/**
 * 测试辅助：丢弃仓储单例。切换 DB_FILE / APP_ENV 后调用，
 * 再配合 closeDb() 关闭旧连接。
 */
export function resetStoreForTest(): void {
  delete globalRef()[STORE_KEY];
}
