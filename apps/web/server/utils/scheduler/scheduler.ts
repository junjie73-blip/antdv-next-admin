/**
 * 定时任务调度器（进程内单例）。
 *
 * 设计要点：
 * - `setInterval` 每秒 tick（可由 options.tickMs 覆盖，便于单测），扫描
 *   enabled==='enabled' 且 nextRunAt<=now 的任务；
 * - `runningIds` + `runningCounts` 记录进程内正在执行的任务，配合 overlap
 *   策略防重复：skip 直接跳过并留痕，queue 排队，allow 允许并行；
 * - 每次执行先把 nextRunAt 推进到下一次（同步完成），因此即便 handler 很慢，
 *   后续 tick 也不会重复派发同一「已消费」的触发点；
 * - 超时用 AbortController + Promise.race 实现：既向 handler 传递 abort 信号，
 *   也能在 handler 不响应信号时强制结束等待，避免调度器被悬挂 Promise 卡死；
 * - 所有异常都被吞掉并落库（error + failCount），不会冒泡到 tick 定时器。
 */

import {
  findJobById,
  JOB_DB,
  JOB_RUN_DB,
  nextJobRunId,
  parseRunResult,
  type JobEnabled,
  type JobRecord,
  type JobRunRecord,
  type JobRunStatus,
} from '../db/job';

import { jobDeadLetters } from '../../foundation/runtime';
import { parseCron } from './cron';
import { getJobHandler } from './registry';

export interface RunJobResult {
  ok: boolean;
  status: JobRunStatus;
  runId: number;
  message: string;
  result?: unknown;
  error?: string;
}

export interface SchedulerStatus {
  started: boolean;
  tickMs: number;
  runningIds: number[];
  runningCount: number;
  startedAt: string;
}

class JobTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`任务执行超时（${timeoutMs}ms）`);
    this.name = 'JobTimeoutError';
  }
}

const runningIds = new Set<number>();
const runningCounts = new Map<number, number>();
const activeControllers = new Map<number, AbortController>();
const queues = new Map<number, Promise<RunJobResult>>();

let timer: ReturnType<typeof setInterval> | null = null;
let tickMs = 1000;
let startedAt = '';

function isoNow(): string {
  return new Date().toISOString();
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}

function stringifyResult(value: unknown): string {
  if (value === undefined) return '';
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}

function nextRunAtFor(job: JobRecord, from: Date): string {
  if (job.enabled !== 'enabled') return '';
  try {
    return parseCron(job.cron).next(from).toISOString();
  } catch {
    // 运行期遇到脏数据（表达式已损坏）时不再调度，避免每个 tick 都抛错
    return '';
  }
}

/** 局部更新任务行；每次 patch 都基于仓储里的当前值，避免并发下计数互相覆盖 */
function patchJob(
  jobId: number,
  makePatch: (job: JobRecord) => Partial<JobRecord>,
): void {
  const job = findJobById(jobId);
  if (!job) return;
  const patch = makePatch(job);
  const row = job as unknown as Record<string, unknown>;
  for (const key of Object.keys(patch) as Array<keyof JobRecord>) {
    row[key] = patch[key];
  }
}

function writeRunLog(input: {
  jobId: number;
  trigger: string;
  status: JobRunStatus;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  result: string;
  error: string;
}): JobRunRecord {
  const record: JobRunRecord = {
    id: nextJobRunId(),
    jobId: input.jobId,
    trigger: input.trigger,
    status: input.status,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    durationMs: input.durationMs,
    result: input.result,
    error: input.error,
    updatedAt: isoNow(),
  };
  JOB_RUN_DB.push(record);
  return record;
}

function addRunning(jobId: number): void {
  runningCounts.set(jobId, (runningCounts.get(jobId) ?? 0) + 1);
  runningIds.add(jobId);
}

function removeRunning(jobId: number): void {
  const remaining = (runningCounts.get(jobId) ?? 0) - 1;
  if (remaining <= 0) {
    runningCounts.delete(jobId);
    runningIds.delete(jobId);
  } else {
    runningCounts.set(jobId, remaining);
  }
}

function isRunning(jobId: number): boolean {
  return (runningCounts.get(jobId) ?? 0) > 0;
}

function skipRun(job: JobRecord, trigger: string): RunJobResult {
  const now = new Date();
  const startedAt = now.toISOString();
  patchJob(job.id, (current) => ({
    ...(trigger === 'cron' ? { nextRunAt: nextRunAtFor(current, now) } : {}),
    status: 'skipped',
    updatedAt: startedAt,
  }));

  const run = writeRunLog({
    jobId: job.id,
    trigger,
    status: 'skipped',
    startedAt,
    finishedAt: startedAt,
    durationMs: 0,
    result: JSON.stringify({ skipped: true }),
    error: '',
  });

  return {
    ok: false,
    status: 'skipped',
    runId: run.id,
    message: '任务正在执行中，本次已跳过',
    result: { skipped: true },
  };
}

