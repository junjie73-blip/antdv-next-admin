/**
 * 响应耗时中间件
 *
 * 通过 x-response-time 响应头下发服务端处理耗时；放在最外层可覆盖限流 / 鉴权拦截。
 */

import { performance } from 'node:perf_hooks';

import type { MiddlewareHandler } from 'hono';

export const timingMiddleware: MiddlewareHandler = async (c, next) => {
  const startedAt = performance.now();
  try {
    await next();
  } finally {
    const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
    c.header('x-response-time', `${durationMs}ms`);
  }
};
