import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { ERROR_LOG_DB } from '../../../utils/db/error-log';
import {
  filterLogs,
  sortLogsByTimeDesc,
} from '../../../utils/db/request-log';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';

export default defineRoute({
  handler({ query }) {
    // 错误日志与请求日志共用同一套筛选语义（dateRange / keyword / level 等）
    const filtered = sortLogsByTimeDesc(filterLogs([...ERROR_LOG_DB], query));
    return success(paginateList(filtered, query), '获取错误日志列表成功');
  },
  method: 'GET',
  path: '/system/error-log',
  permission: PermissionCode.LOG_LIST,
});
