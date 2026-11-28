/**
 * 系统设置内存库（基于 SQLite 的真实数据层）
 */

import { defineCollection, nextBizId } from './sqlite';

export type SettingType = 'boolean' | 'json' | 'number' | 'text';

export interface SettingItem {
  createdAt: string;
  description: string;
  enabled: boolean;
  group: string;
  id: number;
  key: string;
  name: string;
  type: SettingType;
  updatedAt: string;
  value: boolean | number | string;
}

export const SETTINGS_DB: SettingItem[] = defineCollection<SettingItem>({
  table: 'tb_settings',
});

/** 新增配置自增 id */
export function nextSettingId(): number {
  return nextBizId('tb_settings');
}
