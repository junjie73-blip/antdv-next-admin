/**
 * Hono 运行时层（defineRoute）
 *
 * 所有业务 handler 的统一注册入口。把 `{ handler, method, path }` 定义包装成
 * Hono 原生 Handler：从 Hono Context 解析请求 → 调用业务 handler → 统一信封 /
 * 链路响应头 / 操作审计。业务逻辑（context => result）完全框架无关，无需改动。
 *
 * 不依赖 H3：请求解析全部走 Web Standards（Request / URL / Headers）。
 */

import type { Context, Env, Handler } from 'hono';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import { normalizeError, type ApiError } from './contracts/errors';
import { buildOperationLog } from './contracts/operation-log';
import type { HttpMethod } from './utils/route-meta';
import { resolveAccount } from './utils/accounts';
import {
  maskPolicySnapshot,
  recordAudit,
} from './utils/db/security-advanced';
import { sanitizePayload, stringifyPayload } from './utils/security/masking';
import { registerRoutePermission } from './permission-registry';
import { annotateTrace } from './observability/trace-context';
import { runInSpan } from './observability/tracing';

/** 运行时日志钩子：由统一日志模块注入落库实现，保持本层与存储解耦 */
export interface RuntimeLogHooks {
  onRequest?: (entry: RequestLogEntry) => void;
  onError?: (entry: ErrorLogEntry) => void;
}

export interface RequestLogEntry {
  traceId: string;
  method: string;
  path: string;
  status: number;
  code: number;
  level: 'debug' | 'info' | 'warn' | 'error';
  durationMs: number;
  actor: string;
  tenantId?: string;
  ip?: string;
  requestBody?: string;
  responseBody?: string;
}

export interface ErrorLogEntry extends RequestLogEntry {
  code: number;
  message: string;
  stack?: string;
  source: string;
}

let runtimeLogHooks: RuntimeLogHooks = {};

/** 注入日志钩子（统一日志模块初始化时调用） */
export function setRuntimeLogHooks(hooks: RuntimeLogHooks): void {
  runtimeLogHooks = hooks;
}

/** 业务处理器上下文（框架无关，与原 defineRoute 完全一致） */
export interface ApiRouteInput {
  body: Record<string, unknown>;
  data: Record<string, unknown>;
  /** multipart/form-data 中解析出的文件字段 */
  files: Record<string, File>;
  headers: Record<string, string>;
  params: Record<string, string>;
  path: string;
  query: Record<string, string | string[] | undefined>;
  clientIp?: string;
  traceId?: string;
  userAgent?: string;
}

export type ApiHandler = (
  context: ApiRouteInput,
) => Promise<unknown> | unknown;

export interface RouteDefinition {
  handler: ApiHandler;
  method: HttpMethod;
  path: string;
  module?: string;
  title?: string;
  /** 接口级权限码：配置后由 rbac 中间件统一拦截，handler 内无需重复校验 */
  permission?: string | string[];
}

const AUDIT_EXEMPT_PATHS = ['/security/audit/list', '/security/ai-calls/list'];

function isEnvelopeLike(value: unknown): value is { code: number } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    'message' in value
  );
}

function moduleOfPath(path: string): string {
  const segments = path.split('/').filter(Boolean);
  return segments.length > 0 ? segments.slice(0, 2).join('/') : 'root';
}

/** 从 Hono Context 抽取框架无关的请求上下文 */
async function toRouteInput<E extends Env, P extends string>(
  c: Context<E, P>,
  path: string,
): Promise<ApiRouteInput> {
  const headers: Record<string, string> = {};
  c.req.raw.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  let body: Record<string, unknown> = {};
  const files: Record<string, File> = {};
  const method = c.req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const contentType = headers['content-type'] ?? '';
    if (contentType.includes('multipart/form-data')) {
      // 文件上传：Hono 原生 parseBody 解析 multipart，文件字段单独放入 context.files
      try {
        const parsed = await c.req.parseBody();
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === 'string') body[key] = value;
          else if (value && typeof (value as File).arrayBuffer === 'function') {
            files[key] = value as File;
          }
        }
      } catch {
        body = {};
      }
    } else {
      try {
        const raw = await c.req.json();
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          body = raw as Record<string, unknown>;
        } else {
          body = { value: raw };
        }
      } catch {
        body = {};
      }
    }
  }

  // query：同名多值保留数组语义（login-log 的 dateRange 依赖）
  const query: Record<string, string | string[] | undefined> = {};
  const url = new URL(c.req.url);
  for (const key of new Set(url.searchParams.keys())) {
    const all = url.searchParams.getAll(key);
    query[key] = all.length > 1 ? all : all[0];
  }

  const params = c.req.param() as Record<string, string>;
  const forwarded = headers['x-forwarded-for']?.split(',')[0]?.trim();
  const traceId =
    headers['x-request-id'] || headers['x-trace-id'] || randomUUID();

  return {
    body,
    data: body,
    files,
    headers,
    params,
    path,
    query,
    clientIp: forwarded || headers['x-real-ip'] || undefined,
    traceId,
    userAgent: headers['user-agent'],
  };
}

