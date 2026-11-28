import { PermissionCode } from '../../contracts/permissions';
import { flattenQuery } from '../../contracts/validation';
import { JOB_DB } from '../../utils/db/job';
import { paginateList } from '../../utils/pagination';
import { success } from '../../utils/response';
import { defineRoute } from '../../runtime';

/**
 * 任务列表（GET /job）
 *
 * 按关键字（名称 / 编码 / 处理器）、运行状态、启停状态筛选并分页。
 * 不传分页参数时返回全量，便于下拉选择等场景。
 */
export default defineRoute({
  handler(context) {
    const query = flattenQuery(context.query);
    let items = [...JOB_DB];

    if (query.keyword) {
      const kw = query.keyword.trim().toLowerCase();
      items = items.filter(
        (job) =>
          job.name?.toLowerCase().includes(kw) ||
          job.code?.toLowerCase().includes(kw) ||
          job.handler?.toLowerCase().includes(kw),
      );
    }
    if (query.status) {
      items = items.filter((job) => job.status === query.status);
    }
    if (query.enabled) {
      items = items.filter((job) => job.enabled === query.enabled);
    }

    items.sort((a, b) =>
      String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')),
    );

    return success(paginateList(items, query), '获取任务列表成功');
  },
  method: 'GET',
  path: '/job',
  permission: PermissionCode.JOB_LIST,
});
