/**
 * 文件存储 / 分片上传单元测试
 *
 * 不依赖 routes.generated.ts：直接调用 handler 暴露的框架无关函数，
 * 并用内存 SQLite（DB_FILE=':memory:'）+ 内存存储后端跑完整链路。
 */

import { File as NodeFile } from 'node:buffer';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { ApiRouteInput } from '../server/runtime';
import { accounts } from '../server/utils/accounts';
import {
  getStorageBackend,
  LocalStorageBackend,
  MemoryStorageBackend,
  resetStorageBackend,
  resolveStorageBackend,
} from '../server/utils/storage';
import { canAccessFile } from '../server/utils/storage/access';

const ORIGINAL_DB_FILE = process.env.DB_FILE;
const ORIGINAL_DRIVER = process.env.STORAGE_DRIVER;

// DB 相关模块必须在 DB_FILE/仓储重置之后导入，否则集合代理会绑定旧连接
type SqliteModule = typeof import('../server/utils/db/sqlite');
type FileDbModule = typeof import('../server/utils/db/file');
type UploadDbModule = typeof import('../server/utils/db/upload-session');
type InitModule = typeof import('../server/api/system/file/chunk/init.post');
type PartModule = typeof import('../server/api/system/file/chunk/part.post');
type CompleteModule = typeof import('../server/api/system/file/chunk/complete.post');
type UploadBinaryModule = typeof import('../server/api/system/file/upload-binary.post');
type DownloadModule = typeof import('../server/api/system/file/[id]/download.get');

let sqlite: SqliteModule;
let fileDb: FileDbModule;
let uploadDb: UploadDbModule;
let initChunkUpload: InitModule['initChunkUpload'];
let uploadChunkPart: PartModule['uploadChunkPart'];
let completeChunkUpload: CompleteModule['completeChunkUpload'];
let uploadBinary: UploadBinaryModule['uploadBinary'];
let downloadFile: DownloadModule['downloadFile'];

function ctx(overrides: Partial<ApiRouteInput> = {}): ApiRouteInput {
  return {
    body: {},
    data: {},
    files: {},
    headers: {},
    params: {},
    path: '',
    query: {},
    ...overrides,
  };
}

function dataOf<T>(result: unknown): T {
  const value = result as { code: number; data: T };
  expect(value.code).toBe(200);
  return value.data;
}

beforeAll(async () => {
  process.env.DB_FILE = ':memory:';
  sqlite = await import('../server/utils/db/sqlite');
  sqlite.resetStoreForTest();
  sqlite.resetDbForTest(':memory:');
  const { initializeDatabase } = await import('../server/db-init');
  initializeDatabase();

  fileDb = await import('../server/utils/db/file');
  uploadDb = await import('../server/utils/db/upload-session');
  ({ initChunkUpload } = await import(
    '../server/api/system/file/chunk/init.post'
  ));
  ({ uploadChunkPart } = await import(
    '../server/api/system/file/chunk/part.post'
  ));
  ({ completeChunkUpload } = await import(
    '../server/api/system/file/chunk/complete.post'
  ));
  ({ uploadBinary } = await import(
    '../server/api/system/file/upload-binary.post'
  ));
  ({ downloadFile } = await import(
    '../server/api/system/file/[id]/download.get'
  ));
});

beforeEach(async () => {
  const store = sqlite.getStore();
  store.truncate('tb_upload_session');
  store.truncate('tb_file');
  process.env.STORAGE_DRIVER = 'memory';
  resetStorageBackend();
  const backend = getStorageBackend();
  if (backend instanceof MemoryStorageBackend) backend.clear();
});

afterAll(() => {
  sqlite.closeDb();
  sqlite.resetStoreForTest();
  resetStorageBackend();
  if (ORIGINAL_DB_FILE === undefined) delete process.env.DB_FILE;
  else process.env.DB_FILE = ORIGINAL_DB_FILE;
  if (ORIGINAL_DRIVER === undefined) delete process.env.STORAGE_DRIVER;
  else process.env.STORAGE_DRIVER = ORIGINAL_DRIVER;
});

