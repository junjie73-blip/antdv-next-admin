import { ApiCode } from '../../../contracts/codes';
import { PermissionCode } from '../../../contracts/permissions';
import { setJobEnabled } from '../../../utils/scheduler/scheduler';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 启用任务（POST /job/:id/enable）：按当前 cron 重算下一次执行时间 */
export default defineRoute({
  handler(context) {
    const id = Number(context.params.id);
    const job = Number.isFinite(id) ? setJobEnabled(id, 'enabled') : undefined;
    if (!job) return bizError(ApiCode.NOT_FOUND, '任务不存在');
    return success(job, '启用任务成功');
  },
  method: 'POST',
  path: '/job/:id/enable',
  permission: PermissionCode.JOB_EDIT,
});
