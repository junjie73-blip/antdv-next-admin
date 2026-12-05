import { decryptFields } from '../../../foundation/field-crypto';
import { CONFIG_VALUES, getConfigPanels } from '../../../utils/db/monitor';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 系统配置：一次返回 7 个面板的字段定义与当前值，页面按定义渲染表单 */
export default defineRoute({
  handler() {
    const panels = getConfigPanels();
    const values = Object.fromEntries(
      panels.map((panel) => [
        panel.key,
        decryptFields(
          CONFIG_VALUES[panel.key] ?? {},
          panel.fields
            .filter((field) => field.type === 'password')
            .map((field) => field.key),
        ),
      ]),
    );
    return success(
      { panels, values },
      '获取系统配置成功',
    );
  },
  method: 'GET',
  path: '/system/config',
});
