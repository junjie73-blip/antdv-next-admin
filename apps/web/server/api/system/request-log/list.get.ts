import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import {
  filterLogs,
  REQUEST_LOG_DB,
  sortLogsByTimeDesc,
} from '../../../utils/db/request-log';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';

export default defineRoute({
  handler({ query }) {
    const filtered = sortLogsByTimeDesc(filterLogs([...REQUEST_LOG_DB], query));
    return success(paginateList(filtered, query), '获取请求日志列表成功');
  },
  method: 'GET',
  path: '/system/request-log',
  permission: PermissionCode.LOG_LIST,
});
