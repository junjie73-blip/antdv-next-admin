/**
 * 编辑权限点（PUT /api/system/permission/:id）
 *
 * 只更新传入字段；权限码冲突返回 409。授权类操作使用 PERMISSION_ASSIGN。
 */
import dayjs from 'dayjs';

import { PermissionCode } from '../../../contracts/permissions';
import {
  idParamSchema,
  permissionUpdateSchema,
} from '../../../contracts/permission-schema';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';
import { PERMISSION_DB } from '../../../utils/db/permission';
import { bizError, success } from '../../../utils/response';

export default defineRoute({
  handler({ params, data }) {
    const { id } = validate(idParamSchema, params, 'params');
    const patch = validate(permissionUpdateSchema, data, 'body');
    const idx = PERMISSION_DB.findIndex((item) => item.id === id);

    if (idx === -1) return bizError(404, '权限点不存在');

    if (
      patch.code !== undefined &&
      patch.code !== PERMISSION_DB[idx]!.code &&
      PERMISSION_DB.some((item) => item.code === patch.code)
    ) {
      return bizError(409, `权限码已存在：${patch.code}`);
    }

    PERMISSION_DB[idx] = {
      ...PERMISSION_DB[idx]!,
      ...patch,
      updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    };

    return success(PERMISSION_DB[idx], '更新权限点成功');
  },
  method: 'PUT',
  path: '/system/permission/:id',
  permission: PermissionCode.PERMISSION_ASSIGN,
});
