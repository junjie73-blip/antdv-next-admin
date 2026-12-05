import type { ConfigValue } from '../../../utils/db/monitor';

import { encryptFields } from '../../../foundation/field-crypto';
import { CONFIG_VALUES, getConfigPanels } from '../../../utils/db/monitor';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 保存单个配置面板：只接受已声明字段，避免请求体把任意键写进配置表 */
export default defineRoute({
  handler({ data }) {
    const panelKey = String(data.panel ?? '');
    const panel = getConfigPanels().find((item) => item.key === panelKey);
    if (!panel) return bizError(400, `未知的配置面板：${panelKey}`);

    const incoming = (data.values ?? {}) as Record<string, ConfigValue>;
    const allowed = new Set(panel.fields.map((field) => field.key));
    const next: Record<string, ConfigValue> = { ...CONFIG_VALUES[panelKey] };
    for (const [key, value] of Object.entries(incoming)) {
      if (allowed.has(key)) next[key] = value;
    }
    // 密码型配置静态加密：密钥未配置时原样保存，不阻断演示环境
    const sensitiveFields = panel.fields
      .filter((field) => field.type === 'password')
      .map((field) => field.key);
    CONFIG_VALUES[panelKey] = encryptFields(next, sensitiveFields);
    return success({ panel: panelKey, values: next }, `${panel.title}已保存`);
  },
  method: 'PUT',
  path: '/system/config/save',
});
