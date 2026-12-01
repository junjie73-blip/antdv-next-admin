/**
 * 用户内存库（基于 SQLite 的真实数据层）
 *
 * legacy 里 fake-server 把相对依赖内联进每个 演示 文件，模块级数组天然是"每文件私有"；
 * Hono 下多个 handler 共享同一份数据，抽成独立模块反而修正了 legacy 的副本隔离缺陷
 * （同一进程内新增/更新/删除对所有接口可见，行为与面板预期一致）。
 */

import { ALL_DEPTS_FLAT } from './dept';
import { ROLE_DB } from './role';

import { defineCollection, nextBizId } from './sqlite';

export interface UserRecord {
  avatar: string;
  createdAt: string;
  deptId: number;
  deptName: string;
  email: string;
  gender: number;
  id: number;
  nickname: string;
  phone: string;
  remark: string;
  roles: string[];
  status: 0 | 1;
  updatedAt: string;
  username: string;
}

/** 部门选项：从 SQLite 的 tb_dept 派生（唯一真源为 seed 部门数据） */
export function getDeptOptions(): Array<{ id: number; name: string }> {
  return ALL_DEPTS_FLAT.filter((dept) => Boolean(dept.name)).map((dept) => ({
    id: Number(dept.id),
    name: dept.name,
  }));
}

/** 角色选项：从 SQLite 的 tb_role 派生（唯一真源为 seed 角色数据） */
export function getRoleOptions(): Array<{ label: string; value: number }> {
  return [...ROLE_DB]
    .filter((role) => Boolean(role.name))
    .map((role) => ({ label: role.name, value: Number(role.id) }));
}
export const USER_DB: UserRecord[] = defineCollection<UserRecord>({
  table: 'tb_user',
});

/** 新增用户自增 id（legacy 中 POST handler 直接自增模块变量） */
export function nextUserId(): number {
  return nextBizId('tb_user');
}
