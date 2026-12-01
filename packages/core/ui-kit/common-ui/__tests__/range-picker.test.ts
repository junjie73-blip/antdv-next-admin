import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it } from 'vitest';

import RangePicker from '../src/components/range-picker/RangePicker.vue';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('range-picker', () => {
  it('根节点 data 契约与占位文案', () => {
    const wrapper = mount(RangePicker, {
      props: { placeholder: ['开始', '结束'] },
    });
    expect(wrapper.find('[data-common-rangepicker]').exists()).toBe(true);
    expect(wrapper.text()).toContain('开始');
    wrapper.unmount();
  });

  it('显示 modelValue 的起止日期', () => {
    const wrapper = mount(RangePicker, {
      props: { modelValue: ['2026-01-01', '2026-01-31'] },
    });
    expect(wrapper.text()).toContain('2026-01-01');
    expect(wrapper.text()).toContain('2026-01-31');
    wrapper.unmount();
  });

  it('打开面板渲染 reka 范围日历与范围字段', async () => {
    const wrapper = mount(RangePicker, {
      props: {},
      attachTo: document.body,
    });
    await wrapper.find('[data-common-rangepicker-trigger]').trigger('click');
    await flushPromises();
    const panel = document.querySelector('[data-common-rangepicker-panel]');
    expect(panel).toBeTruthy();
    for (const token of ['z-50', 'rounded-md', 'border', 'bg-popover', 'text-popover-foreground', 'shadow-md']) {
      expect(panel!.classList.contains(token)).toBe(true);
    }
    expect(panel!.querySelector('[data-slot="range-calendar"]')).toBeTruthy();
    expect(
      panel!.querySelector('[data-common-rangepicker-field-input]'),
    ).toBeTruthy();
    wrapper.unmount();
  });

  it('快捷区间复用 @internationalized/date 并回抛模型值', async () => {
    const wrapper = mount(RangePicker, {
      props: {},
      attachTo: document.body,
    });
    await wrapper.find('[data-common-rangepicker-trigger]').trigger('click');
    await flushPromises();

    const quickItems = document.querySelectorAll(
      '[data-common-rangepicker-quick-item]',
    );
    expect(quickItems).toHaveLength(10);
    expect(quickItems.item(0)?.textContent).toContain('今天');

    (quickItems[2] as HTMLElement).click();
    await flushPromises();
    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted?.length).toBeGreaterThan(0);
    expect(emitted?.[0]?.[0] as string[]).toHaveLength(2);
    wrapper.unmount();
  });
});
