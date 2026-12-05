import { get, post } from './request';

/**
 * 后台底座能力接口（system/foundation）。
 * 类型与 server/foundation 模块一一对应；路径保持字面量以便 api-parity 校验。
 */

export interface FoundationCapability {
  code: string;
  enabled: boolean;
  name: string;
}

export interface FoundationStatus {
  capabilities: FoundationCapability[];
  crypto: { enabled: boolean; reason: string };
  quota: { enabled: boolean; rules: Record<string, Array<{ limit: number; resource: string }>> };
}

export interface PasswordEvaluation {
  issues: Array<{ code: string; message: string }>;
  score: number;
  valid: boolean;
}

export interface RecycleEntry {
  deletedAt: string;
  id: number | string;
  label: string;
  table: string;
}

export interface AlertRule {
  description: string;
  durationMs: number;
  enabled: boolean;
  id: string;
  metric: string;
  name: string;
  operator: '>' | '>=' | '<' | '<=' | '==';
  severity: 'critical' | 'info' | 'warning';
  threshold: number;
}

export interface ImportPreview {
  errors: Array<{ field: string; message: string; row: number }>;
  failCount: number;
  rows: Array<Record<string, unknown>>;
  successCount: number;
  total: number;
}

export function getFoundationStatus() {
  return get<FoundationStatus>('/system/foundation/status');
}

export function evaluateFoundationPassword(password: string) {
  return post<PasswordEvaluation>('/system/foundation/password-evaluate', { password });
}

export function getFoundationRecycleBin(params: Record<string, unknown>) {
  return get<{ list: RecycleEntry[]; total: number }>('/system/foundation/recycle-bin', params);
}

export function restoreFoundationEntries(items: Array<{ id: number | string; table: string }>) {
  return post<{ failed: number; restored: number }>('/system/foundation/recycle-bin/restore', {
    items,
  });
}

export function getFoundationImportTemplate() {
  return get<{ content: string; filename: string }>('/system/foundation/import-template');
}

export function previewFoundationImport(payload: {
  columns: Array<{ key: string; label: string; required?: boolean }>;
  content: string;
  maxRows?: number;
}) {
  return post<ImportPreview>('/system/foundation/import-preview', payload);
}

export function getFoundationAlerts(params?: Record<string, unknown>) {
  return get<{ evaluation: { hits: unknown[]; total: number }; rules: AlertRule[] }>(
    '/system/foundation/alerts',
    params,
  );
}

export function getFoundationQuota(params?: Record<string, unknown>) {
  return get<{
    allowed: boolean;
    details: Array<{ allowed: boolean; limit: number; resource: string; used: number }>;
    tenantId: string;
  }>('/system/foundation/quota', params);
}

export function getFoundationDeadLetters() {
  return get<{ list: Array<Record<string, unknown>> }>('/system/foundation/dead-letters');
}

export function issueFoundationConfirmToken(action: string, subject: string) {
  return post<{ expiresAt: number; token: string }>('/system/foundation/confirm-token', {
    action,
    subject,
  });
}
