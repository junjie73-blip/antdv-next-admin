/**
 * 真实二进制上传：multipart/form-data 的 `file` 字段直接落存储，并登记 FILE_DB。
 *
 * 与既有 `/system/file/upload` 的区别：那个接口只登记元数据不落盘（保持原样兼容），
 * 本接口负责真实字节流。业务 handler 仍框架无关，文件由 runtime 解析进 context.files。
 */

import { randomUUID } from 'node:crypto';

import dayjs from 'dayjs';

import { ApiCode } from '../../../contracts/codes';
import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute, type ApiRouteInput } from '../../../runtime';
import { resolveAccount } from '../../../utils/accounts';
import {
  FILE_DB,
  formatFileSize,
  getFileTypeFromExt,
  nextFileId,
  type FileRecord,
} from '../../../utils/db/file';
import { bizError, success } from '../../../utils/response';
import { getStorageBackend } from '../../../utils/storage';

/** 只保留安全的文件名片段，避免把原始 name 里的分隔符带进 key */
function safeName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/]/g, '_')
    .replace(/[^\w.\-\u4e00-\u9fa5]/g, '_')
    .replace(/^\.+/, '');
  return (cleaned || 'file').slice(-80);
}

export async function uploadBinary(context: ApiRouteInput) {
  const file = context.files.file;
  if (!file) {
    return bizError(ApiCode.BAD_REQUEST, '缺少文件字段 file');
  }

  const account = resolveAccount(context.headers);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name || String(context.body.name ?? 'unnamed');
  const extension = name.includes('.')
    ? (name.split('.').pop() ?? '').toLowerCase()
    : '';
  const derived = getFileTypeFromExt(extension);
  const mimeType = file.type || derived.mimeType;
  const key = `files/${dayjs().format('YYYY-MM-DD')}/${randomUUID()}-${safeName(name)}`;
  const object = await getStorageBackend().put(key, bytes, mimeType);

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const record = {
    createdAt: now,
    extension,
    id: nextFileId(),
    isFolder: false,
    mimeType,
    name,
    parentId:
      context.body.parentId === undefined
        ? null
        : Number(context.body.parentId),
    path: String(context.body.path ?? '/'),
    size: object.size,
    sizeDisplay: formatFileSize(object.size),
    type: derived.type,
    updatedAt: now,
    uploader: account.profile.username,
    // FileRecord.uploaderId 历史类型为 number，这里存 username 供数据级权限判定；
    // 写入 data JSON 后按字符串读回，canAccessFile 两种形态都兼容。
    uploaderId: account.profile.username as unknown as number,
    storageKey: object.key,
  };

  FILE_DB.push(record as FileRecord);

  // 返回 downloadUrl 供前端直接 GET；base64 同时给出，便于不支持大响应的场景兜底
  return success(
    {
      ...record,
      downloadUrl: `/system/file/${record.id}/download`,
    },
    '文件上传成功',
  );
}

export default defineRoute({
  handler: uploadBinary,
  method: 'POST',
  path: '/system/file/upload-binary',
  permission: PermissionCode.FILE_UPLOAD,
  title: '二进制文件上传',
});
