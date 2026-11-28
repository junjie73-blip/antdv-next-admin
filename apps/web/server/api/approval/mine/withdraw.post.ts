import { resolveAccount } from '../../../utils/accounts';
import {
  ensureFlow,
  withdrawApproval,
} from '../../../utils/approval-advanced';
import { APPROVAL_DB, summarizeApprovals } from '../../../utils/db/approval';
import { PermissionCode } from '../../../contracts/permissions';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 撤回审批：只有发起人本人、且单据仍在 pending 时可撤。
 * 权限码由 defineRoute 统一交给 rbac 中间件，handler 内只做业务身份与状态校验。
 */
export default defineRoute({
  handler({ data, headers }) {
    const id = Number(data.id);
    if (!Number.isFinite(id)) return bizError(400, '缺少审批单据ID');
    const record = APPROVAL_DB.find((item) => item.id === id);
    if (!record) return bizError(404, '审批单据不存在或已被删除');

    const account = resolveAccount(headers);
    ensureFlow(record);
    const result = withdrawApproval(id, account, data.reason);
    if (!result.ok) return bizError(result.code, result.message);
    return success(
      {
        approval: result.data,
        stats: summarizeApprovals(account.profile.username),
      },
      result.message,
    );
  },
  method: 'POST',
  path: '/approval/mine/withdraw',
  permission: PermissionCode.APPROVAL_WITHDRAW,
});
