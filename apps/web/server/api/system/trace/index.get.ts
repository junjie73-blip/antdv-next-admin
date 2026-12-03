import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { REQUEST_LOG_DB } from '../../../utils/db/request-log';
import { SLOW_SQL_DB } from '../../../utils/db/slow-sql';
import {
  filterTraces,
  summarizeTraces,
  TRACE_SPAN_DB,
} from '../../../utils/db/trace-span';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';

/** 链路列表：以根 span 为单位，一条记录就是一次完整请求 */
export default defineRoute({
  handler({ query }) {
    const traces = filterTraces(
      summarizeTraces(
        [...TRACE_SPAN_DB],
        [...SLOW_SQL_DB],
        [...REQUEST_LOG_DB],
      ),
      query,
    );
    return success(paginateList(traces, query), '获取链路列表成功');
  },
  method: 'GET',
  path: '/system/trace',
  permission: PermissionCode.TRACE_LIST,
});
