import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RuntimeLogHooks } from '../server/runtime';

/** 捕获 runtime 收到的钩子，同时保留真实注册行为 */
const setHooksSpy = vi.hoisted(() => vi.fn());

vi.mock('../server/runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/runtime')>();
  return {
    ...actual,
    setRuntimeLogHooks: (hooks: RuntimeLogHooks) => {
      setHooksSpy(hooks);
      actual.setRuntimeLogHooks(hooks);
    },
  };
});

type RequestLogModule = typeof import('../server/utils/db/request-log');
type ErrorLogModule = typeof import('../server/utils/db/error-log');
type SetupModule = typeof import('../server/logging-setup');
type ConnectionModule = typeof import('../server/utils/db/sqlite/connection');

let requestLog: RequestLogModule;
let errorLog: ErrorLogModule;
let loggingSetup: SetupModule;
let connection: ConnectionModule;

const baseEntry = {
  actor: 'tester',
  code: 200,
  durationMs: 12,
  level: 'info' as const,
  method: 'GET',
  path: '/system/user/list',
  status: 200,
  traceId: 'trace-base',
};

beforeAll(async () => {
  process.env.DB_FILE = ':memory:';
  const { initializeDatabase } = await import('../server/db-init');
  initializeDatabase();
  requestLog = await import('../server/utils/db/request-log');
  errorLog = await import('../server/utils/db/error-log');
  loggingSetup = await import('../server/logging-setup');
  connection = await import('../server/utils/db/sqlite/connection');
});

beforeEach(() => {
  setHooksSpy.mockClear();
});

afterAll(() => {
  loggingSetup?.uninstallLogHooks();
  connection?.closeDb();
  delete process.env.DB_FILE;
});

describe('levelFromStatus 日志分级', () => {
  it('按 HTTP 状态码与业务码归一化', () => {
    expect(requestLog.levelFromStatus(200)).toBe('info');
    expect(requestLog.levelFromStatus(204, 200)).toBe('info');
    expect(requestLog.levelFromStatus(302)).toBe('info');
    expect(requestLog.levelFromStatus(400)).toBe('warn');
    expect(requestLog.levelFromStatus(404, 400)).toBe('warn');
    expect(requestLog.levelFromStatus(500)).toBe('error');
    expect(requestLog.levelFromStatus(503, 200)).toBe('error');
    // 业务码兜底：HTTP 200 但 code 非 2xx
    expect(requestLog.levelFromStatus(200, 400)).toBe('warn');
    expect(requestLog.levelFromStatus(200, 500)).toBe('error');
  });

  it('normalizeLogLevel 保留合法 level，非法值回落到状态码', () => {
    expect(requestLog.normalizeLogLevel('warn', 200, 200)).toBe('warn');
    expect(requestLog.normalizeLogLevel('bogus', 500, 500)).toBe('error');
  });
});

describe('shouldPersistRequest 采样与排除', () => {
  it('默认全量写入', () => {
    expect(requestLog.shouldPersistRequest(baseEntry)).toBe(true);
  });

  it('采样率 0 丢弃普通请求，1 保留', () => {
    expect(requestLog.shouldPersistRequest(baseEntry, { sampleRate: 0 })).toBe(
      false,
    );
    expect(requestLog.shouldPersistRequest(baseEntry, { sampleRate: 1 })).toBe(
      true,
    );
  });

  it('慢请求按阈值强制保留，快请求仍受采样控制', () => {
    expect(
      requestLog.shouldPersistRequest(
        { ...baseEntry, durationMs: 300 },
        { sampleRate: 0, minDurationMs: 100 },
      ),
    ).toBe(true);
    expect(
      requestLog.shouldPersistRequest(
        { ...baseEntry, durationMs: 20 },
        { sampleRate: 0, minDurationMs: 100 },
      ),
    ).toBe(false);
  });

  it('错误级别不受采样影响', () => {
    expect(
      requestLog.shouldPersistRequest(
        { ...baseEntry, level: 'error' },
        { sampleRate: 0 },
      ),
    ).toBe(true);
  });

  it('健康检查与文档端点一律排除', () => {
    for (const path of [
      '/health',
      '/api/health',
      '/openapi',
      '/docs',
      '/docs/guide',
    ]) {
      expect(
        requestLog.shouldPersistRequest({ ...baseEntry, path }),
      ).toBe(false);
    }
    expect(requestLog.shouldPersistRequest(baseEntry)).toBe(true);
  });
});

