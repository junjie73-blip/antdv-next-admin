/**
 * 统一请求日志数据层。
 *
 * 与既有审计（tb_security_audit / tb_oper_log）互补：审计记录"谁在什么时候做了什么"，
 * 请求日志补上链路号、HTTP 状态、响应摘要、耗时与分级，便于排障与统计。
 *
 * 写入处于请求热路径：这里只做字段裁剪、分级归一化和一次同步 insert，
 * 不在本层做序列化 / 正则脱敏（由 logging-setup 在钩子外侧统一处理）。
 */

import type { RequestLogEntry } from '../../runtime';

import { defineCollection, nextBizId, nowIso } from './sqlite';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface RequestLogRecord {
  actor: string;
  code: number;
  durationMs: number;
  id: number;
  ip?: string;
  level: LogLevel;
  method: string;
  path: string;
  requestBody?: string;
  responseBody?: string;
  status: number;
  tenantId?: string;
  traceId: string;
  updatedAt: string;
}

export const REQUEST_LOG_DB = defineCollection<RequestLogRecord>({
  table: 'tb_request_log',
});

const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

/** 状态码 / 业务码 → 日志级别（runtime 已分级，这里做兜底归一化） */
export function levelFromStatus(status?: number, code?: number): LogLevel {
  const s = Number.isFinite(status) ? Number(status) : 0;
  const c = Number.isFinite(code) ? Number(code) : 0;
  if (s >= 500 || c >= 500) return 'error';
  if (s >= 400 || c >= 400) return 'warn';
  return 'info';
}

/** runtime 传入的 level 优先，非法值回落到状态码推导 */
export function normalizeLogLevel(
  level: unknown,
  status?: number,
  code?: number,
): LogLevel {
  if (typeof level === 'string' && LOG_LEVELS.includes(level as LogLevel)) {
    return level as LogLevel;
  }
  return levelFromStatus(status, code);
}

/** 健康检查 / 文档端点不落请求日志，避免探针把日志表刷爆 */
const INTERNAL_PATH_PATTERNS = [
  /^health(?:\/|$)/i,
  /^openapi(?:\/|$)/i,
  /^docs(?:\/|$)/i,
  /^favicon\.ico$/i,
];

