import { ApiCode } from '../../../contracts/codes';
import { PermissionCode } from '../../../contracts/permissions';
import { setJobEnabled } from '../../../utils/scheduler/scheduler';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 停用任务（POST /job/:id/disable）：撤销运行实例并清空 nextRunAt */
export default defineRoute({
  handler(context) {
    const id = Number(context.params.id);
    const job = Number.isFinite(id) ? setJobEnabled(id, 'disabled') : undefined;
    if (!job) return bizError(ApiCode.NOT_FOUND, '任务不存在');
    return success(job, '停用任务成功');
  },
  method: 'POST',
  path: '/job/:id/disable',
  permission: PermissionCode.JOB_EDIT,
});
