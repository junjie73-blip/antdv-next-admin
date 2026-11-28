import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type { JobRecord } from '../server/utils/db/job';

import { parseCron } from '../server/utils/scheduler/cron';

type JobModule = typeof import('../server/utils/db/job');
type RegistryModule = typeof import('../server/utils/scheduler/registry');
type SchedulerModule = typeof import('../server/utils/scheduler/scheduler');
type ConnectionModule = typeof import('../server/utils/db/sqlite/connection');

let jobMod: JobModule;
let registryMod: RegistryModule;
let schedulerMod: SchedulerModule;
let connectionMod: ConnectionModule;

function addJob(overrides: Partial<JobRecord> = {}): JobRecord {
  const record: JobRecord = {
    id: jobMod.nextJobId(),
    name: '测试任务',
    code: `job-test-${Math.random().toString(36).slice(2)}`,
    handler: 'test:ok',
    cron: '* * * * *',
    params: {},
    enabled: 'disabled',
    status: 'idle',
    overlap: 'skip',
    timeoutMs: 0,
    lastRunAt: '',
    nextRunAt: '',
    runCount: 0,
    failCount: 0,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
  jobMod.JOB_DB.push(record);
  return record;
}

beforeAll(async () => {
  // 必须在任何触碰 DB 的模块被 import 之前设好，否则会打开默认的磁盘库单例
  process.env.DB_FILE = ':memory:';
  const { initializeDatabase } = await import('../server/db-init');
  initializeDatabase();

  jobMod = await import('../server/utils/db/job');
  registryMod = await import('../server/utils/scheduler/registry');
  schedulerMod = await import('../server/utils/scheduler/scheduler');
  connectionMod = await import('../server/utils/db/sqlite/connection');

  registryMod.registerJobHandler('test:ok', () => ({ ok: true, n: 1 }));
  registryMod.registerJobHandler('test:fail', () => {
    throw new Error('故意失败');
  });
  registryMod.registerJobHandler(
    'test:hang',
    () => new Promise<never>(() => undefined),
  );
});

beforeEach(() => {
  jobMod.JOB_DB.length = 0;
  jobMod.JOB_RUN_DB.length = 0;
});

afterEach(() => {
  schedulerMod.stopScheduler();
});

afterAll(() => {
  schedulerMod?.stopScheduler();
  connectionMod?.closeDb();
  delete process.env.DB_FILE;
});

describe('parseCron', () => {
  it('解析 `*`：下一分钟整点', () => {
    const next = parseCron('* * * * *').next(new Date(2026, 0, 1, 0, 0, 30));
    expect(next.getHours()).toBe(0);
    expect(next.getMinutes()).toBe(1);
    expect(next.getSeconds()).toBe(0);
    expect(next.getMilliseconds()).toBe(0);
  });

  it('解析 `*/5`：从 0 分起每 5 分钟', () => {
    const next = parseCron('*/5 * * * *').next(new Date(2026, 0, 1, 0, 1, 0));
    expect(next.getMinutes()).toBe(5);
    expect(next.getHours()).toBe(0);
  });

  it('解析 `1,3,5` 列表：跳过已过的分钟', () => {
    const cron = parseCron('1,3,5 * * * *');
    expect(cron.next(new Date(2026, 0, 1, 0, 0, 0)).getMinutes()).toBe(1);
    expect(cron.next(new Date(2026, 0, 1, 0, 1, 30)).getMinutes()).toBe(3);
    expect(cron.next(new Date(2026, 0, 1, 0, 5, 30)).getMinutes()).toBe(1);
  });

  it('解析 `1-5` 范围：范围结束后进入下一小时', () => {
    const cron = parseCron('1-5 * * * *');
    expect(cron.next(new Date(2026, 0, 1, 0, 0, 0)).getMinutes()).toBe(1);
    const rolled = cron.next(new Date(2026, 0, 1, 0, 5, 30));
    expect(rolled.getHours()).toBe(1);
    expect(rolled.getMinutes()).toBe(1);
  });

  it('解析 `0 2 * * *`：每天凌晨 2 点', () => {
    const next = parseCron('0 2 * * *').next(new Date(2026, 0, 1, 0, 0, 0));
    expect(next.getFullYear()).toBe(2026);
    expect(next.getMonth()).toBe(0);
    expect(next.getDate()).toBe(1);
    expect(next.getHours()).toBe(2);
    expect(next.getMinutes()).toBe(0);
  });

  it('解析日/月受限表达式并对非法表达式抛错', () => {
    const yearly = parseCron('0 0 1 1 *').next(new Date(2026, 5, 10, 12, 0, 0));
    expect(yearly.getFullYear()).toBe(2027);
    expect(yearly.getMonth()).toBe(0);
    expect(yearly.getDate()).toBe(1);

    expect(() => parseCron('* * *')).toThrow(/5 个字段/);
    expect(() => parseCron('*/0 * * * *')).toThrow(/步长/);
  });
});

describe('handler registry', () => {
  it('内置 handler 自动注册且可调用', () => {
    const codes = registryMod.listJobHandlerCodes();
    expect(codes).toEqual(
      expect.arrayContaining([
        'demo:heartbeat',
        'demo:cleanup',
        'demo:refresh',
      ]),
    );
    const heartbeat = registryMod.getJobHandler('demo:heartbeat');
    expect(heartbeat).toBeTypeOf('function');
    const result = heartbeat!({}, {
      jobId: 1,
      trigger: 'manual',
      signal: new AbortController().signal,
    }) as { timestamp: number };
    expect(result.timestamp).toBeTypeOf('number');
  });

  it('自定义 handler 可注册、覆盖并查询', () => {
    const first = vi.fn(() => 'v1');
    const second = vi.fn(() => 'v2');
    registryMod.registerJobHandler('test:custom', first, '自定义');
    expect(registryMod.getJobHandler('test:custom')).toBe(first);
    expect(registryMod.listJobHandlerCodes()).toContain('test:custom');
    expect(registryMod.getJobHandlerDescription('test:custom')).toBe('自定义');

    registryMod.registerJobHandler('test:custom', second);
    expect(registryMod.getJobHandler('test:custom')).toBe(second);
  });
});

describe('runJobNow', () => {
  it('成功：写 success 日志并更新任务计数', async () => {
    const job = addJob({ handler: 'test:ok' });
    const result = await schedulerMod.runJobNow(job.id);

    expect(result.status).toBe('success');
    expect(result.ok).toBe(true);
    expect(result.result).toEqual({ ok: true, n: 1 });
    const run = jobMod.JOB_RUN_DB.find((item) => item.id === result.runId);
    expect(run?.status).toBe('success');
    expect(run?.trigger).toBe('manual');
    expect(jobMod.findJobById(job.id)?.runCount).toBe(1);
  });

  it('失败：捕获异常、写 failed 日志并累加 failCount', async () => {
    const job = addJob({ handler: 'test:fail' });
    const result = await schedulerMod.runJobNow(job.id);

    expect(result.status).toBe('failed');
    expect(result.error).toContain('故意失败');
    expect(jobMod.JOB_RUN_DB.some((item) => item.status === 'failed')).toBe(true);
    expect(jobMod.findJobById(job.id)?.failCount).toBe(1);
  });

  it('超时：handler 不响应 AbortSignal 时也能强制结束', async () => {
    const job = addJob({ handler: 'test:hang', timeoutMs: 30 });
    const started = Date.now();
    const result = await schedulerMod.runJobNow(job.id);

    expect(result.status).toBe('timeout');
    expect(result.error).toContain('超时');
    expect(Date.now() - started).toBeLessThan(1000);
    expect(jobMod.JOB_RUN_DB.some((item) => item.status === 'timeout')).toBe(true);
  });

  it('overlap=skip：并发触发的第二次写 skipped 日志', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    registryMod.registerJobHandler('test:slow', async () => {
      await gate;
      return 'done';
    });
    const job = addJob({ handler: 'test:slow', overlap: 'skip' });

    const first = schedulerMod.runJobNow(job.id);
    const second = await schedulerMod.runJobNow(job.id);
    expect(second.status).toBe('skipped');

    release();
    expect((await first).status).toBe('success');
    const logs = jobMod.JOB_RUN_DB.filter((item) => item.jobId === job.id);
    expect(logs.some((item) => item.status === 'skipped')).toBe(true);
    expect(logs.some((item) => item.status === 'success')).toBe(true);
  });
});

describe('scheduler 启停', () => {
  it('按 tick 扫描到期任务，停用后不再触发', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const due = addJob({
      enabled: 'enabled',
      cron: '* * * * *',
      nextRunAt: past,
    });
    const disabled = addJob({
      enabled: 'disabled',
      cron: '* * * * *',
      nextRunAt: past,
    });

    schedulerMod.startScheduler({ tickMs: 20 });
    expect(schedulerMod.getSchedulerStatus().started).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 120));
    schedulerMod.stopScheduler();

    expect(jobMod.findJobById(due.id)?.runCount).toBeGreaterThanOrEqual(1);
    expect(jobMod.JOB_RUN_DB.some((r) => r.jobId === due.id && r.trigger === 'cron')).toBe(true);
    expect(jobMod.findJobById(disabled.id)?.runCount).toBe(0);

    const afterStop = addJob({
      enabled: 'enabled',
      cron: '* * * * *',
      nextRunAt: past,
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(jobMod.findJobById(afterStop.id)?.runCount).toBe(0);
    expect(schedulerMod.getSchedulerStatus().started).toBe(false);
  });
});
