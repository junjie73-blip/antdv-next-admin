import { getMonitorSnapshot, healthOf } from '../../../utils/db/monitor';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 服务监控快照：资源、进程、数据库、缓存、队列一次取全，页面只负责分区渲染 */
export default defineRoute({
  handler({ query }) {
    const environment = String(query.environment ?? 'production');
    return success(
      {
        ...getMonitorSnapshot(),
        environment,
        health: healthOf(getMonitorSnapshot().healthScore),
      },
      '获取系统监控快照成功',
    );
  },
  method: 'GET',
  path: '/system/monitor/snapshot',
});
