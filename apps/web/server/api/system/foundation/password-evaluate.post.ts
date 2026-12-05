import { PermissionCode } from '../../../contracts/permissions';
import { z } from 'zod';

import {
  DEFAULT_PASSWORD_POLICY,
  evaluatePassword,
} from '../../../foundation/password-policy';
import { success } from '../../../utils/response';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';

const schema = z.object({
  history: z.array(z.string().max(256)).max(20).optional().default([]),
  password: z.string().max(256),
});

/** 密码强度评估：只返回评分与问题码，不回显、不记录明文口令。 */
export default defineRoute({
  handler({ data }) {
    const input = validate(schema, data, 'body');
    return success(evaluatePassword(input.password, DEFAULT_PASSWORD_POLICY, input.history), '评估完成');
  },
  method: 'POST',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/password-evaluate',
});
