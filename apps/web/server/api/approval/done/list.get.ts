import { resolveAccount } from '../../../utils/accounts';
import { PermissionCode } from '../../../contracts/permissions';
import { APPROVAL_DB } from '../../../utils/db/approval';
import {
  listDoneTasks,
  syncAllApprovalTasks,
} from '../../../utils/db/approval-task';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 我已处理：approve / reject / skip / withdraw 与 done、skipped 状态都算已办。
 * 与待办共用同一张任务表，因此同一条节点不会同时出现在两个列表里。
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

    const rows = listDoneTasks(account)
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

    return success(paginateList(rows, query), '获取已办任务成功');
  },
  method: 'GET',
  path: '/approval/done',
  permission: PermissionCode.APPROVAL_DONE,
});
