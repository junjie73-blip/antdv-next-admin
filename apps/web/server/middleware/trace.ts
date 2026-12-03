/**
 * 链路追踪中间件
 *
 * 从 x-request-id / x-trace-id 透传链路号，缺失时生成 UUID；
 * 同时挂到 c.var.traceId 并回写响应头，前端报错可凭该号在审计日志里定位同一请求。
 */

import { randomUUID } from 'node:crypto';

import type { MiddlewareHandler } from 'hono';

import { runWithTrace } from '../observability/trace-context';
import { startSpan } from '../observability/tracing';
import { resolveAccount } from '../utils/accounts';
import { isInternalLogPath } from '../utils/db/request-log';

export const traceMiddleware: MiddlewareHandler = async (c, next) => {
  const traceId =
    c.req.header('x-request-id') ||
    c.req.header('x-trace-id') ||
    randomUUID();
  const parentSpanId = c.req.header('x-parent-span-id');

  c.set('traceId', traceId);
  c.header('x-request-id', traceId);
  c.header('x-trace-id', traceId);

  const method = c.req.method.toUpperCase();
  const path = c.req.path;
  // 探针与文档端点不建链路，避免把 span 表刷爆
  if (isInternalLogPath(path)) {
    await next();
    return;
  }

  const actor = resolveAccount(
    Object.fromEntries(c.req.raw.headers.entries()),
  ).profile.username;
  const root = startSpan('http.request', 'server', {
    traceId,
    ...(parentSpanId ? { parentSpanId } : {}),
    method,
    path,
    actor,
  });

  await runWithTrace(
    {
      traceId,
      rootSpanId: root.spanId,
      activeSpanId: root.spanId,
      method,
      path,
      actor,
    },
    async () => {
      try {
        await next();
      } finally {
        root.end(c.res.status >= 400 ? 1 : 0, { status: c.res.status });
      }
    },
  );
};
