import { h, isVNode } from 'vue';
import { describe, expect, it, vi } from 'vitest';

import { resolveCellContent } from '../src/helpers/cellContent';

const handlers = {
  onCancel: vi.fn(),
  onChange: vi.fn(),
  onSave: vi.fn(),
};

const baseColumn = { dataIndex: 'tags', title: '标签' } as any;
const record = { tags: ['a', 'b'], id: 1 } as any;

describe('resolveCellContent', () => {
  it('普通列里的数组拍平成文本，而不是作为 VNode children 交给 h()', () => {
    const vnode = resolveCellContent(
      baseColumn,
      ['a', 'b', 'c'],
      record,
      0,
      handlers,
    );
    expect(isVNode(vnode)).toBe(true);
    if (!isVNode(vnode)) return;
    // children 是字符串，不是响应式数组：这是"Maximum recursive updates
    // exceeded in <BasicTable>" 回归的直接守卫（prompt.variables / agent.tags）。
    expect(vnode.children).toBe('a、b、c');
    expect(Array.isArray(vnode.children)).toBe(false);
  });

  it('嵌套数组与对象也递归拍平，null/undefined 成空串', () => {
    const nested = resolveCellContent(
      baseColumn,
      ['x', ['y', null], { k: 1 }],
      record,
      0,
      handlers,
    );
    expect(isVNode(nested) && nested.children).toBe('x、y、{"k":1}');

    const empty = resolveCellContent(
      baseColumn,
      undefined,
      record,
      0,
      handlers,
    );
    expect(isVNode(empty) && empty.children).toBe('');
  });

  it('customRender 与 format 仍优先，且 VNode 值原样保留', () => {
    const custom = resolveCellContent(
      { ...baseColumn, customRender: () => 'OVERRIDE' } as any,
      ['a'],
      record,
      0,
      handlers,
    );
    expect(custom).toBe('OVERRIDE');

    const vnodeValue = h('b', 'bold');
    const kept = resolveCellContent(
      baseColumn,
      vnodeValue,
      record,
      0,
      handlers,
    );
    expect(isVNode(kept)).toBe(true);
    expect(kept).not.toBe(vnodeValue); // 包了一层 wrapper，但底层还是那个 VNode
  });
});
