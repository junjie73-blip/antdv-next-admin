import { PermissionCode } from '../../../contracts/permissions';
import { checkTenantQuota } from '../../../foundation/tenant-quota';
import { getTenantQuotaConfig } from '../../../foundation/runtime';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 按当前租户检查配额；usage 由宿主按资源注入，默认 0。 */
export default defineRoute({
  handler({ query, headers }) {
    const tenantId =
      headers['x-tenant-id'] ||
      (Array.isArray(query.tenantId) ? query.tenantId[0] : query.tenantId) ||
      'default';
    const usage: Record<string, number> = {};
    for (const [key, value] of Object.entries(query)) {
      if (!key.startsWith('usage.')) continue;
      const resource = key.slice(6);
      const num = Number(Array.isArray(value) ? value[0] : value);
      if (resource && Number.isFinite(num)) usage[resource] = num;
    }
    return success(
      checkTenantQuota(tenantId, usage, getTenantQuotaConfig()),
      '配额检查完成',
    );
  },
  method: 'GET',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/quota',
});
