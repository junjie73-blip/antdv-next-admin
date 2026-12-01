import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it } from 'vitest';

import DatePicker from '../src/components/date-picker/DatePicker.vue';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('date-picker', () => {
  it('根节点 data 契约，触发器显示当前日期', () => {
    const wrapper = mount(DatePicker, { props: { modelValue: '2026-01-15' } });
    expect(wrapper.find('[data-common-datepicker]').exists()).toBe(true);
    expect(wrapper.text()).toContain('2026-01-15');
    wrapper.unmount();
  });

  it('format 与 valueFormat 分离时按展示格式渲染', () => {
    const wrapper = mount(DatePicker, {
      props: {
        modelValue: '2026/01/15',
        format: 'YYYY年M月D日',
        valueFormat: 'YYYY/MM/DD',
      },
    });
    expect(wrapper.text()).toContain('2026年1月15日');
    wrapper.unmount();
  });

  it('禁用态不可触发', () => {
    const wrapper = mount(DatePicker, { props: { disabled: true } });
    expect(
      wrapper.find('[data-common-datepicker-trigger]').attributes('disabled'),
    ).toBeDefined();
    wrapper.unmount();
  });

  it('打开面板渲染 reka 日视图、日期字段与可点单元格', async () => {
    const wrapper = mount(DatePicker, {
      props: { modelValue: '2026-01-15' },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-datepicker-trigger]').trigger('click');
    await flushPromises();

    const panel = document.querySelector('[data-common-datepicker-panel]');
    expect(panel).toBeTruthy();
    for (const token of ['z-50', 'rounded-md', 'border', 'bg-popover', 'text-popover-foreground', 'shadow-md']) {
      expect(panel!.classList.contains(token)).toBe(true);
    }
    expect(panel!.querySelector('[data-common-datepicker-day-view]')).toBeTruthy();
    expect(panel!.querySelector('[data-common-datepicker-field-input]')).toBeTruthy();
    expect(panel!.querySelector('[data-common-datepicker-cell]')).toBeTruthy();
    wrapper.unmount();
  });

  it('视图按钮在日/月/年三视图间切换，且复用 reka 原生 picker', async () => {
    const wrapper = mount(DatePicker, {
      props: { modelValue: '2026-01-15' },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-datepicker-trigger]').trigger('click');
    await flushPromises();

    const panel = document.querySelector('[data-common-datepicker-panel]') as HTMLElement;
    (panel.querySelector('[data-common-datepicker-view-month]') as HTMLElement).click();
    await flushPromises();
    expect(panel.querySelector('[data-common-datepicker-month-view]')).toBeTruthy();
    expect(panel.querySelector('[data-common-datepicker-month-cell]')).toBeTruthy();

    (panel.querySelector('[data-common-datepicker-view-year]') as HTMLElement).click();
    await flushPromises();
    expect(panel.querySelector('[data-common-datepicker-year-view]')).toBeTruthy();
    expect(panel.querySelector('[data-common-datepicker-year-cell]')).toBeTruthy();
    wrapper.unmount();
  });

  it('清除按钮回抛空值', async () => {
    const wrapper = mount(DatePicker, {
      props: { modelValue: '2026-01-15' },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-datepicker-trigger]').trigger('click');
    await flushPromises();

    const clear = document.querySelector(
      '[data-common-datepicker-clear-button]',
    ) as HTMLElement;
    clear.click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['']);
    expect(wrapper.emitted('change')?.[0]).toEqual(['']);
    wrapper.unmount();
  });
});
