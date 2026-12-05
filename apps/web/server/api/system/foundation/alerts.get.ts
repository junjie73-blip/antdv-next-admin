import { PermissionCode } from '../../../contracts/permissions';
import { DEFAULT_ALERT_RULES, evaluateAlertRules } from '../../../foundation/alert-rules';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 告警规则与当前监控快照的试算结果。真实持久化由宿主配置面板覆盖。 */
export default defineRoute({
  handler({ query }) {
    const numeric = (key: string): number | undefined => {
      const raw = Array.isArray(query[key]) ? query[key]?.[0] : query[key];
      const value = Number(raw);
      return raw === undefined || !Number.isFinite(value) ? undefined : value;
    };
    const snapshot = {
      errorRate: numeric('errorRate'),
      slowSqlCount: numeric('slowSqlCount'),
    };
    return success(
      {
        rules: DEFAULT_ALERT_RULES,
        evaluation: evaluateAlertRules(DEFAULT_ALERT_RULES, snapshot),
      },
      '获取告警规则成功',
    );
  },
  method: 'GET',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/alerts',
});
