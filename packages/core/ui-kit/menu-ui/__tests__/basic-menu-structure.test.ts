import type { MenuConfig } from '@antdv/types';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { mount } from '@vue/test-utils';
import { computed, defineComponent, h, nextTick } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import BasicMenu from '../src/BasicMenu.vue';
import MenuBarScroll from '../src/components/MenuBarScroll.vue';
import MenuBadge from '../src/components/MenuBadge.vue';
import MenuItem from '../src/components/MenuItem.vue';
import MenuLabel from '../src/components/MenuLabel.vue';
import MenuList from '../src/components/MenuList.vue';
import MenuRow from '../src/components/MenuRow.vue';
import {
  MenuEdge,
  MenuGroup,
  MenuItemShell,
  MenuPrimitive,
  MenuRoot,
  MenuRowAction,
  MenuScrollAction,
  MenuText,
  MenuViewport,
} from '../src/components/structure';
import { configureMenu } from '../src/config';
import { provideMenuContext } from '../src/context';
import { useMenuStyle } from '../src/useMenuStyle';

/**
 * jsdom 环境下 `import.meta.url` 不是 file: scheme，不能走 fileURLToPath。
 * vitest 可能从 monorepo 根或被 filter 到包目录启动，因此两种 cwd 都探测一遍。
 */
const SRC_DIR = [
  path.resolve(process.cwd(), 'src'),
  path.resolve(process.cwd(), 'packages/core/ui-kit/menu-ui/src'),
].find((dir) => existsSync(path.join(dir, 'BasicMenu.vue')))!;

/** 单独挂载 MenuBarScroll / MenuList 这类消费者时补一份最小菜单上下文 */
function mountWithMenuContext(
  component: Parameters<typeof h>[0],
  props: Record<string, unknown> = {},
) {
  const Host = defineComponent({
    setup() {
      provideMenuContext({
        collapsed: computed(() => false),
        indent: computed(() => 16),
        keepIconSlot: false,
        openKeys: computed(() => new Set<string>()),
        selectedKeys: computed(() => new Set<string>()),
        select: () => {},
        style: useMenuStyle(() => ({})),
        toggle: () => {},
      });
      return () => h(component, props);
    },
  });
  const wrapper = mount(Host, { attachTo: document.body });
  mounted.push(wrapper);
  return wrapper;
}

/** 目录 → 子目录 → 叶子（三级）+ 外链 + 禁用 + 徽标 + extra + hidden */
const tree: MenuConfig[] = [
  {
    children: [
      {
        children: [
          { name: 'BasicForm', path: '/demo/form/basic', title: '基础表单' },
          {
            disabled: true,
            name: 'StepForm',
            path: '/demo/form/step',
            title: '分步表单',
          },
        ],
        name: 'DemoForm',
        path: '',
        title: '表单',
      },
      {
        isExternal: true,
        name: 'AntdvDoc',
        path: 'https://antdv-next.com',
        title: '组件文档',
      },
    ],
    icon: 'carbon:apps',
    name: 'Demo',
    path: '',
    title: '组件示例',
  },
  { badge: { dot: true }, name: 'Dashboard', path: '/dashboard', title: '分析面板' },
  { extra: '3', name: 'Notice', path: '/notice', title: '通知' },
  { hidden: true, name: 'Secret', path: '/secret', title: '隐藏页' },
];

const mounted: Array<{ unmount: () => void }> = [];

function mountMenu(props: Record<string, unknown> = {}) {
  const wrapper = mount(BasicMenu, {
    attachTo: document.body,
    props: { menus: tree, ...props },
  });
  mounted.push(wrapper);
  return wrapper;
}

function row(wrapper: ReturnType<typeof mountMenu>, key: string) {
  return wrapper
    .findAll('[data-menu-key]')
    .find((node) => node.attributes('data-menu-key') === key);
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
  configureMenu({ t: (key: string) => key });
});

/* ============================================================
 * 1. 源码守卫：业务模板里不允许再出现原生 HTML 标签
 * ============================================================ */

/** 取 <template> 段并剥掉注释，避免注释里提到的标签名造成误报 */
function templateOf(file: string): string {
  const source = readFileSync(path.join(SRC_DIR, file), 'utf8');
  const block = source.match(/<template>[\s\S]*?<\/template>/)?.[0] ?? '';
  return block.replaceAll(/<!--[\s\S]*?-->/g, '');
}

