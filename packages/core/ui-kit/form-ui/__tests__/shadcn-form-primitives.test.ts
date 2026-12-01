import type { FormSchema } from '../src/types';

import { flushPromises, mount } from '@vue/test-utils';

import { describe, expect, it, vi } from 'vitest';

import BasicForm from '../src/components/form-render/form.vue';

function mountForm(schemas: FormSchema[]) {
  return mount(BasicForm as any, {
    props: { schemas },
    attachTo: document.body,
  });
}

describe('BasicForm - shadcn Field 原语（TanStack Form 官网集成口径）', () => {
  it('根节点是原生 form，字段走 shadcn Field / FieldLabel', async () => {
    const wrapper = mountForm([
      { field: 'username', label: '用户名', component: 'Input' },
    ]);
    await flushPromises();

    expect(wrapper.find('form[data-slot="form"]').exists()).toBe(true);
    expect(wrapper.find('[data-slot="field"]').exists()).toBe(true);
    expect(wrapper.find('label[data-slot="field-label"]').exists()).toBe(true);

    const label = wrapper.get('label[data-slot="field-label"]');
    const control = wrapper.get('input[data-field-control]');
    expect(label.attributes('for')).toBe(control.attributes('id'));
    expect((label.element as HTMLLabelElement).control).toBe(control.element);

    wrapper.unmount();
  });

  it('校验错误由 shadcn FieldError 渲染，外层 Field 进入 invalid 态', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const wrapper = mountForm([
      {
        field: 'username',
        label: '用户名',
        component: 'Input',
        required: true,
      },
    ]);
    await flushPromises();

    const registerEvents = wrapper.emitted('register');
    expect(registerEvents).toBeTruthy();
    const instance = registerEvents![0]![0] as any;
    await expect(instance.validate()).rejects.toBeTruthy();
    await vi.waitFor(() => {
      expect(wrapper.find('[data-slot="field-error"]').text()).toBe(
        '该项为必填项',
      );
    });

    expect(wrapper.get('[data-slot="field"]').attributes('data-invalid')).toBe(
      'true',
    );

    wrapper.unmount();
  });
});
