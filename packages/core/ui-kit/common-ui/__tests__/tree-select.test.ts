import { flushPromises, mount } from '@vue/test-utils';

import { beforeEach, describe, expect, it } from 'vitest';

import TreeSelect from '../src/components/tree-select/TreeSelect.vue';

beforeEach(() => {
  document.body.innerHTML = '';
});

const treeData = [
  {
    id: '1',
    name: '总部',
    children: [
      { id: '11', name: '研发' },
      { id: '12', name: '市场' },
    ],
  },
  { id: '2', name: '分部' },
];
const fieldNames = { children: 'children', key: 'id', title: 'name' };

describe('tree-select', () => {
  it('根节点 data 契约，触发器显示占位文案', () => {
    const wrapper = mount(TreeSelect, { props: { fieldNames, treeData } });
    expect(wrapper.find('[data-common-treeselect]').exists()).toBe(true);
    expect(wrapper.text()).toContain('请选择');
    wrapper.unmount();
  });

  it('打开面板渲染 reka 树节点，点击叶子抛出 update:modelValue 与 change', async () => {
    const wrapper = mount(TreeSelect, {
      props: { fieldNames, treeData, defaultExpandAll: true },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-treeselect-trigger]').trigger('click');
    await flushPromises();
    const panel = document.querySelector('[data-common-treeselect-panel]');
    expect(panel).toBeTruthy();
    const leaf = [...panel!.querySelectorAll('[data-common-treeselect-node]')].find(
      (n) => n.textContent?.includes('研发'),
    );
    expect(leaf).toBeTruthy();
    (leaf as HTMLElement).click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe('11');
    expect(wrapper.emitted('change')).toBeTruthy();
    wrapper.unmount();
  });

  it('disabled 时点击触发器不打开面板', async () => {
    const wrapper = mount(TreeSelect, {
      props: { disabled: true, fieldNames, treeData },
      attachTo: document.body,
    });
    await wrapper.find('[data-common-treeselect-trigger]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[data-common-treeselect-panel]')).toBeNull();
    wrapper.unmount();
  });
});
