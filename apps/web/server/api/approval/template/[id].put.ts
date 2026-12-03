import dayjs from 'dayjs';

import { PermissionCode } from '../../../contracts/permissions';
import { validate } from '../../../contracts/validation';
import {
  approvalTemplateSchema as templateSchema,
  TEMPLATE_DB,
  validateApprovalGraph,
  type ApprovalNodeDef,
  type ApprovalTemplate,
} from '../../../utils/db/approval-template';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 编辑审批模板：版本自增，已有单据的节点快照不受影响 */
export default defineRoute({
  handler(context) {
    const id = Number(context.params.id);
    if (!Number.isFinite(id) || id <= 0)
      return bizError(400, '无效的审批模板ID');
    const index = TEMPLATE_DB.findIndex((row) => row.id === id);
    if (index === -1) return bizError(404, '审批模板不存在或已被删除');

    const data = validate(templateSchema, context.data, 'body');
    const nodeIds = data.nodes.map((node) => node.id);
    if (new Set(nodeIds).size !== nodeIds.length)
      return bizError(400, '节点ID不能重复');
    const graph = validateApprovalGraph(data.nodes, data.edges);
    if (!graph.valid) return bizError(400, graph.errors.join('；'));
    const previous = TEMPLATE_DB[index]!;
    const duplicate = TEMPLATE_DB.find(
      (row) => row.id !== id && data.code && row.code === data.code,
    );
    if (duplicate) return bizError(409, '模板编码已存在，请更换');

    const updated: ApprovalTemplate = {
      ...previous,
      ...data,
      code: data.code || previous.code,
      nodes: data.nodes as ApprovalNodeDef[],
      owner: data.owner || previous.owner,
      updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      version: previous.version + 1,
    };
    TEMPLATE_DB[index] = updated;
    return success(updated, '编辑审批模板成功');
  },
  method: 'PUT',
  path: '/approval/template/:id',
  permission: PermissionCode.APPROVAL_TEMPLATE_SAVE,
});
