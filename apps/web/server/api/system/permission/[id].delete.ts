/**
 * 删除权限点（DELETE /api/system/permission/:id）
 *
 * 内置权限点（BUILTIN_PERMISSIONS 中的 code，绝大多数以 system: 开头，
 * 另有 job: / approval: 前缀）由代码与种子共同维护，删除后会被下一次 seed
 * 重新灌回，造成「删了又出现」的假象，因此一律拒绝删除；
 * 自定义权限点允许删除，并顺带清理 role ↔ permission 关联，避免脏 id 回显。
 */
import { PermissionCode } from '../../../contracts/permissions';
import { idParamSchema } from '../../../contracts/permission-schema';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';
import { ROLE_DB } from '../../../utils/db/role';
import {
  BUILTIN_PERMISSION_CODES,
  PERMISSION_DB,
} from '../../../utils/db/permission';
import { getStore } from '../../../utils/db/sqlite/runtime';
import { bizError, success } from '../../../utils/response';

export default defineRoute({
  handler({ params }) {
    const { id } = validate(idParamSchema, params, 'params');
    const idx = PERMISSION_DB.findIndex((item) => item.id === id);

    if (idx === -1) return bizError(404, '权限点不存在');

    if (BUILTIN_PERMISSION_CODES.has(PERMISSION_DB[idx]!.code)) {
      return bizError(409, '内置权限点不可删除');
    }

    // 关联表按 left(role_id) 查询，逐角色清理指向该权限点的关联
    const store = getStore();
    for (const role of ROLE_DB) {
      const links = store
        .links('tb_role_permission', role.id)
        .filter((link) => Number(link.permission_id) === id);
      for (const link of links) {
        store.unlink('tb_role_permission', role.id, link.permission_id);
      }
    }

    PERMISSION_DB.splice(idx, 1);
    return success({ id }, '删除权限点成功');
  },
  method: 'DELETE',
  path: '/system/permission/:id',
  permission: PermissionCode.PERMISSION_ASSIGN,
});
