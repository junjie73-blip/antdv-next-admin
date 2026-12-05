import { PermissionCode } from '../../../contracts/permissions';
import { jobDeadLetters } from '../../../foundation/runtime';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 调度失败死信列表；由 scheduler 在失败/超时时写入。 */
export default defineRoute({
  handler() {
    return success({ list: jobDeadLetters.list() }, '获取死信列表成功');
  },
  method: 'GET',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/dead-letters',
});
