/**
 * 统一错误日志数据层。
 *
 * 与请求日志分开存：错误样本量小、但需要长期保留完整堆栈与来源，
 * 不随请求采样策略丢弃，便于跨表检索时快速定位异常。
 */

import type { ErrorLogEntry } from '../../runtime';

import { normalizeLogLevel, type LogLevel } from './request-log';
import { defineCollection, nextBizId, nowIso } from './sqlite';

export interface ErrorLogRecord {
  actor: string;
  code: number;
  id: number;
  level: LogLevel;
  message: string;
  method: string;
  path: string;
  source: string;
  stack?: string;
  traceId: string;
  updatedAt: string;
}

export const ERROR_LOG_DB = defineCollection<ErrorLogRecord>({
  table: 'tb_error_log',
});

let errorLogIdCursor = 0;

/** 库内下一个错误日志业务 id（跨重启不撞号） */
export function nextErrorLogId(): number {
  if (errorLogIdCursor === 0) {
    errorLogIdCursor = nextBizId('tb_error_log');
  } else {
    errorLogIdCursor += 1;
  }
  return errorLogIdCursor;
}

/** 同步写一条错误日志；失败不影响业务响应 */
export function appendErrorLog(
  entry: ErrorLogEntry,
): ErrorLogRecord | undefined {
  try {
    const record: ErrorLogRecord = {
      ...entry,
      id: nextErrorLogId(),
      level: normalizeLogLevel(entry.level, entry.status, entry.code),
      message: entry.message || '未知错误',
      updatedAt: nowIso(),
    };
    ERROR_LOG_DB.push(record);
    return record;
  } catch {
    return undefined;
  }
}
