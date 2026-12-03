import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { filterSlowSql, SLOW_SQL_DB } from '../../../utils/db/slow-sql';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';

/** 慢 SQL 列表：SQL 已做字面量归一化，不泄露参数值 */
export default defineRoute({
  handler({ query }) {
    const rows = filterSlowSql([...SLOW_SQL_DB], query).sort(
      (a, b) => b.durationMs - a.durationMs,
    );
    return success(paginateList(rows, query), '获取慢 SQL 列表成功');
  },
  method: 'GET',
  path: '/system/slow-sql',
  permission: PermissionCode.SLOW_SQL_LIST,
});