const FAMILY_FILES = [
  'BasicMenu.vue',
  'components/MenuBarScroll.vue',
  'components/MenuList.vue',
  'components/MenuItem.vue',
  'components/MenuRow.vue',
  'components/MenuLabel.vue',
  'components/MenuBadge.vue',
  'components/structure/MenuPrimitive.vue',
  'components/structure/MenuRoot.vue',
  'components/structure/MenuViewport.vue',
  'components/structure/MenuEdge.vue',
  'components/structure/MenuScrollAction.vue',
  'components/structure/MenuGroup.vue',
  'components/structure/MenuItemShell.vue',
  'components/structure/MenuRowAction.vue',
  'components/structure/MenuText.vue',
];

describe('basicMenu —— 结构层守卫', () => {
  it('组件族模板里没有 nav/div/ul/li/button/a/span 等原生标签', () => {
    const nativeTag = /<(?:a|button|div|li|nav|span|ul)\b/i;
    for (const file of FAMILY_FILES) {
      const template = templateOf(file);
      expect(template.length).toBeGreaterThan(0);
      expect(template.match(nativeTag) ?? []).toEqual([]);
    }
  });

  it('结构层只从 MenuPrimitive 一处引入 reka-ui 的 Primitive', () => {
    const importers = FAMILY_FILES.filter((file) =>
      readFileSync(path.join(SRC_DIR, file), 'utf8').includes(
        "from 'reka-ui'",
      ),
    );
    expect(importers).toEqual(['components/structure/MenuPrimitive.vue']);
  });

  it('结构底座按 as 渲染标签，并透传 class / data-* / 事件 / asChild', async () => {
    const onClick = vi.fn();
    const wrapper = mount(MenuPrimitive, {
      props: {
        as: 'li',
        class: 'demo-class',
        'data-demo': 'yes',
        onClick,
      },
    });
    expect(wrapper.element.tagName).toBe('LI');
    expect(wrapper.classes()).toContain('demo-class');
    expect(wrapper.attributes('data-demo')).toBe('yes');
    await wrapper.trigger('click');
    expect(onClick).toHaveBeenCalledTimes(1);

    const child = mount(MenuPrimitive, {
      props: { asChild: true, class: 'from-parent', 'data-menu-slot': 'root' },
      slots: { default: () => h('nav', { class: 'from-child' }, 'hi') },
    });
    expect(child.element.tagName).toBe('NAV');
    expect(child.classes()).toEqual(
      expect.arrayContaining(['from-child', 'from-parent']),
    );
    wrapper.unmount();
    child.unmount();
  });

  it('每个语义封装组件都渲染出约定的标签与 data-menu-slot', () => {
    const cases: Array<[string, ReturnType<typeof mount>, string]> = [
      ['NAV', mount(MenuRoot), 'root'],
      ['DIV', mount(MenuViewport), 'viewport'],
      ['BUTTON', mount(MenuScrollAction, { props: { direction: 'left' } }), 'scroll-action'],
      ['UL', mount(MenuGroup), 'group'],
      ['LI', mount(MenuItemShell), 'item'],
      ['BUTTON', mount(MenuRowAction), 'row-action'],
      ['SPAN', mount(MenuText), 'text'],
    ];
    for (const [tag, wrapper, slot] of cases) {
      expect(wrapper.element.tagName).toBe(tag);
      expect(wrapper.attributes('data-menu-slot')).toBe(slot);
      wrapper.unmount();
    }
    const edge = mount(MenuEdge, { props: { side: 'right' } });
    expect(edge.element.tagName).toBe('DIV');
    expect(edge.attributes('data-menu-edge')).toBe('right');
    edge.unmount();
  });
});

/* ============================================================
 * 2. DOM 契约：重构前后渲染出来的真实元素完全一致
 * ============================================================ */

