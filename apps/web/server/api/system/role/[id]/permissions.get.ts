/**
 * 查询角色的权限点分配（GET /api/system/role/:id/permissions）
 *
 * permissionIds 取关联表 tb_role_permission，permissions 返回全部权限点供勾选。
 * 查看分配与修改分配同属授权类操作，统一用 PERMISSION_ASSIGN 权限码。
 */
import { PermissionCode } from '../../../../contracts/permissions';
import { idParamSchema } from '../../../../contracts/permission-schema';
import { validate } from '../../../../contracts/validation';
import { defineRoute } from '../../../../runtime';
import {
  PERMISSION_DB,
  rolePermissionIds,
} from '../../../../utils/db/permission';
import { ROLE_DB } from '../../../../utils/db/role';
import { bizError, success } from '../../../../utils/response';

export default defineRoute({
  handler({ params }) {
    const { id } = validate(idParamSchema, params, 'params');

    if (!ROLE_DB.some((role) => role.id === id)) {
      return bizError(404, '角色不存在');
    }

    const permissionIds = rolePermissionIds(id);
    const permissions = [...PERMISSION_DB].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );

    return success({ permissionIds, permissions }, '获取角色权限成功');
  },
  method: 'GET',
  path: '/system/role/:id/permissions',
  permission: PermissionCode.PERMISSION_ASSIGN,
});
