import { PermissionCode } from '../../../contracts/permissions';
import { TEMPLATE_DB } from '../../../utils/db/approval-template';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 删除审批模板：仓储层 splice 走软删除，已发起单据的节点快照不受影响；
 * 之后 ensureFlow 若找不到模板会自动回退到内置审批规则。
 */
export default defineRoute({
  handler({ params }) {
    const id = Number(params.id);
    if (!Number.isFinite(id) || id <= 0)
      return bizError(400, '无效的审批模板ID');
    const index = TEMPLATE_DB.findIndex((row) => row.id === id);
    if (index === -1) return bizError(404, '审批模板不存在或已被删除');
    TEMPLATE_DB.splice(index, 1);
    return success({ id }, '删除审批模板成功');
  },
  method: 'DELETE',
  path: '/approval/template/:id',
  permission: PermissionCode.APPROVAL_TEMPLATE_REMOVE,
});
