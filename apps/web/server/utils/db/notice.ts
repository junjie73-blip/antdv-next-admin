/**
 * 通知内存库（基于 SQLite 的真实数据层）
 */

import { defineCollection } from './sqlite';

export interface Notice {
  content: string;
  id: number;
  priority: 0 | 1 | 2;
  readTime?: string;
  sender: string;
  sendTime: string;
  status: 0 | 1;
  title: string;
  type: 1 | 2 | 3;
}

export const NOTICE_DB: Notice[] = defineCollection<Notice>({
  table: 'tb_notice',
});

