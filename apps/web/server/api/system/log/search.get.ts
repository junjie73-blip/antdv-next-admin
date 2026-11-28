import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { ERROR_LOG_DB } from '../../../utils/db/error-log';
import { OPER_LOG_DB } from '../../../utils/db/log';
import {
  filterLogs,
  REQUEST_LOG_DB,
  sortLogsByTimeDesc,
} from '../../../utils/db/request-log';
import { SECURITY_AUDITS } from '../../../utils/db/security-advanced';
import { success } from '../../../utils/response';

/** 跨表统一检索后的条目形状 */
export interface UnifiedLogEntry {
  actor: string;
  createdAt: string;
  level: string;
  message: string;
  path: string;
  source: 'audit' | 'error' | 'operation' | 'request';
  traceId: string;
}

function clip(value: unknown, max = 500): string {
  const text = value === undefined || value === null ? '' : String(value);
  return text.slice(0, max);
}

/** 四张日志表归一化：不改动原始记录，只保留检索所需字段 */
export function collectUnifiedLogs(): UnifiedLogEntry[] {
  const entries: UnifiedLogEntry[] = [];

  for (const row of [...REQUEST_LOG_DB]) {
    entries.push({
      actor: row.actor ?? '',
      createdAt: row.updatedAt,
      level: row.level,
      message: clip(row.responseBody || row.requestBody || `${row.method} ${row.path} → ${row.status}`),
      path: row.path,
      source: 'request',
      traceId: row.traceId,
    });
  }
  for (const row of [...ERROR_LOG_DB]) {
    entries.push({
      actor: row.actor ?? '',
      createdAt: row.updatedAt,
      level: row.level,
      message: clip(row.message),
      path: row.path,
      source: 'error',
      traceId: row.traceId,
    });
  }
  for (const row of [...OPER_LOG_DB]) {
    entries.push({
      actor: row.operName ?? '',
      createdAt: row.operTime,
      level: row.status === 1 ? 'error' : 'info',
      message: clip([row.title, row.errorMsg].filter(Boolean).join(' ')),
      path: row.operUrl ?? '',
      source: 'operation',
      traceId: '',
    });
  }
  for (const row of [...SECURITY_AUDITS]) {
    entries.push({
      actor: row.actor ?? '',
      createdAt: row.createdAt,
      level:
        row.result === 'error'
          ? 'error'
          : row.result === 'denied'
            ? 'warn'
            : 'info',
      message: clip(row.detail),
      path: row.path ?? '',
      source: 'audit',
      traceId: row.traceId ?? '',
    });
  }
  return entries;
}

export default defineRoute({
  handler(context) {
    // GET 用 query；若调用方通过 body 传参（如自定义客户端）则 body 优先。
    const params = { ...context.query, ...context.body };
    const limitValue = Number(params.limit);
    const limit =
      Number.isFinite(limitValue) && limitValue > 0
        ? Math.min(Math.floor(limitValue), 500)
        : 50;
    const list = sortLogsByTimeDesc(filterLogs(collectUnifiedLogs(), params)).slice(
      0,
      limit,
    );
    return success({ list, total: list.length }, '跨表检索日志成功');
  },
  method: 'GET',
  path: '/system/log/search',
  permission: PermissionCode.LOG_LIST,
});
