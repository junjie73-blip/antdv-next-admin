/**
 * 在线用户内存库（基于 SQLite 的真实数据层）
 */

import { defineCollection } from './sqlite';

export interface OnlineUser {
  browser: string;
  ip: string;
  location: string;
  loginTime: string;
  nickname: string;
  os: string;
  sessionId: string;
  status: 0 | 1;
  tokenId: string;
  username: string;
}

export const ONLINE_DB: OnlineUser[] = defineCollection<OnlineUser>({
  table: 'tb_online',
});

