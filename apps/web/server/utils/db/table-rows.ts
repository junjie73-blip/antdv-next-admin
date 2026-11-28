/**
 * 表格演示页的数据层。
 *
 * 内置记录由 SQL 种子在启动时写入，接口按 pageNum/pageSize 做真实分页查询，
 * `total` 来自实际行数 —— 字段与类型保持完全一致。
 */

import { defineCollection } from './sqlite';

export interface TableDemoRow {
  id: string;
  name: string;
  age: number;
  address: string;
  email: string;
  phone: string;
  status: 'error' | 'processing' | 'success';
  createdAt: string;
}

export const TABLE_DEMO_DB: TableDemoRow[] = defineCollection<TableDemoRow>({
  table: 'tb_table_demo',
});
