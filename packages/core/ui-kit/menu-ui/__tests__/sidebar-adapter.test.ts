import type { MenuConfig } from '@antdv/types';

import { describe, expect, it } from 'vitest';

import { toSidebarNavGroups } from '../src/sidebar/menu-adapter';

const menus: MenuConfig[] = [
  {
    badge: { status: 'error', text: 120 },
    children: [
      { name: 'List', path: '/demo/list', title: '列表' },
      { hidden: true, name: 'Secret', path: '/secret', title: '隐藏' },
    ],
    icon: 'carbon:apps',
    name: 'Demo',
    path: '',
    title: '组件示例',
  },
  {
    isExternal: true,
    name: 'External',
    path: 'https://example.com',
    title: '外部文档',
  },
];

describe('toSidebarNavGroups', () => {
  it('默认收进一个分组，复用菜单树的可见性过滤与外链判定', () => {
    const groups = toSidebarNavGroups(menus, { groupLabel: '导航' });
    expect(groups).toHaveLength(1);
    expect(groups[0]!.label).toBe('导航');
    expect(groups[0]!.items.map((item) => item.key)).toEqual(['Demo', 'External']);
    expect(groups[0]!.items[0]!.children?.map((child) => child.title)).toEqual(['列表']);
    expect(groups[0]!.items[1]!.external).toBe(true);
    expect(groups[0]!.items[1]!.path).toBe('https://example.com');
  });

  it('把错误态徽标映射为 destructive，并保留溢出阈值', () => {
    const [group] = toSidebarNavGroups(menus);
    expect(group!.items[0]!.badge).toEqual({
      dot: undefined,
      overflowCount: undefined,
      text: 120,
      tone: 'destructive',
    });
  });

  it('groupByTopLevel：带子节点的一级项各自成为可折叠分组', () => {
    const groups = toSidebarNavGroups(menus, { groupByTopLevel: true });
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      collapsible: true,
      key: 'Demo',
      label: '组件示例',
    });
    expect(groups[0]!.items.map((item) => item.title)).toEqual(['列表']);
    expect(groups[1]).toMatchObject({
      collapsible: false,
      key: 'External',
      label: '外部文档',
    });
  });
});
