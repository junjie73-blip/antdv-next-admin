/**
 * 登录日志内存库（基于 SQLite 的真实数据层）
 *
 * 内置数据由 SQL 种子在启动时灌入，运行期只做真实查询与分页；
 * 后续登录行为持续累积日志。
 */

import { defineCollection } from './sqlite';

export interface LoginLogRecord {
  browser: string;
  duration: number;
  id: number;
  ip: string;
  location: string;
  loginAccount: string;
  loginTime: string;
  message: string;
  os: string;
  status: 'fail' | 'success';
  userAgent: string;
  username: string;
}

export const LOGIN_LOG_DB: LoginLogRecord[] = defineCollection<LoginLogRecord>({
  table: 'tb_login_log',
});
