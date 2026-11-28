/**
 * 新增权限点（POST /api/system/permission）
 *
 * 权限码唯一；id 由服务端生成，时间由服务端写入。
 * 用 PERMISSION_ASSIGN 而非 PERMISSION_LIST：新增权限点等同于扩充可授予的能力，
 * 与「分配权限」同属授权类操作，只读角色不应具备此能力（仓库没有独立的
 * PERMISSION_ADD 权限码，故选用语义最近的 PERMISSION_ASSIGN）。
 */
import dayjs from 'dayjs';

import { PermissionCode } from '../../../contracts/permissions';
import { permissionSaveSchema } from '../../../contracts/permission-schema';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';
import {
  nextPermissionId,
  PERMISSION_DB,
  type PermissionItem,
} from '../../../utils/db/permission';
import { bizError, success } from '../../../utils/response';

export default defineRoute({
  handler({ data }) {
    const body = validate(permissionSaveSchema, data, 'body');

    if (PERMISSION_DB.some((item) => item.code === body.code)) {
      return bizError(409, `权限码已存在：${body.code}`);
    }

    const item: PermissionItem = {
      id: nextPermissionId(),
      ...body,
      updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    };
    PERMISSION_DB.push(item);
    return success(item, '新增权限点成功');
  },
  method: 'POST',
  path: '/system/permission',
  permission: PermissionCode.PERMISSION_ASSIGN,
});
