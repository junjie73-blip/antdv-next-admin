import dayjs from 'dayjs';
import { z } from 'zod';

import { PermissionCode } from '../../../contracts/permissions';
import { validate } from '../../../contracts/validation';
import {
  TEMPLATE_DB,
  type ApprovalNodeDef,
  type ApprovalTemplate,
} from '../../../utils/db/approval-template';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

const nodeSchema = z.object({
  approverRule: z
    .enum(['fixed', 'initiator', 'leader', 'role'])
    .optional()
    .default('fixed'),
  assignee: z.string().trim().min(1, '节点审批人不能为空').max(64),
  dueHours: z.coerce
    .number()
    .min(1, '处理时限至少 1 小时')
    .max(720, '处理时限不能超过 720 小时')
    .optional()
    .default(24),
  id: z.string().trim().min(1, '节点ID不能为空').max(64),
  mode: z.enum(['parallel', 'sequential']).optional().default('sequential'),
  name: z.string().trim().min(1, '节点名称不能为空').max(64),
  required: z.boolean().optional().default(true),
  type: z.enum(['approval', 'archive', 'cc']),
});

const templateSchema = z
  .object({
    code: z.string().trim().max(64).optional(),
    description: z.string().max(500).optional().default(''),
    mode: z.enum(['parallel', 'sequential']).optional().default('sequential'),
    name: z.string().trim().min(1, '模板名称不能为空').max(64),
    nodes: z.array(nodeSchema).min(1, '至少配置一个流程节点'),
    owner: z.string().trim().max(64).optional(),
    status: z.enum(['disabled', 'enabled']).optional().default('enabled'),
  })
  .refine((data) => data.nodes.some((node) => node.type === 'approval'), {
    message: '至少需要一个审批节点',
    path: ['nodes'],
  });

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
