/**
 * 链路 span 数据层。
 *
 * 一条请求 = 一个 traceId + 一棵 span 树：
 *   http.request (root) → middleware.* → route.handler → db.query（SQL 文本作为 span 名）
 * 写入走直连 SQL 并挂起重入保护，避免「记录一次记录」；读取仍走 defineCollection，
 * 与请求日志/错误日志保持同一套仓储语义。
 */

import { randomUUID } from 'node:crypto';

import { getDb, type DbConnection } from './sqlite/connection';
import { defineCollection, nextBizId } from './sqlite';
import { isSuppressed, whileSuppressed } from '../../observability/suppress';

export type SpanKind = 'server' | 'middleware' | 'route' | 'db' | 'custom';

export interface TraceSpanRecord {
  id: number;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: SpanKind;
  /** ISO 时间：瀑布图按它与 durationMs 定位横轴 */
  startTime: string;
  durationMs: number;
  /** 0 = 正常，1 = 异常 */
  status: number;
  level: 'info' | 'warn' | 'error';
  method?: string;
  path?: string;
  actor?: string;
  /** JSON 字符串：SQL 摘要 / 行数 / HTTP 状态等附加信息 */
  attributes?: string;
  updatedAt: string;
}

export const TRACE_SPAN_DB = defineCollection<TraceSpanRecord>({
  table: 'tb_trace_span',
});

/** span 上限：超过后按 startTime 淘汰最旧的一批，避免热路径把库撑爆 */
export const MAX_TRACE_SPANS = 5000;
const TRIM_BATCH = 500;

let spanCursor = 0;

function nextSpanId(): number {
  if (spanCursor === 0) spanCursor = whileSuppressed(() => nextBizId('tb_trace_span'));
  spanCursor += 1;
  return spanCursor;
}

function nowIso(): string {
  return new Date().toISOString();
}

