/**
 * 统一日志钩子安装。
 *
 * runtime 只负责产生结构化事件，这里负责脱敏、截断与落库：
 * - 请求日志按采样策略写入 tb_request_log；
 * - 错误日志无条件写入 tb_error_log（保留堆栈与来源）。
 *
 * 集成方式：在 initializeDatabase() 之后调用 installLogHooks()；
 * 测试结束调用 uninstallLogHooks() 归还钩子。日志写失败一律吞掉，不阻断业务。
 */

import {
  appendErrorLog,
} from './utils/db/error-log';
import { maskPolicySnapshot } from './utils/db/security-advanced';
import {
  appendRequestLog,
  normalizeLogLevel,
  shouldPersistRequest,
  type RequestSamplingOptions,
} from './utils/db/request-log';
import { maskText, type MaskPolicyLike } from './utils/security/masking';

import { setRuntimeLogHooks, type RuntimeLogHooks } from './runtime';

const MAX_BODY = 2000;
const MAX_MESSAGE = 1000;
const MAX_STACK = 4000;

/** 序列化请求体里的凭据字段：即便上游漏脱敏，这里也兜底打码 */
const CREDENTIAL_JSON_RE =
  /("(?:authorization|cookie|credential|passwd|password|secret|token|api[-_]?key)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi;

let policySnapshot: MaskPolicyLike[] = [];

function sanitizeText(value: unknown, max: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  const raw = String(value);
  if (!raw) return undefined;
  const scrubbed = raw.replace(CREDENTIAL_JSON_RE, '$1"******"');
  return maskText(scrubbed, policySnapshot).text.slice(0, max);
}

function requestHooks(options: RequestSamplingOptions): RuntimeLogHooks {
  return {
    onRequest(entry) {
      try {
        if (!shouldPersistRequest(entry, options)) return;
        appendRequestLog({
          ...entry,
          level: normalizeLogLevel(entry.level, entry.status, entry.code),
          requestBody: sanitizeText(entry.requestBody, MAX_BODY),
          responseBody: sanitizeText(entry.responseBody, MAX_BODY),
        });
      } catch {
        // 日志不可用不能影响主链路
      }
    },
    onError(entry) {
      try {
        appendErrorLog({
          ...entry,
          level: normalizeLogLevel(entry.level, entry.status, entry.code),
          message: sanitizeText(entry.message, MAX_MESSAGE) ?? '未知错误',
          stack: sanitizeText(entry.stack, MAX_STACK),
        });
      } catch {
        // 同上
      }
    },
  };
}

/**
 * 安装请求 / 错误日志钩子（幂等，重复调用以最后一次策略快照为准）。
 * 生产可传 `{ sampleRate: 0.1, minDurationMs: 1000 }` 做采样 + 慢请求强制保留。
 */
export function installLogHooks(options: RequestSamplingOptions = {}): void {
  try {
    policySnapshot = maskPolicySnapshot();
  } catch {
    policySnapshot = [];
  }
  setRuntimeLogHooks(requestHooks(options));
}

/** 卸载钩子并清空脱敏策略快照，供测试隔离使用 */
export function uninstallLogHooks(): void {
  setRuntimeLogHooks({});
  policySnapshot = [];
}
