import { PermissionCode } from '../../../contracts/permissions';
import { listRecycleBin } from '../../../foundation/recycle-bin';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 回收站列表：只返回白名单表的软删除记录。 */
export default defineRoute({
  handler({ query }) {
    const table = Array.isArray(query.table) ? query.table[0] : query.table;
    const keyword = Array.isArray(query.keyword) ? query.keyword[0] : query.keyword;
    const result = listRecycleBin({
      keyword,
      pageNum: Number(query.pageNum ?? query.page) || 1,
      pageSize: Number(query.pageSize) || 10,
      table,
    });
    return success(result, '获取回收站成功');
  },
  method: 'GET',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/recycle-bin',
});
