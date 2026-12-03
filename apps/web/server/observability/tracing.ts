/**
 * 轻量链路追踪运行时。
 *
 * - 一个请求一棵 span 树，父子关系由 AsyncLocalStorage 维护；
 * - 中间件 / handler / SQL 三类 span 自动采集，不需要业务代码埋点；
 * - SQL 超过阈值额外落慢查询表，SQL 文本已做字面量归一化。
 */

import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import type { MiddlewareHandler } from 'hono';

import {
  appendSlowSql,
  inspectSql,
  isInternalSql,
  normalizeParams,
  normalizeSql,
} from '../utils/db/slow-sql';
import { appendSpan, endSpan } from '../utils/db/trace-span';

import { isSuppressed } from './suppress';
import { currentTrace, withActiveSpan } from './trace-context';

/** 慢 SQL 阈值：默认 50ms，环境变量可覆盖（演示环境可调低以便造数据） */
export function slowSqlThreshold(): number {
  const raw = Number(process.env.SLOW_SQL_THRESHOLD_MS);
  return Number.isFinite(raw) && raw >= 0 ? raw : 50;
}

export interface SpanHandle {
  spanId: string;
  end: (status?: 0 | 1, attributes?: Record<string, unknown>) => void;
}

export interface StartSpanOptions {
  traceId?: string;
  parentSpanId?: string;
  method?: string;
  path?: string;
  actor?: string;
  attributes?: Record<string, unknown>;
}

/** 创建一个 span 并立即落库；无链路上下文时返回空操作句柄 */
export function startSpan(
  name: string,
  kind: 'server' | 'middleware' | 'route' | 'db' | 'custom',
  options: StartSpanOptions = {},
): SpanHandle {
  const context = currentTrace();
  const traceId = options.traceId ?? context?.traceId;
  if (!traceId) {
    return {
      spanId: '',
      end: () => undefined,
    };
  }
  const startedAt = performance.now();
  const spanId = randomUUID();
  const parentSpanId = options.parentSpanId ?? context?.activeSpanId;
  appendSpan({
    traceId,
    spanId,
    ...(parentSpanId ? { parentSpanId } : {}),
    name: name.slice(0, 300),
    kind,
    startTime: new Date().toISOString(),
    level: 'info',
    ...(options.method ?? context?.method ? { method: options.method ?? context?.method } : {}),
    ...(options.path ?? context?.path ? { path: options.path ?? context?.path } : {}),
    ...(options.actor ?? context?.actor ? { actor: options.actor ?? context?.actor } : {}),
    ...(options.attributes ? { attributes: JSON.stringify(options.attributes) } : {}),
  });
  let ended = false;
  return {
    spanId,
    end(status = 0, attributes) {
      if (ended) return;
      ended = true;
      endSpan(spanId, performance.now() - startedAt, status, attributes);
    },
  };
}

/** 在某 span 的上下文中执行，结束后自动回填耗时 / 异常状态 */
export async function runInSpan<T>(
  name: string,
  kind: 'middleware' | 'route' | 'custom',
  fn: () => T | Promise<T>,
  options: StartSpanOptions = {},
): Promise<T> {
  const span = startSpan(name, kind, options);
  let status: 0 | 1 = 0;
  let extra: Record<string, unknown> | undefined;
  try {
    return await withActiveSpan(span.spanId, fn);
  } catch (error) {
    status = 1;
    extra = { error: error instanceof Error ? error.message.slice(0, 300) : 'unknown' };
    throw error;
  } finally {
    span.end(status, extra);
  }
}

/** 把普通中间件包装成会被采集的中间件（trace 之后注册的中间件都走这里） */
export function spanMiddleware(
  name: string,
  middleware: MiddlewareHandler,
): MiddlewareHandler {
  return (c, next) =>
    runInSpan(name, 'middleware', () => middleware(c, next)).then((result) => {
      const status = c.res.status;
      // status 在 next() 完成后才可用，补记到 attributes
      if (status >= 400) {
        // span 已结束；这里不重新写库，避免热路径多一次 UPDATE
        void status;
      }
      return result;
    });
}

/* -------------------------------------------------------------------------- */
/* SQL 观察器                                                                  */
/* -------------------------------------------------------------------------- */

export interface QueryObservation {
  sql: string;
  operation: 'all' | 'get' | 'run';
  durationMs: number;
  params: readonly unknown[];
  rowCount?: number;
}

/** 连接层统一回调（由 installObservability 注册） */
export function recordQuerySpan(observation: QueryObservation): void {
  if (isSuppressed()) return;
  if (isInternalSql(observation.sql)) return;
  const context = currentTrace();
  if (!context) return;

  const normalized = normalizeSql(observation.sql);
  const { operation, tableName } = inspectSql(observation.sql);
  const span = startSpan(normalized, 'db', {
    attributes: {
      dbOperation: operation,
      table: tableName,
      method: observation.operation,
      rowCount: observation.rowCount ?? 0,
    },
  });
  span.end(0);

  const threshold = slowSqlThreshold();
  if (observation.durationMs < threshold) return;
  // appendSlowSql 内部写入已被 whileSuppressed 包住，不会递归触发观察器
  appendSlowSql({
    traceId: context.traceId,
    spanId: span.spanId,
    sql: normalized,
    operation,
    tableName,
    params: normalizeParams(observation.params),
    durationMs: Math.round(observation.durationMs * 100) / 100,
    rowCount: observation.rowCount ?? 0,
    method: context.method,
    path: context.path,
    actor: context.actor,
    thresholdMs: threshold,
  });
}
