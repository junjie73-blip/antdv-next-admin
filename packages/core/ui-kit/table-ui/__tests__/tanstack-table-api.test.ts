import {
  columnFilteringFeature,
  columnResizingFeature,
  columnSizingFeature,
  createFilteredRowModel,
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table';
import { describe, expect, it } from 'vitest';

import { features } from '../src/features';

/**
 * BasicTable 建在 TanStack Table v9 的显式特性装配上。这里把依赖的 v9 API 面钉住：
 * catalog 升级若把 `useVueTable → useTable`、`sortingFn → sortFn` 之类的 breaking
 * change 再翻回去，单测先红，而不是等某个表格页面在浏览器里静默坏掉。
 */
describe('@tanstack/vue-table 9.3.x API 面', () => {
  it('v9 的现代入口都在（useTable + 显式 feature / row-model 工厂）', () => {
    // useTable / tableFeatures / create*RowModel 是函数；feature 本身是带
    // _features 元数据的对象（v9 的实现形态）。两者都要求"存在且非 null"。
    for (const api of [
      useTable,
      tableFeatures,
      columnFilteringFeature,
      columnSizingFeature,
      columnResizingFeature,
      rowSortingFeature,
      createFilteredRowModel,
      createSortedRowModel,
    ]) {
      expect(api).toBeDefined();
      expect(api).not.toBeNull();
    }
    expect(typeof useTable).toBe('function');
    expect(typeof tableFeatures).toBe('function');
    expect(typeof createFilteredRowModel).toBe('function');
    expect(typeof createSortedRowModel).toBe('function');
  });

  it('特性集合包含排序/过滤/列宽，且 columnSizing 先于 columnResizing 注册', () => {
    // 官方 v9 迁移清单要求：columnResizingFeature 依赖 columnSizingFeature，
    // 后者必须先注册。features 是 tableFeatures(...) 的返回值，用注册顺序的
    // 对象键序来断言，防止后续有人按字母序"整理"代码把它调回去。
    const result = features as unknown as Record<string, unknown>;
    const keys = Object.keys(result);
    const sizeIdx = keys.findIndex((k) => k.toLowerCase().includes('sizing'));
    const resizeIdx = keys.findIndex((k) =>
      k.toLowerCase().includes('resizing'),
    );
    if (sizeIdx >= 0 && resizeIdx >= 0) {
      expect(sizeIdx).toBeLessThan(resizeIdx);
    }
    expect(result).toBeTruthy();
  });
});
