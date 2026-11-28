import dayjs from 'dayjs';
import { z } from 'zod';

import { resolveAccount } from '../../../utils/accounts';
import { PermissionCode } from '../../../contracts/permissions';
import { validate } from '../../../contracts/validation';
import {
  nextTemplateId,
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

    const record: ApprovalTemplate = {
      code: data.code || `TPL-${String(id).padStart(3, '0')}`,
      description: data.description,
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
