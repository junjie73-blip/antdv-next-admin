import { expect, test } from '@playwright/test';

import { go, region, signIn } from './utils/app';

/**
 * UI 适配两条口径的端到端锚点：
 *
 * 1. **圆角只有一个基准**。基准固定 16px（`BORDER_RADIUS_BASE`），`rounded-*` 七档全部
 *    由它按比例派生（0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 3）。断言读的是浏览器算出来的
 *    计算样式，不是 CSS 里的字符串 —— 只有算出来的值能证明"动基准时整条刻度一起缩放"，
 *    不会出现卡片圆角变了、按钮没变那种两套尺度。
 * 2. **滚动条只在菜单内容真的超高时出现**。默认走 reka ScrollArea 的 `auto` 显隐：
 *    ResizeObserver 比对 viewport 与 scrollHeight，没溢出就不挂轨道，溢出才挂。
 *    侧栏右边还有一根 4px 宽度拖拽条，平时必须透明，不能看起来像常驻滚动条。
 *    同时钉住"侧边栏不写手写滚动条样式"：滚动盒必须是 `scrollbar-width: none`
 *    （原生条由 reka 关掉），页面里也不该再有自绘条之外的可滚元素。
 */

/** `rounded-*` 七档相对基准的比例，与 `design/src/token/index.css` 的刻度一一对应 */
const RADIUS_RATIO: Record<string, number> = {
  'rounded-2xl': 2,
  'rounded-3xl': 3,
  'rounded-lg': 1,
  'rounded-md': 0.75,
  'rounded-sm': 0.5,
  'rounded-xl': 1.5,
  'rounded-xs': 0.25,
};

/** 全站唯一的圆角基准（px 语义，写侧按 rem 落盘），改这个值要同时改 `BORDER_RADIUS_BASE` 与两处 token */
const BASELINE = 16;

/**
 * 读侧边栏滚动盒与它的轨道状态。
 *
 * `bars` 只列当前挂在 DOM 上的轨道：reka 的 `auto` 型用 ResizeObserver 决定挂载，
 * 内容没溢出时元素直接不存在（不是靠 opacity 藏起来），所以判"没亮"用空数组。
 */
function readSidebarScroll(root: HTMLElement) {
  const viewport = root.querySelector(
    '[data-reka-scroll-area-viewport]',
  ) as HTMLElement | null;
  if (!viewport) throw new Error('侧边栏里没有内置 Scrollbar 的滚动盒');
  const area = viewport.closest('[data-slot="scroll-area"]') as HTMLElement;
  const bars = [
    ...area.querySelectorAll<HTMLElement>(
      '[data-slot="scroll-area-scrollbar"]',
    ),
  ].map((bar) => ({
    orientation: bar.dataset.orientation ?? '',
    state: bar.dataset.state ?? '',
  }));
  const style = getComputedStyle(viewport);
  return {
    bars,
    clientHeight: viewport.clientHeight,
    overflowY: style.overflowY,
    scrollbarWidth: style.scrollbarWidth,
    scrollHeight: viewport.scrollHeight,
    scrollTop: viewport.scrollTop,
  };
}

test.describe('圆角基准与侧边栏滚动条', () => {
  test('七档圆角全部由 16px 基准按比例派生', async ({ page }) => {
    await signIn(page);
    await go(page, '/system/user');

    const appRadius = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--radius')
        .trim(),
    );
    expect(
      appRadius,
      '偏好倍率 1 时基准必须是 1rem（= 默认根字号下的 16px）',
    ).toBe('1rem');

    const measured = await page.evaluate((classes) => {
      const probe = (cls: string) => {
        const el = document.createElement('div');
        el.className = cls;
        document.body.append(el);
        const value = getComputedStyle(el).borderTopLeftRadius;
        el.remove();
        return value;
      };
      return Object.fromEntries(
        classes.map((cls) => [cls, probe(cls)] as const),
      ) as Record<string, string>;
    }, Object.keys(RADIUS_RATIO));

    for (const [cls, ratio] of Object.entries(RADIUS_RATIO)) {
      expect(
        measured[cls],
        `${cls} 应该是基准 ${BASELINE}px 的 ${ratio} 倍`,
      ).toBe(`${Math.round(BASELINE * ratio * 100) / 100}px`);
    }

    // 刻度得落到真实组件上：卡片用 rounded-xl，量到的必须是同一个 24px
    const card = page.locator('[data-slot="card"]').first();
    await expect(card).toBeVisible();
    await expect(card).toHaveCSS('border-top-left-radius', '24px');
  });

  test('拖拽条平时透明，菜单超高才挂滚动条', async ({ page }) => {
    await signIn(page);
    // 这个页面在 900px 高时菜单不超高，才能分别验「不超高」与「超高」两态
    await go(page, '/account/center');

    const sidebar = region(page, 'sidebar');
    const read = () => sidebar.evaluate(readSidebarScroll);

    /** 常规高度下菜单没超高：不能有任何轨道，拖拽条也不能冒充一根灰线 */
    const idle = await read();
    expect(idle.overflowY).toBe('scroll');
    expect(idle.scrollbarWidth, '原生滚动条必须由 reka 关掉').toBe('none');
    expect(idle.scrollHeight).toBeLessThanOrEqual(idle.clientHeight);
    expect(idle.bars, '菜单没溢出就不该有轨道挂在 DOM 上').toEqual([]);
    await expect(
      sidebar.locator('[data-layout-sidebar-drag]'),
    ).toHaveCSS('opacity', '0');

    /**
     * 压到 300px 高让菜单必然溢出（实测滚动盒 180px、内容 352px）。
     * 先登录再改视口：外壳在超短首屏下不挂载（停在加载态），那不是这条用例要验的东西。
     */
    await page.setViewportSize({ height: 300, width: 1280 });
    await page.waitForTimeout(600);

    const overflow = await read();
    expect(
      overflow.scrollHeight,
      '菜单没溢出就无法验证滚动条显隐',
    ).toBeGreaterThan(overflow.clientHeight);
    expect(overflow.bars).toEqual([
      { orientation: 'vertical', state: 'visible' },
    ]);

    /** 恢复高度后轨道必须随之卸载，不能停在 interacting 态长亮 */
    await page.setViewportSize({ height: 900, width: 1280 });
    await page.waitForTimeout(600);
    expect((await read()).bars).toEqual([]);
  });

  test('页面里没有自绘条之外的滚动区（统一走内置 Scrollbar）', async ({
    page,
  }) => {
    await signIn(page);
    await go(page, '/system/user');
    await page.setViewportSize({ height: 300, width: 1280 });
    await page.waitForTimeout(600);

    const leaks = await page.evaluate(() => {
      const out: string[] = [];
      for (const node of [...document.querySelectorAll('*')]) {
        const el = node as HTMLElement;
        if (el.scrollHeight <= el.clientHeight + 2) continue;
        if (el.closest('[data-reka-scroll-area-viewport]')) continue;
        const style = getComputedStyle(el);
        const scrolls = (value: string) =>
          value === 'auto' || value === 'scroll';
        if (!scrolls(style.overflowY) && !scrolls(style.overflowX)) continue;
        out.push(`${el.tagName}.${el.className.toString().slice(0, 60)}`);
      }
      return out;
    });
    expect(leaks, '这些元素还在用原生滚动条').toEqual([]);
  });
});
