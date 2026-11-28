/**
 * 数据权限范围中间件
 *
 * 从 c.var.actor 的角色 / 权限码推导可见范围：
 * - 管理员或持有 '*' → all
 * - custom 角色 → custom（逐权限码账号）
 * - dept / manager 角色 → dept
 * - 其余（如 staff）→ self
 *
 * 未挂载认证中间件时回落默认账号，保证单独使用也不会抛错。
 */

import type { MiddlewareHandler } from 'hono';

import { resolveAccount, type Account } from '../utils/accounts';
import type { DataScope } from '../types';

export function deriveDataScope(actor: Account): DataScope {
  const permissions = actor.permissions ?? [];
  const roles = actor.roles ?? [];

  if (
    permissions.includes('*') ||
    roles.some((role) => role === 'admin' || role === 'super_admin')
  ) {
    return 'all';
  }
  if (roles.some((role) => role === 'custom')) return 'custom';
  if (
    roles.some(
      (role) =>
        role === 'dept' || role === 'manager' || role === 'department',
    )
  ) {
    return 'dept';
  }
  return 'self';
}

export const dataScopeMiddleware: MiddlewareHandler = async (c, next) => {
  const actor = c.var.actor ?? resolveAccount({});
  c.set('dataScope', deriveDataScope(actor));
  await next();
};

/* ------------------------------------------------------------------ */
/* 数据范围过滤（业务 handler 直接调用）                                  */
/* ------------------------------------------------------------------ */

export interface DataScopeFilterOptions {
  /** 归属人字段名，默认 owner；值可与 actor.profile.username 或 profile.id 相等 */
  ownerField?: string;
  /** 部门字段名，默认 deptId */
  deptField?: string;
  /** 当前操作者 */
  actor: Account;
  /** custom / dept 范围下可见的部门 id 列表 */
  deptIds?: number[];
}

function fieldValue<T>(item: T, field: string): unknown {
  return (item as unknown as Record<string, unknown>)[field];
}

/**
 * 按数据范围过滤任意列表，中间件只负责推导 scope，本函数负责落地过滤。
 *
 * - all：全量返回（原数组引用，调用方仍可自行排序）；
 * - custom：归属人是当前操作者，或所在部门在 deptIds 内；
 * - dept：所在部门在 deptIds 内；
 * - self：仅归属人是当前操作者。
 *
 * 字段缺失一律视为不匹配，不向未授权数据开口子。
 */
export function filterByDataScope<T>(
  items: T[],
  scope: DataScope,
  options: DataScopeFilterOptions,
): T[] {
  if (scope === 'all') return items;

  const ownerField = options.ownerField ?? 'owner';
  const deptField = options.deptField ?? 'deptId';
  const actorName = String(options.actor.profile?.username ?? '');
  const actorId = String(options.actor.profile?.id ?? '');
  const deptIds = new Set((options.deptIds ?? []).map(Number));

  const isOwner = (value: unknown): boolean => {
    const owner = String(value ?? '');
    return owner === actorName || (actorId !== '' && owner === actorId);
  };
  const inDept = (value: unknown): boolean => {
    const deptId = Number(value);
    return Number.isFinite(deptId) && deptIds.has(deptId);
  };

  return items.filter((item) => {
    if (scope === 'self') return isOwner(fieldValue(item, ownerField));
    if (scope === 'dept') return inDept(fieldValue(item, deptField));
    // custom：本人优先，其次按可见部门放行
    return (
      isOwner(fieldValue(item, ownerField)) ||
      inDept(fieldValue(item, deptField))
    );
  });
}
