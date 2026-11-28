/**
 * 简单 DDOS 防护中间件
 *
 * 单 IP 1 秒滑动窗口内请求数超过阈值（默认 100）即返回 429。
 * 窗口内时间戳数组会在到期后惰性清理，长时间运行不会无限增长。
 */

import type { MiddlewareHandler } from 'hono';

import { ApiCode } from '../contracts/codes';
import { clientIpOf } from '../utils/security/guard';

const WINDOW_MS = 1_000;
const SWEEP_INTERVAL_MS = 60_000;

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** 默认 100/秒；SECURITY_DDOS_MAX 可覆盖 */
const maxRequests = positiveInt(process.env.SECURITY_DDOS_MAX, 100);
const hits = new Map<string, number[]>();
let lastSweepAt = 0;

function sweep(now: number): void {
  if (now - lastSweepAt < SWEEP_INTERVAL_MS) return;
  lastSweepAt = now;
  for (const [key, timestamps] of hits) {
    if (timestamps.every((at) => now - at >= WINDOW_MS)) hits.delete(key);
  }
}

export const ddosMiddleware: MiddlewareHandler = async (c, next) => {
  const headers: Record<string, string | undefined> = {};
  c.req.raw.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const ip = c.var.clientIp || clientIpOf(headers) || 'unknown';
  const now = Date.now();

  sweep(now);
  const recent = (hits.get(ip) ?? []).filter((at) => now - at < WINDOW_MS);

  if (recent.length >= maxRequests) {
    hits.set(ip, recent);
    c.header('retry-after', '1');
    return c.json(
      {
        code: ApiCode.TOO_MANY_REQUESTS,
        data: null,
        message: '请求过于频繁，请稍后再试',
      },
      429,
    );
  }

  recent.push(now);
  hits.set(ip, recent);
  await next();
};
