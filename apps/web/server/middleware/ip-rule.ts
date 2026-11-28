/**
 * IP 黑白名单中间件
 *
 * 从 SECURITY_DENYLIST_IPS（逗号分隔，支持精确 IP / IPv4 CIDR / 前缀）拦截请求，
 * 并把客户端 IP 挂到 c.var.clientIp 供限流、审计复用。名单为空时全部放行。
 */

import type { MiddlewareHandler } from 'hono';

import { clientIpOf, ipMatches } from '../utils/security/guard';

const denylist = (process.env.SECURITY_DENYLIST_IPS ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

function socketIpOf(env: unknown): string | undefined {
  const incoming = (
    env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined
  )?.incoming;
  return incoming?.socket?.remoteAddress;
}

export const ipRuleMiddleware: MiddlewareHandler = async (c, next) => {
  const headers: Record<string, string | undefined> = {};
  c.req.raw.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const clientIp = clientIpOf(headers, socketIpOf(c.env)) ?? 'unknown';
  c.set('clientIp', clientIp);

  if (ipMatches(clientIp, denylist)) {
    return c.json(
      {
        code: 403,
        data: null,
        message: '请求已被 IP 黑名单拦截',
      },
      403,
    );
  }

  await next();
};