describe('basicMenu —— DOM 契约', () => {
  it('内联形态：nav > ul[data-menu-tree] > li.menu-item > button，属性齐全', () => {
    const wrapper = mountMenu();
    const root = wrapper.find('[data-menu-root]');
    expect(root.element.tagName).toBe('NAV');
    expect(root.attributes('aria-label')).toBe('menu');
    expect(root.attributes('data-menu-mode')).toBe('inline');
    expect(root.attributes('data-menu-theme')).toBe('light');
    expect(root.classes()).toContain('menu-root');

    const list = wrapper.find('[data-menu-tree]');
    expect(list.element.tagName).toBe('UL');
    expect(list.attributes('role')).toBe('menubar');
    expect(list.attributes('data-menu-list')).toBe('');
    expect(list.attributes('data-menu-variant')).toBe('inline');

    const items = wrapper.findAll('[data-menu-tree] > li.menu-item');
    expect(items).toHaveLength(3);
    expect(items[0]!.attributes('role')).toBe('none');

    const firstRow = items[0]!.find('[data-menu-key]');
    expect(firstRow.element.tagName).toBe('BUTTON');
    expect(firstRow.attributes('role')).toBe('menuitem');
    expect(firstRow.attributes('type')).toBe('button');
    expect(firstRow.attributes('data-menu-depth')).toBe('1');
  });

  it('横向形态：滚动视口是 div，菜单树仍是 ul > li.menu-item', () => {
    const wrapper = mountMenu({ mode: 'horizontal' });
    const viewport = wrapper.find('[data-menu-slot="viewport"]');
    expect(viewport.element.tagName).toBe('DIV');
    expect(viewport.classes()).toContain('relative');
    const list = wrapper.find('[data-menu-tree]');
    expect(list.element.tagName).toBe('UL');
    expect(list.attributes('data-menu-variant')).toBe('bar');
    expect(wrapper.findAll('[data-menu-tree] > li.menu-item')).toHaveLength(3);
  });

  it('外链仍是真 a，普通项仍是真 button；选中竖条仍是 span', () => {
    const wrapper = mountMenu({
      openKeys: ['Demo'],
      selectedKeys: ['Dashboard'],
    });
    const link = row(wrapper, 'AntdvDoc');
    expect(link!.element.tagName).toBe('A');
    expect(link!.attributes('href')).toBe('https://antdv-next.com');
    expect(link!.attributes('target')).toBe('_blank');
    expect(link!.attributes('rel')).toBe('noopener noreferrer');

    expect(row(wrapper, 'Dashboard')!.element.tagName).toBe('BUTTON');
    const bar = wrapper.find('[data-menu-active-bar]');
    expect(bar.element.tagName).toBe('SPAN');
    expect(bar.attributes('aria-hidden')).toBe('true');

    // 图标槽 / 标题 / 附加文字 / 徽标都仍是 span
    for (const hook of [
      '[data-menu-icon]',
      '[data-menu-label]',
      '[data-menu-extra]',
      '[data-menu-badge="dot"]',
    ]) {
      expect(wrapper.findAll(hook)[0]?.element.tagName).toBe('SPAN');
    }
  });

  it('对外 API 不变：props 清单与 emits 清单', () => {
    const props = BasicMenu as unknown as { props: Record<string, unknown> };
    const emits = BasicMenu as unknown as { emits: string[] };
    expect(new Set(Object.keys(props.props))).toEqual(
      new Set([
        'activeKey',
        'collapsed',
        'geek',
        'inlineIndent',
        'keepIconSlot',
        'maxDepth',
        'menus',
        'mode',
        'openKeys',
        'scrollable',
        'selectedKeys',
        'theme',
        'withChildren',
      ]),
    );
    expect(new Set(emits.emits)).toEqual(
      new Set(['select', 'update:openKeys']),
    );
  });
});

/* ============================================================
 * 3. 全场景回归：展开 / 收起 / 选中 / 禁用 / 多级嵌套 / 折叠 / 滚动
 * ============================================================ */

