import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { slowSqlStats, SLOW_SQL_DB } from '../../../utils/db/slow-sql';
import { success } from '../../../utils/response';

export default defineRoute({
  handler() {
    return success(slowSqlStats([...SLOW_SQL_DB]), '获取慢 SQL 统计成功');
  },
  method: 'GET',
  path: '/system/slow-sql/stats',
  permission: PermissionCode.SLOW_SQL_LIST,
});
