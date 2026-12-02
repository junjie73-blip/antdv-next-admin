import type { MenuConfig } from '@antdv/types';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import BasicMenu from '../src/BasicMenu.vue';
import { configureMenu } from '../src/config';

const tree: MenuConfig[] = [
  {
    children: [
      { name: 'DemoList', path: '/demo/list', title: '列表' },
      { name: 'DemoForm', path: '/demo/form', title: '表单' },
    ],
    icon: 'carbon:apps',
    name: 'Demo',
    path: '',
    title: '组件示例',
  },
  { name: 'Dashboard', path: '/dashboard', title: '分析面板' },
];

const SRC_DIR = [
  path.resolve(process.cwd(), 'src'),
  path.resolve(process.cwd(), 'packages/core/ui-kit/menu-ui/src'),
].find((dir) => existsSync(path.join(dir, 'BasicMenu.vue')))!;

const mounted: Array<{ unmount: () => void }> = [];

function mountMenu(props: Record<string, unknown> = {}) {
  const wrapper = mount(BasicMenu, {
    attachTo: document.body,
    props: { menus: tree, ...props },
  });
  mounted.push(wrapper);
  return wrapper;
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
  configureMenu({ t: (key: string) => key });
});

/** reka 的 Accordion 首帧会关掉动画（避免挂载即播放），动画开关要等一帧才就位 */
const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => resolve(null));
  });

/** reka 的 HoverCard 有 60ms openDelay，等一拍再看 body 里的浮层 */
async function hover(row: {
  trigger: (event: string, options?: Record<string, unknown>) => Promise<void>;
}) {
  await row.trigger('pointerenter', { pointerType: 'mouse' });
  await new Promise((resolve) => {
    setTimeout(resolve, 150);
  });
  await nextTick();
}

