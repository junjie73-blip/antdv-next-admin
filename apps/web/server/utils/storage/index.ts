/**
 * 存储后端工厂与单例
 *
 * 由 STORAGE_DRIVER 环境变量切换（local | memory，默认 local）。
 * 单例挂在 globalThis[Symbol]，与 SQLite 连接 / 仓储保持一致，
 * dev 热重载不会重复实例化、内存后端也不会被意外清空。
 */

import { LocalStorageBackend } from './local';
import { MemoryStorageBackend } from './memory';
import type { StorageBackend } from './types';

export type StorageDriver = 'local' | 'memory';

export { LocalStorageBackend, MemoryStorageBackend };
export type { StorageBackend, StorageObject } from './types';

const STORAGE_KEY = Symbol.for('antdv.server.storage.backend');

type GlobalWithStorage = typeof globalThis & {
  [STORAGE_KEY]?: StorageBackend;
};

function globalRef(): GlobalWithStorage {
  return globalThis as GlobalWithStorage;
}

/** 读取环境变量；未知值一律回落 local，避免误配导致数据不落盘 */
export function resolveStorageDriver(): StorageDriver {
  return (process.env.STORAGE_DRIVER ?? '').toLowerCase() === 'memory'
    ? 'memory'
    : 'local';
}

/** 按驱动创建新实例（工厂本身无副作用，便于单测切换） */
export function resolveStorageBackend(
  driver: StorageDriver = resolveStorageDriver(),
): StorageBackend {
  return driver === 'memory'
    ? new MemoryStorageBackend()
    : new LocalStorageBackend();
}

/** 当前生效的后端单例 */
export function getStorageBackend(): StorageBackend {
  const g = globalRef();
  if (!g[STORAGE_KEY]) g[STORAGE_KEY] = resolveStorageBackend();
  return g[STORAGE_KEY]!;
}

/** 测试辅助：丢弃单例，下一次 getStorageBackend 按最新环境变量重建 */
export function resetStorageBackend(): void {
  delete globalRef()[STORAGE_KEY];
}
