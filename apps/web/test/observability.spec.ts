import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * 链路追踪 + 慢 SQL 的契约测试。
 *
 * 覆盖三层：纯函数（SQL 归一化 / span 树）→ DB 观察器（真实 SQL 触发采集）
 * → API（统一信封 + 种子演示数据可查）。
 */

let slowSql: typeof import('../server/utils/db/slow-sql');
let traceSpan: typeof import('../server/utils/db/trace-span');
let tracing: typeof import('../server/observability/tracing');
let install: typeof import('../server/observability/install');
let traceContext: typeof import('../server/observability/trace-context');
let connection: typeof import('../server/utils/db/sqlite/connection');

beforeAll(async () => {
  process.env.DB_FILE = ':memory:';
  const { initializeDatabase } = await import('../server/db-init');
  initializeDatabase();
  [slowSql, traceSpan, tracing, install, traceContext, connection] =
    await Promise.all([
      import('../server/utils/db/slow-sql'),
      import('../server/utils/db/trace-span'),
      import('../server/observability/tracing'),
      import('../server/observability/install'),
      import('../server/observability/trace-context'),
      import('../server/utils/db/sqlite/connection'),
    ]);
  install.installObservability();
});

afterAll(() => {
  install.uninstallObservability();
  connection.closeDb();
  delete process.env.DB_FILE;
  delete process.env.SLOW_SQL_THRESHOLD_MS;
});

describe('SQL 归一化与聚类', () => {
  it('去掉字面量与注释，保留结构', () => {
    const normalized = slowSql.normalizeSql(
      `SELECT * FROM tb_user -- 注释
       WHERE "username" = 'admin' AND id = 42`,
    );
    expect(normalized).toContain('SELECT * FROM tb_user');
    expect(normalized).toContain("'?'");
    expect(normalized).not.toContain('admin');
    expect(normalized).not.toContain('42');
    expect(normalized).not.toContain('注释');
  });

  it('识别操作类型与目标表', () => {
    expect(slowSql.inspectSql('SELECT * FROM tb_user WHERE id = 1')).toEqual({
      operation: 'SELECT',
      tableName: 'tb_user',
    });
    expect(slowSql.inspectSql('INSERT INTO tb_oper_log (a) VALUES (1)').tableName).toBe(
      'tb_oper_log',
    );
    expect(slowSql.inspectSql('UPDATE tb_role SET a = 1').operation).toBe('UPDATE');
    expect(slowSql.isInternalSql('PRAGMA journal_mode = WAL')).toBe(true);
    expect(slowSql.isInternalSql('SELECT * FROM tb_trace_span')).toBe(true);
  });

  it('参数只留形态不留值', () => {
    expect(slowSql.normalizeParams(['admin', 42, null, true])).toBe(
      'string,number,null,boolean',
    );
  });
});

describe('span 树与链路聚合', () => {
  it('按 parentSpanId 还原父子层级并计算偏移', () => {
    const base = Date.parse('2026-12-03T09:00:00.000Z');
    const at = (offset: number) => new Date(base + offset).toISOString();
    const spans: traceSpan.TraceSpanRecord[] = [
      { id: 1, traceId: 't1', spanId: 'root', name: 'http.request', kind: 'server', startTime: at(0), durationMs: 100, status: 0, level: 'info', updatedAt: at(100) },
      { id: 2, traceId: 't1', spanId: 'route', parentSpanId: 'root', name: 'route.handler', kind: 'route', startTime: at(10), durationMs: 80, status: 0, level: 'info', updatedAt: at(90) },
      { id: 3, traceId: 't1', spanId: 'db', parentSpanId: 'route', name: 'SELECT ...', kind: 'db', startTime: at(20), durationMs: 30, status: 1, level: 'error', updatedAt: at(50) },
    ];
    const tree = traceSpan.buildSpanTree(spans);
    expect(tree).toHaveLength(1);
    expect(tree[0]!.children[0]!.children[0]!.name).toBe('SELECT ...');
    expect(tree[0]!.children[0]!.offsetMs).toBe(10);
    expect(traceSpan.flattenSpanTree(tree)).toHaveLength(3);

    const summary = traceSpan.summarizeTraces(spans, [{ traceId: 't1' }], [])[0]!;
    expect(summary.spanCount).toBe(3);
    expect(summary.slowSqlCount).toBe(1);
    expect(summary.errorCount).toBe(1);
    expect(summary.level).toBe('error');
  });

  it('按 traceId / 路径 / 时间范围过滤链路', () => {
    const items: traceSpan.TraceSummary[] = [
      { traceId: 'abc-1', path: '/api/auth/login', method: 'POST', actor: 'admin', status: 200, level: 'info', durationMs: 12, spanCount: 4, slowSqlCount: 0, errorCount: 0, startTime: '2026-12-03T09:00:00.000Z' },
      { traceId: 'xyz-2', path: '/api/system/trace', method: 'GET', actor: 'custom', status: 500, level: 'error', durationMs: 210, spanCount: 6, slowSqlCount: 2, errorCount: 1, startTime: '2026-12-04T09:00:00.000Z' },
    ];
    expect(traceSpan.filterTraces(items, { traceId: 'abc' })).toHaveLength(1);
    expect(traceSpan.filterTraces(items, { method: 'GET' })[0]!.traceId).toBe('xyz-2');
    expect(traceSpan.filterTraces(items, { from: '2026-12-04' })).toHaveLength(1);
    expect(traceSpan.filterTraces(items, { status: 500 })).toHaveLength(1);
  });
});

