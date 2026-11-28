/**
 * 存储后端诊断接口：暴露当前 driver 与能力集，便于联调确认字节落在哪里。
 */

import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { success } from '../../../utils/response';
import {
  getStorageBackend,
  LocalStorageBackend,
  MemoryStorageBackend,
} from '../../../utils/storage';

export function storageInfo() {
  const backend = getStorageBackend();
  const driver =
    backend instanceof MemoryStorageBackend ? 'memory' : 'local';
  return success({
    capabilities: ['put', 'get', 'delete', 'exists', 'url'],
    driver,
    ...(backend instanceof LocalStorageBackend
      ? { root: backend.root }
      : {}),
  });
}

export default defineRoute({
  handler: storageInfo,
  method: 'GET',
  path: '/system/file/storage',
  permission: PermissionCode.FILE_LIST,
  title: '存储后端诊断',
});
