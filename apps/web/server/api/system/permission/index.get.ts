/**
 * 权限点列表（GET /api/system/permission）
 *
 * keyword 匹配 code / name / description，另支持 module / type / status 筛选。
 * 不传分页参数返回全量，传 pageNum/pageSize 才切片（见 paginateList）。
 */
import { PermissionCode } from '../../../contracts/permissions';
import { permissionQuerySchema } from '../../../contracts/permission-schema';
import { flattenQuery, validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';
import { PERMISSION_DB } from '../../../utils/db/permission';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';

export default defineRoute({
  handler({ query }) {
    const raw = Object.fromEntries(
      Object.entries(flattenQuery(query)).filter(
        ([, value]) => value !== undefined && value !== '',
      ),
    );
    const filter = validate(permissionQuerySchema, raw, 'query');

    let items = [...PERMISSION_DB];

    if (filter.keyword) {
      const kw = filter.keyword.toLowerCase();
      items = items.filter(
        (item) =>
          item.code.toLowerCase().includes(kw) ||
          item.name.toLowerCase().includes(kw) ||
          item.description.toLowerCase().includes(kw),
      );
    }
    if (filter.module) {
      items = items.filter((item) => item.module === filter.module);
    }
    if (filter.type) {
      items = items.filter((item) => item.type === filter.type);
    }
    if (filter.status !== undefined) {
      items = items.filter((item) => String(item.status) === filter.status);
    }

    items.sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );

    return success(paginateList(items, query), '获取权限点列表成功');
  },
  method: 'GET',
  path: '/system/permission',
  permission: PermissionCode.PERMISSION_LIST,
});
