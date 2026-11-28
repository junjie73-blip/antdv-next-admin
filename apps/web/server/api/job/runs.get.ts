import { PermissionCode } from '../../contracts/permissions';
import { flattenQuery } from '../../contracts/validation';
import { formatRunRecord, JOB_RUN_DB } from '../../utils/db/job';
import { paginateList } from '../../utils/pagination';
import { success } from '../../utils/response';
import { defineRoute } from '../../runtime';

/** 全部执行日志（GET /job/runs）：支持 jobId / status / dateRange 筛选 */
export default defineRoute({
  handler(context) {
    const query = flattenQuery(context.query);
    let items = [...JOB_RUN_DB];

    if (query.jobId !== undefined && query.jobId !== '') {
      const jobId = Number(query.jobId);
      if (Number.isFinite(jobId)) items = items.filter((run) => run.jobId === jobId);
    }
    if (query.status) {
      items = items.filter((run) => run.status === query.status);
    }

    // dateRange 既接受 ?dateRange=2026-01-01,2026-01-31，也接受重复参数数组
    const rawRange = context.query.dateRange;
    let range: [string, string] | undefined;
    if (Array.isArray(rawRange) && rawRange.length >= 2) {
      range = [String(rawRange[0]), String(rawRange[1])];
    } else if (typeof rawRange === 'string' && rawRange.includes(',')) {
      const [start, end] = rawRange.split(',');
      if (start && end) range = [start.trim(), end.trim()];
    }
    if (range) {
      const [start, end] = range;
      items = items.filter((run) => {
        const day = String(run.startedAt ?? '').slice(0, 10);
        return day >= start && day <= end;
      });
    }

    items.sort((a, b) =>
      String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')),
    );

    const paged = paginateList(items, query);
    return success(
      { ...paged, list: paged.list.map(formatRunRecord) },
      '获取执行日志成功',
    );
  },
  method: 'GET',
  path: '/job/runs',
  permission: PermissionCode.JOB_LIST,
});
