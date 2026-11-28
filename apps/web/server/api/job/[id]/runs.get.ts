import { PermissionCode } from '../../../contracts/permissions';
import { flattenQuery } from '../../../contracts/validation';
import { formatRunRecord, JOB_RUN_DB } from '../../../utils/db/job';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 单个任务的执行日志（GET /job/:id/runs），按开始时间倒序 */
export default defineRoute({
  handler(context) {
    const jobId = Number(context.params.id);
    const query = flattenQuery(context.query);

    let items = JOB_RUN_DB.filter((run) => run.jobId === jobId);
    if (query.status) items = items.filter((run) => run.status === query.status);
    items.sort((a, b) =>
      String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')),
    );

    const paged = paginateList(items, query);
    return success(
      { ...paged, list: paged.list.map(formatRunRecord) },
      '获取任务执行日志成功',
    );
  },
  method: 'GET',
  path: '/job/:id/runs',
  permission: PermissionCode.JOB_LIST,
});