describe('basicMenu —— 全场景回归', () => {
  it('展开 / 收起：openKeys 驱动 Accordion 容器，子行按层级出现与消失', async () => {
    // 首帧 Accordion 会关掉入场动画，挂载时就带 openKeys 才能稳定看到子树
    const wrapper = mountMenu({ openKeys: ['Demo', 'DemoForm'] });
    expect(wrapper.find('[data-menu-submenu]').exists()).toBe(true);
    expect(wrapper.find('[data-slot="accordion-content"]').exists()).toBe(true);
    expect(
      wrapper.findAll('[data-menu-key]').map((node) => node.attributes('data-menu-key')),
    ).toEqual(['Demo', 'DemoForm', 'BasicForm', 'StepForm', 'AntdvDoc', 'Dashboard', 'Notice']);

    // 收起时容器留在 DOM 里靠 hidden 隐藏（离场动画后才卸载子项），
    // 所以断言状态标记而不是"子行立刻消失"；上抛语义另由「收起」用例覆盖。
    await wrapper.setProps({ openKeys: [] });
    await nextTick();
    expect(wrapper.find('[data-menu-submenu]').attributes('data-state')).toBe(
      'closed',
    );
  });

  it('收起：再点目录只上抛移除该项，包内不自己记状态', async () => {
    const wrapper = mountMenu({ openKeys: ['Demo', 'DemoForm'] });
    await row(wrapper, 'Demo')!.trigger('click');
    expect(wrapper.emitted('update:openKeys')).toEqual([[['DemoForm']]]);
    // 受控：父级不回写就仍保持展开
    expect(row(wrapper, 'BasicForm')).toBeDefined();
  });

  it('选中：selectedKeys 只点亮命中行，祖先路径只染色不加底色', () => {
    const wrapper = mountMenu({
      openKeys: ['Demo', 'DemoForm'],
      selectedKeys: ['BasicForm'],
    });
    const selected = wrapper.findAll('[data-menu-state="selected"]');
    expect(selected).toHaveLength(1);
    expect(selected[0]!.attributes('data-menu-key')).toBe('BasicForm');
    expect(selected[0]!.attributes('aria-current')).toBe('page');
    expect(selected[0]!.find('[data-menu-active-bar]').exists()).toBe(true);

    expect(row(wrapper, 'Demo')!.attributes('data-menu-state')).toBe('ancestor');
    expect(row(wrapper, 'Demo')!.classes().join(' ')).not.toContain('font-semibold');
  });

  it('禁用：button 带 disabled，点击既不上抛 select 也不改 openKeys', async () => {
    const wrapper = mountMenu({ openKeys: ['Demo', 'DemoForm'] });
    const disabled = row(wrapper, 'StepForm');
    expect(disabled!.attributes('disabled')).toBe('');
    await disabled!.trigger('click');
    expect(wrapper.emitted('select')).toBeUndefined();
    expect(wrapper.emitted('update:openKeys')).toBeUndefined();
  });

  it('多级嵌套：三级缩进按 inlineIndent 递增，maxDepth 截断后目录变叶子', () => {
    const wrapper = mountMenu({ openKeys: ['Demo', 'DemoForm'] });
    expect(row(wrapper, 'Demo')!.attributes('style')).toContain('padding-left: 16px');
    expect(row(wrapper, 'DemoForm')!.attributes('style')).toContain('padding-left: 32px');
    expect(row(wrapper, 'BasicForm')!.attributes('style')).toContain('padding-left: 48px');

    const shallow = mountMenu({ maxDepth: 1 });
    expect(shallow.findAll('[data-menu-key]')).toHaveLength(3);
    expect(shallow.find('[data-menu-submenu]').exists()).toBe(false);

    const noChildren = mountMenu({ withChildren: false });
    expect(noChildren.findAll('[data-menu-key]')).toHaveLength(3);
    expect(noChildren.find('[data-menu-submenu]').exists()).toBe(false);
  });

  it('折叠态：只留图标，目录改由 HoverCard 浮层承载', () => {
    const wrapper = mountMenu({ collapsed: true });
    expect(wrapper.find('[data-menu-label]').exists()).toBe(false);
    expect(wrapper.findAll('[data-menu-icon]')).toHaveLength(1);
    expect(wrapper.find('[data-menu-extra]').exists()).toBe(false);
    expect(wrapper.find('[data-menu-submenu]').exists()).toBe(false);
  });

  it('keepIconSlot 与主题：缺图标项补占位，root 快照带上 theme', () => {
    const plain = mountMenu();
    expect(row(plain, 'Dashboard')!.find('[data-menu-icon]').exists()).toBe(false);

    const slotted = mountMenu({ geek: true, keepIconSlot: true, theme: 'dark' });
    expect(row(slotted, 'Dashboard')!.find('[data-menu-icon]').exists()).toBe(true);
    expect(slotted.find('[data-menu-root]').attributes('data-menu-theme')).toBe('dark');
  });

  it('scrollable=false：横向栏退回原生滚动，不渲染箭头', async () => {
    const wrapper = mountMenu({ mode: 'horizontal', scrollable: false });
    expect(wrapper.find('[data-menu-slot="viewport"]').classes()).toContain('overflow-x-auto');
    expect(wrapper.find('[data-menu-slot="scroll-action"]').exists()).toBe(false);
    expect(wrapper.find('.menu-scroll').exists()).toBe(false);
    await nextTick();
    expect(wrapper.emitted('select')).toBeUndefined();
  });

  it('溢出：两侧渐隐层与箭头都出现，单击单步 / 双击到端点', async () => {
    const scrollTo = vi.fn();
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const originals: Record<string, PropertyDescriptor | undefined> = {
      clientWidth: Object.getOwnPropertyDescriptor(proto, 'clientWidth'),
      scrollLeft: Object.getOwnPropertyDescriptor(proto, 'scrollLeft'),
      scrollWidth: Object.getOwnPropertyDescriptor(proto, 'scrollWidth'),
    };
    Object.defineProperty(proto, 'clientWidth', { configurable: true, get: () => 400 });
    Object.defineProperty(proto, 'scrollWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(proto, 'scrollLeft', {
      configurable: true,
      get: () => 100,
      set: () => {},
    });
    (Element.prototype as unknown as { scrollTo: unknown }).scrollTo = scrollTo;
    configureMenu({ t: (key: string) => `t:${key}` });

    try {
      const wrapper = mountMenu({ mode: 'horizontal' });
      await nextTick();
      expect(wrapper.findAll('[data-menu-edge]').map((n) => n.attributes('data-menu-edge'))).toEqual([
        'left',
        'right',
      ]);
      const arrows = wrapper.findAll('[data-menu-slot="scroll-action"]');
      expect(arrows).toHaveLength(2);
      expect(arrows[0]!.attributes('aria-label')).toBe('t:shell.scrollMenuLeft');
      expect(arrows[1]!.attributes('aria-label')).toBe('t:shell.scrollMenuRight');
      expect(arrows[0]!.attributes('title')).toBe('t:shell.scrollHintLeft');
      expect(arrows[0]!.attributes('type')).toBe('button');

      await arrows[0]!.trigger('click');
      await arrows[1]!.trigger('dblclick');
      expect(scrollTo).toHaveBeenCalledTimes(2);
    } finally {
      for (const [name, descriptor] of Object.entries(originals)) {
        if (descriptor) Object.defineProperty(proto, name, descriptor);
        else Reflect.deleteProperty(proto, name);
      }
    }
  });

  it('深色/极客主题下箭头保持原有配色 token', () => {
    const dark = mount(MenuScrollAction, {
      props: { direction: 'right', theme: 'dark' },
    });
    expect(dark.classes()).toContain('bg-slate-800');
    expect(dark.classes()).toContain('right-0');

    const light = mount(MenuScrollAction, {
      props: { direction: 'left', theme: 'light' },
    });
    expect(light.classes()).toContain('bg-white');
    expect(light.classes()).toContain('left-0');
    dark.unmount();
    light.unmount();
  });

  it('横向滚动封装可独立复用：props 直接驱动 bar 形态菜单树', () => {
    const wrapper = mountWithMenuContext(MenuBarScroll, {
      nodes: [],
      scrollable: false,
    });
    expect(wrapper.find('[data-menu-slot="viewport"]').exists()).toBe(true);
    const list = wrapper.find('[data-menu-tree]');
    expect(list.element.tagName).toBe('UL');
    expect(list.attributes('data-menu-variant')).toBe('bar');
  });

  it('子组件仍可单独导出复用', () => {
    for (const component of [
      MenuBadge,
      MenuItem,
      MenuLabel,
      MenuList,
      MenuRow,
      MenuBarScroll,
      MenuPrimitive,
      MenuRoot,
      MenuViewport,
      MenuEdge,
      MenuScrollAction,
      MenuGroup,
      MenuItemShell,
      MenuRowAction,
      MenuText,
    ]) {
      expect(component).toBeTruthy();
    }
  });
});
