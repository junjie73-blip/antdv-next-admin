import { ApiCode } from '../../contracts/codes';
import { PermissionCode } from '../../contracts/permissions';
import { JOB_DB } from '../../utils/db/job';
import { stopJob } from '../../utils/scheduler/scheduler';
import { bizError, success } from '../../utils/response';
import { defineRoute } from '../../runtime';

/** 删除任务（DELETE /job/:id）：仓储层 splice 即软删除，并撤销运行中的实例 */
export default defineRoute({
  handler(context) {
    const id = Number(context.params.id);
    const index = Number.isFinite(id)
      ? JOB_DB.findIndex((job) => job.id === id)
      : -1;
    if (index < 0) return bizError(ApiCode.NOT_FOUND, '任务不存在');

    stopJob(id);
    JOB_DB.splice(index, 1);
    return success({ id }, '删除任务成功');
  },
  method: 'DELETE',
  path: '/job/:id',
  permission: PermissionCode.JOB_REMOVE,
});
