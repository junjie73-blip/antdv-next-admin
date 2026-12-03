/**
 * 慢 SQL 数据层。
 *
 * 连接层统一拦截 prepare().all/get/run，超过阈值即落一条记录；
 * SQL 先做字面量归一化再存，既能聚类分析又不把参数值（可能含身份证/手机号）写进库。
 */

import { randomUUID } from 'node:crypto';

import { defineCollection, nextBizId } from './sqlite';
import { getDb } from './sqlite/connection';
import { isSuppressed, whileSuppressed } from '../../observability/suppress';

export type SqlOperation = 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'OTHER';

export interface SlowSqlRecord {
  id: number;
  traceId: string;
  spanId: string;
  sql: string;
  operation: SqlOperation;
  tableName: string;
  /** 归一化后的参数占位摘要（只有形态，没有值） */
  params?: string;
  durationMs: number;
  rowCount: number;
  method?: string;
  path?: string;
  actor?: string;
  thresholdMs: number;
  updatedAt: string;
}

export const SLOW_SQL_DB = defineCollection<SlowSqlRecord>({
  table: 'tb_slow_sql',
});

export const MAX_SLOW_SQL_ROWS = 2000;
const TRIM_BATCH = 200;

let cursor = 0;

function nextId(): number {
  if (cursor === 0) cursor = whileSuppressed(() => nextBizId('tb_slow_sql'));
  cursor += 1;
  return cursor;
}

/**
 * SQL 归一化：去注释、把字符串与数字字面量换成占位符、压缩空白。
 * 纯函数，接口/测试共用。
 */
export function normalizeSql(sql: string, maxLength = 500): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "'?'")
    .replace(/"(?:[^"]|"")*"/g, '?')
    .replace(/\b\d+(?:\.\d+)?\b/g, '?')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/** 提取首个 SQL 动作与目标表（用于按表聚类） */
