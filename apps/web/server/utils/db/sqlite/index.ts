/**
 * SQLite 数据层统一出口（唯一存储实现）。
 *
 * 所有接口无论 dev / prod 都走 SQLite。内置数据由启动入口 server/db-init.ts
 * 执行 SEED_SQL 统一播种；本模块只提供仓储、集合与工具，不再参与播种。
 *
 * 单例放在 runtime.ts，避免与 collection.ts 形成循环依赖。
 */

export { readAppData, readAppDataOr } from './app-data';
export { defineCollection, nextBizId } from './collection';
export {
  closeDb,
  currentDriver,
  resetDbForTest,
  resolveDbFile,
} from './connection';
export { dbFileName, getAppEnv, isProduction } from './env';
export { genId, idKey, nowIso } from './ids';
export { defineKVMap } from './kv-map';
export { getStore, resetStoreForTest } from './runtime';
export { ENTITY_TABLES, LINK_TABLES, SEED_VERSION } from './schema';
export { SqliteStore, usedLinkTables } from './store';
export type { DataStore, LinkRow, Paged, QueryOpts, Row } from './store';
