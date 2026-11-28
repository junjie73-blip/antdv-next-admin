/**
 * 岗位内存库（基于 SQLite 的真实数据层）
 */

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

export const DEPT_MAP: Record<number, string> = {
  1: '总公司',
  2: '技术部',
  3: '产品部',
  4: '市场部',
  5: '运营部',
  6: '财务部',
  7: '人事部',
  8: '行政部',
};

export const POST_DB: PostRecord[] = defineCollection<PostRecord>({
  table: 'tb_post',
});
/** 新增岗位自增 id */
export function nextPostId(): number {
  return nextBizId('tb_post');
}
