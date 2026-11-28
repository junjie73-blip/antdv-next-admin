/**
 * 内存存储后端（单测 / 本地快速验证用）
 *
 * 与 LocalStorageBackend 实现同一份 StorageBackend 契约，方便在测试里
 * 避免真实落盘；进程退出即丢失，不能用于生产。
 */

import type { StorageBackend, StorageObject } from './types';

interface MemoryEntry {
  data: Uint8Array;
  object: StorageObject;
}

export class MemoryStorageBackend implements StorageBackend {
  readonly driver = 'memory' as const;
  private readonly objects = new Map<string, MemoryEntry>();

  async put(
    key: string,
    data: Uint8Array,
    mimeType: string,
  ): Promise<StorageObject> {
    if (typeof key !== 'string' || key.length === 0) {
      throw new Error('[storage] key 不能为空');
    }
    // 存副本，避免调用方后续改动传入的 Uint8Array 影响已写入内容
    const copy = new Uint8Array(data);
    const object: StorageObject = {
      key,
      size: copy.byteLength,
      mimeType,
      createdAt: new Date().toISOString(),
    };
    this.objects.set(key, { data: copy, object });
    return { ...object };
  }

  async get(key: string): Promise<Uint8Array | null> {
    const entry = this.objects.get(key);
    return entry ? new Uint8Array(entry.data) : null;
  }

  async delete(key: string): Promise<boolean> {
    return this.objects.delete(key);
  }

  async exists(key: string): Promise<boolean> {
    return this.objects.has(key);
  }

  url(key: string): string {
    return `/system/file/storage-object?key=${encodeURIComponent(key)}`;
  }

  /** 测试辅助：清空全部对象 */
  clear(): void {
    this.objects.clear();
  }
}
