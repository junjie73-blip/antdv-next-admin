/**
 * 分片上传会话数据层（基于 SQLite 的真实仓储）
 *
 * 会话只保存「元数据 + 已到分片序号」，分片字节本身放在 StorageBackend，
 * 键规则 `<storageKey>.part<partNumber>`。这样 DB 与字节存储彼此独立，
 * Memory / Local 后端切换不影响会话状态。
 */

import { defineCollection, nextBizId } from './sqlite';

export type UploadSessionStatus = 'cancelled' | 'completed' | 'uploading';

export interface UploadSession {
  /** 单分片大小（字节） */
  chunkSize: number;
  id: number;
  mimeType: string;
  name: string;
  /** 最终合并后的存储键；分片键由它加后缀派生 */
  storageKey: string;
  size: number;
  status: UploadSessionStatus;
  totalChunks: number;
  updatedAt: string;
  /** 对外暴露的会话号（UUID），接口用这个定位会话，id 仅作库内业务主键 */
  uploadId: string;
  uploadedChunks: number[];
  path: string;
}

export const UPLOAD_DB = defineCollection<UploadSession>({
  table: 'tb_upload_session',
});

/** 新会话业务 id（取库内 max+1，重启不撞号） */
export function nextUploadSessionId(): number {
  return nextBizId('tb_upload_session');
}

/**
 * 登记一个已到达的分片。
 *
 * `uploadedChunks` 在 schema 中是 json 列，集合代理会拦截数组 push 并回写整行；
 * 重复 partNumber 视为幂等覆盖（字节由 storage.put 覆盖），不重复计数。
 */
export function updateChunk(
  sessionId: string,
  partNumber: number,
): boolean {
  const session = UPLOAD_DB.find((item) => item.uploadId === sessionId);
  if (!session) return false;
  if (!session.uploadedChunks.includes(partNumber)) {
    session.uploadedChunks.push(partNumber);
  }
  session.updatedAt = new Date().toISOString();
  return true;
}
