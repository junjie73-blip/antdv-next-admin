import { PermissionCode } from '../../../contracts/permissions';
import { defineRoute } from '../../../runtime';
import { ERROR_LOG_DB } from '../../../utils/db/error-log';
import { filterLogs, REQUEST_LOG_DB } from '../../../utils/db/request-log';
import { filterSlowSql, SLOW_SQL_DB } from '../../../utils/db/slow-sql';
import {
  buildSpanTree,
  flattenSpanTree,
  summarizeTraces,
  TRACE_SPAN_DB,
} from '../../../utils/db/trace-span';
import { success } from '../../../utils/response';

/** 链路详情：瀑布树 + 同 traceId 的请求日志 / 错误日志 / 慢 SQL */
export default defineRoute({
  handler({ params }) {
    const traceId = String(params.traceId ?? '');
    const spans = [...TRACE_SPAN_DB].filter((span) => span.traceId === traceId);
    const root = buildSpanTree(spans);
    const slowSqls = filterSlowSql([...SLOW_SQL_DB], { traceId });
    const requests = filterLogs([...REQUEST_LOG_DB], { traceId });
    const errors = filterLogs([...ERROR_LOG_DB], { traceId });
    const summary = summarizeTraces(spans, slowSqls, requests)[0] ?? null;
    return success(
      {
        traceId,
        summary,
        spans: flattenSpanTree(root),
        requests,
        errors,
        slowSqls,
      },
      '获取链路详情成功',
    );
  },
  method: 'GET',
  path: '/system/trace/:traceId',
  permission: PermissionCode.TRACE_LIST,
});
