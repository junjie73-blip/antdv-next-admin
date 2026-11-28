/**
 * 操作日志内存库（基于 SQLite 的真实数据层）
 */

import { defineCollection } from './sqlite';

export interface OperLog {
  costTime: number;
  errorMsg: string;
  id: number;
  jsonResult: string;
  method: string;
  operIp: string;
  operLocation: string;
  operName: string;
  operParam: string;
  operTime: string;
  operType: string;
  operUrl: string;
  requestMethod: string;
  operatorType: 1 | 2;
  status: 0 | 1;
  title: string;
}

export const OPER_LOG_DB: OperLog[] = defineCollection<OperLog>({
  table: 'tb_oper_log',
});

