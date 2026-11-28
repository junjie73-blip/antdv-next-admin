import { PermissionCode } from '../../contracts/permissions';
import { JOB_DB, JOB_RUN_DB } from '../../utils/db/job';
import { getSchedulerStatus } from '../../utils/scheduler/scheduler';
import { success } from '../../utils/response';
import { defineRoute } from '../../runtime';

/** 监控统计（GET /job/metrics）：总览数、启用数、运行中、今日执行/失败与成功率 */
export default defineRoute({
  handler() {
    const jobs = [...JOB_DB];
    const runs = [...JOB_RUN_DB];
    const today = new Date().toISOString().slice(0, 10);
    const todayRuns = runs.filter(
      (run) => String(run.startedAt ?? '').slice(0, 10) === today,
    );
    const todaySuccess = todayRuns.filter((run) => run.status === 'success').length;
    const todayFailed = todayRuns.filter(
      (run) => run.status === 'failed' || run.status === 'timeout',
    ).length;
    // skipped 不属于「真正执行」，不进成功率分母
    const executed = todayRuns.filter((run) => run.status !== 'skipped').length;
    const status = getSchedulerStatus();

    return success(
      {
        total: jobs.length,
        enabled: jobs.filter((job) => job.enabled === 'enabled').length,
        running: status.runningCount,
        todayRuns: todayRuns.length,
        todaySuccess,
        todayFailed,
        successRate: executed
          ? Number(((todaySuccess / executed) * 100).toFixed(2))
          : 0,
        schedulerStarted: status.started,
      },
      '获取任务监控数据成功',
    );
  },
  method: 'GET',
  path: '/job/metrics',
  permission: PermissionCode.JOB_LIST,
});
