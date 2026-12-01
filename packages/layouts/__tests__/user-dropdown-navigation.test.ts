import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import UserDropdown from '../src/widgets/user-dropdown/index.vue';

const routerStub = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return { ...actual, useRouter: () => routerStub };
});

/**
 * 回归：个人中心是独立页面，头像下拉只做路由跳转。
 * 旧实现用 AccountDrawer 承载，菜单 click 与 reka 的延迟手势互相打架，
 * 还出现过"切面板就把抽屉带出来"。现在 DOM 里根本不该有抽屉。
 */
function mountHost() {
  const pinia = createPinia();
  setActivePinia(pinia);

  const Host = defineComponent({
    name: 'HeaderInteractionHost',
    setup: () => () =>
      h('div', [
        h('button', { 'data-testid': 'analysis-panel', type: 'button' }, '分析面板'),
        h(UserDropdown),
      ]),
  });

  return mount(Host, { attachTo: document.body, global: { plugins: [pinia] } });
}

function doc(testId: string) {
  return document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

async function openMenu() {
  doc('header-user')?.click();
  await flushPromises();
}

describe('头像下拉 —— 个人中心走独立路由', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    routerStub.push.mockReset();
  });

  it('切面板不跳转，也不渲染任何账户抽屉', async () => {
    const wrapper = mountHost();
    await flushPromises();

    for (let i = 0; i < 3; i++) {
      doc('analysis-panel')?.click();
      await flushPromises();
      expect(routerStub.push).not.toHaveBeenCalled();
      expect(document.querySelector('[data-account-drawer]')).toBeNull();
    }

    wrapper.unmount();
  });

  it('个人主页与账户设置分别跳到独立页面', async () => {
    const wrapper = mountHost();
    await flushPromises();

    await openMenu();
    doc('user-menu-profile')?.click();
    await flushPromises();
    expect(routerStub.push).toHaveBeenCalledWith('/account/center');

    await openMenu();
    doc('user-menu-settings')?.click();
    await flushPromises();
    expect(routerStub.push).toHaveBeenCalledWith('/account/settings');
    expect(document.querySelector('[data-account-drawer]')).toBeNull();

    wrapper.unmount();
  });
});
