/**
 * 链路追踪中间件
 *
 * 从 x-request-id / x-trace-id 透传链路号，缺失时生成 UUID；
 * 同时挂到 c.var.traceId 并回写响应头，前端报错可凭该号在审计日志里定位同一请求。
 */

import { randomUUID } from 'node:crypto';

import type { MiddlewareHandler } from 'hono';

export const traceMiddleware: MiddlewareHandler = async (c, next) => {
  const traceId =
    c.req.header('x-request-id') ||
    c.req.header('x-trace-id') ||
    randomUUID();

  c.set('traceId', traceId);
  c.header('x-request-id', traceId);
  c.header('x-trace-id', traceId);

  await next();
};