describe('LocalStorageBackend', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'antdv-storage-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('put/get/exists/delete 写入真实磁盘字节', async () => {
    const backend = new LocalStorageBackend(root);
    const bytes = new TextEncoder().encode('hello antdv');

    const object = await backend.put(
      'files/2026-11-27/demo.txt',
      bytes,
      'text/plain',
    );
    expect(object.key).toBe('files/2026-11-27/demo.txt');
    expect(object.size).toBe(bytes.byteLength);
    expect(await backend.exists(object.key)).toBe(true);
    // 跨 realm 的 Uint8Array 用字符串比较，避免构造器原型差异导致误判
    expect(Buffer.from((await backend.get(object.key))!).toString()).toBe(
      'hello antdv',
    );

    // 确认真的落盘（不是只存在内存对象里）
    const onDisk = await readFile(
      join(root, 'files/2026-11-27/demo.txt'),
      'utf8',
    );
    expect(onDisk).toBe('hello antdv');

    expect(await backend.delete(object.key)).toBe(true);
    expect(await backend.exists(object.key)).toBe(false);
    expect(await backend.delete(object.key)).toBe(false);
    expect(await backend.get(object.key)).toBeNull();
  });

  it('拒绝路径穿越与绝对路径', async () => {
    const backend = new LocalStorageBackend(root);
    const bytes = new Uint8Array([1, 2, 3]);
    const illegal = [
      '../evil.txt',
      'files/../../evil.txt',
      '/tmp/evil.txt',
      'C:\\evil.txt',
      'files/..\\evil.txt',
    ];

    for (const key of illegal) {
      await expect(
        backend.put(key, bytes, 'application/octet-stream'),
      ).rejects.toThrow();
      await expect(backend.get(key)).rejects.toThrow();
      await expect(backend.exists(key)).rejects.toThrow();
      await expect(backend.delete(key)).rejects.toThrow();
    }
  });
});

describe('MemoryStorageBackend', () => {
  it('基本读写与删除', async () => {
    const backend = new MemoryStorageBackend();
    expect(await backend.get('missing')).toBeNull();

    const bytes = new TextEncoder().encode('memory bytes');
    const object = await backend.put('k', bytes, 'text/plain');
    expect(object.size).toBe(bytes.byteLength);
    expect(await backend.exists('k')).toBe(true);
    expect(Buffer.from((await backend.get('k'))!).toString()).toBe(
      'memory bytes',
    );

    // 写入的是副本：外部改动不影响已存内容
    bytes[0] = 88;
    expect(Buffer.from((await backend.get('k'))!).toString()).toBe(
      'memory bytes',
    );

    expect(await backend.delete('k')).toBe(true);
    expect(await backend.get('k')).toBeNull();
  });
});

describe('resolveStorageBackend', () => {
  it('按 STORAGE_DRIVER 切换驱动并维护单例', () => {
    const before = process.env.STORAGE_DRIVER;
    try {
      process.env.STORAGE_DRIVER = 'memory';
      expect(resolveStorageBackend()).toBeInstanceOf(MemoryStorageBackend);

      process.env.STORAGE_DRIVER = 'local';
      expect(resolveStorageBackend()).toBeInstanceOf(LocalStorageBackend);

      process.env.STORAGE_DRIVER = 'unknown-driver';
      expect(resolveStorageBackend()).toBeInstanceOf(LocalStorageBackend);

      process.env.STORAGE_DRIVER = 'memory';
      resetStorageBackend();
      const instance = getStorageBackend();
      expect(instance).toBeInstanceOf(MemoryStorageBackend);
      expect(getStorageBackend()).toBe(instance);
    } finally {
      if (before === undefined) delete process.env.STORAGE_DRIVER;
      else process.env.STORAGE_DRIVER = before;
    }
  });
});

