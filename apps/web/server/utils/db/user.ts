/**
 * 用户内存库（基于 SQLite 的真实数据层）
 *
 * legacy 里 fake-server 把相对依赖内联进每个 演示 文件，模块级数组天然是"每文件私有"；
 * Hono 下多个 handler 共享同一份数据，抽成独立模块反而修正了 legacy 的副本隔离缺陷
 * （同一进程内新增/更新/删除对所有接口可见，行为与面板预期一致）。
 */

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

// 部门固定集合 — 与页面保持一致
export const DEPT_LIST = [
  { id: 1, name: '总公司' },
  { id: 2, name: '技术部' },
  { id: 3, name: '产品部' },
  { id: 4, name: '市场部' },
  { id: 5, name: '运营部' },
  { id: 6, name: '财务部' },
  { id: 7, name: '人事部' },
  { id: 8, name: '行政部' },
];
// 角色选项集合
export const ROLE_OPTIONS = [
  { label: '超级管理员', value: 1 },
  { label: '管理员', value: 2 },
  { label: '普通用户', value: 3 },
  { label: '运维人员', value: 4 },
];
export const USER_DB: UserRecord[] = defineCollection<UserRecord>({
  table: 'tb_user',
});

/** 新增用户自增 id（legacy 中 POST handler 直接自增模块变量） */
export function nextUserId(): number {
  return nextBizId('tb_user');
}
