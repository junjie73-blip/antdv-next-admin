/**
 * 请求级链路上下文（AsyncLocalStorage）。
 *
 * traceId 由 trace 中间件生成/透传；span 父子关系不靠参数层层透传，
 * 而是放在 ALS 里，异步 handler 与同步 SQL 调用都能拿到当前活跃 span。
 */

import { AsyncLocalStorage } from 'node:async_hooks';

export interface TraceContext {
  traceId: string;
  /** 根 span（http.request）的 id */
  rootSpanId: string;
  /** 当前活跃 span；子 span 以此为 parentSpanId */
  activeSpanId: string;
  method: string;
  path: string;
  actor?: string;
}

const storage = new AsyncLocalStorage<TraceContext>();

/** 在一条链路的作用域内执行 */
export function runWithTrace<T>(context: TraceContext, fn: () => T): T {
  return storage.run(context, fn);
}

/** 当前链路；不在请求作用域内（脚本 / 单测直调）时返回 undefined */
export function currentTrace(): TraceContext | undefined {
  return storage.getStore();
}

/** 临时把某个 span 设为活跃节点，用于生成子 span */
export function withActiveSpan<T>(spanId: string, fn: () => T): T {
  const context = storage.getStore();
  if (!context) return fn();
  return storage.run({ ...context, activeSpanId: spanId }, fn);
}

/** 给当前链路补充身份信息（defineRoute 解析出账号后调用） */
export function annotateTrace(patch: Partial<TraceContext>): void {
  const context = storage.getStore();
  if (context) Object.assign(context, patch);
}
