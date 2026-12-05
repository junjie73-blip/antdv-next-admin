import { PermissionCode } from '../../../contracts/permissions';
import { buildTemplate } from '../../../foundation/import-export';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 通用导入模板：默认给出用户导入所需的三列，可由宿主扩展 columns 配置。 */
export default defineRoute({
  handler() {
    const csv = buildTemplate([
      { key: 'username', label: '用户名', required: true },
      { key: 'nickname', label: '姓名', required: true },
      { key: 'email', label: '邮箱' },
    ]);
    return success({ content: csv, filename: 'foundation-import-template.csv' }, '获取模板成功');
  },
  method: 'GET',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/import-template',
});
