/**
 * 租户解析中间件
 *
 * 优先级：x-tenant-id 头 > tenantId query > token 内嵌租户 > 环境变量 > 'default'。
 * 演示 token 形如 token_admin_<timestamp>（无租户）；扩展形如
 * token_admin_<tenant>_<timestamp> 时取中间段作为租户。
 */

import type { MiddlewareHandler } from 'hono';

import { TOKEN_PREFIX } from '../utils/accounts';

function tenantFromToken(token: string | undefined): string | undefined {
  const raw = (token ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!raw.startsWith(TOKEN_PREFIX)) return undefined;

  const parts = raw.slice(TOKEN_PREFIX.length).split('_');
  if (parts.length < 3) return undefined;

  const candidate = parts[1]?.trim();
  // 标准 token 的第二段是时间戳，不能当租户
  return candidate && !/^\d+$/.test(candidate) ? candidate : undefined;
}

export const tenantResolverMiddleware: MiddlewareHandler = async (c, next) => {
  const tenantId =
    c.req.header('x-tenant-id')?.trim() ||
    c.req.query('tenantId')?.trim() ||
    tenantFromToken(c.req.header('authorization')) ||
    process.env.DEFAULT_TENANT_ID ||
    'default';

  c.set('tenantId', tenantId);
  await next();
};
