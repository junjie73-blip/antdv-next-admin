/**
 * 告警规则（底座能力）
 *
 * - 规则由后端下发，前端只渲染；支持阈值、持续时间与严重级别；
 * - 评估纯函数化，不绑定具体监控数据源，trace / slow-sql / 安全事件均可复用；
 * - 命中后由调用方决定是否落库/推送，避免基础层产生副作用。
 */

export type AlertSeverity = 'critical' | 'info' | 'warning';

export interface AlertRule {
  description: string;
  durationMs: number;
  enabled: boolean;
  id: string;
  metric: string;
  name: string;
  operator: '>' | '>=' | '<' | '<=' | '==';
  severity: AlertSeverity;
  threshold: number;
}

export interface AlertMetricSnapshot {
  [metric: string]: number | undefined;
}

export interface AlertHit {
  rule: AlertRule;
  value: number;
}

export interface AlertEvaluationResult {
  hits: AlertHit[];
  total: number;
}

function matches(value: number, rule: AlertRule): boolean {
  switch (rule.operator) {
    case '>':
      return value > rule.threshold;
    case '>=':
      return value >= rule.threshold;
    case '<':
      return value < rule.threshold;
    case '<=':
      return value <= rule.threshold;
    case '==':
      return value === rule.threshold;
    default:
      return false;
  }
}

/** 评估规则；持续时间由宿主根据历史快照判断，本函数只处理当前值 */
export function evaluateAlertRules(
  rules: readonly AlertRule[],
  snapshot: AlertMetricSnapshot,
): AlertEvaluationResult {
  const hits: AlertHit[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const value = snapshot[rule.metric];
    if (value === undefined || !Number.isFinite(value)) continue;
    if (matches(value, rule)) hits.push({ rule, value });
  }
  return { hits, total: hits.length };
}

/** 连续命中判定：只有最近 N 次都越线才触发，降低抖动带来的误报 */
export function sustainedHit(
  rule: AlertRule,
  history: readonly AlertMetricSnapshot[],
): boolean {
  if (!rule.enabled || history.length === 0) return false;
  const required = Math.max(1, Math.ceil(rule.durationMs / 60_000));
  const samples = history.slice(-required);
  if (samples.length < required) return false;
  return samples.every((snapshot) => {
    const value = snapshot[rule.metric];
    return value !== undefined && Number.isFinite(value) && matches(value, rule);
  });
}

/** 默认规则：只声明通用监控语义，阈值可通过系统配置覆盖 */
export const DEFAULT_ALERT_RULES: AlertRule[] = [
  {
    description: '请求错误率超过 5% 持续 2 分钟',
    durationMs: 120_000,
    enabled: true,
    id: 'req-error-rate',
    metric: 'errorRate',
    name: '请求错误率',
    operator: '>',
    severity: 'warning',
    threshold: 5,
  },
  {
    description: '慢 SQL 数量超过 20 条/分钟',
    durationMs: 60_000,
    enabled: true,
    id: 'slow-sql-count',
    metric: 'slowSqlCount',
    name: '慢 SQL 数量',
    operator: '>',
    severity: 'critical',
    threshold: 20,
  },
];
