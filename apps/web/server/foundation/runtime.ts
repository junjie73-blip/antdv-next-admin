/**
 * 底座能力运行态单例。
 *
 * 只持有内存态（登录尝试、确认令牌、死信），不持有数据库句柄；
 * 每个模块仍保留工厂函数，单测可直接注入独立实例，避免用例互相污染。
 */

import { createMemoryAttemptStore } from './password-policy';
import { createMemoryConfirmStore } from './confirm-token';
import { createDeadLetterQueue } from './retry';
import { parseTenantQuotaConfig, type TenantQuotaConfig } from './tenant-quota';

export const loginAttemptStore = createMemoryAttemptStore();
export const confirmTokenStore = createMemoryConfirmStore();
export const jobDeadLetters = createDeadLetterQueue({ limit: 500 });

let tenantQuotaConfig: TenantQuotaConfig = parseTenantQuotaConfig(
  process.env.TENANT_QUOTAS,
);

/** 供配置面板或测试替换租户配额；不持久化，启动时从环境变量恢复 */
export function setTenantQuotaConfig(config: TenantQuotaConfig): void {
  tenantQuotaConfig = config;
}

export function getTenantQuotaConfig(): TenantQuotaConfig {
  return tenantQuotaConfig;
}

/** 危险操作二次确认密钥：未配置时/dev 使用固定演示值，生产应显式配置 */
export function confirmSecret(): string {
  return (
    process.env.FOUNDATION_CONFIRM_SECRET ??
    'antdv-foundation-dev-confirm-secret'
  );
}
