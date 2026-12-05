import { PermissionCode } from '../../../contracts/permissions';
import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { issueConfirmToken } from '../../../foundation/confirm-token';
import { confirmSecret, confirmTokenStore } from '../../../foundation/runtime';
import { resolveAccount } from '../../../utils/accounts';
import { success } from '../../../utils/response';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';

const schema = z.object({
  action: z.string().trim().min(1).max(64),
  subject: z.string().trim().min(1).max(128),
});

/** 为危险操作签发一次性确认令牌（5 分钟有效）。 */
export default defineRoute({
  handler(context) {
    const input = validate(schema, context.data, 'body');
    const actor = resolveAccount(context.headers).profile.username;
    const issued = issueConfirmToken(
      { ...input, actor, nonce: randomUUID() },
      confirmSecret(),
      Date.now(),
      confirmTokenStore,
    );
    return success(
      { expiresAt: issued.expiresAt, token: issued.token },
      '确认令牌已签发',
    );
  },
  method: 'POST',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/confirm-token',
});
