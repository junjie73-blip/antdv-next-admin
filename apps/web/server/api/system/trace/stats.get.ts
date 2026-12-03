import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { REQUEST_LOG_DB } from '../../../utils/db/request-log';
import { SLOW_SQL_DB } from '../../../utils/db/slow-sql';
import { summarizeTraces, TRACE_SPAN_DB } from '../../../utils/db/trace-span';
import { success } from '../../../utils/response';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export default defineRoute({
  handler() {
    const traces = summarizeTraces(
      [...TRACE_SPAN_DB],
      [...SLOW_SQL_DB],
      [...REQUEST_LOG_DB],
    );
    const durations = traces.map((item) => item.durationMs).sort((a, b) => a - b);
    const total = traces.length;
    const p95Index = total > 0 ? Math.ceil(total * 0.95) - 1 : 0;
    const byMethod: Record<string, number> = {};
    const byHour: Record<string, number> = {};
    for (const item of traces) {
      byMethod[item.method] = (byMethod[item.method] ?? 0) + 1;
      const hour = String(new Date(item.startTime).getHours()).padStart(2, '0');
      byHour[hour] = (byHour[hour] ?? 0) + 1;
    }
    return success(
      {
        total,
        avgDurationMs: total
          ? round2(durations.reduce((sum, value) => sum + value, 0) / total)
          : 0,
        p95DurationMs: total ? durations[Math.max(0, p95Index)]! : 0,
        errorCount: traces.filter((item) => item.errorCount > 0).length,
        spanCount: [...TRACE_SPAN_DB].length,
        slowSqlCount: [...SLOW_SQL_DB].length,
        byMethod,
        byHour,
      },
      '获取链路统计成功',
    );
  },
  method: 'GET',
  path: '/system/trace/stats',
  permission: PermissionCode.TRACE_LIST,
});
