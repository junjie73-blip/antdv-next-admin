import { ApiCode } from '../../../contracts/codes';
import { PermissionCode } from '../../../contracts/permissions';
import { findJobById } from '../../../utils/db/job';
import { runJobNow } from '../../../utils/scheduler/scheduler';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 手动触发一次任务（POST /job/:id/run），返回本次执行日志摘要 */
export default defineRoute({
  async handler(context) {
    const id = Number(context.params.id);
    if (!Number.isFinite(id) || !findJobById(id)) {
      return bizError(ApiCode.NOT_FOUND, '任务不存在');
    }
    const result = await runJobNow(id, 'manual');
    return success(result, result.message);
  },
  method: 'POST',
  path: '/job/:id/run',
  permission: PermissionCode.JOB_RUN,
});
