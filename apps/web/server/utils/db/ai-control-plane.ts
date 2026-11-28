/**
 * AI Control Plane 数据层：Provider / Prompt 模板 / Context 治理 / Trace。
 *
 * 设计口径与 ai.ts / security-advanced.ts 一致：defineCollection 持久化仓储，
 * 内置数据由 SQL 种子在启动时灌入；业务 id 为 number，_pk 交给 defineCollection 管理。
 * 密钥字段只存 `keyRef`（环境变量名或 KMS 引用）与 `keyTail`（末四位），不落明文。
 */
import { defineCollection, nextBizId } from './sqlite';

export interface CpProvider {
  id: number;
  name: string;
  protocol: 'dashscope' | 'http' | 'openai-compatible';
  endpoint: string;
  keyRef: string;
  keyTail: string;
  models: string[];
  enabled: boolean;
  updatedAt: string;
}

export interface CpPrompt {
  id: number;
  route: string;
  name: string;
  system: string;
  variables: string[];
  enabled: boolean;
  version: number;
  updatedAt: string;
}

export interface CpContext {
  id: number;
  name: string;
  maxTokens: number;
  maxHistory: number;
  strategy: 'drop-oldest' | 'none' | 'summarize';
  maskPii: boolean;
  updatedAt: string;
}

export interface CpTrace {
  id: number;
  traceId: string;
  tool: string;
  route: string;
  args: string;
  result: 'cancelled' | 'error' | 'success';
  ms: number;
  tokens: number;
  createdAt: string;
}

export const CP_PROVIDER_DB = defineCollection<CpProvider>({
  table: 'tb_ai_cp_provider',
});
export const CP_PROMPT_DB = defineCollection<CpPrompt>({
  table: 'tb_ai_cp_prompt',
});
export const CP_CONTEXT_DB = defineCollection<CpContext>({
  table: 'tb_ai_cp_context',
});
export const CP_TRACE_DB = defineCollection<CpTrace>({
  table: 'tb_ai_cp_trace',
});

type Writable<T> = Omit<T, 'id' | 'updatedAt'> & { id?: number };

function tableOf(db: unknown[]): string {
  if (db === CP_PROVIDER_DB) return 'tb_ai_cp_provider';
  if (db === CP_PROMPT_DB) return 'tb_ai_cp_prompt';
  if (db === CP_CONTEXT_DB) return 'tb_ai_cp_context';
  return 'tb_ai_cp_trace';
}

function save<T extends { id: number; updatedAt: string }>(
  db: T[],
  input: Writable<T>,
  stamp: string,
): T {
  const id = input.id ?? nextBizId(tableOf(db));
  const index = db.findIndex((item) => item.id === id);
  const record = { ...input, id, updatedAt: stamp } as T;
  if (index === -1) db.unshift(record);
  else db[index] = record;
  return record;
}

export function saveProvider(input: Writable<CpProvider>): CpProvider {
  const keyRef = String(input.keyRef ?? '').trim();
  if (!keyRef)
    throw new Error('API Key 引用不能为空（只填环境变量名或 KMS key id）');
  return save(CP_PROVIDER_DB, input, new Date().toISOString());
}

export function savePrompt(input: Writable<CpPrompt>): CpPrompt {
  if (!String(input.system ?? '').trim())
    throw new Error('System Prompt 不能为空');
  const current = input.id
    ? CP_PROMPT_DB.find((item) => item.id === input.id)
    : undefined;
  return save(
    CP_PROMPT_DB,
    { ...input, version: current ? current.version + 1 : 1 },
    new Date().toISOString(),
  );
}

export function saveContext(input: Writable<CpContext>): CpContext {
  if (!input.maxTokens || input.maxTokens < 256)
    throw new Error('Token 预算不能小于 256');
  return save(CP_CONTEXT_DB, input, new Date().toISOString());
}

export function addTrace(input: Omit<CpTrace, 'id'>): CpTrace {
  const record: CpTrace = { ...input, id: nextBizId('tb_ai_cp_trace') };
  CP_TRACE_DB.unshift(record);
  return record;
}

/** 按路由取模板：精确匹配优先，其次全局 */
export function resolvePrompt(route: string): CpPrompt | undefined {
  return (
    CP_PROMPT_DB.find((item) => item.enabled && item.route === route) ??
    CP_PROMPT_DB.find((item) => item.enabled && item.route === '*')
  );
}
