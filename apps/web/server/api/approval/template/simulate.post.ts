import { PermissionCode } from '../../../contracts/permissions';
import { validate } from '../../../contracts/validation';
import {
  approvalTemplateBaseSchema,
  simulateTemplateExecution,
  simulationSampleSchema,
  validateApprovalGraph,
  type ApprovalTemplate,
} from '../../../utils/db/approval-template';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 草稿模拟：只做图校验 + 步骤推演，不写数据库。
 * 前端在「模拟」和「保存前校验」两处共用这个接口，因此错误以业务数据返回，
 * 而不是抛异常，调用方可以直接把 errors 渲染到面板里。
 */
const simulateSchema = approvalTemplateBaseSchema.extend({
  sample: simulationSampleSchema.optional(),
});

export default defineRoute({
  handler(context) {
    const data = validate(simulateSchema, context.data, 'body');
    const graph = validateApprovalGraph(data.nodes, data.edges);
    if (!graph.valid) {
      return success(
        { errors: graph.errors, steps: [], valid: false },
        '图校验未通过',
      );
    }

    const steps = simulateTemplateExecution(data as ApprovalTemplate, data.sample);
    return success({ errors: [], steps, valid: true }, '模拟成功');
  },
  method: 'POST',
  path: '/approval/template/simulate',
  permission: PermissionCode.APPROVAL_TEMPLATE_LIST,
});