describe('日志落库与查询', () => {
  it('appendRequestLog 写入 tb_request_log 并可按条件查询', () => {
    const traceId = `trace-request-${Date.now()}`;
    const record = requestLog.appendRequestLog({
      ...baseEntry,
      traceId,
      level: 'bogus' as never,
      status: 500,
      code: 500,
      requestBody: '{"keyword":"alpha"}',
    });
    expect(record).toBeDefined();
    expect(record!.id).toBeGreaterThan(0);
    expect(record!.level).toBe('error');
    expect(record!.updatedAt).toBeTruthy();

    const stored = [...requestLog.REQUEST_LOG_DB].find(
      (item) => item.traceId === traceId,
    );
    expect(stored).toBeDefined();
    expect(stored!.level).toBe('error');
    expect(
      requestLog.filterLogs([...requestLog.REQUEST_LOG_DB], { traceId }),
    ).toHaveLength(1);
    expect(
      requestLog.filterLogs([...requestLog.REQUEST_LOG_DB], {
        keyword: 'alpha',
      }).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('appendErrorLog 写入 tb_error_log 并可按条件查询', () => {
    const traceId = `trace-error-${Date.now()}`;
    const record = errorLog.appendErrorLog({
      ...baseEntry,
      actor: 'error-tester',
      code: 500,
      level: 'error',
      message: 'boom: alpha failed',
      source: 'system/user',
      stack: 'Error: boom\n  at test',
      traceId,
    });
    expect(record).toBeDefined();
    expect(record!.id).toBeGreaterThan(0);
    expect(record!.message).toContain('boom');

    const stored = [...errorLog.ERROR_LOG_DB].find(
      (item) => item.traceId === traceId,
    );
    expect(stored).toBeDefined();
    expect(stored!.source).toBe('system/user');
    expect(
      requestLog.filterLogs([...errorLog.ERROR_LOG_DB], {
        keyword: 'alpha',
        level: 'error',
      }),
    ).toHaveLength(1);
  });
});

describe('installLogHooks', () => {
  it('向 runtime 注册 onRequest / onError，脱敏并落库', () => {
    loggingSetup.installLogHooks();
    expect(setHooksSpy).toHaveBeenCalled();
    const hooks = setHooksSpy.mock.calls.at(-1)?.[0] as RuntimeLogHooks;
    expect(typeof hooks.onRequest).toBe('function');
    expect(typeof hooks.onError).toBe('function');

    const requestTrace = `trace-hook-${Date.now()}`;
    hooks.onRequest!({
      ...baseEntry,
      traceId: requestTrace,
      requestBody: `{"token":"supersecret-${requestTrace}","keyword":"alpha"}`,
      responseBody: `{"password":"hunter2-${requestTrace}","ok":true}`,
    });
    const requestRow = [...requestLog.REQUEST_LOG_DB].find(
      (item) => item.traceId === requestTrace,
    );
    expect(requestRow).toBeDefined();
    expect(requestRow!.requestBody).not.toContain('supersecret');
    expect(requestRow!.responseBody).not.toContain('hunter2');
    expect(requestRow!.responseBody).toContain('******');
    expect(requestRow!.responseBody!.length).toBeLessThanOrEqual(2000);

    const errorTrace = `trace-hook-error-${Date.now()}`;
    hooks.onError!({
      ...baseEntry,
      code: 500,
      level: 'error',
      message: 'hook boom',
      source: 'system/log',
      stack: 'Error: hook boom',
      traceId: errorTrace,
    });
    const errorRow = [...errorLog.ERROR_LOG_DB].find(
      (item) => item.traceId === errorTrace,
    );
    expect(errorRow).toBeDefined();
    expect(errorRow!.message).toBe('hook boom');
    expect(errorRow!.source).toBe('system/log');

    loggingSetup.uninstallLogHooks();
    expect(setHooksSpy.mock.calls.at(-1)?.[0]).toEqual({});
  });
});

describe('日志查询接口（不经 routes.generated.ts 直接注册）', () => {
  it('列表 / 统计 / 跨表检索均返回统一信封', async () => {
    const [{ Hono }, { registerAll }, requestList, requestStats, errorList, errorStats, search] =
      await Promise.all([
        import('hono'),
        import('../server/registry'),
        import('../server/api/system/request-log/list.get'),
        import('../server/api/system/request-log/stats.get'),
        import('../server/api/system/error-log/list.get'),
        import('../server/api/system/error-log/stats.get'),
        import('../server/api/system/log/search.get'),
      ]);
    const app = new Hono();
    registerAll(app, [
      requestList.default,
      requestStats.default,
      errorList.default,
      errorStats.default,
      search.default,
    ]);

    const traceId = `trace-api-${Date.now()}`;
    requestLog.appendRequestLog({ ...baseEntry, traceId });

    const listRes = await app.request(`/system/request-log?traceId=${traceId}`);
    const listBody = (await listRes.json()) as {
      code: number;
      data: { list: Array<{ traceId: string }>; total: number };
    };
    expect(listBody.code).toBe(200);
    expect(listBody.data.total).toBe(1);
    expect(listBody.data.list[0]!.traceId).toBe(traceId);

    const statsRes = await app.request('/system/request-log/stats');
    const statsBody = (await statsRes.json()) as {
      code: number;
      data: {
        total: number;
        byLevel: Record<string, number>;
        byMethod: Record<string, number>;
        p95DurationMs: number;
        errorRate: number;
      };
    };
    expect(statsBody.code).toBe(200);
    expect(statsBody.data.total).toBeGreaterThan(0);
    expect(statsBody.data.byMethod.GET).toBeGreaterThan(0);
    expect(statsBody.data.p95DurationMs).toBeGreaterThanOrEqual(0);

    const errorStatsRes = await app.request('/system/error-log/stats');
    const errorStatsBody = (await errorStatsRes.json()) as {
      code: number;
      data: { total: number; byCode: Record<string, number> };
    };
    expect(errorStatsBody.code).toBe(200);
    expect(errorStatsBody.data.total).toBeGreaterThan(0);

    const searchRes = await app.request(
      `/system/log/search?keyword=${traceId}&limit=10`,
    );
    const searchBody = (await searchRes.json()) as {
      code: number;
      data: { list: Array<{ source: string; traceId: string }> };
    };
    expect(searchBody.code).toBe(200);
    expect(searchBody.data.list.some((row) => row.traceId === traceId)).toBe(
      true,
    );
  });
});

describe('filterLogs 纯函数筛选', () => {
  const rows = [
    {
      actor: 'alice',
      level: 'info',
      message: 'alpha accepted',
      path: '/system/user/list',
      traceId: 'trace-1',
      updatedAt: '2026-01-05T10:00:00.000Z',
    },
    {
      actor: 'bob',
      level: 'warn',
      message: 'beta rejected',
      path: '/system/role/list',
      traceId: 'trace-2',
      updatedAt: '2026-02-05T10:00:00.000Z',
    },
  ];

  it('按 keyword / level / actor / traceId 过滤', () => {
    expect(requestLog.filterLogs(rows, { keyword: 'alpha' })).toHaveLength(1);
    expect(requestLog.filterLogs(rows, { keyword: 'ALPHA' })[0]!.traceId).toBe(
      'trace-1',
    );
    expect(requestLog.filterLogs(rows, { level: 'warn' })).toHaveLength(1);
    expect(requestLog.filterLogs(rows, { actor: 'ali' })).toHaveLength(1);
    expect(requestLog.filterLogs(rows, { traceId: 'trace-2' })).toHaveLength(1);
  });

  it('dateRange 起止日期闭区间（含结束日全天）', () => {
    expect(
      requestLog.filterLogs(rows, {
        dateRange: '2026-01-01,2026-01-31',
      }),
    ).toHaveLength(1);
    expect(
      requestLog.filterLogs(rows, {
        from: '2026-02-05',
        to: '2026-02-05',
      })[0]!.traceId,
    ).toBe('trace-2');
    expect(
      requestLog.filterLogs(rows, {
        from: '2026-03-01',
        to: '2026-03-31',
      }),
    ).toHaveLength(0);
  });

  it('sortLogsByTimeDesc 按时间倒序且返回新数组', () => {
    const sorted = requestLog.sortLogsByTimeDesc(rows);
    expect(sorted[0]!.traceId).toBe('trace-2');
    expect(sorted).not.toBe(rows);
  });
});
