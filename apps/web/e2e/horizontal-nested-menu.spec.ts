import { expect, test } from '@playwright/test';

import { setLayout, signIn } from './utils/app';

/**
 * 横向菜单的多级浮层。
 *
 * 顶层面板朝下展开，箭头也该朝下；再往里的子层朝右。
 * 子层如果 portal 到 body，指针从二级面板移到三级面板时会被父 HoverCard
 * 误判为"离开内容区"，150ms 后整条链收掉 —— 这条用例锁住这个回归。
 */
test('横向菜单移到末级菜单时不整条收起', async ({ page }) => {
  await signIn(page);
  await setLayout(page, 'horizontal');
  await page.waitForTimeout(600);

  const trigger = page.locator('[data-menu-key="Demo"][data-menu-mode="bar"]');
  await expect(trigger).toBeVisible();
  await expect(trigger.locator('[data-menu-arrow]')).toHaveClass(
    /group-data-\[state=open\]\/menu-row:rotate-180/,
  );

  await trigger.hover();
  const second = page.locator('[data-menu-key="DemoGalleryForm"]');
  await expect(second).toBeVisible();
  await second.hover();

  const leaf = page.locator('[data-menu-key="DemoFormBasic"]');
  await expect(leaf).toBeVisible();
  await leaf.hover();
  // 父 HoverCard 的 closeDelay 是 150ms，过一拍再断定它没收起
  await page.waitForTimeout(600);

  await expect(leaf).toBeVisible();
  await expect(
    page.locator('[data-slot="hover-card-content"][data-state="open"]'),
  ).toHaveCount(2);
});
