/**
 * 报表数据层：数据集与图表组件的定义统一由 server/db/seed-data.sql 播种，
 * 经 SQLite 的 tb_app_data 读取；本模块只提供类型与纯逻辑，不再内嵌数据。
 */

import { readAppData } from './sqlite';

export interface ReportDataset {
  fields: string[];
  id: string;
  name: string;
  rows: number;
  type: 'rest' | 'sample' | 'sql';
  updatedAt: string;
}

export interface ChartWidget {
  id: string;
  insight: string;
  kind: string;
  source: string;
  title: string;
}

/** 报表数据集（来自 seed: report_datasets） */
export function getReportDatasets(): ReportDataset[] {
  return readAppData<ReportDataset[]>('report_datasets');
}

/** 图表组件（来自 seed: chart_widgets） */
export function getChartWidgets(): ChartWidget[] {
  return readAppData<ChartWidget[]>('chart_widgets');
}

/** 归一化分页参数：非法值、负数、超大页都收敛到安全区间 */
export function paginate<T>(
  items: T[],
  pageNum?: unknown,
  pageSize?: unknown,
): { list: T[]; pageNum: number; pageSize: number; total: number } {
  const requestedPage = Number(pageNum);
  const requestedSize = Number(pageSize);
  const page =
    Number.isFinite(requestedPage) && requestedPage > 0
      ? Math.floor(requestedPage)
      : 1;
  const size =
    Number.isFinite(requestedSize) && requestedSize > 0
      ? Math.min(Math.floor(requestedSize), 200)
      : 10;
  const total = items.length;
  const start = (page - 1) * size;
  return {
    list: items.slice(start, start + size),
    pageNum: page,
    pageSize: size,
    total,
  };
}
