import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it } from 'vitest';

import ColorPicker from '../src/components/color-picker/ColorPicker.vue';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('color-picker', () => {
  it('根节点 data 契约，触发器显示当前色值', () => {
    const wrapper = mount(ColorPicker, { props: { modelValue: '#ff0000' } });
    expect(wrapper.find('[data-common-colorpicker]').exists()).toBe(true);
    expect(wrapper.text()).toContain('#ff0000');
    wrapper.unmount();
  });

  it('默认值与禁用态', () => {
    const wrapper = mount(ColorPicker, { props: { disabled: true } });
    expect(
      wrapper.find('[data-common-colorpicker-trigger]').attributes('disabled'),
    ).toBeDefined();
    wrapper.unmount();
  });

  it('打开面板渲染 reka 颜色原子', async () => {
    const wrapper = mount(ColorPicker, {
      props: { modelValue: '#336699' },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-colorpicker-trigger]').trigger('click');
    await flushPromises();
    const panel = document.querySelector('[data-common-colorpicker-panel]');
    expect(panel).toBeTruthy();
    for (const token of ['z-50', 'rounded-md', 'border', 'bg-popover', 'text-popover-foreground', 'shadow-md']) {
      expect(panel!.classList.contains(token)).toBe(true);
    }
    expect(panel!.querySelector('[data-common-colorpicker-area-root]')).toBeTruthy();
    wrapper.unmount();
  });

  it('复用官网 ColorSwatch 与 HSL 三通道 ColorField', async () => {
    const wrapper = mount(ColorPicker, {
      props: { modelValue: '#336699', presets: ['#ff0000'] },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-colorpicker-trigger]').trigger('click');
    await flushPromises();

    expect(
      wrapper.find('[data-common-colorpicker-swatch]').exists(),
    ).toBe(true);
    const panel = document.querySelector('[data-common-colorpicker-panel]');
    expect(panel!.querySelector('[data-common-colorpicker-header-swatch]')).toBeTruthy();
    expect(panel!.querySelector('[data-common-colorpicker-area]')).toBeTruthy();
    expect(
      panel!.querySelectorAll('[data-common-colorpicker-channel-field]'),
    ).toHaveLength(3);
    expect(
      panel!.querySelector('[data-common-colorpicker-preset-swatch]'),
    ).toBeTruthy();
    wrapper.unmount();
  });
});
