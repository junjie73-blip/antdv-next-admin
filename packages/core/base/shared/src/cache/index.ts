import type { CacheInstance, CacheItem, CacheOptions } from './types';

import { isNil, isPromise } from 'es-toolkit';

import { getCachePrefix } from '../utils/env';
import { decryptValueSync, encryptValueSync, shouldEncrypt } from './encrypt';
import { createStorage } from './storage';

export {
  localStorageAdapter,
  memoryStorageAdapter,
  sessionStorageAdapter,
} from './storage';
export { decryptToken, encryptToken } from './tokenCrypto';
export type {
  CacheEntry,
  CacheInstance,
  CacheItem,
  CacheOptions,
  CacheStorage,
  StorageType,
  UseCacheOptions,
  UseCacheReturn,
} from './types';

/**
 * 默认键前缀来自 `configureSharedEnv()`（见 src/env.ts）。
 *
 * 包内不读 `import.meta.env`：这里的产物是给 Vite 直接消费的 ESM，
 * 而 env 静态替换只作用于应用自己的源码，包里读到 import.meta.env 会是 undefined。
 */

/**
 * 计算业务键在底层存储里的真实键名。
 *
 * 单独导出是因为：前缀拼接规则属于 cache 的内部约定，
 * 而监听 `storage` 事件的调用方（如跨标签页同步的 `useCache`）也需要它。
 * 让外部抄一遍 `${prefix}_${key}`，将来改规则就会两边不一致。
 */
export function buildStorageKey(
  key: string,
  prefix: string = getCachePrefix(),
): string {
  return `${prefix}_${key}`;
}

/**
 * 创建缓存实例
 *
 * @param options - 缓存配置
 * @returns 缓存实例
 *
 * @example
 * ```ts
 * const userCache = createCache<UserInfo>({ type: 'local', prefix: 'user' })
 * userCache.setItem('profile', { ... }, 3600)
 * const profile = userCache.getItem('profile')
 * ```
 */
/** 默认过期时间（秒）：7 小时。`expire: 0` 显式表示永不过期。 */
export const DEFAULT_EXPIRE = 7 * 60 * 60;

/** 落盘信封可能来自旧版本：`expire` / `createTime` 缺失都要能兜住 */
type StoredCacheItem<T> = Partial<Omit<CacheItem<T>, 'value'>> & { value: T };

