import type { Ref } from 'vue';

/** 存储类型 */
export type StorageType = 'local' | 'memory' | 'session';

/** 缓存实例配置 */
export interface CacheOptions {
  /** 存储类型，默认 'local' */
  type?: StorageType;
  /** 键前缀，默认取 VITE_APP_TITLE */
  prefix?: string;
  /** 是否启用加密（仅生产环境生效），默认 true */
  encrypt?: boolean;
  /** 默认过期时间（秒），0 表示永不过期；默认 7 小时 */
  expire?: number;
}

/** 缓存存储项 */
export interface CacheItem<T = unknown> {
  /** 存储值 */
  value: T;
  /** 过期时间戳（毫秒），0 表示永不过期 */
  expire: number;
  /** 创建时间戳（毫秒） */
  createTime: number;
  /** @deprecated 兼容旧字段，等同于 createTime */
  time?: number;
  /**
   * 显式"永不过期"标记。
   *
   * 老版本没有这个字段，`expire: 0` 既可能是显式不过期、也可能是还没引入 TTL
   * 时写下的旧条目。新写入的永不过期条目会带上它，读取时据此区分：
   * 没有标记的旧条目按 `createTime` + 默认 TTL 兜底，避免多日后仍被读出。
   */
  noExpire?: boolean;
}

/** 底层存储适配器 */
export interface CacheStorage {
  getItem: (key: string) => null | Promise<null | string> | string;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
  clear: () => Promise<void> | void;
  keys: () => Promise<string[]> | string[];
}

/** 缓存实例 */
export interface CacheInstance<T = unknown> {
  /** 读取值，过期或不存在返回 null */
  getItem: (key: string) => null | T;
  /** 写入值，expire 单位秒 */
  setItem: (key: string, value: T, expire?: number) => void;
  /** 移除指定键 */
  removeItem: (key: string) => void;
  /** 键是否存在且未过期 */
  hasItem: (key: string) => boolean;
  /** 清理当前前缀下所有已过期条目，返回清理数量 */
  prune: () => number;
  /** 清空当前前缀下的所有键 */
  clear: () => void;
  /** 列出当前前缀下的所有键 */
  keys: () => string[];
  /** 获取剩余过期时间（秒），永不过期返回 null */
  getExpire: (key: string) => null | number;
  /** 设置过期时间（秒），成功返回 true */
  setExpire: (key: string, expire: number) => boolean;
  /** 刷新过期时间，不传 expire 时使用 3600 秒 */
  touch: (key: string, expire?: number) => boolean;
}

/** 键值对条目（用于 useCache 批量操作） */
export interface CacheEntry<T = unknown> {
  key: string;
  value: T;
  expire?: number;
}

/** useCache 组合式函数的配置 */
export interface UseCacheOptions {
  /** 默认值：键不存在时返回 */
  defaultValue?: unknown;
  /** 过期时间（秒），0 表示永不过期 */
  expire?: number;
  /** 是否深度监听 value 变化并自动写回 */
  deep?: boolean;
  /** 是否立即写回默认值 */
  immediate?: boolean;
}

/** useCache 组合式函数的返回值 */
export interface UseCacheReturn<T = unknown> extends CacheInstance<T> {
  /** 响应式值：读时从缓存取，写时自动持久化 */
  readonly value: Ref<null | T>;
  /** 当前缓存键 */
  readonly key: string;
}
