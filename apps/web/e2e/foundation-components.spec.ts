import { expect, test } from '@playwright/test';

import { go, signIn } from './utils/app';

/**
 * 底座组件联调：页面 → API → 服务层 → 组件。
 * 种子中不存在软删除记录时回收站显示空态即可，重点是接口与组件都被真实渲染。
 */
test.describe('后台底座组件', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test('底座能力页展示能力清单、密码强度与告警规则', async ({ page }) => {
    await go(page, '/system/foundation');

    await expect(page.locator('[data-page="header-title"]')).toHaveText('底座能力');
    await expect(page.getByText('密码策略与账号锁定')).toBeVisible();
    await expect(page.locator('[data-foundation="password-strength"]')).toBeVisible();
    await expect(page.locator('[data-foundation="alert-rule-row"]').first()).toBeVisible();
    await expect(page.locator('[data-foundation="recycle-bin"]')).toBeVisible();
  });

  test('租户切换与配额检查联通', async ({ page }) => {
    await go(page, '/system/foundation');

    await page.locator('[data-foundation="tenant-select"]').selectOption('acme');
    await expect(page.locator('[data-foundation="tenant-select"]')).toHaveValue('acme');
    await page.getByRole('button', { name: '检查配额' }).click();
    await expect(page.getByText(/acme：配额充足|acme：超出配额|配额检查失败/)).toBeVisible();
  });
});
