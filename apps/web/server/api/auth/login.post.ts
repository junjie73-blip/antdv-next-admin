import { loginRequestSchema } from '../../contracts/models';
import { validate } from '../../contracts/validation';
import { authenticate, issueToken } from '../../utils/accounts';
import { LOGIN_LOG_DB, nextLoginLogId } from '../../utils/db/login-log';
import { bizError, success } from '../../utils/response';
import {
  attemptKey,
  inspectLockState,
  registerFailure,
  registerSuccess,
} from '../../foundation/password-policy';
import { loginAttemptStore } from '../../foundation/runtime';
import { defineRoute } from '../../runtime';

/**
 * 登录（POST /api/auth/login）
 *
 * @description 校验账号密码并下发访问令牌。请求体字段由 `loginRequestSchema` 约束；
 * 参数不合法返回 code 400 且 message 带字段路径，密码错误返回 code 400。
 * 响应体固定为 `{ code, data, message }`，链路号见响应头 `x-request-id`。
 *
 * @tag 认证
 * @permission 无（公开接口）
 *
 * @example 请求
 * ```json
 * { "username": "admin", "password": "admin123", "rememberMe": true }
 * ```
 * @example 成功响应
 * ```json
 * {
 *   "code": 200,
 *   "data": { "user": { "id": "1", "username": "admin", "token": "token_admin_..." } },
 *   "message": "登录成功"
 * }
 * ```
 */
export default defineRoute({
  handler(context) {
    const input = validate(loginRequestSchema, context.data, 'body');
    const key = attemptKey(input.username, context.clientIp);
    const lock = inspectLockState(key, loginAttemptStore, Date.now());
    if (lock.locked) {
      return bizError(429, `登录失败次数过多，请 ${lock.remaining} 秒后重试`);
    }

    const account = authenticate(input.username, input.password);
    if (!account) {
      const state = registerFailure(key, loginAttemptStore, Date.now());
      LOGIN_LOG_DB.push({
        browser: 'unknown',
        duration: 0,
        id: nextLoginLogId(),
        ip: context.clientIp ?? '',
        location: '-',
        loginAccount: input.username,
        loginTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
        message: state.locked ? '失败次数过多，账号已锁定' : '用户名或密码错误',
        os: '-',
        status: 'fail',
        userAgent: context.userAgent ?? '',
        username: input.username,
      });
      return bizError(400, '用户名或密码错误');
    }

    registerSuccess(key, loginAttemptStore, Date.now());

    return success(
      {
        user: {
          ...account.profile,
          permissions: account.permissions,
          roles: account.roles,
          token: issueToken(account),
        },
      },
      '登录成功',
    );
  },
  method: 'POST',
  path: '/auth/login',
});
