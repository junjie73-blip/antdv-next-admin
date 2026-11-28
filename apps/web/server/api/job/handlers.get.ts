import { PermissionCode } from '../../contracts/permissions';
import { listJobHandlers } from '../../utils/scheduler/registry';
import { success } from '../../utils/response';
import { defineRoute } from '../../runtime';

/** 可用处理器列表（GET /job/handlers），供新增/编辑表单下拉选择 */
export default defineRoute({
  handler() {
    return success(listJobHandlers(), '获取可用处理器成功');
  },
  method: 'GET',
  path: '/job/handlers',
  permission: PermissionCode.JOB_LIST,
});
