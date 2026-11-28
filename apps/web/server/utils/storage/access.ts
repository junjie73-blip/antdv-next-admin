/**
 * 文件访问判定与持久记录辅助
 *
 * 下载是「数据级」权限：不是有 FILE_DOWNLOAD 就能读所有文件，还要满足
 * owner（上传者本人）/ admin 通配 / 显式授权三者之一。其余文件操作由
 * defineRoute 的 permission 声明在中间件层统一拦截，不在这里重复校验。
 */

import { hasPermission, PermissionCode } from '../../contracts/permissions';
import type { Account } from '../accounts';
import type { FileRecord } from '../db/file';

/**
 * FILE_DB 的契约类型里没有 storageKey，但写入时作为额外字段存进 data JSON
 * 并被集合代理原样读回。这里补一层本地类型，避免各 handler 各自断言。
 */
export type StoredFileRecord = FileRecord & { storageKey?: string };

export function storageKeyOf(file: StoredFileRecord): string | undefined {
  return file.storageKey;
}

export interface AccessibleFile {
  uploader?: string;
  uploaderId?: number | string;
}

/**
 * 判断账号能否访问某个文件。
 *
 * - admin（`permissions: ['*']`）通配放行；
 * - 上传者本人放行（uploaderId 或 uploader 存的是 username；历史数据 uploaderId
 *   是数字，因此两种字段都比对，兼容旧记录）；
 * - 其余账号需显式持有 FILE_DOWNLOAD 权限码。
 */
export function canAccessFile(
  account: Account | undefined,
  file: AccessibleFile,
  permissionCode: string = PermissionCode.FILE_DOWNLOAD,
): boolean {
  if (!account) return false;
  if (hasPermission(account, PermissionCode.ALL)) return true;
  const username = account.profile.username;
  if (String(file.uploaderId ?? '') === username) return true;
  if (file.uploader === username) return true;
  return hasPermission(account, permissionCode);
}