function recordApiAudit(
  route: { method: HttpMethod; module: string; path: string },
  context: ApiRouteInput,
  code: number,
  startedAt: Date,
  durationMs: number,
): void {
  if (AUDIT_EXEMPT_PATHS.some((item) => route.path.includes(item))) return;
  const apiError = (context as ApiRouteInput & { apiError?: ApiError }).apiError;
  const detailPayload =
    route.method === 'GET'
      ? { query: context.query, params: context.params }
      : { body: context.body, query: context.query, params: context.params };
  const requestDetail = stringifyPayload(
    sanitizePayload(detailPayload, maskPolicySnapshot()),
  ).slice(0, 620);
  const operation = buildOperationLog({
    code,
    context,
    detail: requestDetail,
    durationMs,
    endedAt: new Date(),
    errorMessage: apiError?.message,
    method: route.method,
    module: route.module,
    path: route.path,
    startedAt,
  });
  const detail = `${JSON.stringify({
    action: operation.action,
    bizId: operation.bizId,
    bizType: operation.bizType,
    durationMs: operation.durationMs,
    endTime: operation.endTime,
    result: operation.result,
    startTime: operation.startTime,
    ...(operation.errorMessage ? { errorMessage: operation.errorMessage } : {}),
  })} | ${requestDetail}`.slice(0, 800);

  recordAudit({
    action: operation.action,
    actor: resolveAccount(context.headers).profile.username,
    detail,
    ip: operation.ip,
    method: route.method,
    path: route.path,
    result: operation.result,
    risk: operation.risk,
    traceId: operation.traceId,
  });
}

/** 挂在 handler 上的路由元信息，供自动注册器读取 */
export interface RouteMeta {
  method: HttpMethod;
  path: string;
  title?: string;
  module?: string;
  permission?: string[];
}

export type RegisteredHandler = Handler & { __route: RouteMeta };

/**
 * 注册一个业务路由，返回 Hono Handler（附带 __route 元信息供自动扫描注册）。
 */
export function defineRoute(definition: RouteDefinition): RegisteredHandler {
  const method = definition.method;
  const module = definition.module ?? moduleOfPath(definition.path);
  const permission = definition.permission
    ? Array.isArray(definition.permission)
      ? definition.permission
      : [definition.permission]
    : undefined;
  if (permission?.length) {
    registerRoutePermission(method, definition.path, permission);
  }

  const handler = (async (c: Context) => {
    const startedAt = new Date();
    const timerStart = performance.now();
    const context = await toRouteInput(c, definition.path);
    const actor = resolveAccount(context.headers).profile.username;
    annotateTrace({ actor });

    let body: unknown;
    let code = 200;
    let status = 200;
    try {
      const result = await runInSpan(
        'route.handler',
        'route',
        () => definition.handler(context),
        { method, path: definition.path, actor },
      );
      if (isEnvelopeLike(result)) code = result.code;
      body = result;
    } catch (error) {
      const apiError = normalizeError(error);
      code = apiError.code;
      status = apiError.httpStatus ?? 200;
      body = apiError.toEnvelope();
      Object.assign(context, { apiError });
    }

    const durationMs = Math.max(
      0,
      Math.round(performance.now() - timerStart),
    );

    // 统一日志钩子：由日志模块注入落库实现，本层只提供结构化事件
    const level = code >= 500 || status >= 500 ? 'error' : code >= 400 ? 'warn' : 'info';
    const requestBody = stringifyPayload(
      sanitizePayload(context.body, maskPolicySnapshot()),
    ).slice(0, 2000);
    const logBase = {
      traceId: context.traceId ?? randomUUID(),
      method,
      path: definition.path,
      status,
      code,
      level,
      durationMs,
      actor,
      requestBody,
      responseBody: stringifyPayload(body).slice(0, 2000),
    } as RequestLogEntry;
    runtimeLogHooks.onRequest?.(logBase);
    const apiError = (context as ApiRouteInput & { apiError?: ApiError }).apiError;
    if (apiError) {
      runtimeLogHooks.onError?.({
        ...logBase,
        code: apiError.code,
        message: apiError.message ?? '未知错误',
        stack: apiError.stack,
        source: definition.module ?? definition.path,
      });
    }

    c.header('cache-control', 'no-store');
    c.header('vary', 'Authorization');
    if (context.traceId) {
      c.header('x-request-id', context.traceId);
      c.header('x-trace-id', context.traceId);
    }
    c.header('x-response-time', `${durationMs}ms`);

    recordApiAudit(
      { method, module, path: definition.path },
      context,
      code,
      startedAt,
      durationMs,
    );
    return c.json(body, status as never);
  }) as Handler;

  Object.assign(handler, {
    __route: {
      method,
      module,
      path: definition.path,
      title: definition.title,
      permission,
    } satisfies RouteMeta,
  });
  return handler as RegisteredHandler;
}
