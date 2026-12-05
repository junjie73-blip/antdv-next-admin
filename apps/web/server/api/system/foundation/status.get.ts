import { PermissionCode } from '../../../contracts/permissions';
import { fieldCryptoStatus } from '../../../foundation/field-crypto';
import { getTenantQuotaConfig } from '../../../foundation/runtime';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 底座能力总览：前端配置页据此显示哪些能力已启用，不暴露任何密钥。 */
export default defineRoute({
  handler() {
    return success({
      capabilities: [
        { code: 'password-policy', enabled: true, name: '密码策略与账号锁定' },
        { code: 'confirm-token', enabled: true, name: '危险操作二次确认' },
        {
          code: 'field-crypto',
          enabled: fieldCryptoStatus().enabled,
          name: '敏感字段加密',
        },
        { code: 'import-export', enabled: true, name: '通用导入导出' },
        { code: 'recycle-bin', enabled: true, name: '回收站' },
        { code: 'retry-dead-letter', enabled: true, name: '重试与死信' },
        { code: 'tenant-quota', enabled: getTenantQuotaConfig().enabled, name: '租户配额' },
        { code: 'dict-cache', enabled: true, name: '字典缓存' },
        { code: 'alert-rules', enabled: true, name: '告警规则' },
      ],
      crypto: fieldCryptoStatus(),
      quota: getTenantQuotaConfig(),
    }, '获取底座能力状态成功');
  },
  method: 'GET',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/status',
});
