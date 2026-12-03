import dayjs from 'dayjs';

import { resolveAccount } from '../../../utils/accounts';
import { PermissionCode } from '../../../contracts/permissions';
import { validate } from '../../../contracts/validation';
import {
  approvalTemplateSchema as templateSchema,
  nextTemplateId,
  TEMPLATE_DB,
  validateApprovalGraph,
  type ApprovalNodeDef,
  type ApprovalTemplate,
} from '../../../utils/db/approval-template';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 新增审批模板。节点至少包含一个 approval 类型；编码与维护人缺省时由服务端生成。
 */
export default defineRoute({
  handler(context) {
    const data = validate(templateSchema, context.data, 'body');
    const account = resolveAccount(context.headers);
    const id = nextTemplateId();
    const duplicate = TEMPLATE_DB.find((row) => row.code === data.code);
    if (data.code && duplicate)
      return bizError(409, '模板编码已存在，请更换');

    const nodeIds = data.nodes.map((node) => node.id);
    if (new Set(nodeIds).size !== nodeIds.length)
      return bizError(400, '节点ID不能重复');

    const graph = validateApprovalGraph(data.nodes, data.edges);
    if (!graph.valid) return bizError(400, graph.errors.join('；'));

    const record: ApprovalTemplate = {
      code: data.code || `TPL-${String(id).padStart(3, '0')}`,
      description: data.description,
      edges: data.edges,
      id,
      mode: data.mode,
      name: data.name,
      nodes: data.nodes as ApprovalNodeDef[],
      owner: data.owner || account.profile.username,
      status: data.status,
      updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      version: 1,
    };
    TEMPLATE_DB.push(record);
    return success(record, '新增审批模板成功');
  },
  method: 'POST',
  path: '/approval/template',
  permission: PermissionCode.APPROVAL_TEMPLATE_SAVE,
});
