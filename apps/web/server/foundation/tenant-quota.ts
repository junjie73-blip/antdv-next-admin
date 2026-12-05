/**
 * 租户配额（底座能力）
 *
 * - 配额定义为可注入 JSON，默认 unlimited，不影响现有演示账号；
 * - 支持按资源维度检查用户数/文件数/存储字节数；
 * - 资源计数由宿主注入，便于接 SQLite / Redis / 外部计量系统；
 * - 返回结构化结果，中间件或业务 handler 决定如何拒绝。
 */

export interface TenantQuotaRule {
  limit: number;
  resource: string;
}

export interface TenantQuotaConfig {
  enabled: boolean;
  rules: Record<string, TenantQuotaRule[]>;
}

export type QuotaUsage = Record<string, number>;

export interface QuotaCheckResult {
  allowed: boolean;
  details: Array<{
    allowed: boolean;
    limit: number;
    resource: string;
    used: number;
  }>;
  tenantId: string;
}

export const UNLIMITED_QUOTA: TenantQuotaConfig = {
  enabled: false,
  rules: {},
};

/** 解析环境变量中的租户配额 JSON；格式错误时回退为不启用，避免配置事故拖垮启动 */
export function parseTenantQuotaConfig(raw: unknown): TenantQuotaConfig {
  if (typeof raw !== 'string' || !raw.trim()) return UNLIMITED_QUOTA;
  try {
    const parsed = JSON.parse(raw) as Partial<TenantQuotaConfig>;
    if (!parsed || typeof parsed !== 'object' || !parsed.rules) return UNLIMITED_QUOTA;
    const rules: Record<string, TenantQuotaRule[]> = {};
    for (const [tenant, list] of Object.entries(parsed.rules)) {
      if (!Array.isArray(list)) continue;
      rules[tenant] = list
        .filter((rule): rule is TenantQuotaRule =>
          Boolean(
            rule &&
              typeof rule.resource === 'string' &&
              Number.isFinite(Number(rule.limit)),
          ),
        )
        .map((rule) => ({ limit: Math.max(0, Number(rule.limit)), resource: rule.resource }));
    }
    return { enabled: parsed.enabled === true, rules };
  } catch {
    return UNLIMITED_QUOTA;
  }
}

/** 检查配额；未启用或未配置的租户一律放行 */
export function checkTenantQuota(
  tenantId: unknown,
  usage: QuotaUsage,
  config: TenantQuotaConfig,
): QuotaCheckResult {
  const id = String(tenantId ?? 'default');
  const rules = config.enabled ? (config.rules[id] ?? []) : [];
  const details = rules.map((rule) => {
    const used = Math.max(0, Number(usage[rule.resource] ?? 0));
    return {
      allowed: used < rule.limit,
      limit: rule.limit,
      resource: rule.resource,
      used,
    };
  });
  return {
    allowed: details.every((item) => item.allowed),
    details,
    tenantId: id,
  };
}

/** 尝试扣减配额；返回 allowed=false 时不修改 usage */
export function consumeTenantQuota(
  tenantId: unknown,
  usage: QuotaUsage,
  config: TenantQuotaConfig,
  resource: string,
  amount = 1,
): boolean {
  const check = checkTenantQuota(tenantId, usage, config);
  if (!check.allowed) return false;
  const rule = check.details.find((item) => item.resource === resource);
  if (!rule) return true;
  const next = Number(usage[resource] ?? 0) + Math.max(0, amount);
  usage[resource] = next;
  return next <= rule.limit;
}
