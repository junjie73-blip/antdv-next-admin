/**
 * 分配角色权限（PUT /api/system/role/:id/permissions）
 *
 * 权限真源是 tb_role_permission 关联表，调用 syncRolePermissionLinks 做差集增删，
 * 不在 tb_role 业务行冗余 permissionIds，避免双写不一致。
 */
import { PermissionCode } from '../../../../contracts/permissions';
import {
  idParamSchema,
  permissionIdsSchema,
} from '../../../../contracts/permission-schema';
import { validate } from '../../../../contracts/validation';
import { defineRoute } from '../../../../runtime';
import { syncRolePermissionLinks } from '../../../../utils/db/permission';
import { ROLE_DB } from '../../../../utils/db/role';
import { bizError, success } from '../../../../utils/response';

export default defineRoute({
  handler({ params, data }) {
    const { id } = validate(idParamSchema, params, 'params');
    const { permissionIds } = validate(permissionIdsSchema, data, 'body');

    if (!ROLE_DB.some((role) => role.id === id)) {
      return bizError(404, '角色不存在');
    }

    const uniqueIds = [...new Set(permissionIds)];
    syncRolePermissionLinks(id, uniqueIds);

    return success({ permissionIds: uniqueIds }, '更新角色权限成功');
  },
  method: 'PUT',
  path: '/system/role/:id/permissions',
  permission: PermissionCode.PERMISSION_ASSIGN,
});
