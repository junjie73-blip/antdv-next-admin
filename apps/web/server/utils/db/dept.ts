/**
 * 部门内存库（基于 SQLite 的真实数据层）
 */

import { defineCollection, nextBizId } from './sqlite';

export interface DeptRecord {
  children?: DeptRecord[];
  code: string;
  createdAt: string;
  id: number;
  leader: string;
  name: string;
  parentId: number;
  phone: string;
  remark: string;
  sortOrder: number;
  status: 0 | 1;
  userCount: number;
}

/** 部门实体：真实存储（SQLite 持久化 / 内存实现），所有 CRUD 都落在这一份数据上 */
export const ALL_DEPTS_FLAT: DeptRecord[] = defineCollection<DeptRecord>({
  table: 'tb_dept',
});

/** 按 parentId 从真实存储实时组装部门树，保证新增/修改/删除后树立即反映变化 */
export function buildDeptTree(): DeptRecord[] {
  const byId = new Map<number, DeptRecord>();
  for (const row of ALL_DEPTS_FLAT) {
    byId.set(Number(row.id), { ...row, children: [] });
  }
  const roots: DeptRecord[] = [];
  for (const row of ALL_DEPTS_FLAT) {
    const node = byId.get(Number(row.id))!;
    const parent = byId.get(Number(row.parentId));
    if (parent && parent !== node) parent.children!.push(node);
    else roots.push(node);
  }
  return roots;
}

/** 新增部门 id：SQLite 下取库内 max+1，重启不撞号 */
export function nextDeptId(): number {
  return nextBizId('tb_dept');
}