describe('DB 观察器采集', () => {
  it('真实 SQL 执行会生成 span，低于阈值不落慢 SQL', () => {
    process.env.SLOW_SQL_THRESHOLD_MS = '10000';
    const beforeSpans = [...traceSpan.TRACE_SPAN_DB].length;
    const beforeSlow = [...slowSql.SLOW_SQL_DB].length;
    traceContext.runWithTrace(
      {
        traceId: 'trace-observer-test',
        rootSpanId: 'root',
        activeSpanId: 'root',
        method: 'GET',
        path: '/api/test',
        actor: 'tester',
      },
      () => {
        connection.getDb().prepare('SELECT id FROM tb_permission LIMIT ?').all(1);
      },
    );
    expect([...traceSpan.TRACE_SPAN_DB].length).toBeGreaterThan(beforeSpans);
    expect([...traceSpan.TRACE_SPAN_DB].some((s) => s.traceId === 'trace-observer-test' && s.kind === 'db')).toBe(true);
    expect([...slowSql.SLOW_SQL_DB].length).toBe(beforeSlow);
  });

  it('降低阈值后同一条 SQL 额外落慢查询表，且 SQL 已脱敏', () => {
    process.env.SLOW_SQL_THRESHOLD_MS = '0';
    const beforeSlow = [...slowSql.SLOW_SQL_DB].length;
    traceContext.runWithTrace(
      {
        traceId: 'trace-slow-test',
        rootSpanId: 'root-slow',
        activeSpanId: 'root-slow',
        method: 'GET',
        path: '/api/test-slow',
        actor: 'tester',
      },
      () => {
        connection.getDb().prepare("SELECT id FROM tb_user WHERE username = 'sensitive-value'").all();
      },
    );
    const records = [...slowSql.SLOW_SQL_DB].filter((item) => item.traceId === 'trace-slow-test');
    expect(records.length).toBe(1);
    expect([...slowSql.SLOW_SQL_DB].length).toBeGreaterThan(beforeSlow);
    expect(records[0]!.sql).not.toContain('sensitive-value');
    expect(records[0]!.operation).toBe('SELECT');
    expect(records[0]!.tableName).toBe('tb_user');
  });

  it('采集自身写入不会递归产生新 span', () => {
    process.env.SLOW_SQL_THRESHOLD_MS = '0';
    const before = [...traceSpan.TRACE_SPAN_DB].length;
    const row = {
      traceId: 'trace-recursion-test',
      spanId: 'span-recursion-test',
      sql: 'SELECT 1',
      operation: 'SELECT' as const,
      tableName: 'unknown',
      durationMs: 99,
      rowCount: 1,
      thresholdMs: 0,
    };
    slowSql.appendSlowSql(row);
    const after = [...traceSpan.TRACE_SPAN_DB].length;
    expect(after).toBe(before);
  });
});

describe('查询接口', () => {
  it('链路与慢 SQL 列表、统计、详情均返回统一信封', async () => {
    const [{ Hono }, { registerAll }, traceList, traceStats, traceDetail, slowList, slowStats] =
      await Promise.all([
        import('hono'),
        import('../server/registry'),
        import('../server/api/system/trace/index.get'),
        import('../server/api/system/trace/stats.get'),
        import('../server/api/system/trace/[traceId].get'),
        import('../server/api/system/slow-sql/index.get'),
        import('../server/api/system/slow-sql/stats.get'),
      ]);
    const app = new Hono();
    registerAll(app, [
      traceList.default,
      traceStats.default,
      traceDetail.default,
      slowList.default,
      slowStats.default,
    ]);

    const listRes = await app.request('/system/trace?pageSize=20');
    const listBody = (await listRes.json()) as {
      code: number;
      data: { list: Array<{ traceId: string; spanCount: number }>; total: number };
    };
    expect(listBody.code).toBe(200);
    expect(listBody.data.total).toBeGreaterThan(0);
    expect(listBody.data.list[0]!.spanCount).toBeGreaterThan(0);

    const detail = await app.request('/system/trace/trace-demo-0001');
    const detailBody = (await detail.json()) as {
      code: number;
      data: { spans: unknown[]; slowSqls: unknown[] };
    };
    expect(detailBody.code).toBe(200);
    expect(detailBody.data.spans.length).toBeGreaterThan(0);
    expect(detailBody.data.slowSqls.length).toBeGreaterThan(0);

    const slowRes = await app.request('/system/slow-sql?tableName=tb_user');
    const slowBody = (await slowRes.json()) as {
      code: number;
      data: { list: Array<{ tableName: string }>; total: number };
    };
    expect(slowBody.code).toBe(200);
    expect(slowBody.data.list.every((item) => item.tableName === 'tb_user')).toBe(true);

    const statsRes = await app.request('/system/slow-sql/stats');
    const statsBody = (await statsRes.json()) as {
      code: number;
      data: { total: number; byTable: Record<string, number>; p95DurationMs: number };
    };
    expect(statsBody.code).toBe(200);
    expect(statsBody.data.byTable.tb_user).toBeGreaterThan(0);
    expect(statsBody.data.p95DurationMs).toBeGreaterThan(0);
  });
});
