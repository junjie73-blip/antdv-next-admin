/**
 * 定时任务仓储层。
 *
 * 与项目其它业务表一致：`defineCollection` 返回的是数组形态的持久化代理，
 * 读写语义仍是熟悉的 `.find()` / `.filter()` / `.push()` / `row.x = y`，
 * 底层由 SQLite 仓储承接。软删除由集合的 `splice` 完成（`store.remove`）。
 *
 * 时间字段统一使用 ISO 8601 字符串（`new Date().toISOString()`）：
 * 字符串字典序与时间序一致，调度器可以直接比较 `nextRunAt <= now`，
 * 监控的「今日」筛选也能用 `slice(0, 10)` 做日期前缀比较。
 */

import { defineCollection, nextBizId } from './sqlite';

/** 任务是否参与调度（与 status「最近一次执行结果」是两个独立维度） */
export type JobEnabled = 'disabled' | 'enabled';

/** 任务的当前/最近状态 */
export type JobStatus =
  | 'failed'
  | 'idle'
  | 'running'
  | 'skipped'
  | 'success'
  | 'timeout';

/** 并发重叠策略：跳过 / 排队 / 允许并行 */
export type JobOverlap = 'allow' | 'queue' | 'skip';

/** 执行日志状态 */
export type JobRunStatus = 'failed' | 'skipped' | 'success' | 'timeout';

/** 触发来源：调度器 cron / 手工触发 / 其它（预留扩展） */
export type JobTrigger = 'cron' | 'manual' | string;

export interface JobRecord {
  id: number;
  name: string;
  code: string;
  handler: string;
  cron: string;
  params: Record<string, unknown>;
  enabled: JobEnabled;
  status: JobStatus;
  overlap: JobOverlap;
  timeoutMs: number;
  lastRunAt: string;
  nextRunAt: string;
  runCount: number;
  failCount: number;
  updatedAt: string;
}

export interface JobRunRecord {
  id: number;
  jobId: number;
  trigger: string;
  status: JobRunStatus;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  /** JSON 字符串；读取时用 parseRunResult 还原 */
  result: string;
  error: string;
  updatedAt: string;
}

export const JOB_DB = defineCollection<JobRecord>({ table: 'tb_job' });

export const JOB_RUN_DB = defineCollection<JobRunRecord>({
  table: 'tb_job_run',
});

/** 库内下一个业务 id（重启不撞号） */
export function nextJobId(): number {
  return nextBizId('tb_job');
}

export function nextJobRunId(): number {
  return nextBizId('tb_job_run');
}

export function findJobById(id: number): JobRecord | undefined {
  return JOB_DB.find((job) => job.id === id);
}

export function findJobByCode(code: string): JobRecord | undefined {
  return JOB_DB.find((job) => job.code === code);
}

/** 执行日志的 result 落库为 JSON 字符串，读接口还原成对象便于前端展示 */
export function parseRunResult(raw: string | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

/** 接口返回用的执行日志视图：把 result 从 JSON 字符串还原 */
export function formatRunRecord(record: JobRunRecord): Record<string, unknown> {
  return { ...record, result: parseRunResult(record.result) };
}
