/**
 * 回收站（底座能力）
 *
 * 所有业务表统一走 SqliteStore 的软删除语义；本模块提供白名单、分页列表、
 * 单条/批量恢复与过期清理策略，避免每个业务模块重复实现。
 */

import { getStore } from '../utils/db/sqlite/runtime';

export interface RecycleBinEntry {
  deletedAt: string;
  id: number | string;
  label: string;
  table: string;
}

export interface RecycleBinFilter {
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
  table?: string;
}

export interface RecycleBinPage {
  list: RecycleBinEntry[];
  total: number;
}

/** 允许出现在回收站的表：与 ENTITY_TABLES 对齐，新增表需显式声明 */
export const RECYCLE_BIN_TABLES = [
  'tb_approval_instance',
  'tb_approval_template',
  'tb_dept',
  'tb_dict_type',
  'tb_file',
  'tb_job',
  'tb_notice',
  'tb_post',
  'tb_role',
  'tb_task',
  'tb_user',
] as const;

export type RecycleTableName = (typeof RECYCLE_BIN_TABLES)[number];

export function isRecycleTable(table: unknown): table is RecycleTableName {
  return typeof table === 'string' && (RECYCLE_BIN_TABLES as readonly string[]).includes(table);
}

/** 从 data JSON 里挑一个适合展示的字段；各表字段不统一，按优先级回退 */
function displayLabel(record: Record<string, unknown>): string {
  for (const key of ['name', 'title', 'username', 'typeName', 'code', 'id']) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value);
    }
  }
  return '(未命名记录)';
}

export function listRecycleBin(
  filter: RecycleBinFilter = {},
  store = getStore(),
): RecycleBinPage {
  const tables = filter.table
    ? isRecycleTable(filter.table)
      ? [filter.table]
      : []
    : [...RECYCLE_BIN_TABLES];
  if (tables.length === 0) return { list: [], total: 0 };

  const keyword = (filter.keyword ?? '').trim().toLowerCase();
  const entries: RecycleBinEntry[] = [];
  for (const table of tables) {
    const rows = store.list<Record<string, unknown>>(table, {
      includeDeleted: true,
      pageSize: 100000,
    }).list;
    for (const row of rows) {
      if (Number(row.deleted) !== 1) continue;
      const label = displayLabel(row);
      if (keyword && !label.toLowerCase().includes(keyword)) continue;
      entries.push({
        deletedAt: String(row.deleted_at ?? ''),
        id: (row.id as number | string) ?? String(row.biz_id ?? ''),
        label,
        table,
      });
    }
  }
  entries.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));

  const pageNum = Math.max(1, Math.floor(filter.pageNum ?? 1));
  const pageSize = Math.max(1, Math.floor(filter.pageSize ?? 10));
  const start = (pageNum - 1) * pageSize;
  return {
    list: entries.slice(start, start + pageSize),
    total: entries.length,
  };
}

export function restoreRecycleEntry(
  table: unknown,
  id: unknown,
  store = getStore(),
): boolean {
  if (!isRecycleTable(table)) return false;
  return store.restore(table, id);
}

export function restoreRecycleEntries(
  items: readonly { id: unknown; table: unknown }[],
  store = getStore(),
): { failed: number; restored: number } {
  let restored = 0;
  let failed = 0;
  for (const item of items) {
    if (restoreRecycleEntry(item.table, item.id, store)) restored += 1;
    else failed += 1;
  }
  return { failed, restored };
}
