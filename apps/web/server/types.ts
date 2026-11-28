/**
 * Hono 应用上下文变量类型
 *
 * 13 个中间件把解析结果挂到 c.var，业务 handler 与运行时从这里读取。
 * 通过 Hono 的 ContextVariableMap 全局扩展，所有 Context 都能类型安全地访问。
 */

import type { Account } from './utils/accounts';

export type DataScope = 'all' | 'custom' | 'dept' | 'self';

export interface AppVariables {
  actor: Account;
  traceId: string;
  clientIp: string;
  dataScope: DataScope;
  tenantId: string;
  startedAt: number;
  /** validateBody 校验通过后的 body（业务侧自行断言具体类型） */
  validatedBody?: unknown;
  /** validateQuery 校验通过后的 query（业务侧自行断言具体类型） */
  validatedQuery?: unknown;
}

declare module 'hono' {
  interface ContextVariableMap extends AppVariables {}
}

export {};
