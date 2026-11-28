/**
 * 安全中心数据层。
 *
 * 内置数据由 SQL 种子在启动时灌入真实存储，接口做真实查询/分页/状态更新，
 * 处置结果可持久化，不再每次请求重新生成。
 */

import { defineCollection } from './sqlite';

export type SecurityEventLevel = 'critical' | 'high' | 'low' | 'medium';
export type SecurityEventStatus = 'dismissed' | 'handled' | 'pending';
export type SecurityEventType =
  | 'attack_attempt'
  | 'login_anomaly'
  | 'permission_change'
  | 'sensitive_operation';

export interface SecurityEvent {
  createdAt: string;
  description: string;
  id: string;
  level: SecurityEventLevel;
  location: string;
  sourceIp: string;
  status: SecurityEventStatus;
  title: string;
  type: SecurityEventType;
}

export interface AlertItem {
  actions: string[];
  id: string;
  level: SecurityEventLevel;
  message: string;
  source: string;
  timestamp: string;
}

/** 安全事件实体：真实存储，CRUD 与分页都落在这一份数据上 */
export const SECURITY_EVENTS: SecurityEvent[] = defineCollection<SecurityEvent>(
  {
    table: 'tb_security_event',
  },
);

/** 告警实体：真实存储，处置后状态可持久化 */
export const SECURITY_ALERTS: AlertItem[] = defineCollection<AlertItem>({
  table: 'tb_security_alert',
});
