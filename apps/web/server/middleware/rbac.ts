/**
 * Hono 权限校验中间件工厂
 *
 * 与 contracts/permissions.ts 里的 requirePermission（框架无关、供业务 handler 调用）区分：
 * 这里返回标准 Hono 中间件，在路由挂载阶段按权限码拦截，不足直接回 403 信封。
 * 权限判定复用 hasPermission（含 '*' 通配）。
 */

import type { MiddlewareHandler } from 'hono';

import { hasPermission } from '../contracts/permissions';
import { resolveAccount } from '../utils/accounts';
import { requiredPermissionsFor } from '../permission-registry';

/**
 * 任一权限码命中即放行；不传权限码时仅校验账号存在。
 *
 * 用法：`app.get('/system/user', requirePermissionHono('system:user:list'), handler)`
 */
export function requirePermissionHono(...codes: string[]): MiddlewareHandler {
  return async (c, next) => {
    // 未挂载 authMiddleware 时回落默认账号，保证单独使用不抛错
    const actor = c.var.actor ?? resolveAccount({});

    if (codes.length > 0 && !codes.some((code) => hasPermission(actor, code))) {
      return c.json(
        {
          code: 403,
          data: null,
          message: `没有操作权限：需要 ${codes.join(' 或 ')}`,
        },
        403,
      );
    }

    await next();
  };
}

/**
 * 全局 RBAC 中间件：从 defineRoute 登记的权限注册表反查当前请求所需权限码。
 * 未声明 permission 的接口直接放行（保持存量 130 个 handler 零回归），
 * 只对显式声明权限码的接口做统一拦截，避免 handler 内重复校验。
 */
export const rbacMiddleware: MiddlewareHandler = async (c, next) => {
  const path = new URL(c.req.url).pathname;
  const required = requiredPermissionsFor(c.req.method, path);
  if (required.length === 0) return next();

  const actor = c.var.actor ?? resolveAccount({});
  if (!required.some((code) => hasPermission(actor, code))) {
    return c.json(
      {
        code: 403,
        data: null,
        message: `没有操作权限：需要 ${required.join(' 或 ')}`,
      },
      403,
    );
  }
  return next();
};
