/**
 * 分片上传：初始化会话
 *
 * 只创建元数据与一个逻辑 storageKey；分片字节由 /part 写入。
 */

import { randomUUID } from 'node:crypto';

import dayjs from 'dayjs';

import { ApiCode } from '../../../../contracts/codes';
import { PermissionCode } from '../../../../contracts/permissions';
import { defineRoute, type ApiRouteInput } from '../../../../runtime';
import {
  nextUploadSessionId,
  UPLOAD_DB,
  type UploadSession,
} from '../../../../utils/db/upload-session';
import { bizError, success } from '../../../../utils/response';

const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024;

export function initChunkUpload(context: ApiRouteInput) {
  const name = String(context.body.name ?? '').trim();
  const size = Number(context.body.size ?? 0);
  const totalChunks = Number(context.body.totalChunks);
  const chunkSizeRaw = Number(context.body.chunkSize ?? DEFAULT_CHUNK_SIZE);

  if (!name) {
    return bizError(ApiCode.BAD_REQUEST, '文件名不能为空');
  }
  if (!Number.isFinite(size) || size < 0) {
    return bizError(ApiCode.BAD_REQUEST, '文件大小不合法');
  }
  if (!Number.isInteger(totalChunks) || totalChunks < 1) {
    return bizError(ApiCode.BAD_REQUEST, '分片总数必须为正整数');
  }
  if (!Number.isFinite(chunkSizeRaw) || chunkSizeRaw <= 0) {
    return bizError(ApiCode.BAD_REQUEST, '分片大小不合法');
  }

  const uploadId = randomUUID();
  const session: UploadSession = {
    chunkSize: chunkSizeRaw,
    id: nextUploadSessionId(),
    mimeType: String(context.body.mimeType ?? 'application/octet-stream'),
    name,
    path: String(context.body.path ?? '/'),
    size,
    status: 'uploading',
    storageKey: `files/chunk/${dayjs().format('YYYY-MM-DD')}/${uploadId}`,
    totalChunks,
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    uploadId,
    uploadedChunks: [],
  };
  UPLOAD_DB.push(session);

  return success({
    chunkSize: session.chunkSize,
    totalChunks: session.totalChunks,
    uploadId,
  });
}

export default defineRoute({
  handler: initChunkUpload,
  method: 'POST',
  path: '/system/file/chunk/init',
  permission: PermissionCode.FILE_UPLOAD,
  title: '初始化分片上传',
});
