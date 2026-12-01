/**
 * 岗位内存库（基于 SQLite 的真实数据层）
 */

import { ALL_DEPTS_FLAT } from './dept';

import { defineCollection, nextBizId } from './sqlite';

export interface PostRecord {
  code: string;
  createdAt: string;
  deptId: number;
  deptName: string;
  id: number;
  name: string;
  remark: string;
  sortOrder: number;
  status: 0 | 1;
  userIds: number[];
  userCount: number;
}

/** 部门名称：从 SQLite 的 tb_dept 派生（唯一真源为 seed 部门数据） */
export function getDeptName(id: unknown): string {
  const deptId = Number(id);
  return (
    ALL_DEPTS_FLAT.find((dept) => Number(dept.id) === deptId)?.name ?? ''
  );
}

export const POST_DB: PostRecord[] = defineCollection<PostRecord>({
  table: 'tb_post',
});
/** 新增岗位自增 id */
export function nextPostId(): number {
  return nextBizId('tb_post');
}
