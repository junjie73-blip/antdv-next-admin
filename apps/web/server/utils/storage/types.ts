/**
 * 文件存储抽象层类型契约
 *
 * 业务层只依赖 StorageBackend 接口，不关心字节落在磁盘还是内存里：
 * 生产默认 Local（apps/web/.data/uploads），单测切 Memory。
 * 接口刻意保持异步且框架无关 —— handler 里不出现任何 Hono Context。
 */

export interface StorageObject {
  /** 存储键（业务侧生成的逻辑路径，如 files/2026-11-27/<uuid>-a.txt） */
  key: string;
  /** 实际字节数 */
  size: number;
  /** 上传时声明的 MIME 类型 */
  mimeType: string;
  /** ISO 时间戳 */
  createdAt: string;
}

export interface StorageBackend {
  /** 写入（同名覆盖）并返回对象元数据 */
  put(key: string, data: Uint8Array, mimeType: string): Promise<StorageObject>;
  /** 读取；不存在返回 null */
  get(key: string): Promise<Uint8Array | null>;
  /** 删除；返回是否真的删掉了一个对象 */
  delete(key: string): Promise<boolean>;
  /** 是否存在 */
  exists(key: string): Promise<boolean>;
  /** 可供前端直接访问的逻辑 URL（诊断/扩展用，当前下载走 base64 信封） */
  url(key: string): string;
}
