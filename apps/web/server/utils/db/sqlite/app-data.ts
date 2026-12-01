/**
 * 应用数据读取器：从 SQLite 的 tb_app_data 按 key 读取 JSON 数据。
 *
 * 这些是配置 / 元数据 / 展示数据集（报表数据集、图表组件、监控快照、
 * 配置面板与默认值、详情分组、字段标签、内置权限码），
 * 由 server/db/seed-data.sql 统一播种，源码侧不再内嵌任何记录型数据字面量。
 *
 * 直接读 data 列原始 JSON（不经 defineCollection / getById 的对象展开），
 * 这样数组型数据（如 report_datasets）能原样返回。
 */

import { getDb } from './connection';

const TABLE = 'tb_app_data';

export function readAppData<T>(key: string): T {
  const row = getDb()
    .prepare(`SELECT data FROM ${TABLE} WHERE biz_id = ? AND deleted = 0`)
    .get(key) as undefined | { data: string };
  if (!row) {
    throw new Error(`[app-data] 缺少内置数据: ${key}（请检查 seed-data.sql）`);
  }
  return JSON.parse(row.data) as T;
}

/** 可选读取：数据缺失时返回 fallback，不抛错 */
export function readAppDataOr<T>(key: string, fallback: T): T {
  const row = getDb()
    .prepare(`SELECT data FROM ${TABLE} WHERE biz_id = ? AND deleted = 0`)
    .get(key) as undefined | { data: string };
  if (!row) return fallback;
  try {
    return JSON.parse(row.data) as T;
  } catch {
    return fallback;
  }
}
