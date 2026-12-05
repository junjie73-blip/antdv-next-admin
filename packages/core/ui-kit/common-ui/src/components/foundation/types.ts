/** 底座组件公共类型：与服务端 foundation 模块契约一一对应，不夹带业务状态。 */

export interface FoundationOption<T = string> {
  disabled?: boolean;
  label: string;
  value: T;
}

export interface PasswordPolicyView {
  forbidCommon: boolean;
  forbidSequential: boolean;
  historySize: number;
  maxAgeDays: number;
  maxLength: number;
  minLength: number;
  requireDigit: boolean;
  requireLower: boolean;
  requireSymbol: boolean;
  requireUpper: boolean;
}

export interface PasswordIssueView {
  code: string;
  message: string;
}

export interface RecycleEntryView {
  deletedAt: string;
  id: number | string;
  label: string;
  table: string;
}

export interface AlertRuleView {
  description: string;
  durationMs: number;
  enabled: boolean;
  id: string;
  metric: string;
  name: string;
  operator: '>' | '>=' | '<' | '<=' | '==';
  severity: 'critical' | 'info' | 'warning';
  threshold: number;
}
