/**
 * 数据字典库（SQLite / defineCollection 持久化）
 *
 * 服务端不依赖框架自动导入：defineCollection / nextBizId 必须显式从 sqlite 出口引入。
 */

import { defineCollection, nextBizId } from './sqlite';

export interface DictItem {
  cssClass: string;
  dictLabel: string;
  dictType: number;
  dictValue: string;
  id: number;
  remark: string;
  sort: number;
  status: 0 | 1;
}

export interface DictType {
  id: number;
  items: DictItem[];
  remark: string;
  status: 0 | 1;
  typeCode: string;
  typeName: string;
}

export const DICT_TYPE_DB: DictType[] = defineCollection<DictType>({
  table: 'tb_dict_type',
});
const autoIncrementItemId = 19;

/** 新增字典类型自增 id */
export function nextDictTypeId(): number {
  return nextBizId('tb_dict_type');
}

/**
 * 新增字典项 id。字典项嵌在各类型的 `items` 里（`tb_dict_item` 未独立接入），
 * 遍历全部内嵌 items 取 max+1，保证重启后不撞号。
 */
export function nextDictItemId(): number {
  let max = 0;
  for (const type of DICT_TYPE_DB) {
    for (const item of type.items ?? []) {
      if (Number.isFinite(item.id)) max = Math.max(max, item.id);
    }
  }
  return Math.max(max, autoIncrementItemId - 1) + 1;
}
