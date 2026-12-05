import { PermissionCode, requirePermission } from '../../../contracts/permissions';
import { positiveInt, validate } from '../../../contracts/validation';
import {
  consumeConfirmToken,
} from '../../../foundation/confirm-token';
import { confirmSecret, confirmTokenStore } from '../../../foundation/runtime';
import { resolveAccount } from '../../../utils/accounts';
import { USER_DB } from '../../../utils/db/user';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * 删除用户（DELETE /api/system/user/:id）
 *
 * @description 服务端鉴权 + 路径参数校验；资源不存在返回 code 404。
 *
 * @tag 系统管理 / 用户管理
 * @permission system:user:remove
 *
 * @example 请求 `DELETE /api/system/user/12`
 */
export default defineRoute({
  handler(context) {
    requirePermission(context, PermissionCode.USER_REMOVE);
    const id = validate(positiveInt('用户 id'), context.params.id, 'params');
    const idx = USER_DB.findIndex((u) => u.id === id);

    if (idx === -1) return bizError(404, '用户不存在');

    // 高危写操作支持二次确认：客户端携带 x-confirm-token 时强制验签且一次性消费。
    // 未携带时保持既有交互兼容；生产可通过网关要求必须携带。
    const token = context.headers['x-confirm-token'];
    if (token) {
      const actor = resolveAccount(context.headers).profile.username;
      const payload = consumeConfirmToken(
        token,
        confirmSecret(),
        Date.now(),
        confirmTokenStore,
      );
      if (
        !payload ||
        payload.action !== 'user.remove' ||
        payload.subject !== String(id) ||
        payload.actor !== actor
      ) {
        return bizError(403, '确认令牌无效、已使用或与本次操作不匹配');
      }
    }

    USER_DB.splice(idx, 1);

    return success(null, '删除用户成功');
  },
  method: 'DELETE',
  path: '/system/user/:id',
});
