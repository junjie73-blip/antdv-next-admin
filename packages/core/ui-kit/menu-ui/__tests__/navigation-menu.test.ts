import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import NavigationMenuBar from '../src/navigation/NavigationMenuBar.vue';
import type { NavigationMenuItemData } from '../src/navigation/types';

const items: NavigationMenuItemData[] = [
  {
    children: [
      { description: '可复用组件', key: 'intro', path: '/docs', title: 'Introduction' },
      { description: '安装与目录', key: 'installation', path: '/docs/installation', title: 'Installation' },
    ],
    featured: {
      description: 'Beautifully designed components.',
      title: 'shadcn/vue',
    },
    key: 'home',
    panel: 'feature',
    title: 'Home',
  },
  {
    children: [
      { description: '模态对话框', key: 'alert-dialog', title: 'Alert Dialog' },
      { description: '悬浮卡片', key: 'hover-card', title: 'Hover Card' },
    ],
    key: 'components',
    panel: 'grid',
    title: 'Components',
  },
  { external: true, key: 'docs', path: 'https://example.com/docs', title: 'Docs' },
  {
    children: [
      { icon: 'carbon:circle', key: 'todo', title: 'To Do' },
      { icon: 'carbon:checkmark', key: 'done', title: 'Done' },
    ],
    key: 'status',
    panel: 'icons',
    title: 'With Icon',
  },
];

const mounted: Array<{ unmount: () => void }> = [];

function mountBar(props: Record<string, unknown> = {}) {
  const wrapper = mount(NavigationMenuBar, {
    attachTo: document.body,
    props: { items, viewport: false, ...props },
  });
  mounted.push(wrapper);
  return wrapper;
}

async function openPanel(wrapper: ReturnType<typeof mountBar>, key: string) {
  await wrapper.get(`[data-nav-key="${key}"] [data-slot="navigation-menu-trigger"]`).trigger('click');
  await nextTick();
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});

describe('NavigationMenuBar —— 官网横向菜单', () => {
  it('渲染目录触发器与链接项，viewport 开关落到根节点', () => {
    const wrapper = mountBar();
    const root = wrapper.get('[data-menu-ui="navigation-menu-bar"]');

    expect(root.attributes('data-viewport')).toBe('false');
    expect(wrapper.findAll('[data-slot="navigation-menu-trigger"]')).toHaveLength(3);
    expect(wrapper.findAll('[data-menu-ui="navigation-menu-link"]')).toHaveLength(1);
    const docs = wrapper.get('[data-menu-ui="navigation-menu-link"]');
    expect(docs.element.tagName).toBe('A');
    expect(docs.attributes('href')).toBe('https://example.com/docs');
  });

  it('点链接项上抛 select，外链不触发', async () => {
    const wrapper = mountBar();
    await wrapper.get('[data-menu-ui="navigation-menu-link"]').trigger('click');
    expect(wrapper.emitted('select')).toBeUndefined();

    const internal = mountBar({
      items: [{ key: 'overview', path: '/overview', title: 'Overview' }],
    });
    await internal.get('[data-menu-ui="navigation-menu-link"]').trigger('click');
    expect(internal.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'overview' });
  });

  it('grid 面板用官网两列布局，点面板项上抛 select', async () => {
    const wrapper = mountBar();
    await openPanel(wrapper, 'components');

    const panel = wrapper.get('[data-menu-ui="navigation-menu-panel"]');
    expect(panel.classes().join(' ')).toContain('md:grid-cols-2');
    const entries = panel.findAll('[data-menu-ui="navigation-menu-entry"]');
    expect(entries.some((entry) => entry.text().includes('Alert Dialog'))).toBe(true);

    await entries[0]!.trigger('click');
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'alert-dialog' });
  });

  it('feature 面板保留特性卡与 row-span-3 布局', async () => {
    const wrapper = mountBar();
    await openPanel(wrapper, 'home');

    const panel = wrapper.get('[data-menu-ui="navigation-menu-panel"]');
    expect(panel.classes().join(' ')).toContain('lg:grid-cols-[.75fr_1fr]');
    const feature = wrapper.get('[data-menu-ui="navigation-menu-feature"]');
    expect(feature.text()).toContain('shadcn/vue');
    await feature.trigger('click');
    expect(wrapper.emitted('feature-select')?.[0]?.[0]).toMatchObject({ title: 'shadcn/vue' });
  });

  it('icons / list / simple 面板使用紧凑单行样式', async () => {
    const wrapper = mountBar();
    await openPanel(wrapper, 'status');

    const entries = wrapper.findAll('[data-menu-ui="navigation-menu-entry"]');
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(entries[0]!.classes().join(' ')).toContain('flex-row');
  });
});
