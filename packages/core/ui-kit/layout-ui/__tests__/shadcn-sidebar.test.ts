import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import LayoutShell from '../src/layout.vue';
import { menuTree, regions } from './fixtures';

const mounted: Array<{ unmount: () => void }> = [];

function mountShell(overrides: Parameters<typeof regions>[0]) {
  const wrapper = mount(LayoutShell, {
    attachTo: document.body,
    props: {
      regions: regions(overrides),
      sider: { menus: menuTree, title: '控制台' },
    },
  });
  mounted.push(wrapper);
  return wrapper;
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});

describe('layoutShell - shadcn Sidebar 系列', () => {
  it('常驻侧栏与内容列由 SidebarProvider / Sidebar / SidebarInset 承载', async () => {
    const wrapper = mountShell({ sidebarVisible: true });
    await nextTick();

    expect(wrapper.find('[data-slot="sidebar-wrapper"]').exists()).toBe(true);
    expect(wrapper.find('[data-slot="sidebar"]').exists()).toBe(true);
    expect(wrapper.find('[data-slot="sidebar-inset"]').exists()).toBe(true);

    // 原定位钩子保留，上层与端到端用例不受影响
    expect(wrapper.find('[data-layout-region="sidebar"]').exists()).toBe(true);
  });

  it('浮层形态的触发器走 SidebarTrigger，点击仍只上抛 toggleSidebar', async () => {
    const wrapper = mountShell({
      headerVisible: true,
      overlaySidebar: true,
      sidebarVisible: true,
    });
    await nextTick();

    const trigger = wrapper.get('[data-slot="sidebar-trigger"]');
    expect(trigger.attributes('data-layout-sidebar-trigger')).toBe('true');
    await trigger.trigger('click');
    expect(wrapper.emitted('toggleSidebar')).toHaveLength(1);
  });
});
