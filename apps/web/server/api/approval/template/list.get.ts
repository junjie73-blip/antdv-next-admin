import { PermissionCode } from '../../../contracts/permissions';
import { paginateList } from '../../../utils/pagination';
import {
  TEMPLATE_DB,
  type ApprovalTemplate,
} from '../../../utils/db/approval-template';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 审批模板列表：状态 / 关键词筛选 + 统一分页。
 * 关键词同时匹配名称、编码、描述与维护人。
 */
export default defineRoute({
  handler({ query }) {
    const keyword = String(query.keyword ?? '')
      .trim()
      .toLowerCase();
    const rows: ApprovalTemplate[] = [...TEMPLATE_DB].filter((row) => {
      const matchKeyword =
        !keyword ||
        [row.name, row.code, row.description, row.owner].some((field) =>
          String(field ?? '')
            .toLowerCase()
            .includes(keyword),
        );
      const matchStatus =
        !query.status || row.status === String(query.status);
      return matchKeyword && matchStatus;
    });
    rows.sort((a, b) => b.id - a.id);
    return success(paginateList(rows, query), '获取审批模板成功');
  },
  method: 'GET',
  path: '/approval/template',
  permission: PermissionCode.APPROVAL_TEMPLATE_LIST,
});
