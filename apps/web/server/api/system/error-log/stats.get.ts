import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { ERROR_LOG_DB } from '../../../utils/db/error-log';
import { isTodayLog } from '../../../utils/db/request-log';
import { success } from '../../../utils/response';

function groupCount(values: string[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const value of values) {
    result[value] = (result[value] ?? 0) + 1;
  }
  return result;
}

export default defineRoute({
  handler() {
    const rows = [...ERROR_LOG_DB];
    return success(
      {
        total: rows.length,
        byLevel: groupCount(rows.map((row) => row.level)),
        byCode: groupCount(rows.map((row) => String(row.code))),
        bySource: groupCount(rows.map((row) => row.source)),
        todayCount: rows.filter((row) => isTodayLog(row)).length,
      },
      '获取错误日志统计成功',
    );
  },
  method: 'GET',
  path: '/system/error-log/stats',
  permission: PermissionCode.LOG_LIST,
});
