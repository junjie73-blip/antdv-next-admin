import { PermissionCode } from '../../../contracts/permissions';
import { TEMPLATE_DB } from '../../../utils/db/approval-template';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 审批模板下拉选项：只暴露启用中的模板，供单据发起页选择流程 */
export default defineRoute({
  handler() {
    const options = [...TEMPLATE_DB]
      .filter((row) => row.status === 'enabled')
      .sort((a, b) => a.id - b.id)
      .map((row) => ({
        code: row.code,
        label: row.name,
        value: row.id,
        version: row.version,
      }));
    return success(options, '获取审批模板选项成功');
  },
  method: 'GET',
  path: '/approval/template/options',
  permission: PermissionCode.APPROVAL_TEMPLATE_LIST,
});
