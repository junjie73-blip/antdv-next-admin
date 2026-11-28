/**
 * 权限点树（GET /api/system/permission/tree）
 *
 * 按一级模块分组，组内按 sortOrder 排序；用于权限分配弹窗的分组展示。
 */
import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { PERMISSION_DB, type PermissionItem } from '../../../utils/db/permission';
import { success } from '../../../utils/response';

const MODULE_NAMES: Record<string, string> = {
  system: '系统管理',
  job: '定时任务',
  approval: '审批管理',
  demo: '演示中心',
  security: '安全中心',
};

export interface PermissionGroup {
  module: string;
  name: string;
  children: PermissionItem[];
}

export default defineRoute({
  handler() {
    const groups = new Map<string, PermissionGroup>();
    for (const item of [...PERMISSION_DB]) {
      let group = groups.get(item.module);
      if (!group) {
        group = {
          module: item.module,
          name: MODULE_NAMES[item.module] ?? item.module,
          children: [],
        };
        groups.set(item.module, group);
      }
      group.children.push(item);
    }

    const tree = [...groups.values()]
      .map((group) => ({
        ...group,
        children: group.children.sort(
          (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
        ),
      }))
      .sort((a, b) => a.module.localeCompare(b.module));

    return success(tree, '获取权限点树成功');
  },
  method: 'GET',
  path: '/system/permission/tree',
  permission: PermissionCode.PERMISSION_LIST,
});
