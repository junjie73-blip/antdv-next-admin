/**
 * 真实文件下载
 *
 * 关键点：handler 必须框架无关，不能在里面直接返回 Hono Response（二进制流）。
 * 因此这里把字节编码成 base64 放进统一信封的 `data`，并附带 downloadUrl 供前端
 * 直接 GET。base64 方案是「保持 handler 框架无关」的取舍；若将来要支持超大文件，
 * 应由 runtime 层统一提供原始 Response 能力，而不是在业务 handler 里绕过信封。
 *
 * 数据级权限：除 defineRoute 声明的 FILE_DOWNLOAD 外，还要过 canAccessFile。
 */

import { ApiCode } from '../../../../contracts/codes';
import { PermissionCode } from '../../../../contracts/permissions';
import { defineRoute, type ApiRouteInput } from '../../../../runtime';
import { resolveAccount } from '../../../../utils/accounts';
import { FILE_DB } from '../../../../utils/db/file';
import { bizError, success } from '../../../../utils/response';
import {
  canAccessFile,
  storageKeyOf,
  type StoredFileRecord,
} from '../../../../utils/storage/access';
import { getStorageBackend } from '../../../../utils/storage';

export async function downloadFile(context: ApiRouteInput) {
  const id = Number(context.params.id);
  const file = FILE_DB.find((item) => item.id === id) as
    | StoredFileRecord
    | undefined;
  if (!file) {
    return bizError(ApiCode.NOT_FOUND, '文件不存在');
  }

  const account = resolveAccount(context.headers);
  if (!canAccessFile(account, file)) {
    return bizError(ApiCode.FORBIDDEN, '无权下载该文件');
  }

  const key = storageKeyOf(file);
  if (!key) {
    return bizError(ApiCode.NOT_FOUND, '文件存储记录不存在');
  }

  const bytes = await getStorageBackend().get(key);
  if (!bytes) {
    return bizError(ApiCode.NOT_FOUND, '文件数据不存在');
  }

  return success({
    base64: Buffer.from(bytes).toString('base64'),
    downloadUrl: `/system/file/${id}/download`,
    filename: file.name,
    mimeType: file.mimeType,
    size: bytes.byteLength,
  });
}

export default defineRoute({
  handler: downloadFile,
  method: 'GET',
  path: '/system/file/:id/download',
  permission: PermissionCode.FILE_DOWNLOAD,
  title: '下载文件',
});
