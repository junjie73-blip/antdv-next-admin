import { get } from './request';

/**
 * 可观测性接口：链路追踪与慢 SQL。
 * 除详情接口外路径均为字面量，与 server/api/system/{trace,slow-sql} 一一对应。
 */

export interface TraceSummary {
  actor: string;
  durationMs: number;
  errorCount: number;
  level: 'error' | 'info' | 'warn';
  method: string;
  path: string;
  slowSqlCount: number;
  spanCount: number;
  startTime: string;
  status: number;
  traceId: string;
}

export interface TraceStats {
  avgDurationMs: number;
  byHour: Record<string, number>;
  byMethod: Record<string, number>;
  errorCount: number;
  p95DurationMs: number;
  slowSqlCount: number;
  spanCount: number;
  total: number;
}

export interface TraceSpanNode {
  actor?: string;
  attributes?: string;
  children: TraceSpanNode[];
  durationMs: number;
  id: number;
  kind: 'custom' | 'db' | 'middleware' | 'route' | 'server';
  level: string;
  method?: string;
  name: string;
  offsetMs: number;
  parentSpanId?: string;
  path?: string;
  spanId: string;
  startTime: string;
  status: number;
  traceId: string;
}

export interface SlowSqlRecord {
  actor?: string;
  durationMs: number;
  id: number;
  method?: string;
  operation: 'DELETE' | 'INSERT' | 'OTHER' | 'SELECT' | 'UPDATE';
  params?: string;
  path?: string;
  rowCount: number;
  spanId: string;
  sql: string;
  tableName: string;
  thresholdMs: number;
  traceId: string;
  updatedAt: string;
}

export interface SlowSqlStats {
  avgDurationMs: number;
  byHour: Record<string, number>;
  byOperation: Record<string, number>;
  byTable: Record<string, number>;
  maxDurationMs: number;
  p95DurationMs: number;
  total: number;
  totalDurationMs: number;
}

export interface TraceDetail {
  errors: unknown[];
  requests: unknown[];
  slowSqls: SlowSqlRecord[];
  spans: TraceSpanNode[];
  summary: TraceSummary | null;
  traceId: string;
}

/** 链路列表（分页） */
export function getTraceList(params?: Record<string, unknown>) {
  return get<{ list: TraceSummary[]; total: number }>('/system/trace', params);
}

/** 链路概览统计 */
export function getTraceStats() {
  return get<TraceStats>('/system/trace/stats');
}

/** 单条链路详情：瀑布 span + 同链路日志 / 慢 SQL */
export function getTraceDetail(traceId: string) {
  return get<TraceDetail>(`/system/trace/${encodeURIComponent(traceId)}`);
}

/** 慢 SQL 列表（分页） */
export function getSlowSqlList(params?: Record<string, unknown>) {
  return get<{ list: SlowSqlRecord[]; total: number }>('/system/slow-sql', params);
}

/** 慢 SQL 统计（按表 / 操作 / 小时聚类） */
export function getSlowSqlStats() {
  return get<SlowSqlStats>('/system/slow-sql/stats');
}
