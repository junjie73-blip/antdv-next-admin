import { expect, test } from '@playwright/test';

import { go, signIn } from './utils/app';

/**
 * 链路追踪 / 慢 SQL 两个面板的端到端冒烟。
 *
 * 种子数据自带两条完整链路（含 db span 与慢 SQL），
 * 页面只要能拉到列表、展开瀑布与详情，就说明 API → 仓储 → UI 整条链路是通的。
 */

test.describe('可观测性面板', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test('链路追踪：列表可加载，详情展示 span 瀑布与关联慢 SQL', async ({ page }) => {
    await go(page, '/system/trace');

    await expect(page.getByTestId('trace-stats')).toBeVisible();
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toBeVisible();

    await firstRow.getByTestId('trace-open').click();
    const waterfall = page.getByTestId('trace-waterfall');
    await expect(waterfall).toBeVisible();
    expect(await waterfall.locator('> div').count()).toBeGreaterThan(0);
    await expect(page.getByText('关联慢 SQL')).toBeVisible();
  });

  test('慢 SQL：统计、图表与明细抽屉可用', async ({ page }) => {
    await go(page, '/system/slow-sql');

    await expect(page.getByTestId('slow-sql-stats')).toBeVisible();
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toBeVisible();
    // ECharts 以 canvas 渲染，容器挂载成功即说明 option 被接受
    expect(await page.locator('canvas').count()).toBeGreaterThan(0);

    await firstRow.getByTestId('slow-sql-open').click();
    await expect(page.getByText('归一化 SQL')).toBeVisible();
    await expect(page.getByTestId('slow-sql-detail-drawer')).toBeVisible();
  });
});