describe('分片上传全流程', () => {
  it('init → part（含越界校验）→ complete 合并字节并清理分片', async () => {
    const initResult = await initChunkUpload(
      ctx({
        body: {
          chunkSize: 5,
          mimeType: 'text/plain',
          name: 'chunk.txt',
          size: 11,
          totalChunks: 3,
        },
      }),
    );
    const session = dataOf<{
      chunkSize: number;
      totalChunks: number;
      uploadId: string;
    }>(initResult);
    expect(session.totalChunks).toBe(3);
    expect(session.chunkSize).toBe(5);
    expect(session.uploadId).toBeTruthy();

    const pieces = ['hello', ' ', 'antdv'];
    for (let index = 0; index < pieces.length; index += 1) {
      const result = await uploadChunkPart(
        ctx({
          body: { partNumber: String(index + 1), uploadId: session.uploadId },
          files: {
            file: new NodeFile([pieces[index]!], `part${index + 1}.txt`, {
              type: 'text/plain',
            }),
          },
        }),
      );
      expect((result as { code: number }).code).toBe(200);
    }

    const outOfRange = await uploadChunkPart(
      ctx({
        body: { partNumber: '4', uploadId: session.uploadId },
        files: { file: new NodeFile(['x'], 'x.txt') },
      }),
    );
    expect((outOfRange as { code: number }).code).toBe(400);

    const completeResult = await completeChunkUpload(
      ctx({ body: { uploadId: session.uploadId } }),
    );
    const record = dataOf<{
      id: number;
      name: string;
      size: number;
      storageKey: string;
    }>(completeResult);
    expect(record.name).toBe('chunk.txt');
    expect(record.size).toBe(11);

    const backend = getStorageBackend();
    const merged = await backend.get(record.storageKey);
    expect(Buffer.from(merged!).toString()).toBe('hello antdv');
    expect(await backend.exists(`${record.storageKey}.part1`)).toBe(false);
    expect(await backend.exists(`${record.storageKey}.part3`)).toBe(false);

    const saved = uploadDb.UPLOAD_DB.find(
      (item) => item.uploadId === session.uploadId,
    );
    expect(saved?.status).toBe('completed');
    expect(saved?.uploadedChunks.sort()).toEqual([1, 2, 3]);
    expect(fileDb.FILE_DB.find((item) => item.id === record.id)?.name).toBe(
      'chunk.txt',
    );
  });

  it('分片未齐时拒绝合并并提示缺失序号', async () => {
    const initResult = await initChunkUpload(
      ctx({
        body: { name: 'missing.txt', size: 10, totalChunks: 2 },
      }),
    );
    const { uploadId } = dataOf<{ uploadId: string }>(initResult);

    const result = await completeChunkUpload(ctx({ body: { uploadId } }));
    expect((result as { code: number }).code).toBe(400);
    expect((result as { message: string }).message).toContain('缺少分片');
  });
});

describe('upload-binary / download', () => {
  it('上传落盘后可通过下载接口按 base64 读回', async () => {
    const content = 'binary-content';
    const uploadResult = await uploadBinary(
      ctx({
        body: { path: '/' },
        files: {
          file: new NodeFile([content], 'hello.txt', { type: 'text/plain' }),
        },
        headers: { authorization: 'token_admin_1' },
      }),
    );
    const record = dataOf<{
      downloadUrl: string;
      id: number;
      storageKey: string;
    }>(uploadResult);
    expect(record.downloadUrl).toBe(`/system/file/${record.id}/download`);
    expect(await getStorageBackend().exists(record.storageKey)).toBe(true);

    const downloadResult = await downloadFile(
      ctx({
        headers: { authorization: 'token_admin_1' },
        params: { id: String(record.id) },
      }),
    );
    const payload = dataOf<{
      base64: string;
      filename: string;
      mimeType: string;
    }>(downloadResult);
    expect(payload.filename).toBe('hello.txt');
    expect(payload.mimeType).toBe('text/plain');
    expect(Buffer.from(payload.base64, 'base64').toString()).toBe(content);

    const missing = await downloadFile(
      ctx({ params: { id: '999999' } }),
    );
    expect((missing as { code: number }).code).toBe(404);
  });

  it('下载接口执行数据级权限：非 owner 且无权限码返回 403', async () => {
    const uploadResult = await uploadBinary(
      ctx({
        files: { file: new NodeFile(['secret'], 'secret.txt') },
        headers: { authorization: 'token_admin_1' },
      }),
    );
    const { id } = dataOf<{ id: number }>(uploadResult);

    const denied = await downloadFile(
      ctx({
        headers: { authorization: 'token_custom_2' },
        params: { id: String(id) },
      }),
    );
    expect((denied as { code: number }).code).toBe(403);

    const owner = await downloadFile(
      ctx({
        headers: { authorization: 'token_admin_1' },
        params: { id: String(id) },
      }),
    );
    expect((owner as { code: number }).code).toBe(200);
  });
});

describe('canAccessFile', () => {
  it('owner / admin 通配 / 显式权限 / 其他账号', () => {
    const [admin, custom] = accounts;

    // admin 通配
    expect(canAccessFile(admin, { uploaderId: 'custom' })).toBe(true);
    // 上传者本人
    expect(canAccessFile(custom, { uploaderId: 'custom' })).toBe(true);
    expect(canAccessFile(custom, { uploader: 'custom' })).toBe(true);
    // 其他用户既不是 owner 也没有 FILE_DOWNLOAD
    expect(canAccessFile(custom, { uploaderId: 'admin' })).toBe(false);
    expect(canAccessFile(undefined, { uploaderId: 'custom' })).toBe(false);

    // 显式授予权限码后放行
    const granted = {
      ...custom!,
      permissions: [...custom!.permissions, 'system:file:download'],
    };
    expect(canAccessFile(granted, { uploaderId: 'admin' })).toBe(true);
  });
});
