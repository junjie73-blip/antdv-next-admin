/**
 * 失败重试与死信队列（底座能力）
 *
 * - 指数退避 + 随机抖动，避免故障恢复瞬间的惊群；
 * - 可注入 `sleep` / `random`，单测零等待 deterministic；
 * - 重试耗尽后写入死信记录，供调度中心/运维面板排查；
 * - 不依赖具体任务表，调度器与业务模块都可复用。
 */

export interface RetryOptions<T> {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
  random?: () => number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  sleep?: (ms: number) => Promise<void>;
}

export interface RetryResult<T> {
  attempts: number;
  error?: unknown;
  ok: boolean;
  value?: T;
}

export interface DeadLetterRecord {
  error: string;
  failedAt: number;
  key: string;
  payload: unknown;
  retries: number;
}

export interface DeadLetterOptions {
  limit: number;
}

export const DEFAULT_RETRY_OPTIONS = {
  attempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 10_000,
};

/** 计算第 attempt 次（从 1 开始）失败后的退避时间，含 0~1 抖动 */
export function backoffDelay(
  attempt: number,
  baseDelayMs = DEFAULT_RETRY_OPTIONS.baseDelayMs,
  maxDelayMs = DEFAULT_RETRY_OPTIONS.maxDelayMs,
  random: () => number = Math.random,
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const exponential = baseDelayMs * 2 ** (safeAttempt - 1);
  const jitter = 0.5 + Math.min(1, Math.max(0, random())) * 0.5;
  return Math.min(maxDelayMs, Math.round(exponential * jitter));
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error ?? '');
}

/** 执行可重试任务；第 1 次失败后共再试 attempts-1 次 */
export async function retryWithBackoff<T>(
  task: () => Promise<T> | T,
  options: RetryOptions<T> = {},
): Promise<RetryResult<T>> {
  const attempts = Math.max(1, Math.floor(options.attempts ?? DEFAULT_RETRY_OPTIONS.attempts));
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const shouldRetry = options.shouldRetry ?? (() => true);
  let lastError: unknown;
  let usedAttempts = 0;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    usedAttempts = attempt;
    try {
      return { attempts: attempt, ok: true, value: await task() };
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !shouldRetry(error, attempt)) break;
      const delay = backoffDelay(
        attempt,
        options.baseDelayMs ?? DEFAULT_RETRY_OPTIONS.baseDelayMs,
        options.maxDelayMs ?? DEFAULT_RETRY_OPTIONS.maxDelayMs,
        options.random,
      );
      options.onRetry?.(error, attempt, delay);
      await sleep(delay);
    }
  }
  return { attempts: usedAttempts, error: lastError, ok: false };
}

/** 有界死信队列：超过上限淘汰最早记录，避免运维表无限增长 */
export function createDeadLetterQueue(options: DeadLetterOptions = { limit: 200 }) {
  const records: DeadLetterRecord[] = [];
  const limit = Math.max(1, Math.floor(options.limit));

  return {
    list(): DeadLetterRecord[] {
      return [...records];
    },
    push(record: Omit<DeadLetterRecord, 'failedAt'> & { failedAt?: number }): DeadLetterRecord {
      const item: DeadLetterRecord = { ...record, failedAt: record.failedAt ?? Date.now() };
      records.push(item);
      while (records.length > limit) records.shift();
      return item;
    },
    clear(): void {
      records.length = 0;
    },
    size(): number {
      return records.length;
    },
  };
}

export type DeadLetterQueue = ReturnType<typeof createDeadLetterQueue>;