export function inspectSql(sql: string): {
  operation: SqlOperation;
  tableName: string;
} {
  const text = sql.replace(/^[\s;(]+/, '').toUpperCase();
  const match = /^(SELECT|INSERT|UPDATE|DELETE)\b/.exec(text);
  const operation = (match?.[1] as SqlOperation | undefined) ?? 'OTHER';
  let tableName = 'unknown';
  if (operation === 'SELECT' || operation === 'DELETE') {
    tableName = /\bFROM\s+([A-Z_][\w]*)/.exec(text)?.[1]?.toLowerCase() ?? 'unknown';
  } else if (operation === 'INSERT') {
    tableName = /\bINTO\s+([A-Z_][\w]*)/.exec(text)?.[1]?.toLowerCase() ?? 'unknown';
  } else if (operation === 'UPDATE') {
    tableName = /\bUPDATE\s+([A-Z_][\w]*)/.exec(text)?.[1]?.toLowerCase() ?? 'unknown';
  }
  return { operation, tableName };
}

/** 这类内部 SQL 直接进入采集表自身，不参与统计，避免自指 */
export function isInternalSql(sql: string): boolean {
  const text = sql.trim().toUpperCase();
  if (/^(PRAGMA|BEGIN|COMMIT|ROLLBACK|CREATE|DROP|ALTER|EXPLAIN)\b/.test(text)) return true;
  return /TB_TRACE_SPAN|TB_SLOW_SQL|__META|SQLITE_/.test(text);
}

/** 归一化参数形态：只保留类型，不保留值 */
export function normalizeParams(params: readonly unknown[]): string {
  return params
    .map((value) => {
      if (value === null || value === undefined) return 'null';
      if (typeof value === 'number') return 'number';
      if (typeof value === 'boolean') return 'boolean';
      return 'string';
    })
    .join(',');
}

export function appendSlowSql(
  input: Omit<SlowSqlRecord, 'id' | 'updatedAt'>,
): void {
  if (isSuppressed()) return;
  const record: SlowSqlRecord = { ...input, id: nextId(), updatedAt: new Date().toISOString() };
  const db = getDb();
  whileSuppressed(() => {
    db.prepare(
      `INSERT INTO tb_slow_sql
        (_pk, biz_id, tenant_id, "id", "traceId", "spanId", "sql", "operation", "tableName",
         "params", "durationMs", "rowCount", "method", "path", "actor", "thresholdMs",
         "updatedAt", data, deleted, deleted_at, created_at, updated_at)
       VALUES (?, ?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
    ).run(
      randomUUID(),
      String(record.id),
      record.id,
      record.traceId,
      record.spanId,
      record.sql,
      record.operation,
      record.tableName,
      record.params ?? null,
      record.durationMs,
      record.rowCount,
      record.method ?? null,
      record.path ?? null,
      record.actor ?? null,
      record.thresholdMs,
      record.updatedAt,
      JSON.stringify(record),
      record.updatedAt,
      record.updatedAt,
    );
    const row = db
      .prepare('SELECT COUNT(*) AS n FROM tb_slow_sql WHERE deleted = 0')
      .get() as { n: number };
    if (Number(row?.n ?? 0) > MAX_SLOW_SQL_ROWS) {
      db.prepare(
        `UPDATE tb_slow_sql SET deleted = 1, deleted_at = ?
         WHERE rowid IN (
           SELECT rowid FROM tb_slow_sql WHERE deleted = 0
           ORDER BY rowid ASC LIMIT ?
         )`,
      ).run(record.updatedAt, TRIM_BATCH);
    }
  });
}

/* -------------------------------------------------------------------------- */
/* 查询与统计                                                                  */
/* -------------------------------------------------------------------------- */

export interface SlowSqlFilter {
  dateRange?: unknown;
  from?: unknown;
  keyword?: unknown;
  method?: unknown;
  minDuration?: unknown;
  operation?: unknown;
  path?: unknown;
  tableName?: unknown;
  to?: unknown;
  traceId?: unknown;
}

function timeOf(value: unknown, endOfDay: boolean): number | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const trimmed = value.trim();
  const text =
    endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T23:59:59.999`
      : trimmed;
  const time = Date.parse(text);
  return Number.isFinite(time) ? time : undefined;
}

export function filterSlowSql(
  items: readonly SlowSqlRecord[],
  filter: SlowSqlFilter = {},
): SlowSqlRecord[] {
  let from = filter.from;
  let to = filter.to;
  const range = filter.dateRange;
  if (Array.isArray(range)) {
    from ??= range[0];
    to ??= range[1];
  } else if (typeof range === 'string' && range.includes(',')) {
    const [start, end] = range.split(',');
    from ??= start;
    to ??= end;
  }
  const fromTime = timeOf(from, false);
  const toTime = timeOf(to, true);
  const keyword = String(filter.keyword ?? '').trim().toLowerCase();
  const traceId = String(filter.traceId ?? '').trim().toLowerCase();
  const tableName = String(filter.tableName ?? '').trim().toLowerCase();
  const operation = String(filter.operation ?? '').trim().toUpperCase();
  const method = String(filter.method ?? '').trim().toUpperCase();
  const path = String(filter.path ?? '').trim().toLowerCase();
  const minDuration = Number(filter.minDuration);
  const hasMin = Number.isFinite(minDuration) && minDuration > 0;

  return items.filter((item) => {
    if (traceId && !item.traceId.toLowerCase().includes(traceId)) return false;
    if (tableName && item.tableName.toLowerCase() !== tableName) return false;
    if (operation && item.operation !== operation) return false;
    if (method && String(item.method ?? '').toUpperCase() !== method) return false;
    if (path && !String(item.path ?? '').toLowerCase().includes(path)) return false;
    if (hasMin && item.durationMs < minDuration) return false;
    const time = Date.parse(item.updatedAt);
    if (fromTime !== undefined && time < fromTime) return false;
    if (toTime !== undefined && time > toTime) return false;
    if (
      keyword &&
      !`${item.sql} ${item.tableName} ${item.path} ${item.traceId}`
        .toLowerCase()
        .includes(keyword)
    )
      return false;
    return true;
  });
}

function groupCount(items: readonly SlowSqlRecord[], keyOf: (item: SlowSqlRecord) => string) {
  const out: Record<string, number> = {};
  for (const item of items) {
    const key = keyOf(item) || 'unknown';
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export function slowSqlStats(items: readonly SlowSqlRecord[]) {
  const durations = items
    .map((item) => item.durationMs)
    .sort((a, b) => a - b);
  const total = items.length;
  const p95Index = total > 0 ? Math.ceil(total * 0.95) - 1 : 0;
  const sum = durations.reduce((acc, value) => acc + value, 0);
  const byHour: Record<string, number> = {};
  for (const item of items) {
    // 按服务端本地时区分桶，和前端看到的「发生时间」一致（ISO 字符串本身是 UTC）
    const hour = String(new Date(item.updatedAt).getHours()).padStart(2, '0');
    byHour[hour] = (byHour[hour] ?? 0) + 1;
  }
  return {
    total,
    avgDurationMs: total ? Math.round((sum / total) * 100) / 100 : 0,
    p95DurationMs: total ? durations[Math.max(0, p95Index)]! : 0,
    maxDurationMs: total ? durations[durations.length - 1]! : 0,
    totalDurationMs: sum,
    byTable: groupCount(items, (item) => item.tableName),
    byOperation: groupCount(items, (item) => item.operation),
    byHour,
  };
}
