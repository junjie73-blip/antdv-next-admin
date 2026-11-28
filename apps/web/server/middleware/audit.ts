/**
 * 请求审计中间件
 *
 * 只做结构化 console 输出（method / path / 状态码 / 耗时 / traceId / IP），
 * 不写数据库，避免与 db 层形成循环依赖；持久化审计仍由业务层的 recordAudit 负责。
 * 路径先经 masking 的凭据打码，防止密钥出现在 query 里被日志采集。
 */

import { performance } from 'node:perf_hooks';

import type { MiddlewareHandler } from 'hono';

import { maskText } from '../utils/security/masking';

export const auditMiddleware: MiddlewareHandler = async (c, next) => {
  const startedAt = performance.now();
  let status = 500;

  try {
    await next();
    status = c.res?.status ?? 500;
  } finally {
    const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
    const record = {
      at: new Date().toISOString(),
      clientIp: c.var.clientIp ?? null,
      durationMs,
      method: c.req.method.toUpperCase(),
      path: maskText(c.req.path, []).text,
      status,
      traceId: c.var.traceId ?? null,
    };
    console.info(JSON.stringify(record));
  }
};