async function executeCore(job: JobRecord, trigger: string): Promise<RunJobResult> {
  const jobId = job.id;
  const startedDate = new Date();
  const startedAt = startedDate.toISOString();

  // 同步推进触发点：后续 tick 即使看到同一 nextRunAt 也不会重复消费
  patchJob(jobId, (current) => ({
    lastRunAt: startedAt,
    nextRunAt: nextRunAtFor(current, startedDate),
    runCount: (current.runCount ?? 0) + 1,
    status: 'running',
    updatedAt: startedAt,
  }));

  const controller = new AbortController();
  activeControllers.set(jobId, controller);
  addRunning(jobId);

  const timeoutMs = Number(job.timeoutMs);
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timeoutHandle = setTimeout(() => {
        controller.abort();
        reject(new JobTimeoutError(timeoutMs));
      }, timeoutMs);
    }
  });

  let status: JobRunStatus = 'success';
  let resultValue: unknown = null;
  let error = '';

  try {
    const handler = getJobHandler(job.handler);
    if (!handler) throw new Error(`未注册的任务处理器：${job.handler}`);
    const params =
      job.params && typeof job.params === 'object' ? job.params : {};
    resultValue = await Promise.race([
      Promise.resolve().then(() =>
        handler(params, { jobId, trigger, signal: controller.signal }),
      ),
      timeoutPromise,
    ]);
    // 处理器在 abort 之后才 resolve，也按超时处理
    if (controller.signal.aborted) throw new JobTimeoutError(timeoutMs);
  } catch (caught) {
    status =
      caught instanceof JobTimeoutError || controller.signal.aborted
        ? 'timeout'
        : 'failed';
    error = errorMessage(caught);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    activeControllers.delete(jobId);
    removeRunning(jobId);
  }

  const finishedDate = new Date();
  const finishedAt = finishedDate.toISOString();
  const durationMs = Math.max(
    0,
    finishedDate.getTime() - startedDate.getTime(),
  );
  const run = writeRunLog({
    jobId,
    trigger,
    status,
    startedAt,
    finishedAt,
    durationMs,
    result: stringifyResult(resultValue),
    error,
  });

  patchJob(jobId, (current) => ({
    status,
    ...(status === 'failed' || status === 'timeout'
      ? { failCount: (current.failCount ?? 0) + 1 }
      : {}),
    updatedAt: finishedAt,
  }));

  if (status === 'failed' || status === 'timeout') {
    jobDeadLetters.push({
      error,
      key: `job:${jobId}:${run.id}`,
      payload: { jobCode: job.code, trigger, runId: run.id },
      retries: 0,
    });
  }

  const messages: Record<JobRunStatus, string> = {
    success: '任务执行成功',
    failed: '任务执行失败',
    skipped: '任务已跳过',
    timeout: '任务执行超时',
  };

  return {
    ok: status === 'success',
    status,
    runId: run.id,
    message: messages[status],
    result: parseRunResult(run.result),
    ...(error ? { error } : {}),
  };
}

/**
 * 立即执行一次任务。
 *
 * @throws 任务不存在（调用方接口层先判空并返回 404，调度器 tick 保证 id 有效）
 */
export async function runJobNow(
  jobId: number,
  trigger = 'manual',
): Promise<RunJobResult> {
  const job = findJobById(jobId);
  if (!job) throw new Error(`任务不存在：${jobId}`);

  if (!isRunning(jobId)) return executeCore(job, trigger);

  if (job.overlap === 'skip') return skipRun(job, trigger);

  if (job.overlap === 'queue') {
    const previous = queues.get(jobId) ?? Promise.resolve();
    const chained = previous.then(
      () => executeCore(findJobById(jobId) ?? job, trigger),
      () => executeCore(findJobById(jobId) ?? job, trigger),
    );
    queues.set(jobId, chained);
    try {
      return await chained;
    } finally {
      if (queues.get(jobId) === chained) queues.delete(jobId);
    }
  }

  // allow：允许并行，runningCounts 会累加，runningIds 仍表示该 id 有实例在跑
  return executeCore(job, trigger);
}

/** 停止某个任务的运行实例（删除/禁用任务时调用） */
export function stopJob(jobId: number): void {
  activeControllers.get(jobId)?.abort();
  runningCounts.delete(jobId);
  runningIds.delete(jobId);
}

function tick(): void {
  const now = new Date();
  let jobs: JobRecord[];
  try {
    jobs = [...JOB_DB];
  } catch {
    return;
  }

  for (const job of jobs) {
    if (job.enabled !== 'enabled' || !job.nextRunAt) continue;
    const due = new Date(job.nextRunAt).getTime();
    if (!Number.isFinite(due) || due > now.getTime()) continue;
    void runJobNow(job.id, 'cron').catch(() => {
      // 单条任务失败不影响本次 tick 的其它任务
    });
  }
}

/** 启动调度器（重复调用无副作用）；启动时立即执行一次 tick 做补偿扫描 */
export function startScheduler(options: { tickMs?: number } = {}): void {
  if (timer) return;
  const requested = Number(options.tickMs ?? 1000);
  tickMs = Number.isFinite(requested) && requested > 0 ? requested : 1000;
  startedAt = isoNow();
  timer = setInterval(tick, tickMs);
  tick();
}

/** 启停任务：停用时立即撤销运行实例并清空 nextRunAt，启用时按当前 cron 重算 */
export function setJobEnabled(
  jobId: number,
  enabled: JobEnabled,
): JobRecord | undefined {
  const job = findJobById(jobId);
  if (!job) return undefined;
  if (enabled !== 'enabled') stopJob(jobId);

  let nextRunAt = '';
  if (enabled === 'enabled') {
    try {
      nextRunAt = parseCron(job.cron).next(new Date()).toISOString();
    } catch {
      nextRunAt = '';
    }
  }
  const updatedAt = isoNow();
  patchJob(jobId, () => ({ enabled, nextRunAt, updatedAt }));
  const updated = findJobById(jobId);
  return updated ? { ...updated } : undefined;
}

/** 停止调度器（测试 / 进程退出时调用），不影响已进入执行态的任务 */
export function stopScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
  startedAt = '';
}

export function getSchedulerStatus(): SchedulerStatus {
  return {
    started: timer !== null,
    tickMs,
    runningIds: [...runningIds],
    runningCount: runningIds.size,
    startedAt,
  };
}
