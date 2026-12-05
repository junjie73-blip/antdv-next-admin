/**
 * 字典缓存（底座能力）
 *
 * - 解决字典在读多写少场景下的重复查询；TTL + 版本号双失效；
 * - 业务写接口调用 `invalidateDictCache()` 即可全局失效；
 * - 不缓存 Promise 异常，避免一次故障被放大到整个 TTL 窗口；
 * - 纯内存实现，进程重启后自然回源，不引入 Redis 依赖。
 */

import { DICT_TYPE_DB } from '../utils/db/dict';

export interface DictTypeSnapshot {
  id: number;
  items: unknown[];
  remark: string;
  status: 0 | 1;
  typeCode: string;
  typeName: string;
}

export interface DictCacheOptions {
  ttlMs: number;
}

export const DEFAULT_DICT_CACHE_OPTIONS: DictCacheOptions = {
  ttlMs: 30_000,
};

interface CacheEntry {
  expiresAt: number;
  value: DictTypeSnapshot[];
}

let version = 0;
let entry: CacheEntry | undefined;
let options: DictCacheOptions = { ...DEFAULT_DICT_CACHE_OPTIONS };

/** 供测试与配置面板调整 TTL；版本递增，确保已有缓存立即失效 */
export function configureDictCache(next: Partial<DictCacheOptions>): void {
  options = { ...options, ...next };
  invalidateDictCache();
}

export function invalidateDictCache(): void {
  version += 1;
  entry = undefined;
}

export function dictCacheVersion(): number {
  return version;
}

/** 读取字典快照；返回克隆，避免调用方修改污染缓存 */
export function getCachedDictTypes(now = Date.now()): DictTypeSnapshot[] {
  if (entry && entry.expiresAt > now) {
    return entry.value.map((item) => ({ ...item, items: [...item.items] }));
  }
  const value = DICT_TYPE_DB.map((item) => ({
    id: item.id,
    items: [...(item.items ?? [])],
    remark: item.remark,
    status: item.status,
    typeCode: item.typeCode,
    typeName: item.typeName,
  }));
  entry = { expiresAt: now + Math.max(0, options.ttlMs), value };
  return value.map((item) => ({ ...item, items: [...item.items] }));
}

/** 按关键字过滤缓存快照，供字典列表接口直接复用 */
export function queryCachedDictTypes(
  keyword?: unknown,
  now = Date.now(),
): DictTypeSnapshot[] {
  const list = getCachedDictTypes(now);
  const kw = String(keyword ?? '').trim().toLowerCase();
  if (!kw) return list;
  return list.filter(
    (item) =>
      item.typeName.toLowerCase().includes(kw) ||
      item.typeCode.toLowerCase().includes(kw),
  );
}
