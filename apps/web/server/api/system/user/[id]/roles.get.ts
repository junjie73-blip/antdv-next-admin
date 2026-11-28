/**
 * 查询用户的角色分配（GET /api/system/user/:id/roles）
 *
 * roleIds 取关联表 tb_user_role；roleOptions 返回全部角色供前端复选框回显。
 * 查看分配与修改分配同属授权类操作，统一用 ROLE_ASSIGN 权限码。
 */
import { PermissionCode } from '../../../../contracts/permissions';
import { idParamSchema } from '../../../../contracts/permission-schema';
import { validate } from '../../../../contracts/validation';
import { defineRoute } from '../../../../runtime';
import { ROLE_DB } from '../../../../utils/db/role';
import { getStore } from '../../../../utils/db/sqlite/runtime';
import { USER_DB } from '../../../../utils/db/user';
import { bizError, success } from '../../../../utils/response';

export default defineRoute({
  handler({ params }) {
    const { id } = validate(idParamSchema, params, 'params');

    if (!USER_DB.some((user) => user.id === id)) {
      return bizError(404, '用户不存在');
    }

    const roleIds = getStore()
      .links('tb_user_role', id)
      .map((link) => Number(link.role_id))
      .filter((roleId) => Number.isFinite(roleId));

    const roleOptions = ROLE_DB.slice()
      .sort((a, b) => a.sort - b.sort || a.id - b.id)
      .map((role) => ({
        id: role.id,
        name: role.name,
        code: role.code,
        disabled: role.status !== 1,
      }));

    return success({ roleIds, roleOptions }, '获取用户角色成功');
  },
  method: 'GET',
  path: '/system/user/:id/roles',
  permission: PermissionCode.ROLE_ASSIGN,
});
