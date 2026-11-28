/**
 * 分配用户角色（PUT /api/system/user/:id/roles）
 *
 * - tb_user_role 关联表按差集增删（与 syncRoleMenuLinks 同一套语义）；
 * - 同时回写 tb_user.roles 业务字段（角色名数组），保持前端展示契约不变；
 * - 未知 roleId 直接拒绝，避免写入悬空关联。
 */
import dayjs from 'dayjs';

import { PermissionCode } from '../../../../contracts/permissions';
import {
  idParamSchema,
  roleIdsSchema,
} from '../../../../contracts/permission-schema';
import { validate } from '../../../../contracts/validation';
import { defineRoute } from '../../../../runtime';
import { ROLE_DB } from '../../../../utils/db/role';
import { getStore } from '../../../../utils/db/sqlite/runtime';
import { USER_DB } from '../../../../utils/db/user';
import { bizError, success } from '../../../../utils/response';

export default defineRoute({
  handler({ params, data }) {
    const { id } = validate(idParamSchema, params, 'params');
    const { roleIds } = validate(roleIdsSchema, data, 'body');

    const idx = USER_DB.findIndex((user) => user.id === id);
    if (idx === -1) return bizError(404, '用户不存在');

    const uniqueRoleIds = [...new Set(roleIds)];
    const unknown = uniqueRoleIds.filter(
      (roleId) => !ROLE_DB.some((role) => role.id === roleId),
    );
    if (unknown.length > 0) {
      return bizError(400, `角色不存在：${unknown.join(', ')}`);
    }

    const store = getStore();
    const active = store
      .links('tb_user_role', id)
      .map((link) => String(link.role_id));
    const wanted = uniqueRoleIds.map(String);

    for (const roleId of active) {
      if (!wanted.includes(roleId)) store.unlink('tb_user_role', id, roleId);
    }
    for (const roleId of wanted) {
      if (!active.includes(roleId)) store.link('tb_user_role', id, roleId);
    }

    const roleNames = uniqueRoleIds
      .map((roleId) => ROLE_DB.find((role) => role.id === roleId)?.name)
      .filter((name): name is string => Boolean(name));

    USER_DB[idx] = {
      ...USER_DB[idx]!,
      roles: roleNames,
      updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    };

    return success({ roleIds: uniqueRoleIds, roles: roleNames }, '更新用户角色成功');
  },
  method: 'PUT',
  path: '/system/user/:id/roles',
  permission: PermissionCode.ROLE_ASSIGN,
});
