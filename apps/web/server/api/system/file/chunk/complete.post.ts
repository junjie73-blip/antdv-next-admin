/**
 * 分片上传：校验完整性 → 按 partNumber 顺序合并 → 落最终对象 → 登记 FILE_DB
 *
 * 合并失败时不写元数据、不清理分片，便于重试；成功后再把会话标记为 completed。
 */

import dayjs from 'dayjs';

import { ApiCode } from '../../../../contracts/codes';
import { PermissionCode } from '../../../../contracts/permissions';
import { defineRoute, type ApiRouteInput } from '../../../../runtime';
import { resolveAccount } from '../../../../utils/accounts';
import {
  FILE_DB,
  formatFileSize,
  getFileTypeFromExt,
  nextFileId,
  type FileRecord,
} from '../../../../utils/db/file';
import { UPLOAD_DB } from '../../../../utils/db/upload-session';
import { bizError, success } from '../../../../utils/response';
import { getStorageBackend } from '../../../../utils/storage';

function concatParts(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}

export async function completeChunkUpload(context: ApiRouteInput) {
  const uploadId = String(context.body.uploadId ?? '');
  const session = UPLOAD_DB.find((item) => item.uploadId === uploadId);
  if (!session) {
    return bizError(ApiCode.NOT_FOUND, '上传会话不存在');
  }
  if (session.status === 'completed') {
    return bizError(ApiCode.CONFLICT, '上传会话已完成，请勿重复合并');
  }

  const uploaded = [...session.uploadedChunks].sort((a, b) => a - b);
  const missing = Array.from(
    { length: session.totalChunks },
    (_, index) => index + 1,
  ).filter((part) => !uploaded.includes(part));
  if (missing.length > 0) {
    return bizError(ApiCode.BAD_REQUEST, `缺少分片：${missing.join(', ')}`);
  }

  const storage = getStorageBackend();
  const parts: Uint8Array[] = [];
  for (const part of uploaded) {
    const bytes = await storage.get(`${session.storageKey}.part${part}`);
    if (!bytes) {
      return bizError(ApiCode.BAD_REQUEST, `分片 ${part} 数据不存在`);
    }
    parts.push(bytes);
  }

  const merged = concatParts(parts);
  const object = await storage.put(
    session.storageKey,
    merged,
    session.mimeType,
  );
  for (const part of uploaded) {
    await storage.delete(`${session.storageKey}.part${part}`);
  }

  const account = resolveAccount(context.headers);
  const extension = session.name.includes('.')
    ? (session.name.split('.').pop() ?? '').toLowerCase()
    : '';
  const derived = getFileTypeFromExt(extension);
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const record = {
    createdAt: now,
    extension,
    id: nextFileId(),
    isFolder: false,
    mimeType: session.mimeType,
    name: session.name,
    parentId: null,
    path: session.path,
    size: object.size,
    sizeDisplay: formatFileSize(object.size),
    type: derived.type,
    updatedAt: now,
    uploader: account.profile.username,
    uploaderId: account.profile.username as unknown as number,
    storageKey: object.key,
  };
  FILE_DB.push(record as FileRecord);

  session.status = 'completed';
  session.updatedAt = now;

  return success(
    {
      ...record,
      downloadUrl: `/system/file/${record.id}/download`,
      uploadId,
    },
    '分片上传完成',
  );
}

export default defineRoute({
  handler: completeChunkUpload,
  method: 'POST',
  path: '/system/file/chunk/complete',
  permission: PermissionCode.FILE_UPLOAD,
  title: '完成分片上传',
});