export function isInternalLogPath(path: unknown): boolean {
  if (typeof path !== 'string') return false;
  const normalized = path.trim().replace(/^\/+/, '').replace(/^api\//i, '');
  return INTERNAL_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export interface RequestSamplingOptions {
  /** 普通请求的保留概率，0~1；缺省为 1（全量写） */
  sampleRate?: number;
  /**
   * 慢请求强制保留阈值（毫秒）。缺省 Infinity（不强制），
   * 设置后 durationMs >= 阈值的请求即使被采样命中也会落库。
   */
  minDurationMs?: number;
}

/**
 * 是否持久化一条请求日志。
 * - 内部端点一律排除；
 * - error 级别一律保留（错误样本不能丢）；
 * - 慢请求按阈值强制保留；
 * - 其余按 sampleRate 抽样。
 */
export function shouldPersistRequest(
  entry: Pick<RequestLogEntry, 'path' | 'level' | 'durationMs'> &
    Partial<Pick<RequestLogEntry, 'status' | 'code'>>,
  options: RequestSamplingOptions = {},
): boolean {
  if (isInternalLogPath(entry.path)) return false;
  if (normalizeLogLevel(entry.level, entry.status, entry.code) === 'error')
    return true;

  const minDurationMs = options.minDurationMs ?? Number.POSITIVE_INFINITY;
  if (Number.isFinite(minDurationMs) && entry.durationMs >= minDurationMs)
    return true;

  const sampleRate = options.sampleRate ?? 1;
  if (!Number.isFinite(sampleRate)) return true;
  return Math.random() < Math.min(1, Math.max(0, sampleRate));
}

// 库内 max+1 只在首次写入时查一次，后续内存自增，避免热路径重复全表扫描。
let requestLogIdCursor = 0;

/** 库内下一个请求日志业务 id（跨重启不撞号） */
export function nextRequestLogId(): number {
  if (requestLogIdCursor === 0) {
    requestLogIdCursor = nextBizId('tb_request_log');
  } else {
    requestLogIdCursor += 1;
  }
  return requestLogIdCursor;
}

/** 同步写一条请求日志；失败不影响业务响应 */
export function appendRequestLog(
  entry: RequestLogEntry,
): RequestLogRecord | undefined {
  try {
    const record: RequestLogRecord = {
      ...entry,
      id: nextRequestLogId(),
      level: normalizeLogLevel(entry.level, entry.status, entry.code),
      updatedAt: nowIso(),
    };
    REQUEST_LOG_DB.push(record);
    return record;
  } catch {
    return undefined;
  }
}

/* -------------------------------------------------------------------------- */
/* 查询过滤（纯函数，接口与单测共用）                                          */
/* -------------------------------------------------------------------------- */

/** 统一的筛选入参：与 handler 的 query/body 字段一一对应 */
export interface LogFilter {
  actor?: unknown;
  code?: unknown;
  dateRange?: unknown;
  from?: unknown;
  keyword?: unknown;
  level?: unknown;
  method?: unknown;
  path?: unknown;
  source?: unknown;
  status?: unknown;
  to?: unknown;
  traceId?: unknown;
}

/** filterLogs 所需的最小结构；各日志表的记录都天然满足 */
export interface FilterableLog {
  actor?: string;
  code?: number;
  createdAt?: string;
  level?: string;
  message?: string;
  method?: string;
  operTime?: string;
  path?: string;
  requestBody?: string;
  responseBody?: string;
  source?: string;
  stack?: string;
  status?: number;
  traceId?: string;
  updatedAt?: string;
}

function parseTime(value: unknown, endOfDay: boolean): number | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const trimmed = value.trim();
  const text =
    endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T23:59:59.999`
      : trimmed;
  const timestamp = Date.parse(text);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

export function logTimestamp(item: FilterableLog): number {
  const raw = item.createdAt ?? item.updatedAt ?? item.operTime ?? '';
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function dateBounds(filter: LogFilter): {
  from?: number;
  to?: number;
} {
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
  return {
    from: parseTime(from, false),
    to: parseTime(to, true),
  };
}

function textOf(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value);
}

function containsIgnoreCase(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

/** 按统一筛选条件过滤任意日志集合，不改动原数组 */
export function filterLogs<T extends FilterableLog>(
  items: readonly T[],
  filter: LogFilter = {},
): T[] {
  const { from, to } = dateBounds(filter);
  const keyword = textOf(filter.keyword).trim();
  const level = textOf(filter.level).trim();
  const method = textOf(filter.method).trim();
  const code = textOf(filter.code).trim();
  const status = textOf(filter.status).trim();
  const actor = textOf(filter.actor).trim();
  const traceId = textOf(filter.traceId).trim();
  const path = textOf(filter.path).trim();
  const source = textOf(filter.source).trim();

  return items.filter((item) => {
    if (level && item.level !== level) return false;
    if (method && item.method?.toUpperCase() !== method.toUpperCase())
      return false;
    if (code && textOf(item.code) !== code) return false;
    if (status && textOf(item.status) !== status) return false;
    if (actor && !containsIgnoreCase(textOf(item.actor), actor)) return false;
    if (traceId && !containsIgnoreCase(textOf(item.traceId), traceId))
      return false;
    if (path && !containsIgnoreCase(textOf(item.path), path)) return false;
    if (source && !containsIgnoreCase(textOf(item.source), source))
      return false;

    if (from !== undefined || to !== undefined) {
      const time = logTimestamp(item);
      if (from !== undefined && time < from) return false;
      if (to !== undefined && time > to) return false;
    }

    if (keyword) {
      const haystack = [
        item.level,
        item.method,
        item.path,
        item.traceId,
        item.actor,
        item.code,
        item.status,
        item.message,
        item.source,
        item.requestBody,
        item.responseBody,
        item.stack,
      ]
        .map(textOf)
        .join(' ');
      if (!containsIgnoreCase(haystack, keyword)) return false;
    }
    return true;
  });
}

/** 按时间倒序排列（返回新数组） */
export function sortLogsByTimeDesc<T extends FilterableLog>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => logTimestamp(b) - logTimestamp(a));
}

/** 按天判断是否为"今天"（ISO 字符串与 YYYY-MM-DD 均可） */
export function isTodayLog(item: FilterableLog, now = new Date()): boolean {
  const time = logTimestamp(item);
  if (!time) return false;
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return time >= today && time < today + 24 * 60 * 60 * 1000;
}
