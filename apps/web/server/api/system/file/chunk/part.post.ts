/**
 * 分片上传：上传单个分片
 *
 * multipart 字段：uploadId、partNumber（字符串，由 runtime 放入 body）、file。
 * 分片键 `<storageKey>.part<partNumber>`；重复上传同一 partNumber 直接覆盖字节，
 * uploadedChunks 用 includes 去重，天然幂等。
 */

import { ApiCode } from '../../../../contracts/codes';
import { PermissionCode } from '../../../../contracts/permissions';
import { defineRoute, type ApiRouteInput } from '../../../../runtime';
import {
  updateChunk,
  UPLOAD_DB,
} from '../../../../utils/db/upload-session';
import { bizError, success } from '../../../../utils/response';
import { getStorageBackend } from '../../../../utils/storage';

export async function uploadChunkPart(context: ApiRouteInput) {
  const uploadId = String(context.body.uploadId ?? '');
  const partNumber = Number(context.body.partNumber);
  const file = context.files.file;

  const session = UPLOAD_DB.find((item) => item.uploadId === uploadId);
  if (!session) {
    return bizError(ApiCode.NOT_FOUND, '上传会话不存在');
  }
  if (session.status === 'completed') {
    return bizError(ApiCode.CONFLICT, '上传会话已完成，不能继续上传分片');
  }
  if (
    !Number.isInteger(partNumber) ||
    partNumber < 1 ||
    partNumber > session.totalChunks
  ) {
    return bizError(ApiCode.BAD_REQUEST, '分片序号超出范围');
  }
  if (!file) {
    return bizError(ApiCode.BAD_REQUEST, '缺少文件字段 file');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  await getStorageBackend().put(
    `${session.storageKey}.part${partNumber}`,
    bytes,
    'application/octet-stream',
  );
  updateChunk(uploadId, partNumber);

  return success(
    { partNumber, uploadId, uploaded: true },
    '分片上传成功',
  );
}

export default defineRoute({
  handler: uploadChunkPart,
  method: 'POST',
  path: '/system/file/chunk/part',
  permission: PermissionCode.FILE_UPLOAD,
  title: '上传分片',
});
