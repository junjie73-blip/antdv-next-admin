/**
 * 本地磁盘存储后端
 *
 * 字节默认落在 apps/web/.data/uploads/ 下（向上找 @antdv/web 包根，与 SQLite 库文件同根；找不到时回落进程 cwd）。
 * 两道安全护栏：
 * 1. key 必须相对路径，禁止 `..`、绝对路径与盘符，杜绝路径穿越；
 * 2. resolve 后再用 relative 复核，最终路径必须仍在 root 之内。
 * 写入采用「临时文件 + rename」的原子替换，避免并发读拿到半截文件。
 */

import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { StorageBackend, StorageObject } from './types';

/**
 * 与 SQLite 库文件同根：从本文件向上找 @antdv/web 包根，
 * 保证无论从仓库根还是 apps/web 启动，字节都落在 apps/web/.data/uploads。
 */
function resolveDefaultRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 8; depth += 1) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest)) {
      try {
        const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as {
          name?: string;
        };
        if (pkg.name === '@antdv/web') return join(dir, '.data', 'uploads');
      } catch {
        // 损坏的 manifest 继续向上找
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return resolve(process.cwd(), '.data', 'uploads');
}

export class LocalStorageBackend implements StorageBackend {
  readonly driver = 'local' as const;
  readonly root: string;

  constructor(root: string = resolveDefaultRoot()) {
    this.root = resolve(root);
  }

  /** 校验并把逻辑 key 解析为 root 内的绝对路径；非法 key 直接抛错 */
  private resolveKey(key: string): string {
    if (typeof key !== 'string' || key.length === 0) {
      throw new Error('[storage] key 不能为空');
    }
    if (key.includes('..') || key.includes('\0')) {
      throw new Error(`[storage] 非法存储 key（禁止路径穿越）: ${key}`);
    }
    if (
      isAbsolute(key) ||
      key.startsWith('\\') ||
      /^[A-Za-z]:[\\/]/.test(key)
    ) {
      throw new Error(`[storage] 非法存储 key（禁止绝对路径）: ${key}`);
    }
    const full = resolve(this.root, key);
    const rel = relative(this.root, full);
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
      throw new Error(`[storage] 存储 key 越界: ${key}`);
    }
    return full;
  }

  async put(
    key: string,
    data: Uint8Array,
    mimeType: string,
  ): Promise<StorageObject> {
    const target = this.resolveKey(key);
    await mkdir(dirname(target), { recursive: true });
    const tmp = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, data);
      await rename(tmp, target);
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => undefined);
      throw error;
    }
    return {
      key,
      size: data.byteLength,
      mimeType,
      createdAt: new Date().toISOString(),
    };
  }

  async get(key: string): Promise<Uint8Array | null> {
    const target = this.resolveKey(key);
    try {
      return new Uint8Array(await readFile(target));
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<boolean> {
    const target = this.resolveKey(key);
    try {
      await rm(target);
      return true;
    } catch {
      return false;
    }
  }

  async exists(key: string): Promise<boolean> {
    const target = this.resolveKey(key);
    try {
      await access(target);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 逻辑 URL 占位：为将来「原始字节 GET」接口保留。
   * 当前版本下载统一走 /system/file/:id/download 的 base64 信封，
   * 以保持 handler 框架无关（不直接返回 Hono Response）。
   */
  url(key: string): string {
    return `/system/file/storage-object?key=${encodeURIComponent(key)}`;
  }
}
