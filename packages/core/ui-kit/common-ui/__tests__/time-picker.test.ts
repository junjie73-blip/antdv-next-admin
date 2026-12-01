import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it } from 'vitest';

import TimePicker from '../src/components/time-picker/TimePicker.vue';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('time-picker', () => {
  it('根节点 data 契约与占位文案', () => {
    const wrapper = mount(TimePicker, { props: {} });
    expect(wrapper.find('[data-common-timepicker]').exists()).toBe(true);
    expect(wrapper.text()).toContain('请选择时间');
    wrapper.unmount();
  });

  it('显示 modelValue 时间', () => {
    const wrapper = mount(TimePicker, { props: { modelValue: '12:30:00' } });
    expect(wrapper.text()).toContain('12:30:00');
    wrapper.unmount();
  });

  it('打开面板渲染 reka 时间字段', async () => {
    const wrapper = mount(TimePicker, {
      props: {},
      attachTo: document.body,
    });
    await wrapper.find('[data-common-timepicker-trigger]').trigger('click');
    await flushPromises();

    const panel = document.querySelector('[data-common-timepicker-panel]');
    expect(panel).toBeTruthy();
    expect(document.querySelector('[data-common-timepicker-segment]')).toBeTruthy();
    wrapper.unmount();
  });

  it('浮层带完整面板 token，背景不透明且层级高于卡片', async () => {
    const wrapper = mount(TimePicker, {
      props: {},
      attachTo: document.body,
    });
    await wrapper.find('[data-common-timepicker-trigger]').trigger('click');
    await flushPromises();

    const panel = document.querySelector('[data-common-timepicker-panel]');
    for (const token of ['z-50', 'rounded-md', 'border', 'bg-popover', 'text-popover-foreground', 'shadow-md']) {
      expect(panel?.classList.contains(token)).toBe(true);
    }
    wrapper.unmount();
  });

  it('小时覆盖 00-23、分钟覆盖 00-59', async () => {
    const wrapper = mount(TimePicker, {
      props: {},
      attachTo: document.body,
    });
    await wrapper.find('[data-common-timepicker-trigger]').trigger('click');
    await flushPromises();

    const hours = document.querySelectorAll('[data-common-timepicker-hour-item]');
    const minutes = document.querySelectorAll('[data-common-timepicker-minute-item]');
    expect(hours).toHaveLength(24);
    expect(minutes).toHaveLength(60);
    expect(hours[0]?.textContent).toContain('00');
    expect(hours[23]?.textContent).toContain('23');
    expect(minutes[59]?.textContent).toContain('59');
    wrapper.unmount();
  });

  it('选择时分只改草稿，点确定才提交', async () => {
    const wrapper = mount(TimePicker, {
      props: { modelValue: '09:30:00' },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-timepicker-trigger]').trigger('click');
    await flushPromises();

    const hours = document.querySelectorAll<HTMLElement>('[data-common-timepicker-hour-item]');
    const minutes = document.querySelectorAll<HTMLElement>('[data-common-timepicker-minute-item]');
    hours[18]?.click();
    minutes[45]?.click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();

    (document.querySelector('[data-common-timepicker-confirm]') as HTMLElement).click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['18:45:00']);
    wrapper.unmount();
  });
});
