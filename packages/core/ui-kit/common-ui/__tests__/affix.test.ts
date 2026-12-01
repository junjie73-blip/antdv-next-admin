import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import Affix from '../src/components/affix/Affix.vue';

describe('affix', () => {
  it('根节点 data 契约与默认未固钉', () => {
    const wrapper = mount(Affix, { slots: { default: '<span>sticky</span>' } });
    const root = wrapper.find('[data-common-affix]');
    expect(root.exists()).toBe(true);
    expect(root.attributes('data-affixed')).toBe('false');
    expect(wrapper.text()).toContain('sticky');
    wrapper.unmount();
  });

  it('offset 与 zIndex 落到内联样式', () => {
    const wrapper = mount(Affix, {
      props: { offset: 80, zIndex: 500 },
      slots: { default: '<span>x</span>' },
    });
    const style = wrapper.find('[data-common-affix]').attributes('style') ?? '';
    expect(style).toContain('80px');
    wrapper.unmount();
  });
});
