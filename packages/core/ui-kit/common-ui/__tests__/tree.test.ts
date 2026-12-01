import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import Tree from '../src/components/tree/Tree.vue';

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

describe('tree —— reka-ui TreeRoot/TreeItem 集成契约', () => {
  it('根节点带 role=tree，节点具备 treeitem a11y 语义', () => {
    const wrapper = mount(Tree, { props: { fieldNames, treeData } });
    expect(wrapper.find('[data-common-tree][role="tree"]').exists()).toBe(true);
    const node = wrapper.find('[data-common-tree-node]');
    expect(node.attributes('role')).toBe('treeitem');
    expect(node.attributes('aria-level')).toBe('1');
    wrapper.unmount();
  });

  it('勾选框是 reka CheckboxRoot 渲染的原生 button，带 data-state', () => {
    const wrapper = mount(Tree, {
      props: { checkable: true, fieldNames, treeData },
    });
    const box = wrapper.find('[data-common-tree-checkbox] [data-slot="checkbox"]');
    expect(box.element.tagName.toLowerCase()).toBe('button');
    expect(box.attributes('data-state')).toBe('unchecked');
    wrapper.unmount();
  });

  it('defaultExpandAll 后子节点层级递增', () => {
    const wrapper = mount(Tree, {
      props: { checkable: true, defaultExpandAll: true, fieldNames, treeData },
    });
    const levels = wrapper
      .findAll('[data-common-tree-node]')
      .map((node) => Number(node.attributes('aria-level')));
    expect(levels).toEqual([1, 2, 2, 1]);
    wrapper.unmount();
  });

  it('受控 selectedKeys 反映到 reka 的 aria-selected', () => {
    const wrapper = mount(Tree, {
      props: { fieldNames, treeData, selectedKeys: ['2'] },
    });
    const nodes = wrapper.findAll('[data-common-tree-node]');
    expect(nodes[1]!.attributes('aria-selected')).toBe('true');
    expect(nodes[0]!.attributes('aria-selected')).toBe('false');
    wrapper.unmount();
  });
});
