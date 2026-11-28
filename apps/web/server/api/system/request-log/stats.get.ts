import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import {
  isTodayLog,
  REQUEST_LOG_DB,
} from '../../../utils/db/request-log';
import { success } from '../../../utils/response';

function groupCount(rows: Array<{ key: string }>): Record<string, number> {
  const result: Record<string, number> = {};
  for (const row of rows) {
    result[row.key] = (result[row.key] ?? 0) + 1;
  }
  return result;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export default defineRoute({
  handler() {
    const rows = [...REQUEST_LOG_DB];
    const durations = rows
      .map((row) => row.durationMs)
      .sort((a, b) => a - b);
    const total = rows.length;
    const errorCount = rows.filter((row) => row.level === 'error').length;
    const p95Index = total > 0 ? Math.ceil(total * 0.95) - 1 : 0;

    return success(
      {
        total,
        byLevel: groupCount(rows.map((row) => ({ key: row.level }))),
        byMethod: groupCount(rows.map((row) => ({ key: row.method }))),
        avgDurationMs: total
          ? round2(durations.reduce((sum, value) => sum + value, 0) / total)
          : 0,
        p95DurationMs: total ? durations[Math.max(0, p95Index)]! : 0,
        todayCount: rows.filter((row) => isTodayLog(row)).length,
        errorCount,
        // 百分比，保留两位小数
        errorRate: total ? round2((errorCount / total) * 100) : 0,
      },
      '获取请求日志统计成功',
    );
  },
  method: 'GET',
  path: '/system/request-log/stats',
  permission: PermissionCode.LOG_LIST,
});
