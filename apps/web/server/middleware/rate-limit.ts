/**
 * 请求限流中间件
 *
 * 按「路径 + IP」做固定窗口计数，默认 600 次 / 60 秒，可通过
 * SECURITY_RATE_LIMIT_MAX / SECURITY_RATE_LIMIT_WINDOW_MS 覆盖。
 * 放行与拒绝均下发 ratelimit-* 响应头，超限额外给 retry-after。
 * 静态资源、文档与 WebSocket 握手路径豁免，避免误伤。
 */

import type { MiddlewareHandler } from 'hono';

import { ApiCode } from '../contracts/codes';
import {
  GUARD_EXEMPT_PATHS,
  RateLimiter,
  clientIpOf,
  pathMatches,
  rateLimitHeaders,
} from '../utils/security/guard';

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const max = positiveInt(process.env.SECURITY_RATE_LIMIT_MAX, 600);
const windowMs = positiveInt(
  process.env.SECURITY_RATE_LIMIT_WINDOW_MS,
  60_000,
);
const limiter = new RateLimiter();

export const rateLimitMiddleware: MiddlewareHandler = async (c, next) => {
  const path = c.req.path;
  if (pathMatches(path, GUARD_EXEMPT_PATHS)) {
    await next();
    return;
  }

  const headers: Record<string, string | undefined> = {};
  c.req.raw.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const ip = c.var.clientIp || clientIpOf(headers) || 'unknown';

  const consumed = limiter.consume(`${path}:${ip}`, max, windowMs);
  const limitHeaders = rateLimitHeaders(consumed);
  for (const [name, value] of Object.entries(limitHeaders)) {
    c.header(name, value);
  }

  if (!consumed.allowed) {
    c.header('retry-after', limitHeaders['ratelimit-reset'] ?? '60');
    return c.json(
      {
        code: ApiCode.TOO_MANY_REQUESTS,
        data: null,
        message: '请求过于频繁，请稍后再试',
      },
      429,
    );
  }

  await next();
};
