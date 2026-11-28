/**
 * 安全中心增强数据层：审计、脱敏策略、AI 安全策略、AI 调用审计。
 *
 * 四张表都由 defineCollection 声明，handler 仍按普通数组读写；对外 id 保持 number，
 * 避免击穿既有 `Number(params.id)` 的 CRUD 契约。
 */

import type { AiGuardAction, AiRiskLevel } from '../security/ai-guard';
import type { MaskType } from '../security/masking';

import { defineCollection, nextBizId } from './sqlite';

export type AuditResult = 'denied' | 'error' | 'success';

export interface AuditRecord {
  action: string;
  actor: string;
  createdAt: string;
  detail: string;
  id: string;
  ip: string;
  method: string;
  path: string;
  result: AuditResult;
  risk: AiRiskLevel;
  traceId: string;
}

export interface MaskPolicy {
  enabled: boolean;
  field: string;
  id: number;
  keepEnd: number;
  keepStart: number;
  scope: string;
  type: MaskType;
  updatedAt: string;
}

export interface AiPolicy {
  action: AiGuardAction;
  description: string;
  enabled: boolean;
  id: number;
  key: string;
  name: string;
  threshold: number;
  updatedAt: string;
}

export interface AiCallRecord {
  action: AiGuardAction;
  actor: string;
  categories: string[];
  createdAt: string;
  id: string;
  level: AiRiskLevel;
  prompt: string;
  traceId: string;
}

export interface DbResult<T> {
  code: number;
  data?: T;
  message: string;
  ok: boolean;
}

function ok<T>(data: T, message: string): DbResult<T> {
  return { code: 200, data, message, ok: true };
}

function fail<T>(code: number, message: string): DbResult<T> {
  return { code, message, ok: false };
}

const now = () => new Date().toISOString();

export const SECURITY_AUDITS: AuditRecord[] = defineCollection<AuditRecord>({
  table: 'tb_security_audit',
});

export const SECURITY_MASK_POLICIES: MaskPolicy[] =
  defineCollection<MaskPolicy>({
    table: 'tb_security_mask_policy',
  });

export const SECURITY_AI_POLICIES: AiPolicy[] = defineCollection<AiPolicy>({
  table: 'tb_security_ai_policy',
});

export const SECURITY_AI_CALLS: AiCallRecord[] = defineCollection<AiCallRecord>(
  {
    table: 'tb_security_ai_call',
  },
);

/** 给纯函数用的策略快照（只保留必要字段，避免把 UI 字段带进安全判定） */
export function maskPolicySnapshot() {
  return [...SECURITY_MASK_POLICIES].map((item) => ({
    enabled: item.enabled,
    field: item.field,
    keepEnd: item.keepEnd,
    keepStart: item.keepStart,
    type: item.type,
  }));
}

export function aiPolicySnapshot() {
  return [...SECURITY_AI_POLICIES].map((item) => ({
    action: item.action,
    enabled: item.enabled,
    key: item.key,
    threshold: item.threshold,
  }));
}

export function isPolicyEnabled(key: string): boolean {
  return [...SECURITY_AI_POLICIES].some(
    (item) => item.key === key && item.enabled,
  );
}

/** 记录一条全链路审计；写失败不应影响业务响应 */
export function recordAudit(
  input: Omit<AuditRecord, 'createdAt' | 'id'>,
): void {
  try {
    SECURITY_AUDITS.unshift({
      ...input,
      createdAt: now(),
      id: `audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    });
  } catch {
    // 审计写入失败由监控告警兜底，运行环境不阻断业务
  }
}

export function recordAiCall(
  input: Omit<AiCallRecord, 'createdAt' | 'id'>,
): void {
  try {
    SECURITY_AI_CALLS.unshift({
      ...input,
      createdAt: now(),
      id: `ai-call-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    });
  } catch {
    // 同上：审计不可用时保持主链路可用
  }
}

const MASK_TYPES: Set<MaskType> = new Set([
  'apikey',
  'bankcard',
  'email',
  'generic',
  'idcard',
  'name',
  'phone',
]);
const AI_ACTIONS: AiGuardAction[] = ['audit', 'block', 'mask', 'pass'];

export function saveMaskPolicy(
  input: Record<string, unknown>,
): DbResult<MaskPolicy> {
  const field = String(input.field ?? '').trim();
  const type = String(input.type ?? '') as MaskType;
  if (!field) return fail(400, '字段标识不能为空');
  if (!MASK_TYPES.has(type)) return fail(400, '不支持的脱敏类型');

  const id = Number(input.id);
  const existing = Number.isFinite(id)
    ? [...SECURITY_MASK_POLICIES].find((item) => item.id === id)
    : undefined;
  const record: MaskPolicy = {
    enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    field,
    id: existing ? existing.id : nextBizId('tb_security_mask_policy'),
    keepEnd: Math.max(0, Number(input.keepEnd) || 0),
    keepStart: Math.max(0, Number(input.keepStart) || 0),
    scope: String(input.scope ?? '全系统'),
    type,
    updatedAt: now(),
  };
  if (existing) {
    const index = [...SECURITY_MASK_POLICIES].findIndex(
      (item) => item.id === existing.id,
    );
    SECURITY_MASK_POLICIES[index] = record;
  } else {
    SECURITY_MASK_POLICIES.unshift(record);
  }
  return ok(record, existing ? '脱敏策略已更新' : '脱敏策略已创建');
}

export function saveAiPolicy(
  input: Record<string, unknown>,
): DbResult<AiPolicy> {
  const key = String(input.key ?? '').trim();
  const action = String(input.action ?? '') as AiGuardAction;
  if (!key) return fail(400, '策略键不能为空');
  if (!AI_ACTIONS.includes(action)) return fail(400, '不支持的处置动作');

  const id = Number(input.id);
  const existing = Number.isFinite(id)
    ? [...SECURITY_AI_POLICIES].find((item) => item.id === id)
    : undefined;
  const record: AiPolicy = {
    action,
    description: String(input.description ?? ''),
    enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    id: existing ? existing.id : nextBizId('tb_security_ai_policy'),
    key,
    name: String(input.name ?? key),
    threshold: Math.min(100, Math.max(0, Number(input.threshold) || 0)),
    updatedAt: now(),
  };
  if (existing) {
    const index = [...SECURITY_AI_POLICIES].findIndex(
      (item) => item.id === existing.id,
    );
    SECURITY_AI_POLICIES[index] = record;
  } else {
    SECURITY_AI_POLICIES.unshift(record);
  }
  return ok(record, existing ? 'AI 安全策略已更新' : 'AI 安全策略已创建');
}

export function removeSecurityRecord(
  collection: Array<{ id: number }>,
  id: number,
): boolean {
  const index = collection.findIndex((item) => item.id === id);
  if (index === -1) return false;
  collection.splice(index, 1);
  return true;
}

/** 审计与 AI 调用的汇总指标，供安全中心统计卡使用 */
export function summarizeSecurityOperations() {
  const audits = [...SECURITY_AUDITS];
  const calls = [...SECURITY_AI_CALLS];
  return {
    auditTotal: audits.length,
    auditDenied: audits.filter((item) => item.result === 'denied').length,
    auditError: audits.filter((item) => item.result === 'error').length,
    aiTotal: calls.length,
    aiBlocked: calls.filter((item) => item.action === 'block').length,
    aiMasked: calls.filter((item) => item.action === 'mask').length,
    aiHighRisk: calls.filter(
      (item) => item.level === 'high' || item.level === 'critical',
    ).length,
  };
}