/** 直连写入（观察器在采集过程中已被挂起） */
export function appendSpan(
  input: Omit<TraceSpanRecord, 'id' | 'startTime' | 'durationMs' | 'status' | 'level' | 'updatedAt'> &
    Partial<Pick<TraceSpanRecord, 'startTime' | 'durationMs' | 'status' | 'level'>>,
): string {
  const spanId = input.spanId || randomUUID();
  const record: TraceSpanRecord = {
    ...input,
    id: nextSpanId(),
    spanId,
    startTime: input.startTime ?? nowIso(),
    durationMs: input.durationMs ?? 0,
    status: input.status ?? 0,
    level: input.level ?? 'info',
    updatedAt: nowIso(),
  };
  const db = getDb();
  whileSuppressed(() => {
    db.prepare(
      `INSERT INTO tb_trace_span
        (_pk, biz_id, tenant_id, "id", "traceId", "spanId", "parentSpanId", "name", "kind",
         "startTime", "durationMs", "status", "level", "method", "path", "actor", "attributes",
         "updatedAt", data, deleted, deleted_at, created_at, updated_at)
       VALUES (?, ?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
    ).run(
      randomUUID(),
      String(record.id),
      record.id,
      record.traceId,
      record.spanId,
      record.parentSpanId ?? null,
      record.name,
      record.kind,
      record.startTime,
      record.durationMs,
      record.status,
      record.level,
      record.method ?? null,
      record.path ?? null,
      record.actor ?? null,
      record.attributes ?? null,
      record.updatedAt,
      JSON.stringify(record),
      record.updatedAt,
      record.updatedAt,
    );
    trimIfNeeded(db);
  });
  return spanId;
}

/** 结束 span：回填耗时与状态，data JSON 与强类型列同步更新 */
export function endSpan(
  spanId: string,
  durationMs: number,
  status: 0 | 1 = 0,
  attributes?: Record<string, unknown>,
): void {
  const db = getDb();
  whileSuppressed(() => {
    const row = db
      .prepare('SELECT data FROM tb_trace_span WHERE "spanId" = ?')
      .get(spanId) as undefined | { data: string };
    if (!row) return;
    const data = JSON.parse(row.data) as TraceSpanRecord;
    data.durationMs = Math.max(0, Math.round(durationMs));
    data.status = status;
    data.level = status === 1 ? 'error' : data.level;
    data.updatedAt = nowIso();
    if (attributes) {
      data.attributes = JSON.stringify({
        ...(data.attributes ? (JSON.parse(data.attributes) as object) : {}),
        ...attributes,
      });
    }
    db.prepare(
      `UPDATE tb_trace_span SET "durationMs" = ?, "status" = ?, "level" = ?,
        "attributes" = ?, data = ?, updated_at = ? WHERE "spanId" = ?`,
    ).run(
      data.durationMs,
      data.status,
      data.level,
      data.attributes ?? null,
      JSON.stringify(data),
      data.updatedAt,
      spanId,
    );
  });
}

function trimIfNeeded(db: DbConnection): void {
  const row = db
    .prepare('SELECT COUNT(*) AS n FROM tb_trace_span WHERE deleted = 0')
    .get() as { n: number };
  if (Number(row?.n ?? 0) <= MAX_TRACE_SPANS) return;
  // SQLite 没有原生 LIMIT DELETE 的统一写法，用 rowid 子查询稳定淘汰最旧记录。
  db.prepare(
    `UPDATE tb_trace_span SET deleted = 1, deleted_at = ?
     WHERE rowid IN (
       SELECT rowid FROM tb_trace_span WHERE deleted = 0
       ORDER BY rowid ASC LIMIT ?
     )`,
  ).run(nowIso(), TRIM_BATCH);
}

/* -------------------------------------------------------------------------- */
/* 查询聚合（纯函数，接口与单测共用）                                          */
/* -------------------------------------------------------------------------- */

export interface TraceFilter {
  actor?: unknown;
  dateRange?: unknown;
  from?: unknown;
  keyword?: unknown;
  method?: unknown;
  path?: unknown;
  status?: unknown;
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

function bounds(filter: TraceFilter): { from?: number; to?: number } {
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
  return { from: timeOf(from, false), to: timeOf(to, true) };
}

export interface TraceSummary {
  actor: string;
  durationMs: number;
  errorCount: number;
  level: TraceSpanRecord['level'];
  method: string;
  path: string;
  slowSqlCount: number;
  spanCount: number;
  startTime: string;
  status: number;
  traceId: string;
}

/** 以根 span 为单位聚合一条链路；请求日志按 traceId 补充 HTTP 状态与账号 */
export function summarizeTraces(
  spans: readonly TraceSpanRecord[],
  slowSqls: readonly { traceId: string }[] = [],
  requests: readonly {
    actor?: string;
    level?: string;
    method?: string;
    path?: string;
    status?: number;
    traceId?: string;
  }[] = [],
): TraceSummary[] {
  const grouped = new Map<string, TraceSpanRecord[]>();
  for (const span of spans) {
    const list = grouped.get(span.traceId) ?? [];
    list.push(span);
    grouped.set(span.traceId, list);
  }
  const slowByTrace = new Map<string, number>();
  for (const item of slowSqls) {
    slowByTrace.set(item.traceId, (slowByTrace.get(item.traceId) ?? 0) + 1);
  }
  const requestByTrace = new Map<string, (typeof requests)[number]>();
  for (const item of requests) {
    if (item.traceId) requestByTrace.set(item.traceId, item);
  }

  const summaries: TraceSummary[] = [];
  for (const [traceId, list] of grouped) {
    const root = list.find((span) => span.kind === 'server') ?? list[0];
    if (!root) continue;
    const request = requestByTrace.get(traceId);
    const errorCount = list.filter((span) => span.status === 1).length;
    summaries.push({
      actor: root.actor ?? request?.actor ?? 'anonymous',
      durationMs: root.durationMs,
      errorCount,
      level: errorCount > 0 ? 'error' : root.level,
      method: root.method ?? request?.method ?? '-',
      path: root.path ?? request?.path ?? '-',
      slowSqlCount: slowByTrace.get(traceId) ?? 0,
      spanCount: list.length,
      startTime: root.startTime,
      status: request?.status ?? (errorCount > 0 ? 500 : 200),
      traceId,
    });
  }
  return summaries.sort(
    (a, b) => Date.parse(b.startTime) - Date.parse(a.startTime),
  );
}

/** 按 traceId 过滤 + 关键字检索 + 时间范围（与日志筛选口径一致） */
export function filterTraces(
  items: readonly TraceSummary[],
  filter: TraceFilter = {},
): TraceSummary[] {
  const { from, to } = bounds(filter);
  const traceId = String(filter.traceId ?? '').trim().toLowerCase();
  const path = String(filter.path ?? '').trim().toLowerCase();
  const method = String(filter.method ?? '').trim().toUpperCase();
  const actor = String(filter.actor ?? '').trim().toLowerCase();
  const keyword = String(filter.keyword ?? '').trim().toLowerCase();
  const status = String(filter.status ?? '').trim();

  return items.filter((item) => {
    if (traceId && !item.traceId.toLowerCase().includes(traceId)) return false;
    if (path && !item.path.toLowerCase().includes(path)) return false;
    if (method && item.method.toUpperCase() !== method) return false;
    if (actor && !item.actor.toLowerCase().includes(actor)) return false;
    if (status && String(item.status) !== status) return false;
    if (from !== undefined || to !== undefined) {
      const time = Date.parse(item.startTime);
      if (from !== undefined && time < from) return false;
      if (to !== undefined && time > to) return false;
    }
    if (
      keyword &&
      !`${item.traceId} ${item.path} ${item.method} ${item.actor}`
        .toLowerCase()
        .includes(keyword)
    )
      return false;
    return true;
  });
}

/** 瀑布图：按 startTime 偏移递归成树 */
export interface SpanTreeNode extends TraceSpanRecord {
  offsetMs: number;
  children: SpanTreeNode[];
}

export function buildSpanTree(spans: readonly TraceSpanRecord[]): SpanTreeNode[] {
  if (spans.length === 0) return [];
  const base = Math.min(
    ...spans.map((span) => {
      const time = Date.parse(span.startTime);
      return Number.isFinite(time) ? time : 0;
    }),
  );
  const nodes = spans.map((span) => {
    const time = Date.parse(span.startTime);
    return {
      ...span,
      offsetMs: Number.isFinite(time) ? Math.max(0, time - base) : 0,
      children: [] as SpanTreeNode[],
    };
  });
  const byId = new Map(nodes.map((node) => [node.spanId, node]));
  const roots: SpanTreeNode[] = [];
  for (const node of nodes) {
    const parent = node.parentSpanId ? byId.get(node.parentSpanId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const sortTree = (list: SpanTreeNode[]) => {
    list.sort((a, b) => a.offsetMs - b.offsetMs);
    list.forEach((node) => sortTree(node.children));
  };
  sortTree(roots);
  return roots;
}

export function flattenSpanTree(roots: readonly SpanTreeNode[]): SpanTreeNode[] {
  const out: SpanTreeNode[] = [];
  const walk = (nodes: readonly SpanTreeNode[], depth: number) => {
    for (const node of nodes) {
      out.push({ ...node, name: `${'│ '.repeat(depth)}${node.name}` } as SpanTreeNode);
      walk(node.children, depth + 1);
    }
  };
  walk(roots, 0);
  return out;
}
