import { PermissionCode } from '../../../contracts/permissions';
import {
  TEMPLATE_DB,
  type ApprovalTemplate,
} from '../../../utils/db/approval-template';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 审批模板详情：编辑页按 id 拉取，避免列表分页/筛选变化后拿不到草稿。
 * 列表接口已经带 nodes，这里返回同一份完整记录（含 position / edges）。
 */
export default defineRoute({
  handler(context) {
    const id = Number(context.params.id);
    if (!Number.isFinite(id) || id <= 0)
      return bizError(400, '无效的审批模板ID');
    const record: ApprovalTemplate | undefined = TEMPLATE_DB.find(
      (row) => row.id === id,
    );
    if (!record) return bizError(404, '审批模板不存在或已被删除');
    return success(record, '获取审批模板详情成功');
  },
  method: 'GET',
  path: '/approval/template/:id',
  permission: PermissionCode.APPROVAL_TEMPLATE_LIST,
});