describe('basicMenu —— 动效', () => {
  /**
   * 就地展开的子树走 shadcn Accordion：高度动画的尺寸由 reka 算，
   * 类名里的 `animate-accordion-*` 是动画生效的唯一开关（CSS 侧没有兜底规则）。
   */
  it('展开的目录走 Accordion，带上下收放的动画类', async () => {
    const wrapper = mountMenu();
    await nextFrame();
    await wrapper.setProps({ openKeys: ['Demo'] });
    await nextTick();

    expect(wrapper.find('[data-slot="accordion-trigger"]').exists()).toBe(true);
    expect(wrapper.find('[data-slot="accordion-content"]').exists()).toBe(true);
    const content = wrapper.find('[data-menu-submenu]');
    expect(content.attributes('data-state')).toBe('open');
    expect(content.classes()).toContain('overflow-hidden');
    expect(
      content.classes().some((c) => c.includes('animate-accordion-down')),
    ).toBe(true);
    expect(
      content.classes().some((c) => c.includes('animate-accordion-up')),
    ).toBe(true);
  });

  /**
   * AccordionTrigger 的默认值（items-start / justify-between / gap-4 / py-4）
   * 不能透传到整行 MenuRow，否则图标、标题和箭头会一起偏上。
   * hover 也只能走中性 accent，不能拿主色把普通目录染成"半选中"。
   */
  it('内联目录行保持居中，hover 用中性 accent', () => {
    const wrapper = mountMenu();
    const row = wrapper
      .findAll('[data-menu-key]')
      .find((item) => item.attributes('data-menu-key') === 'Demo')!;
    const classes = row.classes();

    expect(classes).toContain('items-center');
    expect(classes).toContain('justify-start');
    expect(classes).toContain('gap-2');
    expect(classes).not.toContain('items-start');
    expect(classes).not.toContain('justify-between');
    expect(classes).not.toContain('gap-4');
    expect(classes).toContain('hover:bg-sidebar-accent');
    expect(classes).not.toContain('hover:bg-primary/5');
  });

  /**
   * 收起时容器留在 DOM 里（靠 `hidden` 隐藏），子项整体卸载 —— 键盘遍历和读屏
   * 都读不到隐藏项。卸载发生在离场动画结束后，所以这里断言初始未展开态。
   */
  it('未展开时子项不留在 DOM 里，键盘遍历读不到隐藏项', () => {
    const wrapper = mountMenu();
    const submenu = wrapper.find('[data-menu-submenu]');
    expect(submenu.attributes('data-state')).toBe('closed');
    expect(submenu.attributes('hidden')).toBeDefined();
    expect(submenu.findAll('[data-menu-key]')).toHaveLength(0);
    expect(
      wrapper
        .findAll('[data-menu-key]')
        .map((row) => row.attributes('data-menu-key')),
    ).toEqual(['Demo', 'Dashboard']);
  });

  it('折叠态只留图标，标题节点整体退出（淡出由 Transition 负责）', () => {
    const expanded = mountMenu({ openKeys: ['Demo'] });
    const row = expanded
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!;
    expect(row.find('[data-menu-label]').exists()).toBe(true);
    expect(row.find('[data-menu-icon]').exists()).toBe(true);

    const collapsed = mountMenu({ collapsed: true });
    const iconRow = collapsed
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!;
    expect(iconRow.find('[data-menu-label]').exists()).toBe(false);
    expect(iconRow.find('[data-menu-icon]').exists()).toBe(true);
  });

  it('折叠目录撤掉缩进与箭头，把整行宽度留给图标', () => {
    const expandedRow = mountMenu()
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!;
    expect(expandedRow.find('[data-menu-arrow]').exists()).toBe(true);
    expect(expandedRow.attributes('style') ?? '').toContain('padding-left: 16px');

    const collapsedRow = mountMenu({ collapsed: true })
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!;
    expect(collapsedRow.find('[data-menu-arrow]').exists()).toBe(false);
    expect(collapsedRow.attributes('style') ?? '').not.toContain('padding-left');
  });

  it('箭头随展开态旋转，且带 transform 过渡', () => {
    const collapsedMenu = mountMenu();
    const arrow = collapsedMenu
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!
      .find('[data-menu-arrow]')!;
    expect(arrow.classes().join(' ')).toContain('transition-transform');
    expect(arrow.attributes('style') ?? '').not.toContain('rotate(180deg)');

    const opened = mountMenu({ openKeys: ['Demo'] });
    const openedArrow = opened
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!
      .find('[data-menu-arrow]')!;
    expect(openedArrow.attributes('style') ?? '').toContain('rotate(180deg)');
  });

  it('横向栏的箭头朝下并在 hover 展开时翻转，浮层内的子菜单仍朝右', () => {
    const barArrow = mountMenu({ mode: 'horizontal' })
      .findAll('[data-menu-key]')
      .find((row) => row.attributes('data-menu-key') === 'Demo')!
      .find('[data-menu-arrow]')!;
    expect(barArrow.classes().join(' ')).toContain(
      'group-data-[state=open]/menu-row:rotate-180',
    );

    const rowSource = readFileSync(
      path.join(SRC_DIR, 'components/MenuRow.vue'),
      'utf8',
    );
    expect(rowSource).toContain(
      "variant === 'popup' ? 'carbon:chevron-right' : 'carbon:chevron-down'",
    );
  });

  it('只有顶栏第一层浮层 portal，嵌套子层留在父面板里', () => {
    const itemSource = readFileSync(
      path.join(SRC_DIR, 'components/MenuItem.vue'),
      'utf8',
    );
    expect(itemSource).toContain(':portal="variant === \'bar\'"');
  });

  it('浮层面板带进出场动画类（HoverCard 的 fade/zoom/slide）', async () => {
    const wrapper = mountMenu({ mode: 'horizontal' });
    const row = wrapper
      .findAll('[data-menu-key]')
      .find((r) => r.attributes('data-menu-key') === 'Demo')!;
    await hover(row);

    const panel = document.querySelector('[data-slot="hover-card-content"]');
    expect(panel).toBeTruthy();
    const cls = (panel as HTMLElement).className;
    expect(cls).toContain('data-[state=open]:animate-in');
    expect(cls).toContain('data-[state=closed]:animate-out');
  });
});
