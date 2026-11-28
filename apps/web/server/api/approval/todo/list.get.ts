import { resolveAccount } from '../../../utils/accounts';
import { PermissionCode } from '../../../contracts/permissions';
import { APPROVAL_DB } from '../../../utils/db/approval';
import {
  listTodoTasks,
  syncAllApprovalTasks,
} from '../../../utils/db/approval-task';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 待我审批：从 tb_approval_task 按当前账号对应人员过滤 pending 任务。
 * 关键词可匹配节点标题 / 单据标题 / 单据编码 / 发起人；支持状态与轮次筛选。
 */
export default defineRoute({
  handler({ headers, query }) {
    syncAllApprovalTasks();
    const account = resolveAccount(headers);
    const keyword = String(query.keyword ?? '')
      .trim()
      .toLowerCase();
    const status = String(query.status ?? '');
    const round = Number(query.round);

    const rows = listTodoTasks(account)
      .map((task) => {
        const record = APPROVAL_DB.find((item) => item.id === task.recordId);
        return {
          ...task,
          applicant: record?.applicant ?? '',
          code: record?.code ?? '',
          recordTitle: record?.title ?? '',
        };
      })
      .filter((row) => {
        const matchKeyword =
          !keyword ||
          [row.title, row.recordTitle, row.code, row.applicant, row.assignee].some(
            (field) => String(field ?? '').toLowerCase().includes(keyword),
          );
        const matchStatus =
          !status || row.status === status || row.action === status;
        const matchRound = !Number.isFinite(round) || round <= 0 || row.round === round;
        return matchKeyword && matchStatus && matchRound;
      });

    return success(paginateList(rows, query), '获取待办任务成功');
  },
  method: 'GET',
  path: '/approval/todo',
  permission: PermissionCode.APPROVAL_TODO,
});
