/**
 * 权限点数据层（基于 SQLite 的真实数据层）
 *
 * - `PERMISSION_DB` 由 `defineCollection` 提供透明代理：push / 索引赋值 /
 *   属性赋值都落库，handler 按普通数组读写即可；
 * - `tb_permission` 由 db-init 统一建表，权限点由 seed-data.sql 播种；
 *   内置权限码集合从 tb_app_data 读取，本模块不内嵌任何权限点数据；
 * - `tb_role_permission` 是 role ↔ permission 的唯一真源，写入差集同步，
 *   与 `utils/db/role.ts::syncRoleMenuLinks` 保持同一套语义（软删除、无重复）。
 */

import { defineCollection, getStore, nextBizId, readAppData } from './sqlite';

/** 接口级 / 数据级权限点（字段与 schema.ts 的 tb_permission 一一对应） */
export interface PermissionItem {
  /** 业务 id */
  id: number;
  /** 权限码 `模块:资源:动作`，与 contracts/permissions.ts 共用 */
  code: string;
  /** 展示名称 */
  name: string;
  /** 一级模块：system / job / approval / demo ... */
  module: string;
  /** 权限类型：api（接口）/ menu（菜单）/ button（按钮） */
  type: string;
  /** 资源标识，如 user / role / dept */
  resource: string;
  /** 动作标识，如 list / add / edit / remove / assign */
  action: string;
  /** 说明 */
  description: string;
  /** 数据范围：all / custom / dept / self */
  scope: string;
  /** 1 启用 / 0 停用（库内为文本列，对外保持字符串口径） */
  status: string;
  /** 展示排序 */
  sortOrder: number;
  /** 更新时间 */
  updatedAt: string;
}

export const PERMISSION_DB: PermissionItem[] = defineCollection<PermissionItem>({
  table: 'tb_permission',
});

/** 新增权限点 id：取库内 max+1，无模块级自增状态，重启不撞号 */
export function nextPermissionId(): number {
  return nextBizId('tb_permission');
}

/* ------------------------------------------------------------------ */
/* 内置权限点保护                                                        */
/* ------------------------------------------------------------------ */

/**
 * 内置权限码集合：由 seed-data.sql 的 tb_app_data 统一播种，
 * 删除接口据此拒绝删除内置权限点（删除后下一次 seed 会被灌回）。
 */
export function getBuiltinPermissionCodes(): ReadonlySet<string> {
  return new Set(readAppData<string[]>('builtin_permission_codes'));
}

/* ------------------------------------------------------------------ */
/* 角色 ↔ 权限关联表                                                     */
/* ------------------------------------------------------------------ */

/** 取角色已关联的权限 id（未带 includeDeleted，软删关联不会返回） */
export function rolePermissionIds(roleId: number): number[] {
  return getStore()
    .links('tb_role_permission', roleId)
    .map((link) => Number(link.permission_id))
    .filter((id) => Number.isFinite(id));
}

/**
 * 角色 ↔ 权限关系写入中间表（差集增删，语义同 `syncRoleMenuLinks`）。
 * 业务行不冗余 permissionIds：关联表是唯一真源，避免双写不一致。
 */
export function syncRolePermissionLinks(
  roleId: number,
  permissionIds: number[],
): void {
  const store = getStore();
  const active = rolePermissionIds(roleId).map(String);
  const wanted = [...new Set(permissionIds)].map(String);
  for (const id of active) {
    if (!wanted.includes(id)) store.unlink('tb_role_permission', roleId, id);
  }
  for (const id of wanted) {
    if (!active.includes(id)) store.link('tb_role_permission', roleId, id);
  }
}

/**
 * 按角色 id 汇总其可用权限码（仅启用中的权限点）。
 * 用户信息仍以 `resolveAccount` 为准，本函数供角色配置回显 / 服务端二次校验使用。
 */
export function userPermissionCodes(roleIds: number[]): string[] {
  const permissionIds = new Set<number>();
  for (const roleId of roleIds) {
    for (const id of rolePermissionIds(roleId)) permissionIds.add(id);
  }
  const codes: string[] = [];
  for (const item of PERMISSION_DB) {
    if (permissionIds.has(item.id) && item.status === '1') codes.push(item.code);
  }
  return codes;
}