export function createCache<T = unknown>(
  options: CacheOptions = {},
): CacheInstance<T> {
  const { type = 'local', encrypt = true } = options;

  const storage = createStorage(type);

  /**
   * ⚠️ 前缀和加密开关都必须「每次用时再取」，不能在创建实例时定型。
   *
   * `export const cache = createCache()` 在模块求值时就跑了，而应用的
   * `configureSharedEnv()` 在 main.ts 里才执行——ESM 的 import 提升决定了
   * 一定是先建实例、后配置。当时定型的版本会把所有键写死成默认前缀，
   * 应用配的前缀一个字节都用不上，`clear()` 也清不掉真正的数据。
   */
  const resolvePrefix = (): string => options.prefix ?? getCachePrefix();
  const useEncrypt = (): boolean => encrypt && shouldEncrypt();

  /** 默认 TTL 每次用时再取，允许宿主在注入 prefix 后一并覆盖 */
  const resolveDefaultExpire = (): number => {
    const value = options.expire ?? DEFAULT_EXPIRE;
    return Number.isFinite(value) && value > 0 ? value : 0;
  };

  const buildKey = (key: string): string =>
    buildStorageKey(key, resolvePrefix());

  /** 序列化：JSON → 可选 SM4 加密 */
  const serialize = (item: StoredCacheItem<T>, prefix: string): string => {
    const json = JSON.stringify(item);
    return useEncrypt() ? encryptValueSync(json, prefix) : json;
  };

  /** 反序列化：可选 SM4 解密 → JSON，失败返回 null */
  const deserialize = (data: string, prefix: string): StoredCacheItem<T> | null => {
    try {
      const json = useEncrypt() ? decryptValueSync(data, prefix) : data;
      return JSON.parse(json) as StoredCacheItem<T>;
    } catch {
      return null;
    }
  };

  /** 读取原始字符串（同步适配器专用，异步适配器返回 null） */
  const readRaw = (key: string): null | string => {
    const data = storage.getItem(buildKey(key));
    if (isPromise(data)) return null;
    return data;
  };

  const readEntry = (key: string): StoredCacheItem<T> | null => {
    const data = readRaw(key);
    if (!data) return null;
    return deserialize(data, resolvePrefix());
  };

  const removeItem = (key: string): void => {
    storage.removeItem(buildKey(key));
  };

  /**
   * 兼容旧信封的过期时间：
   * - 新条目直接读 `expire`；
   * - 显式 `noExpire` 才是不限时；
   * - 老条目只有 `createTime` / `time` 而没有 TTL 标记时，按默认 TTL 兜底。
   */
  const expireAtOf = (item: StoredCacheItem<T>): number => {
    if (typeof item.expire === 'number' && item.expire > 0) return item.expire;
    if (item.noExpire === true) return 0;
    const createdAt =
      typeof item.createTime === 'number'
        ? item.createTime
        : typeof item.time === 'number'
          ? item.time
          : 0;
    const ttl = resolveDefaultExpire();
    return createdAt > 0 && ttl > 0 ? createdAt + ttl * 1000 : 0;
  };

  const isExpired = (item: StoredCacheItem<T>): boolean => {
    const at = expireAtOf(item);
    return at > 0 && Date.now() >= at;
  };

  const getItem = (key: string): null | T => {
    const item = readEntry(key);
    if (isNil(item)) return null;
    if (isExpired(item)) {
      removeItem(key);
      return null;
    }
    return item.value;
  };

  const setItem = (key: string, value: T, expire?: number): void => {
    const now = Date.now();
    const ttl = Number.isFinite(expire)
      ? Math.max(0, expire as number)
      : resolveDefaultExpire();
    const item: CacheItem<T> = {
      value,
      expire: ttl > 0 ? now + ttl * 1000 : 0,
      createTime: now,
      // 兼容旧字段
      time: now,
      ...(ttl > 0 ? {} : { noExpire: true }),
    };
    storage.setItem(buildKey(key), serialize(item, resolvePrefix()));
  };

  const hasItem = (key: string): boolean => getItem(key) !== null;

  /** 当前前缀下、底层 storage 里的真实键名 */
  const rawKeys = (): string[] => {
    const prefix = resolvePrefix();
    const allKeys = storage.keys();
    if (isPromise(allKeys)) return [];
    return allKeys.filter((key) => key.startsWith(prefix));
  };

  /** 把 storage 真实键换回业务键，供 `prune()` 复用读取/删除逻辑 */
  const businessKeyOf = (storageKey: string): string => {
    const prefix = resolvePrefix();
    const withSep = `${prefix}_`;
    return storageKey.startsWith(withSep)
      ? storageKey.slice(withSep.length)
      : storageKey.slice(prefix.length);
  };

  /**
   * 全量清理已过期的条目。
   *
   * 早先只有 `getItem(key)` 会在"恰好读到这个键"时顺手删，用户隔几天回来
   * 只访问首页，那些永远没人再读的键就一直躺在 localStorage 里。
   * 启动时调一次，读不到任何业务键也能把它们清掉。
   */
  const prune = (): number => {
    let removed = 0;
    for (const storageKey of rawKeys()) {
      const key = businessKeyOf(storageKey);
      const item = readEntry(key);
      if (isNil(item) || isExpired(item)) {
        storage.removeItem(storageKey);
        removed++;
      }
    }
    return removed;
  };

  const clear = (): void => {
    const prefix = resolvePrefix();
    const allKeys = storage.keys();
    if (isPromise(allKeys)) return;
    for (const key of allKeys) {
      if (key.startsWith(prefix)) storage.removeItem(key);
    }
  };

  const keys = (): string[] => {
    prune();
    return rawKeys();
  };

  const getExpire = (key: string): null | number => {
    const item = readEntry(key);
    if (isNil(item)) return null;
    if (isExpired(item)) {
      removeItem(key);
      return null;
    }
    const at = expireAtOf(item);
    if (at === 0) return null;
    return Math.max(0, Math.floor((at - Date.now()) / 1000));
  };

  const setExpire = (key: string, expire: number): boolean => {
    const item = readEntry(key);
    if (isNil(item)) return false;
    if (isExpired(item)) {
      removeItem(key);
      return false;
    }
    // 负数照样写成过去的时间戳：让下一次 getItem 走统一的过期删除分支
    item.expire = Date.now() + expire * 1000;
    item.noExpire = false;
    storage.setItem(buildKey(key), serialize(item, resolvePrefix()));
    return true;
  };

  const touch = (key: string, expire?: number): boolean => {
    const item = readEntry(key);
    if (isNil(item)) return false;
    if (isExpired(item)) {
      removeItem(key);
      return false;
    }
    if (expireAtOf(item) > 0) {
      item.expire = Date.now() + (expire ?? 3600) * 1000;
      item.noExpire = false;
      storage.setItem(buildKey(key), serialize(item, resolvePrefix()));
    }
    return true;
  };

  return {
    getItem,
    setItem,
    removeItem,
    hasItem,
    prune,
    clear,
    keys,
    getExpire,
    setExpire,
    touch,
  };
}

/** 默认缓存实例 */
export const cache: CacheInstance = createCache();

/** 兼容旧 API 的 localStorage 封装 */
export const localStorageCacheStorage = {
  getItem: (key: string): unknown => cache.getItem(key),
  setItem: (key: string, value: string): void => cache.setItem(key, value),
  removeItem: (key: string): void => cache.removeItem(key),
};
