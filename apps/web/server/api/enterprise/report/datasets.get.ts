import { getChartWidgets, getReportDatasets } from '../../../utils/db/enterprise';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 报表中心：数据集清单与图表组件清单 */
export default defineRoute({
  handler() {
    return success(
      { datasets: getReportDatasets(), widgets: getChartWidgets() },
      '获取报表资源成功',
    );
  },
  method: 'GET',
  path: '/enterprise/report/datasets',
});
