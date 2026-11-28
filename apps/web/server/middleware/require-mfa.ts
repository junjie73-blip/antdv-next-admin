/**
 * MFA 二次校验中间件
 *
 * 默认关闭（MFA_REQUIRED=1 才生效）；开启后仅对敏感路径要求 x-mfa-code 头，
 * 缺失返回 HTTP 428 + code 428，与「需要先完成二次验证」的语义一致。
 */

import type { MiddlewareHandler } from 'hono';

import { pathMatches } from '../utils/security/guard';

const SENSITIVE_PATHS: readonly string[] = [
  '/system/user',
  '/system/config',
  '/security',
];

const enabled = process.env.MFA_REQUIRED === '1';

export const requireMfaMiddleware: MiddlewareHandler = async (c, next) => {
  if (!enabled || !pathMatches(c.req.path, SENSITIVE_PATHS)) {
    await next();
    return;
  }

  if (!c.req.header('x-mfa-code')) {
    return c.json(
      {
        code: 428,
        data: null,
        message: '需要多因素认证：缺少 x-mfa-code',
      },
      428,
    );
  }

  await next();
};
