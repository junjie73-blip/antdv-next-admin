import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it } from 'vitest';

import Cascader from '../src/components/cascader/Cascader.vue';

beforeEach(() => {
  document.body.innerHTML = '';
});

const options = [
  {
    value: 'zhejiang',
    label: '浙江',
    children: [
      {
        value: 'hangzhou',
        label: '杭州',
        children: [{ value: 'xihu', label: '西湖' }],
      },
    ],
  },
  { value: 'jiangsu', label: '江苏' },
];

describe('cascader', () => {
  it('根节点 data 契约与占位文案', () => {
    const wrapper = mount(Cascader, { props: { options } });
    expect(wrapper.find('[data-common-cascader]').exists()).toBe(true);
    expect(wrapper.text()).toContain('请选择');
    wrapper.unmount();
  });

  it('显示 modelValue 路径对应的 label', () => {
    const wrapper = mount(Cascader, {
      props: { options, modelValue: ['zhejiang', 'hangzhou', 'xihu'] },
    });
    expect(wrapper.text()).toContain('浙江');
    wrapper.unmount();
  });

  it('打开面板渲染第一列 reka 选项', async () => {
    const wrapper = mount(Cascader, {
      props: { options },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-cascader-trigger]').trigger('click');
    await flushPromises();
    const panel = document.querySelector('[data-common-cascader-panel]');
    expect(panel).toBeTruthy();
    const items = panel!.querySelectorAll('[data-common-cascader-item]');
    expect(items.length).toBeGreaterThan(0);
    expect(panel!.textContent).toContain('浙江');
    expect(panel!.textContent).toContain('江苏');
    wrapper.unmount();
  });
});
