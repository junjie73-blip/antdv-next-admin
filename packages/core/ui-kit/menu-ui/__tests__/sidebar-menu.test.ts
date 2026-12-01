import { mount } from '@vue/test-utils';
import { h, nextTick } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import AppSidebar from '../src/sidebar/AppSidebar.vue';
import SidebarShell from '../src/sidebar/SidebarShell.vue';
import type { SidebarNavGroupData, SidebarNavItemData } from '../src/sidebar/types';

const groups: SidebarNavGroupData[] = [
  {
    collapsible: true,
    defaultOpen: true,
    items: [
      {
        children: [
          { key: 'history', title: '历史记录' },
          { key: 'starred', title: '已收藏' },
        ],
        icon: 'carbon:home',
        key: 'home',
        title: '首页',
      },
      {
        badge: { overflowCount: 99, text: 120, tone: 'destructive' },
        icon: 'carbon:chart-line',
        key: 'analytics',
        title: '分析',
      },
      { badge: { dot: true, tone: 'warning' }, key: 'notice', title: '通知' },
    ],
    key: 'main',
    label: '主菜单',
  },
  {
    items: [{ key: 'settings', title: '设置' }],
    key: 'preferences',
    label: '偏好',
  },
];

const footerItems: SidebarNavItemData[] = [
  { key: 'account', title: '账户' },
  { external: true, key: 'docs', path: 'https://example.com', title: '文档' },
];

const mounted: Array<{ unmount: () => void }> = [];

function mountSidebar(options: {
  activeKey?: string;
  footerItems?: SidebarNavItemData[];
  groups?: SidebarNavGroupData[];
  openKeys?: string[];
} = {}) {
  const wrapper = mount(SidebarShell, {
    attachTo: document.body,
    props: { defaultOpen: true },
    slots: {
      sidebar: () =>
        h(AppSidebar, {
          activeKey: options.activeKey,
          footerItems: options.footerItems ?? [],
          groups: options.groups ?? groups,
          openKeys: options.openKeys,
        }),
    },
  });
  mounted.push(wrapper);
  return wrapper;
}

function appSidebar(wrapper: ReturnType<typeof mountSidebar>) {
  return wrapper.getComponent(AppSidebar);
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});

describe('AppSidebar —— 官网竖向侧栏', () => {
  it('按分组渲染菜单、图标、徽标与页脚', () => {
    const wrapper = mountSidebar({ footerItems });
    const sidebar = wrapper.get('[data-menu-ui="app-sidebar"]');

    expect(wrapper.get('[data-slot="sidebar"]').attributes('data-slot')).toBe('sidebar');
    expect(sidebar.attributes('data-menu-ui')).toBe('app-sidebar');
    expect(wrapper.findAll('[data-menu-ui="sidebar-nav-group"]')).toHaveLength(1);
    expect(wrapper.findAll('[data-menu-ui="sidebar-nav-group-collapsible"]')).toHaveLength(1);
    expect(
      wrapper
        .findAll('[data-menu-ui="sidebar-nav-item"]')
        .map((item) => item.attributes('data-nav-key')),
    ).toEqual(['home', 'analytics', 'notice', 'settings']);
    expect(wrapper.find('[data-sidebar-nav-icon]').exists()).toBe(true);
    expect(wrapper.find('[data-sidebar-badge="text"]').text()).toBe('99+');
    expect(wrapper.find('[data-sidebar-badge="dot"]').exists()).toBe(true);
    expect(wrapper.findAll('[data-menu-ui="sidebar-nav-footer"]')).toHaveLength(1);
  });

  it('activeKey 命中叶子时高亮，并默认展开祖先目录', () => {
    const wrapper = mountSidebar({ activeKey: 'starred' });
    const app = appSidebar(wrapper);

    expect(app.emitted('update:openKeys')).toBeUndefined();
    expect(wrapper.find('[data-nav-key="starred"]').exists()).toBe(true);
    const active = wrapper.get('[data-menu-ui="sidebar-nav-subitem"][data-nav-key="starred"]');
    expect(active.find('[data-active="true"]').exists()).toBe(true);
    expect(active.find('[aria-current="page"]').exists()).toBe(true);
  });

  it('点叶子上抛 select，外链不触发', async () => {
    const wrapper = mountSidebar();
    await wrapper.get('[data-nav-key="settings"] [data-menu-ui="sidebar-nav-link"]').trigger('click');
    expect(appSidebar(wrapper).emitted('select')?.[0]?.[0]).toMatchObject({ key: 'settings' });

    const withFooter = mountSidebar({ footerItems });
    await withFooter
      .get('[data-nav-key="docs"] [data-menu-ui="sidebar-nav-link"]')
      .trigger('click');
    expect(appSidebar(withFooter).emitted('select')).toBeUndefined();
    const link = withFooter.get('[data-nav-key="docs"] a');
    expect(link.attributes('target')).toBe('_blank');
  });

  it('嵌套目录受控展开：点目录只改 openKeys，不上抛 select', async () => {
    const wrapper = mountSidebar();
    const trigger = wrapper.get(
      '[data-nav-key="home"] [data-menu-ui="sidebar-nav-trigger"]',
    );

    await trigger.trigger('click');
    await nextTick();

    expect(appSidebar(wrapper).emitted('update:openKeys')?.[0]?.[0]).toEqual(['home']);
    expect(appSidebar(wrapper).emitted('select')).toBeUndefined();
  });

  it('分组折叠由 Collapsible 驱动，箭头随 data-state 旋转', async () => {
    const wrapper = mountSidebar();
    const group = wrapper.get('[data-menu-ui="sidebar-nav-group-collapsible"]');
    const trigger = group.get('[data-menu-ui="sidebar-nav-group-trigger"]');

    expect(trigger.attributes('data-state')).toBe('open');
    expect(trigger.find('[data-sidebar-nav-group-arrow]').classes().join(' ')).toContain(
      'group-data-[state=open]/collapsible:rotate-90',
    );

    await trigger.trigger('click');
    await nextTick();
    expect(
      wrapper.get('[data-menu-ui="sidebar-nav-group-trigger"]').attributes('data-state'),
    ).toBe('closed');
  });

  it('折叠侧栏由 SidebarProvider 控制，文字带 icon 模式隐藏类', async () => {
    const wrapper = mountSidebar();
    await wrapper.get('[data-sidebar="trigger"]').trigger('click');
    await nextTick();

    const sidebar = wrapper.get('[data-slot="sidebar"]');
    expect(sidebar.attributes('data-collapsible')).toBe('icon');
    expect(
      wrapper
        .get('[data-sidebar-nav-label]')
        .classes()
        .some((name) => name.includes('group-data-[collapsible=icon]:hidden')),
    ).toBe(true);
  });
});
