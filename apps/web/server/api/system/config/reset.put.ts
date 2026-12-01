import {
  CONFIG_VALUES,
  getConfigDefaults,
  getConfigPanels,
} from '../../../utils/db/monitor';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 恢复单个配置面板的默认值 */
export default defineRoute({
  handler({ data }) {
    const panelKey = String(data.panel ?? '');
    const panel = getConfigPanels().find((item) => item.key === panelKey);
    if (!panel) return bizError(400, `未知的配置面板：${panelKey}`);

    CONFIG_VALUES[panelKey] = structuredClone(getConfigDefaults()[panelKey] ?? {});
    return success(
      { panel: panelKey, values: CONFIG_VALUES[panelKey] },
      `${panel.title}已恢复默认`,
    );
  },
  method: 'PUT',
  path: '/system/config/reset',
});
